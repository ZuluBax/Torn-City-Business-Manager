"""Cross-site protections for the Pi server. Run: python3 -m unittest discover -s tests -p "test_*.py"

The server has no login (one user, home network), so it must not obey requests a
malicious web page makes the browser send: cross-site POSTs (CSRF) and DNS rebinding
(an attacker's domain re-pointed at the Pi to read /api/state).
"""

import http.client
import importlib.util
import json
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("dms_server", ROOT / "server" / "server.py")
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)


class CrossSiteProtection(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        store = server.Store(Path(cls.tmp.name) / "test.db")
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.make_handler(store, ROOT))
        cls.port = cls.httpd.server_address[1]
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.tmp.cleanup()

    def request(self, method, path, body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        conn.request(method, path, body=body, headers=headers or {})
        res = conn.getresponse()
        res.read()
        conn.close()
        return res.status

    def post_replace(self, headers):
        body = json.dumps({"data": {}})
        return self.request("POST", "/api/replace", body, headers)

    # Normal use keeps working.
    def test_same_site_json_post_is_accepted(self):
        host = "my-pi.local:8010"
        status = self.post_replace({"Host": host, "Origin": f"http://{host}", "Content-Type": "application/json"})
        self.assertEqual(status, 200)

    def test_reads_by_ip_localhost_and_local_names_are_accepted(self):
        for host in ("192.168.1.20:8010", "127.0.0.1:8010", "localhost:8010", "my-pi.local:8010", "[::1]:8010"):
            with self.subTest(host=host):
                self.assertEqual(self.request("GET", "/api/health", headers={"Host": host}), 200)

    # CSRF: a page on another site posting through the browser.
    def test_post_from_another_origin_is_refused(self):
        status = self.post_replace({"Host": "my-pi.local:8010", "Origin": "https://evil.example",
                                    "Content-Type": "application/json"})
        self.assertEqual(status, 403)

    def test_post_that_is_not_json_is_refused(self):
        # A plain HTML form or text/plain fetch needs no CORS preflight, so it must be rejected.
        status = self.post_replace({"Host": "my-pi.local:8010", "Content-Type": "text/plain"})
        self.assertEqual(status, 415)

    # DNS rebinding: the browser sends the attacker's domain as Host.
    def test_unknown_domain_in_host_is_refused(self):
        for method, path in (("GET", "/api/state"), ("GET", "/api/torn/company")):
            with self.subTest(path=path):
                self.assertEqual(self.request(method, path, headers={"Host": "rebind.evil.example:8010"}), 403)
        status = self.post_replace({"Host": "rebind.evil.example:8010", "Content-Type": "application/json"})
        self.assertEqual(status, 403)


if __name__ == "__main__":
    unittest.main()
