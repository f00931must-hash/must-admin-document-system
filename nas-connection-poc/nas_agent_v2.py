"""Isolated synthetic file PoC. Never expose production attachments."""
import asyncio, base64, getpass, hashlib, json, os, random, re, stat, uuid
from urllib.parse import urlparse
from websockets.asyncio.client import connect

class TestFiles:
    def __init__(self, root):
        os.makedirs(root, mode=0o700, exist_ok=True)
        self.rootfd = os.open(root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        if len(os.listdir(self.rootfd)) >= 20:
            os.close(self.rootfd)
            raise ValueError('Test folder limit: retain at most 20 sessions; review test files manually')
        self.issued = set()
        self.session = 'session-' + uuid.uuid4().hex
        os.mkdir(self.session, mode=0o700, dir_fd=self.rootfd)
        self.fd = os.open(self.session, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=self.rootfd)
    def close(self):
        os.close(self.fd); os.close(self.rootfd)
    def put(self, data):
        if len(self.issued) >= 20: raise ValueError('Session limit: 20 test files')
        if not data.startswith(b'NAS-POC-SYNTHETIC-v2\n') or len(data) != 4096:
            raise ValueError('Only generated 4096-byte synthetic test files allowed')
        fileid = uuid.uuid4().hex
        fd = os.open(fileid + '.bin', os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=self.fd)
        with os.fdopen(fd, 'wb') as f:
            f.write(data); f.flush(); os.fsync(f.fileno())
        self.issued.add(fileid)
        return fileid
    def get(self, fileid):
        if not isinstance(fileid, str) or not re.fullmatch('[a-f0-9]{32}', fileid) or fileid not in self.issued:
            raise ValueError('Unknown test file; only current session files allowed')
        fd = os.open(fileid + '.bin', os.O_RDONLY | os.O_NOFOLLOW, dir_fd=self.fd)
        with os.fdopen(fd, 'rb') as f:
            s = os.fstat(f.fileno())
            if not stat.S_ISREG(s.st_mode) or s.st_nlink != 1 or s.st_size != 4096:
                raise ValueError('Invalid test file')
            return f.read(4097)

def process(m, files):
    kind = m.get('type')
    if kind not in ('probe', 'file_put', 'file_get'): return None
    if not isinstance(m.get('id'), str) or not re.fullmatch(r'\w{1,64}', m['id'], re.ASCII):
        raise ValueError('Invalid request ID')
    try:
        if kind == 'file_get':
            if files is None: raise ValueError('File test mode disabled')
            data = files.get(m.get('fileid'))
            fileid = m['fileid']
        else:
            data = base64.b64decode(m['data'], validate=True)
            if len(data) > 16384: raise ValueError('Test limited to 16 KiB')
            fileid = None
            if kind == 'file_put':
                if files is None: raise ValueError('File test mode disabled')
                fileid = files.put(data)
        result = {'type':'result', 'id':m['id'], 'op':kind,
                  'data':'' if kind == 'file_put' else base64.b64encode(data).decode(),
                  'sha256':hashlib.sha256(data).hexdigest()}
        if fileid: result['fileid'] = fileid
        return result
    except (ValueError, KeyError, TypeError, OSError):
        return {'type':'error', 'id':m['id'], 'message':'Test file operation refused or failed; check mode, session and folder permissions.'}

async def run(url, token, file_root=None):
    files = TestFiles(file_root) if file_root is not None else None
    attempt = 0
    try:
        while True:
            try:
                async with connect(url, subprotocols=['nas-poc-v1',token], max_size=30000, ping_interval=20, ping_timeout=20, open_timeout=20) as ws:
                    print('Connected to test relay v2; synthetic data only. File mode:', files is not None, flush=True)
                    attempt = 0
                    async for raw in ws:
                        reply = process(json.loads(raw), files)
                        if reply:
                            await ws.send(json.dumps(reply))
                            print('Completed test operation:', reply.get('op', 'refused'), flush=True)
            except asyncio.CancelledError: raise
            except Exception as e:
                attempt += 1
                delay = min(60,2 ** min(attempt,5)) + random.uniform(0,1)
                print(type(e).__name__, 'connection lost; retry in', round(delay), 'seconds.', flush=True)
                await asyncio.sleep(delay)
    finally:
        if files: files.close()

if __name__ == '__main__':
    host = input('Test Worker URL (https://...workers.dev): ').strip().rstrip('/')
    parsed = urlparse(host)
    if parsed.scheme != 'https' or not parsed.hostname or not parsed.hostname.endswith('.workers.dev') or parsed.path not in ('','/') or parsed.query or parsed.fragment or parsed.username or parsed.port:
        raise SystemExit('Use the dedicated HTTPS workers.dev test URL only.')
    token = getpass.getpass('AGENT_TOKEN (hidden): ').strip()
    if not re.fullmatch('[a-f0-9]{64}',token): raise SystemExit('Expected a 64-character hexadecimal test token.')
    mode = input('Type FILE-TEST to allow generated files ONLY in /data/nas-poc-files (otherwise probe only): ').strip()
    try:
        asyncio.run(run('wss://' + parsed.hostname + '/socket?role=agent',token,'/data/nas-poc-files' if mode == 'FILE-TEST' else None))
    except KeyboardInterrupt: print('Test agent stopped.')
