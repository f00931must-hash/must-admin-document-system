"""Unattended launcher for the isolated v2 synthetic NAS test agent."""
import asyncio
import os
import re
import signal
from urllib.parse import urlparse


def settings(env):
    host = env.get('NAS_TEST_URL', '').strip().rstrip('/')
    try:
        parsed = urlparse(host)
        valid = (parsed.scheme == 'https' and parsed.hostname
                 and parsed.hostname.endswith('.workers.dev')
                 and parsed.path in ('', '/') and not parsed.query
                 and not parsed.fragment and not parsed.username
                 and not parsed.password and parsed.port is None)
    except ValueError:
        valid = False
    if not valid:
        raise ValueError('NAS_TEST_URL must be the dedicated HTTPS workers.dev URL.')
    token = env.get('AGENT_TOKEN', '').strip()
    if not re.fullmatch('[a-f0-9]{64}', token):
        raise ValueError('AGENT_TOKEN must contain 64 lowercase hexadecimal characters.')
    mode = env.get('NAS_TEST_MODE', 'PROBE').strip()
    if mode not in ('PROBE', 'FILE-TEST'):
        raise ValueError('NAS_TEST_MODE must be PROBE or FILE-TEST.')
    return ('wss://' + parsed.hostname + '/socket?role=agent', token,
            '/data/nas-poc-files' if mode == 'FILE-TEST' else None)


async def serve(config, runner=None):
    if runner is None:
        from nas_agent_v2 import run
        runner = run
    loop = asyncio.get_running_loop()
    task = asyncio.create_task(runner(*config))
    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, task.cancel)
    try:
        await task
    except asyncio.CancelledError:
        pass
    finally:
        for sig in (signal.SIGTERM, signal.SIGINT):
            loop.remove_signal_handler(sig)


def main():
    try:
        config = settings(os.environ)
    except ValueError as exc:
        print(str(exc), flush=True)
        return 2
    print('Starting unattended synthetic NAS test agent.', flush=True)
    try:
        asyncio.run(serve(config))
    except KeyboardInterrupt:
        pass
    except Exception:
        print('Agent stopped: check dependencies, test folder permissions and session limit.', flush=True)
        return 1
    print('Test service stopped.', flush=True)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
