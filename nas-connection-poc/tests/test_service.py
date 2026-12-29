import asyncio
import os
import signal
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


if __name__ == '__main__':
    unittest.main()
