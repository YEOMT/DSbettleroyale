import unittest, tempfile, pathlib, json, importlib.util

spec = importlib.util.spec_from_file_location('host_ci_fixture', pathlib.Path(__file__).resolve().parents[2] / 'tools/deploy/host.py')
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


class CiFixtureBoundary(unittest.TestCase):
    def test_host_refuses_ci_fixture_before_accepting_bundle_or_receipt(self):
        for marker in ({'ciFixture': {'runId': '123'}}, {'status': 'CI_FIXTURE_NOT_DEPLOYABLE'}, {'fixtureChecks': {'status': 'PASS'}}):
            with self.subTest(marker=marker), tempfile.TemporaryDirectory() as root:
                release = 'a' * 40
                folder = pathlib.Path(root) / 'releases' / release
                folder.mkdir(parents=True)
                (folder / 'manifest.json').write_text(json.dumps(marker))
                host = object.__new__(h.Host)
                host.root = pathlib.Path(root)
                with self.assertRaisesRegex(RuntimeError, 'CI_FIXTURE_NOT_DEPLOYABLE'):
                    host.bundle(release)
                with self.assertRaisesRegex(RuntimeError, 'CI_FIXTURE_NOT_DEPLOYABLE'):
                    h.validate_isolated({}, marker, 'unused')
