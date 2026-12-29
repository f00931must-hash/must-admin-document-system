import asyncio
import os
import signal
import base64
import hashlib
import json
import tempfile
import unittest
from nas_agent_service import settings, serve


class ServiceTests(unittest.TestCase):
    def test_configuration(self):
        env = {'NAS_TEST_URL': 'https://isolated-test.workers.dev', 'AGENT_TOKEN': 'a' * 64}
        self.assertEqual(settings(env), ('wss://isolated-test.workers.dev/socket?role=agent', 'a'*64, None))
        self.assertEqual(settings(dict(env, NAS_TEST_MODE='FILE-TEST'))[2], '/data/nas-poc-files')
        for changes in ({'NAS_TEST_URL': 'http://isolated-test.workers.dev'},
                        {'NAS_TEST_URL': 'https://isolated-test.workers.dev/other'},
                        {'NAS_TEST_URL': 'https://isolated-test.workers.dev:bad'},
                        {'NAS_TEST_URL': 'https://other.example'},
                        {'NAS_TEST_URL': 'https://user:secret@isolated-test.workers.dev'},
                        {'AGENT_TOKEN': 'private-invalid-value'}, {'NAS_TEST_MODE': 'yes'}):
            with self.assertRaises(ValueError) as err:
                settings(dict(env, **changes))
            self.assertNotIn('private-invalid-value', str(err.exception))

    def test_sigterm_cleans_up_runner(self):
        cleaned = []
        async def runner(*config):
            try:
                asyncio.get_running_loop().call_soon(os.kill, os.getpid(), signal.SIGTERM)
                await asyncio.Future()
            finally:
                cleaned.append(True)
        asyncio.run(serve(('unused', 'unused', None), runner))
        self.assertEqual(cleaned, [True])


class ReconnectTests(unittest.IsolatedAsyncioTestCase):
    async def test_unavailable_then_abrupt_disconnect_recovers_file_session(self):
        from websockets.asyncio.server import serve as websocket_server
        from websockets.http11 import Response
        from websockets.datastructures import Headers
        from nas_agent_v2 import run

        handshakes = 0
        connections = 0
        saved_id = None
        delays = []
        loop = asyncio.get_running_loop()
        done = loop.create_future()
        data = b'NAS-POC-SYNTHETIC-v2\n' + b'x' * (4096 - 21)
        encoded = base64.b64encode(data).decode()
        digest = hashlib.sha256(data).hexdigest()

        async def gate(connection, request):
            nonlocal handshakes
            handshakes += 1
            delays.append(loop.time())
            if handshakes <= 2:
                return Response(503, 'Service Unavailable', Headers(), b'')

        async def handler(ws):
            nonlocal connections, saved_id
            connections += 1
            try:
                if connections == 1:
                    await ws.send(json.dumps({'type': 'file_put', 'id': 'before_drop', 'data': encoded}))
                    reply = json.loads(await ws.recv())
                    self.assertEqual(reply['sha256'], digest)
                    saved_id = reply['fileid']
                    ws.transport.abort()
                else:
                    await ws.send(json.dumps({'type': 'file_get', 'id': 'after_drop', 'fileid': saved_id}))
                    reply = json.loads(await ws.recv())
                    self.assertEqual(reply['data'], encoded)
                    self.assertEqual(reply['sha256'], digest)
                    await ws.send(json.dumps({'type': 'probe', 'id': 'recovered_probe', 'data': encoded}))
                    self.assertEqual(json.loads(await ws.recv())['sha256'], digest)
                    if not done.done():
                        done.set_result(True)
                    await ws.wait_closed()
            except Exception as exc:
                if not done.done():
                    done.set_exception(exc)

        with tempfile.TemporaryDirectory() as root:
            async with websocket_server(handler, '127.0.0.1', 0,
                                        subprotocols=['nas-poc-v1'], process_request=gate) as server:
                port = server.sockets[0].getsockname()[1]
                agent = asyncio.create_task(run(f'ws://127.0.0.1:{port}/socket?role=agent', 'a'*64, root))
                try:
                    await asyncio.wait_for(done, 25)
                    self.assertEqual(connections, 2)
                    self.assertEqual(handshakes, 4)
                    self.assertGreaterEqual(delays[1] - delays[0], 1.9)
                    self.assertGreaterEqual(delays[2] - delays[1], 3.9)
                    self.assertGreaterEqual(delays[3] - delays[2], 1.9)
                    self.assertEqual(len(os.listdir(root)), 1)
                finally:
                    agent.cancel()
                    with self.assertRaises(asyncio.CancelledError):
                        await agent


if __name__ == '__main__':
    unittest.main()
