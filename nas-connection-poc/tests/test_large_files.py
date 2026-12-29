import base64
import hashlib
import os
import tempfile
import unittest
from nas_agent_v3 import CHUNK, PREFIX, LargeFiles, process


class LargeFileTests(unittest.TestCase):
    def test_sizes_order_integrity_and_scope(self):
        with tempfile.TemporaryDirectory() as root:
            f = LargeFiles(root)
            try:
                for size in (262144, 1048576):
                    data = PREFIX + os.urandom(size-len(PREFIX))
                    digest = hashlib.sha256(data).hexdigest()
                    begun = f.process(dict(type='large_begin', size=size, sha256=digest))
                    ident = begun['fileid']
                    def request(op, **values):
                        return f.process(dict(type=op, fileid=ident, **values))
                    with self.assertRaises(ValueError):
                        request('large_read', offset=0)
                    with self.assertRaises(ValueError):
                        request('large_chunk', offset=CHUNK, data=base64.b64encode(data[:CHUNK]).decode())
                    for off in range(0, size, CHUNK):
                        request('large_chunk', offset=off, data=base64.b64encode(data[off:off+CHUNK]).decode())
                    self.assertEqual(request('large_finish')['sha256'], digest)
                    returned = b''.join(base64.b64decode(request('large_read', offset=off)['data']) for off in range(0,size,CHUNK))
                    self.assertEqual(data, returned)
                    with self.assertRaises(ValueError):
                        request('large_chunk', offset=0, data=base64.b64encode(data[:CHUNK]).decode())
                    for bad in (-CHUNK, 1, size, True):
                        with self.assertRaises(ValueError):
                            request('large_read', offset=bad)
                    os.unlink(ident+'.bin',dir_fd=f.small.fd)
                    os.symlink('/etc/passwd',ident+'.bin',dir_fd=f.small.fd)
                    with self.assertRaises(OSError):
                        request('large_read',offset=0)
                for ident in ('../passwd','/etc/passwd','a'*32):
                    with self.assertRaises(ValueError):
                        f.process(dict(type='large_read',fileid=ident,offset=0))
                # A fresh process/session cannot fetch files from a prior session.
                other = LargeFiles(root)
                try:
                    with self.assertRaises(ValueError):
                        other.process(dict(type='large_read',fileid=begun['fileid'],offset=0))
                finally: other.close()
            finally: f.close()

    def test_incomplete_hash_prefix_timeout_and_quota(self):
        with tempfile.TemporaryDirectory() as root:
            f=LargeFiles(root)
            try:
                bad=process(dict(type='large_begin',id='bad',size=262145,sha256='a'*64),f)
                self.assertEqual(bad['type'],'error')
                for _ in range(20):
                    ident=f.process(dict(type='large_begin',size=262144,sha256='0'*64))['fileid']
                    with self.assertRaises(ValueError):
                        f.process(dict(type='large_chunk',fileid=ident,offset=0,data=base64.b64encode(b'x'*CHUNK).decode()))
                    with self.assertRaises(ValueError):
                        f.process(dict(type='large_finish',fileid=ident))
                    self.assertIsNone(f.active)
                self.assertEqual(len(os.listdir(f.small.fd)),20)
                self.assertTrue(all(n.endswith('.part') for n in os.listdir(f.small.fd)))
                with self.assertRaises(ValueError):
                    f.process(dict(type='large_begin',size=262144,sha256='a'*64))
                small=base64.b64encode(b'NAS-POC-SYNTHETIC-v2\n'+b'x'*(4096-21)).decode()
                self.assertEqual(process(dict(type='file_put',id='quota',data=small),f)['type'],'error')
            finally: f.close()
        with tempfile.TemporaryDirectory() as root:
            f=LargeFiles(root)
            try:
                data=PREFIX+b'x'*(262144-len(PREFIX))
                ident=f.process(dict(type='large_begin',size=262144,sha256='0'*64))['fileid']
                for off in range(0,len(data),CHUNK):
                    f.process(dict(type='large_chunk',fileid=ident,offset=off,data=base64.b64encode(data[off:off+CHUNK]).decode()))
                with self.assertRaises(ValueError): f.process(dict(type='large_finish',fileid=ident))
                self.assertNotIn(ident,f.finished)
                ident=f.process(dict(type='large_begin',size=262144,sha256='a'*64))['fileid']
                f.active['time']-=121
                with self.assertRaises(ValueError):
                    f.process(dict(type='large_chunk',fileid=ident,offset=0,data=base64.b64encode(data[:CHUNK]).decode()))
                self.assertIsNone(f.active)
            finally: f.close()


if __name__=='__main__': unittest.main()
