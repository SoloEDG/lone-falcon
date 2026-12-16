using System;
using System.Text;
using System.Threading.Tasks;

namespace Falcon.Platform
{
    public enum StorageStatus { Unknown, Success, Missing, Invalid, Error }
    [Serializable]
    public sealed class StorageReply
    {
        public int id;
        public StorageStatus status;
        public string value;
    }
    public interface IKeyValueStore
    {
        Task<StorageReply> ReadAsync(string key);
        Task<StorageReply> WriteAsync(string key, string value);
    }

    // All calls and replies are dispatched on the Unity main thread.
    public sealed class WechatStore : IKeyValueStore
    {
        private readonly Action<int, string, string, string> _send;
        private int _request;
        private TaskCompletionSource<StorageReply> _pending;

        public WechatStore(Action<int, string, string, string> send)
        {
            _send = send ?? throw new ArgumentNullException(nameof(send));
        }

        public Task<StorageReply> ReadAsync(string key) => Execute("read", key, "");

        public Task<StorageReply> WriteAsync(string key, string value)
        {
            if (string.IsNullOrEmpty(value) || Encoding.UTF8.GetByteCount(value) > 64 * 1024)
                throw new ArgumentOutOfRangeException(nameof(value));
            return Execute("write", key, value);
        }

        private Task<StorageReply> Execute(string action, string key, string value)
        {
            if (_pending != null) throw new InvalidOperationException("Storage operation in progress.");
            var id = ++_request;
            var operation = new TaskCompletionSource<StorageReply>();
            _pending = operation;
            try { _send(id, action, key, value); }
            catch (Exception) { Receive(new StorageReply { id = id, status = StorageStatus.Error }); }
            return operation.Task;
        }

        public void Receive(StorageReply reply)
        {
            if (_pending == null || reply == null || reply.id != _request) return;
            var current = _pending;
            _pending = null;
            current.SetResult(reply);
        }

        public async Task<bool> ProbeAsync()
        {
            const string key = "falcon.probe";
            var text = "孤隼-" + Guid.NewGuid().ToString("N");
            var write = await WriteAsync(key, text);
            var read = await ReadAsync(key);
            var cleanup = await Execute("remove", key, "");
            var after = await ReadAsync(key);
            return write.status == StorageStatus.Success &&
                read.status == StorageStatus.Success && read.value == text &&
                cleanup.status == StorageStatus.Success && after.status == StorageStatus.Missing;
        }
    }
}
