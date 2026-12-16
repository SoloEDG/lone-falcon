// Copy all strings before the native call returns. The wasm pointers are borrowed.
mergeInto(LibraryManager.library, {
    FalconStorage: function (id, actionPtr, keyPtr, valuePtr) {
        var action = UTF8ToString(actionPtr);
        var key = UTF8ToString(keyPtr);
        var value = UTF8ToString(valuePtr);
        var settled = false;
        // Numeric values correspond to StorageStatus in WechatStore.cs.
        function reply(status, text) {
            if (settled) return;
            settled = true;
            GameGlobal.Module.SendMessage('FalconBoot', 'OnStorageReply',
                JSON.stringify({ id: id, status: status, value: text || '' }));
        }
        function success() { reply(1); }
        function failed() { reply(4); }
        function read(result) {
            if (!result || !Array.isArray(result.keys)) return failed();
            if (result.keys.indexOf(key) < 0) return reply(2);
            try {
                wx.getStorage({
                    key: key,
                    success: function (res) {
                        if (!res || typeof res.data !== 'string' || !res.data) return reply(3);
                        reply(1, res.data);
                    },
                    fail: failed
                });
            } catch (err) { failed(); }
        }

        try {
            switch (action) {
                case 'read': wx.getStorageInfo({success: read, fail: failed}); break;
                case 'write': wx.setStorage({key: key, data: value, success: success, fail: failed}); break;
                case 'remove': wx.removeStorage({key: key, success: success, fail: failed}); break;
                default: failed();
            }
        } catch (err) { failed(); }
    }
});
