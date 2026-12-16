import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

function sandbox(t) {
    const root = mkdtempSync(join(tmpdir(),'falcon-build-'));
    t.after(() => rmSync(root,{recursive:true,force:true}));
    const executable = join(root,'Test Editor/Tuanjie.app/Contents/MacOS/Tuanjie');
    const module = join(root,'Test Editor/PlaybackEngines/WeixinMiniGameSupport');
    for (const folder of ['tools','client/Assets','client/Packages','client/ProjectSettings','Test Editor/Tuanjie.app/Contents/MacOS']) {
        mkdirSync(join(root,folder),{recursive:true});
    }
    const script = join(root,'tools/export-wechat.sh');
    copyFileSync(new URL('../tools/export-wechat.sh',import.meta.url),script);
    writeFileSync(join(root,'tools/check.sh'),'#!/bin/bash\nexit 0\n',{mode:0o755});
    // Stop before exporting. Capture the arguments at the boundary to the real editor.
    writeFileSync(executable,'#!/bin/bash\nprintf "%s\\n" "$WX_APP_ID" "$@" > invocation\nexit 42\n',{mode:0o755});
    const run = (extra={},args=[]) => spawnSync('/bin/bash',[script,...args],{cwd:root,encoding:'utf8',
        env:{PATH:process.env.PATH,TUANJIE_EDITOR:executable,...extra}});
    return {root, module, run};
}

const id = 'wx1234567890abcdef';

test('preflight reports valid paths without launching an export or exposing the AppID', t => {
    const {root,module,run} = sandbox(t);
    mkdirSync(module,{recursive:true});
    const result = run({WX_APP_ID:id},['--check']);
    assert.equal(result.status,0,result.stderr);
    assert.ok(!result.stdout.includes(id));
    assert.ok(!existsSync(join(root,'invocation')));
    assert.ok(!existsSync(join(root,'artifacts')));
});

test('rejects a manager or unrelated executable instead of claiming a ready editor', t => {
    const {root,run} = sandbox(t);
    const result = run({WX_APP_ID:id,TUANJIE_EDITOR:process.execPath},['--check']);
    assert.equal(result.status,2);
    assert.ok(!existsSync(join(root,'artifacts')));
});

test('requires Mini Game Build Support next to the selected editor before building', t => {
    const {run,root} = sandbox(t);
    const result = run({WX_APP_ID:id});
    assert.equal(result.status,2);
    assert.match(result.stderr,/Mini Game Build Support/);
    assert.ok(!existsSync(join(root,'artifacts')));
});

test('uses the local AppID as data and activates the WeChat subplatform', t => {
    const {root,module,run} = sandbox(t);
    mkdirSync(module,{recursive:true});
    writeFileSync(join(root,'.env'),'WX_APP_ID='+id+'\nUNRELATED=$(touch should-not-run)\n');
    const result = run();
    assert.equal(result.status,42,result.stderr);
    assert.ok(!existsSync(join(root,'should-not-run')));
    const args = readFileSync(join(root,'invocation'),'utf8').trim().split('\n');
    assert.equal(args[0],id);
    assert.equal(args[args.indexOf('-buildTarget')+1],'WeixinMiniGame');
    assert.equal(args[args.indexOf('-minigamesubplatform')+1],'weixin');
    assert.equal(args[args.indexOf('-executeMethod')+1],'Falcon.Editor.WechatBuild.Export');
    assert.ok(!result.stdout.includes(id));
});

test('rejects an ambiguous local AppID before any build work', t => {
    const {root,module,run} = sandbox(t);
    mkdirSync(module,{recursive:true});
    writeFileSync(join(root,'.env'),'WX_APP_ID='+id+'\nWX_APP_ID='+id+'\n');
    const result = run();
    assert.equal(result.status,2);
    assert.match(result.stderr,/WX_APP_ID/);
    assert.ok(!existsSync(join(root,'artifacts')));
});
