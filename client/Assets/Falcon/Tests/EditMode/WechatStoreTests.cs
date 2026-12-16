using System;
using System.Threading.Tasks;
using Falcon.Platform;
using NUnit.Framework;

namespace Falcon.Tests
{
    public class WechatStoreTests
    {
        [Test]
        public void AStaleReplyCannotReleaseTheNextOperation()
        {
            var sent = 0;
            var store = new WechatStore((id, op, key, data) => sent = id);
            var first = store.ReadAsync("a");
            var old = sent;
            Assert.That(first.IsCompleted, Is.False);
            Assert.Throws<InvalidOperationException>(() => store.WriteAsync("b", "v"));
            store.Receive(new StorageReply { id = old, status = StorageStatus.Missing });
            Assert.That(first.Result.status, Is.EqualTo(StorageStatus.Missing));
            var next = store.WriteAsync("a", "v");
            store.Receive(new StorageReply { id = old, status = StorageStatus.Success });
            Assert.That(next.IsCompleted, Is.False);
            store.Receive(new StorageReply { id = sent, status = StorageStatus.Error });
            Assert.That(next.Result.status, Is.EqualTo(StorageStatus.Error));
        }

        [Test]
        public void NativeExceptionDoesNotLeaveStoreLocked()
        {
            var store = new WechatStore((id, op, key, data) => throw new Exception());
            Assert.That(store.ReadAsync("a").Result.status, Is.EqualTo(StorageStatus.Error));
            Assert.That(store.ReadAsync("b").Result.status, Is.EqualTo(StorageStatus.Error));
        }

        [TestCase(false, true)]
        [TestCase(true, false)]
        public async Task ProbeRequiresReadbackAndCleanup(bool corrupt, bool expected)
        {
            string saved = "unfinished probe";
            WechatStore store = null;
            store = new WechatStore((id, op, key, data) =>
            {
                if (key != "falcon.probe") throw new InvalidOperationException();
                var reply = new StorageReply { id = id, status = StorageStatus.Success };
                switch (op)
                {
                    case "write": saved = data; break;
                    case "read":
                        if (saved == null) reply.status = StorageStatus.Missing;
                        else reply.value = corrupt ? "corrupt" : saved;
                        break;
                    case "remove": saved = null; break;
                }
                store.Receive(reply);
            });
            Assert.That(await store.ProbeAsync(), Is.EqualTo(expected));
            Assert.That(saved, Is.Null);
        }

        [Test]
        public void OversizedWriteRejectedBeforeIssuingOperation()
        {
            var store = new WechatStore((id, op, key, data) => {});
            Assert.Throws<ArgumentOutOfRangeException>(() => store.WriteAsync("a", new string('隼', 22000)));
        }
    }
}
