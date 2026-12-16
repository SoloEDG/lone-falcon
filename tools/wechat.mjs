import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs';
import {join, resolve, relative} from 'node:path';
import {fileURLToPath} from 'node:url';

function ensure(condition, message) {
    if (!condition) throw new Error(message);
}

// This checks a T01 build with local startup data, never a fabricated upload-size measurement.
export function inspectExport(root, appId) {
    ensure(/^wx[0-9a-f]{16}$/.test(appId ?? ''), '需要提供真实小游戏 WX_APP_ID');
    const json = file => JSON.parse(readFileSync(join(root, file), 'utf8'));
    const project = json('project.config.json');
    const game = json('game.json');
    ensure(!existsSync(join(root, 'project.private.config.json')), '请从干净导出目录检查，发现本机覆盖配置');
    ensure(project.appid === appId && project.compileType === 'game', '小游戏类型或 AppID 与构建目标不一致');
    ensure(project.setting?.urlCheck === true, '合法域名校验未启用');
    const template = new URL('../client/Assets/WX-WASM-SDK-V2/Editor/template/minigame/project.config.json', import.meta.url);
    ensure(project.libVersion === JSON.parse(readFileSync(template, 'utf8')).libVersion, '调试基础库与构建配置不符');
    ensure(project.setting.uploadWithSourceMap === false, '验收包禁止上传源码映射');
    ensure(game.deviceOrientation === 'landscape', '游戏没有启用双向横屏');
    ensure(game.networkTimeout?.request > 0 && game.networkTimeout?.downloadFile > 0, '请设置网络超时');
    ensure(game.iOSHighPerformance === false && game['iOSHighPerformance+'] === false, 'T01 要求标准运行模式');
    const plugin = game.plugins?.UnityPlugin;
    ensure(plugin?.version === '1.3.14' && plugin.provider === 'wxe5a48f1ed5f544b7', '快适配插件与锁定版本不符');
    // Read the pinned SDK's loader as text. Never execute an exported game during inspection.
    const loader = readFileSync(join(root,'game.js'),'utf8');
    ensure(/^\s*contextType:\s*1,/m.test(loader), 'T01 标准模式的图形基线应为 WebGL 1');
    ensure(loader.match(/^\s*APPID:\s*'([^']+)'/m)?.[1] === appId, '启动脚本与项目 AppID 不一致');
    ensure(/^\s*loadDataPackageFromSubpackage:\s*true,/m.test(loader) &&
        /^\s*compressDataPackage:\s*true,/m.test(loader), '启动脚本未启用压缩的首资源分包');
    const codeKey = loader.match(/^\s*CODE_FILE_MD5:\s*'([0-9a-f]+)'/im)?.[1];
    const dataKey = loader.match(/^\s*DATA_FILE_MD5:\s*'([0-9a-f]+)'/im)?.[1];
    ensure(codeKey && dataKey, '启动文件标识未填入');

    ensure(Array.isArray(game.subpackages) && game.subpackages.every(pkg => !pkg.independent), '只接受普通分包');
    const groups = game.subpackages.map(pkg => pkg.root);
    ensure(groups.length === 2 && groups.includes('wasmcode/') && groups.includes('data-package/'),
        'T01 需要 Wasm 和首资源包两个普通分包');
    for (const name of groups) ensure(statSync(join(root,name,'game.js')).isFile(), '缺少分包入口 ' + name);
    const sizes = {main: 0, 'wasmcode/': 0, 'data-package/': 0};
    for (const file of [
        'wasmcode/' + codeKey + '.webgl.wasm.code.unityweb.wasm.br',
        'data-package/' + dataKey + '.webgl.data.unityweb.bin.br'
    ]) {
        const entry = statSync(join(root,file));
        ensure(entry.isFile() && entry.size > 0, '启动脚本引用的分包文件为空 ' + file);
    }
    for (const entry of readdirSync(root, {recursive:true, withFileTypes:true})) {
        if (!entry.isFile()) continue;
        const full = join(entry.parentPath, entry.name);
        const path = relative(root, full).replaceAll('\\', '/');
        const group = groups.find(prefix => path.startsWith(prefix)) ?? 'main';
        sizes[group] += statSync(full).size;
    }
    return sizes;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    try {
        const sizes = inspectExport(process.argv[2] || 'artifacts/wechat/minigame', process.env.WX_APP_ID);
        console.table(sizes);
        const total = Object.values(sizes).reduce((a,b) => a+b, 0);
        console.log('导出目录共 %d 字节。上传包大小以微信开发者工具包分析为准。', total);
        if (sizes.main > 4*1024*1024 || total > 30*1024*1024)
            console.warn('原始文件大小超出参考值，需在微信工具中复核压缩后体积。');
    } catch (err) {
        console.error(err.message);
        process.exitCode = 1;
    }
}
