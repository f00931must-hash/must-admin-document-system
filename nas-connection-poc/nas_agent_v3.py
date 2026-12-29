"""Bounded chunked synthetic file test; no production attachments."""
import asyncio
import base64
import hashlib
import json
import os
import random
import re
import stat
import time
import uuid
from websockets.asyncio.client import connect
from nas_agent_v2 import TestFiles, process as small_process

SIZES = (262144, 1048576)
CHUNK = 16384
PREFIX = b'NAS-POC-SYNTHETIC-v3\n'


class LargeFiles:
    def __init__(self, root):
        self.small = TestFiles(root)
        self.active = None
        self.finished = {}
        self.attempts = 0

    def abort(self):
        if self.active:
            os.close(self.active['fd'])
            # Keep bounded incomplete files for manual review; never expose for reads.
            self.active = None

    def close(self):
        self.abort()
        self.small.close()

    def process(self, m):
        op = m['type']
        if self.active and time.monotonic() - self.active['time'] > 120:
            self.abort()
        if op == 'large_begin':
            if self.active or len(self.small.issued) + self.attempts >= 20:
                raise ValueError('Session quota or upload in progress')
            size = m.get('size')
            digest = m.get('sha256')
            if type(size) is not int or size not in SIZES or not isinstance(digest, str) or not re.fullmatch('[a-f0-9]{64}', digest):
                raise ValueError('Invalid upload')
            ident = uuid.uuid4().hex
            fd = os.open(ident + '.part', os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=self.small.fd)
            self.attempts += 1
            self.active = dict(fileid=ident, fd=fd, size=size, sha256=digest,
                               received=0, hash=hashlib.sha256(), time=time.monotonic())
            return dict(fileid=ident, size=size, sha256=digest)
        ident = m.get('fileid')
        if not isinstance(ident, str) or not re.fullmatch('[a-f0-9]{32}', ident):
            raise ValueError('Invalid ID')
        if op == 'large_read':
            if ident not in self.finished:
                raise ValueError('Only completed current-session files allowed')
            size, _ = self.finished[ident]
            off = m.get('offset')
            if type(off) is not int or off < 0 or off >= size or off % CHUNK:
                raise ValueError('Invalid offset')
            fd = os.open(ident + '.bin', os.O_RDONLY | os.O_NOFOLLOW, dir_fd=self.small.fd)
            with os.fdopen(fd, 'rb') as f:
                s = os.fstat(f.fileno())
                if not stat.S_ISREG(s.st_mode) or s.st_nlink != 1 or s.st_size != size:
                    raise ValueError('Invalid file')
                f.seek(off)
                data = f.read(CHUNK)
            return dict(fileid=ident, size=size, offset=off,
                        data=base64.b64encode(data).decode(), sha256=hashlib.sha256(data).hexdigest())
        a = self.active
        if not a or ident != a['fileid']:
            raise ValueError('Unknown upload')
        if op == 'large_chunk':
            off = m.get('offset')
            if type(off) is not int or off != a['received']:
                raise ValueError('Out-of-order chunk')
            raw = m.get('data')
            if not isinstance(raw, str) or len(raw) != 21848:
                raise ValueError('Invalid chunk')
            data = base64.b64decode(raw, validate=True)
            if len(data) != CHUNK or off + len(data) > a['size'] or (off == 0 and not data.startswith(PREFIX)):
                raise ValueError('Only synthetic chunks allowed')
            view = memoryview(data)
            while view:
                count = os.write(a['fd'], view)
                if count <= 0: raise OSError('Short write')
                view = view[count:]
            a['hash'].update(data)
            a['received'] += len(data)
            a['time'] = time.monotonic()
            return dict(fileid=ident, size=a['size'], received=a['received'], sha256=hashlib.sha256(data).hexdigest())
        if op == 'large_finish':
            if a['received'] != a['size'] or a['hash'].hexdigest() != a['sha256']:
                self.abort()
                raise ValueError('Size or content mismatch')
            os.fsync(a['fd'])
            os.close(a['fd'])
            self.active = None
            # Hard link fails if the destination exists; no overwrite is possible.
            os.link(ident + '.part', ident + '.bin', src_dir_fd=self.small.fd, dst_dir_fd=self.small.fd, follow_symlinks=False)
            os.unlink(ident + '.part', dir_fd=self.small.fd)
            os.fsync(self.small.fd)
            self.finished[ident] = (a['size'], a['sha256'])
            return dict(fileid=ident, size=a['size'], sha256=a['sha256'])
        raise ValueError('Unknown operation')


def process(m, files):
    if not isinstance(m, dict): raise ValueError('Invalid message')
    kind = m.get('type')
    if kind not in ('large_begin', 'large_chunk', 'large_finish', 'large_read'):
        if kind == 'file_put' and files and len(files.small.issued) + files.attempts >= 20:
            return dict(type='error', id=m.get('id'), message='Session quota reached')
        return small_process(m, files.small if files else None)
    ident = m.get('id')
    if not isinstance(ident, str) or not re.fullmatch(r'\w{1,64}', ident, re.ASCII):
        raise ValueError('Invalid request ID')
    try:
        if files is None: raise ValueError('File mode disabled')
        return dict(type='large_result', id=ident, op=kind, **files.process(m))
    except (ValueError, KeyError, TypeError, OSError):
        return dict(type='error', id=ident, message='Synthetic file operation refused; check session, order, quota and permissions.')


async def run(url, token, file_root=None):
    files = LargeFiles(file_root) if file_root is not None else None
    attempt = 0
    try:
        while True:
            try:
                async with connect(url, subprotocols=['nas-poc-v1', token], max_size=30000,
                                   ping_interval=20, ping_timeout=20, open_timeout=20) as ws:
                    print('Connected to test relay v3; synthetic data only. File mode:', files is not None, flush=True)
                    attempt = 0
                    async for raw in ws:
                        reply = process(json.loads(raw), files)
                        if reply: await ws.send(json.dumps(reply))
                raise ConnectionError('Relay closed')
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                attempt += 1
                delay = min(60, 2 ** min(attempt, 5)) + random.uniform(0, 1)
                print(type(exc).__name__, 'connection lost; retry in', round(delay), 'seconds.', flush=True)
                await asyncio.sleep(delay)
    finally:
        if files: files.close()
