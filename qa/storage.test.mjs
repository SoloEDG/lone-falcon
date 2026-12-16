import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../client/Assets/Falcon/Plugins/FalconStorage.jslib', import.meta.url), 'utf8');

function platform(wx) {
    const library = {};
    const responses = [];
    vm.runInNewContext(source, {
        LibraryManager: {library}, mergeInto: Object.assign, wx,
        UTF8ToString: text => text,
        GameGlobal: {Module: {SendMessage: (object, method, payload) => {
            responses.push([object, method, JSON.parse(payload)]);
        }}}
    });
    return {
        execute: (action, value = '') => library.FalconStorage(7, action, 'probe', value),
        responses
    };
}

for (const [description, api, status] of [
    ['absent key', {getStorageInfo: o => o.success({keys:['other']})}, 2],
    ['key listing failed', {getStorageInfo: o => o.fail({})}, 4],
    ['malformed key listing', {getStorageInfo: o => o.success({})}, 4],
    ['existing key unreadable', {getStorage: o => o.fail({})}, 4],
    ['empty string', {getStorage: o => o.success({data:''})}, 3],
    ['unexpected value type', {getStorage: o => o.success({data:42})}, 3],
    ['read throws', {getStorage: () => {throw Error('offline');}}, 4]
]) {
    test(description, () => {
        const bridge = platform({getStorageInfo: o => o.success({keys:['probe']}), ...api});
        bridge.execute('read');
        assert.deepEqual(bridge.responses, [['FalconBoot', 'OnStorageReply', {id:7, status, value:''}]]);
    });
}

test('a pending write must wait for native confirmation and settle once', () => {
    let callback;
    const bridge = platform({setStorage: o => {callback = o;}});
    bridge.execute('write','孤隼');
    assert.equal(bridge.responses.length, 0);
    callback.fail({});
    callback.success({});
    assert.deepEqual(bridge.responses, [['FalconBoot','OnStorageReply',{id:7,status:4,value:''}]]);
});

test('Unicode data survives write, read, delete without disturbing adjacent keys', () => {
    const data = new Map([['falcon.test.a','old']]);
    const bridge = platform({
        getStorageInfo: o => o.success({keys:[...data.keys()]}),
        setStorage: o => {data.set(o.key,o.data);o.success({});},
        getStorage: o => o.success({data:data.get(o.key)}),
        removeStorage: o => {data.delete(o.key);o.success({});}
    });
    bridge.execute('write','孤隼 🪶');
    bridge.execute('read');
    bridge.execute('remove');
    bridge.execute('read');
    assert.deepEqual(bridge.responses.map(r => [r[2].status, r[2].value]),
        [[1,''],[1,'孤隼 🪶'],[1,''],[2,'']]);
    assert.deepEqual([...data], [['falcon.test.a','old']]);
});
