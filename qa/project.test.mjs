import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {join} from 'node:path';

const root = new URL('../client/', import.meta.url);
const read = path => readFileSync(new URL(path,root),'utf8');
const guid = path => read(path+'.meta').match(/^guid: ([a-f0-9]{32})$/m)?.[1];

test('the one active scene owns the receiver used by the storage bridge', () => {
    const settings = read('ProjectSettings/EditorBuildSettings.asset');
    const path = 'Assets/Falcon/Scenes/Boot.unity';
    assert.equal(settings.match(/enabled: 1/g)?.length,1);
    assert.ok(settings.includes('path: '+path+'\n    guid: '+guid(path)));
    const scene = read(path);
    assert.ok(scene.includes('m_Name: FalconBoot\n'));
    assert.ok(scene.includes('m_Script: {fileID: 11500000, guid: '+guid('Assets/Falcon/Runtime/FalconBoot.cs')+', type: 3}'));
    assert.match(read('Assets/Falcon/Runtime/FalconBoot.cs'), /\[Preserve\]\s+public void OnStorageReply\(string /);
    assert.match(read('Assets/Falcon/Plugins/FalconStorage.jslib.meta'),/WeixinMiniGame: WeixinMiniGame\s+second:\s+enabled: 1/);
});

test('every tracked asset has a unique Unity identity', () => {
    const assets = new URL('Assets/',root);
    const seen = new Set();
    for(const entry of readdirSync(assets,{recursive:true})) {
        if(entry.endsWith('.meta') || entry.split('/').some(part => part.startsWith('.'))) continue;
        const path = join('Assets',entry);
        assert.ok(existsSync(new URL(path+'.meta',root)),path);
        const id = guid(path);
        assert.ok(id && !seen.has(id), path);
        seen.add(id);
    }
});

test('project-owned overrides retain the pinned build settings without account data', () => {
    const templates = 'Assets/WX-WASM-SDK-V2/Editor/template/minigame/';
    const game = JSON.parse(read(templates+'game.json'));
    const project = JSON.parse(read(templates+'project.config.json'));
    assert.equal(game.deviceOrientation, 'landscape');
    assert.equal(game.iOSHighPerformance, false);
    assert.equal(game['iOSHighPerformance+'], false);
    assert.equal(project.setting.urlCheck, true);
    assert.equal(project.setting.uploadWithSourceMap,false);
    assert.equal(project.appid,undefined);
    assert.match(JSON.parse(read('Packages/manifest.json')).dependencies['com.qq.weixin.minigame'],
      /^https:\/\/github\.com\/wechat-miniprogram\/minigame-tuanjie-transform-sdk\.git#[a-f0-9]{40}$/);
});
