import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, writeFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {inspectExport} from '../tools/wechat.mjs';

const id = 'wx1234567890abcdef';
const entry = `const managerConfig = {
    DATA_FILE_MD5: 'ab1234',
    CODE_FILE_MD5: 'ef5678',
    APPID: '${id}',
    contextConfig: {
        contextType: 1,
    },
    loadDataPackageFromSubpackage: true,
    compressDataPackage: true,
};`;
function fixture(t) {
    const root = mkdtempSync(join(tmpdir(), 'falcon-test-'));
    t.after(() => rmSync(root, {recursive:true, force:true}));
    const put = (file, value) => writeFileSync(join(root,file), typeof value === 'string' ? value : JSON.stringify(value));
    const project = {appid:id, compileType:'game', libVersion:'3.4.9', setting:{urlCheck:true,uploadWithSourceMap:false}};
    const game = {deviceOrientation:'landscape', subpackages:[{root:'wasmcode/'},{root:'data-package/'}],
        iOSHighPerformance:false,'iOSHighPerformance+':false,
        plugins:{UnityPlugin:{version:'1.3.14',provider:'wxe5a48f1ed5f544b7'}},networkTimeout:{request:10000,downloadFile:30000}};
    put('game.js', entry);
    put('project.config.json', project);
    put('game.json', game);
    for (const name of ['data-package','wasmcode']) {
        mkdirSync(join(root,name));
        put(name+'/game.js','start()');
    }
    put('wasmcode/ef5678.webgl.wasm.code.unityweb.wasm.br','1234');
    put('data-package/ab1234.webgl.data.unityweb.bin.br','12345');
    return {root,put,project,game};
}

test('counts main files separately from the two engine subpackages', t => {
    const {root,put} = fixture(t);
    const before = inspectExport(root,id);
    put('wasmcode-extra.js', 'abcdef');
    const after = inspectExport(root,id);
    assert.equal(after.main - before.main, 6);
    assert.equal(after['wasmcode/'], 11);
    assert.equal(after['data-package/'], 12);
});

for (const [reason,alter] of [
    ['wrong game', ({put,project})=>put('project.config.json',{...project,appid:'other'})],
    ['disabled domain checks',({put,project})=>put('project.config.json',{...project,setting:{urlCheck:false}})],
    ['wrong debug library',({put,project})=>put('project.config.json',{...project,libVersion:'1.0.0'})],
    ['SDK default source maps',({put,project})=>put('project.config.json',{...project,setting:{urlCheck:true,uploadWithSourceMap:true}})],
    ['changed plugin version',({put,game})=>{game.plugins.UnityPlugin.version='1.2.1';put('game.json',game)}],
    ['unexpected high performance mode',({put,game})=>put('game.json',{...game,iOSHighPerformance:true})],
    ['independent subpackage',({put,game})=>{game.subpackages[0].independent=true;put('game.json',game)}],
    ['subpackage entry missing',({root})=>rmSync(join(root,'data-package/game.js'))],
    ['private overrides',({put})=>put('project.private.config.json',{})],
    ['portrait',({put,game})=>put('game.json',{...game,deviceOrientation:'portrait'})],
    ['unbound template',({put,game})=>put('game.json',{...game,deviceOrientation:'$ORIENTATION'})],
    ['mismatched loader AppID',({put})=>put('game.js',entry.replace(id,'wx0000000000000000'))],
    ['unplanned WebGL 2 in the standard T01 baseline',({put})=>put('game.js',entry.replace('contextType: 1','contextType: 2'))],
    ['stale code file',({put})=>put('game.js',entry.replace('ef5678','ef5679'))],
    ['stale data file',({put})=>put('game.js',entry.replace('ab1234','ab1235'))],
    ['loader using CDN with stale local data',({put})=>put('game.js',entry.replace('Subpackage: true','Subpackage: false'))],
    ['mismatched compression',({put})=>put('game.js',entry.replace('compressDataPackage: true','compressDataPackage: false'))],
    ['missing entry point',({root})=>rmSync(join(root,'game.js'))],
    ['empty wasm',({put})=>put('wasmcode/ef5678.webgl.wasm.code.unityweb.wasm.br','')],
    ['unexpected CDN fallback',({root})=>rmSync(join(root,'data-package/ab1234.webgl.data.unityweb.bin.br'))],
    ['missing expected app ID',()=>{}]
]) {
    test('rejects '+reason,t=>{
        const f = fixture(t);
        alter(f);
        assert.throws(()=>inspectExport(f.root,reason==='missing expected app ID' ? '' : id));
    });
}
