"""Torn's API terms: a key Torn rejects, disables or pauses must be removed, not sent again.

Run: python3 -m unittest discover -s tests -p "test_*.py"
"""

import importlib.util
import json
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("dms_server_deadkey", ROOT / "server" / "server.py")
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)

GOOD_KEY = "abcdEFGH12345678"


def err(code):
    return {"error": {"code": code, "error": "key problem"}}


class DeadKey(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.store = server.Store(Path(self.tmp.name) / "t.db")
        self.store._put_settings({server.SECRET_FIELD: GOOD_KEY})

    def test_codes_that_mean_the_key_is_dead(self):
        self.assertEqual(server.DEAD_KEY_CODES, frozenset({1, 2, 13, 18}))

    def test_a_dead_key_is_forgotten_and_the_reason_is_recorded(self):
        for code in (1, 2, 13, 18):
            self.store._put_settings({server.SECRET_FIELD: GOOD_KEY})
            self.assertTrue(server.reject_if_dead_key(self.store, err(code)), code)
            self.assertEqual(self.store.torn_key(), "", code)
            state = self.store.state()["settings"]
            self.assertFalse(state["tornApiKeySet"])
            self.assertEqual(state["tornKeyRejected"]["code"], code)
            self.assertIn("at", state["tornKeyRejected"])

    def test_errors_that_are_not_about_the_key_keep_it(self):
        for code in (5, 8, 10, 14, 16, 17, 24):
            self.assertFalse(server.reject_if_dead_key(self.store, err(code)), code)
            self.assertEqual(self.store.torn_key(), GOOD_KEY, code)
            self.assertNotIn("tornKeyRejected", self.store.state()["settings"])

    def test_normal_replies_and_odd_replies_are_left_alone(self):
        for data in ({"company": {}}, {}, None, "text", {"error": "string"}, {"error": {"code": "2"}}):
            self.assertFalse(server.reject_if_dead_key(self.store, data), data)
        self.assertEqual(self.store.torn_key(), GOOD_KEY)

    def test_saving_a_new_key_clears_the_notice(self):
        server.reject_if_dead_key(self.store, err(2))
        self.assertIn("tornKeyRejected", self.store.state()["settings"])
        self.store._put_settings({server.SECRET_FIELD: "ZYXWvuts87654321"})
        state = self.store.state()["settings"]
        self.assertNotIn("tornKeyRejected", state)
        self.assertTrue(state["tornApiKeySet"])

    def test_other_settings_survive_losing_the_key(self):
        self.store._put_settings({"businessName": "Example Co", server.SECRET_FIELD: GOOD_KEY})
        server.reject_if_dead_key(self.store, err(18))
        self.assertEqual(self.store.state()["settings"]["businessName"], "Example Co")

    def test_the_key_never_appears_in_the_state_sent_to_browsers(self):
        server.reject_if_dead_key(self.store, err(2))
        self.assertNotIn(GOOD_KEY, json.dumps(self.store.state()))


class BackgroundLoop(unittest.TestCase):
    """The loop must ask Torn once with a dead key, then never again."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.store = server.Store(Path(self.tmp.name) / "t.db")
        self.store._put_settings({server.SECRET_FIELD: GOOD_KEY})

    def run_loop_once(self, code):
        stop = threading.Event()
        calls = []

        def fake_fetch(key, url=None):
            calls.append(key)
            stop.set()  # let the current pass finish, then end the loop
            return json.dumps(err(code)).encode()

        with mock.patch.object(server, "fetch_torn", fake_fetch):
            server.background_loop(self.store, Path(self.tmp.name), stop)
        return calls

    def test_a_dead_key_is_sent_once_and_then_the_company_refresh_is_skipped_too(self):
        calls = self.run_loop_once(2)
        self.assertEqual(len(calls), 1)  # the events call; the company call sees no key and does not ask
        self.assertEqual(self.store.torn_key(), "")

    def test_a_key_that_still_works_is_kept_and_used_for_both_calls(self):
        calls = self.run_loop_once(5)  # rate limit: not a dead key
        self.assertEqual(len(calls), 2)
        self.assertEqual(self.store.torn_key(), GOOD_KEY)


class ManualImportRoute(unittest.TestCase):
    def test_pressing_import_with_a_dead_key_removes_it_too(self):
        import http.client
        from http.server import ThreadingHTTPServer

        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        store = server.Store(Path(tmp.name) / "t.db")
        store._put_settings({server.SECRET_FIELD: GOOD_KEY})
        httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.make_handler(store, ROOT))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        self.addCleanup(httpd.shutdown)
        path = next(iter(server.TORN_PROXY))
        with mock.patch.object(server, "fetch_torn", lambda key, url=None: json.dumps(err(13)).encode()):
            conn = http.client.HTTPConnection("127.0.0.1", httpd.server_address[1])
            conn.request("GET", path)
            res = conn.getresponse()
            body = json.loads(res.read())
        self.assertEqual(res.status, 200)
        self.assertEqual(body["error"]["code"], 13)  # the browser still sees Torn's answer
        self.assertEqual(store.torn_key(), "")


class SettingsScreenText(unittest.TestCase):
    def test_the_settings_screen_explains_why_the_key_is_gone(self):
        src = (ROOT / "js" / "views" / "settings.js").read_text()
        self.assertIn("s.tornKeyRejected", src)
        self.assertIn("Torn rejected your API key", src)
        self.assertIn("Please add a working key.", src)


if __name__ == "__main__":
    unittest.main()
