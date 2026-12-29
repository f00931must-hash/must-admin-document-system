"""Connectivity-only PoC: no file reads/writes, no NAS mounts, no local listening port."""
import asyncio, base64, getpass, hashlib, json, random, re
from urllib.parse import urlparse
from websockets.asyncio.client import connect

async def run(url, token):
    attempt = 0
    while True:
        try:
            async with connect(url, subprotocols=['nas-poc-v1', token], max_size=30000, ping_interval=20, ping_timeout=20, open_timeout=20) as ws:
                print('Connected to test relay; synthetic data only.', flush=True)
                attempt = 0
                async for raw in ws:
                    m = json.loads(raw)
                    if m.get('type') != 'probe':
                        continue
                    if not re.fullmatch(r'\w{1,64}', m.get('id', ''), re.ASCII):
                        raise ValueError('Invalid ID')
                    data = base64.b64decode(m['data'], validate=True)
                    if len(data) > 16384:
                        raise ValueError('Test payload too large')
                    await ws.send(json.dumps({'type':'result','id':m['id'],'data':base64.b64encode(data).decode(),'sha256':hashlib.sha256(data).hexdigest()}))
                    print('Returned synthetic probe:', len(data), 'bytes', flush=True)
        except asyncio.CancelledError:
            raise
        except Exception as e:
            attempt += 1
            delay = min(60, 2 ** min(attempt, 5)) + random.uniform(0, 1)
            print(type(e).__name__, 'connection lost; retry in', round(delay), 'seconds. No file was accessed.', flush=True)
            await asyncio.sleep(delay)

if __name__ == '__main__':
    host = input('Test Worker URL (https://...workers.dev): ').strip().rstrip('/')
    parsed = urlparse(host)
    if parsed.scheme != 'https' or not parsed.hostname or not parsed.hostname.endswith('.workers.dev') or parsed.path not in ('', '/') or parsed.query or parsed.fragment or parsed.username or parsed.port:
        raise SystemExit('Use the dedicated HTTPS workers.dev test URL only.')
    token = getpass.getpass('AGENT_TOKEN (hidden): ').strip()
    if not re.fullmatch('[a-f0-9]{64}', token):
        raise SystemExit('Expected a 64-character hexadecimal test token.')
    try:
        asyncio.run(run('wss://' + parsed.hostname + '/socket?role=agent', token))
    except KeyboardInterrupt:
        print('Test agent stopped.')
