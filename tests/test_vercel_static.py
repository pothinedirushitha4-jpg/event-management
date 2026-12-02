import json
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


class VercelStaticDeploymentTests(unittest.TestCase):
    def test_vercel_serves_static_demo_and_rewrites_payment_and_ticket_qr_paths(self):
        config = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
        self.assertIsNone(config["framework"])
        self.assertEqual(config["outputDirectory"], "public")
        self.assertEqual(
            config["rewrites"],
            [
                {"source": "/pay/:token", "destination": "/index.html"},
                {"source": "/tickets/:ticketId", "destination": "/index.html"},
            ],
        )

    def test_static_entrypoint_loads_only_present_local_demo_assets(self):
        html = (ROOT / "public" / "index.html").read_text(encoding="utf-8")
        self.assertIn('data-app-mode="static-demo"', html)
        self.assertNotIn("static-demo-notice", html)
        self.assertNotIn("{{", html)
        for relative_path in (
            "static/css/style.css",
            "static/css/campus-portal.css",
            "static/css/ticket-verify.css",
            "static/js/storage.js",
            "static/js/payment.js",
            "static/js/local-demo-api.js",
            "static/js/app.js",
        ):
            self.assertTrue((ROOT / "public" / relative_path).is_file(), relative_path)
        self.assertTrue((ROOT / "api" / "payment-sessions.js").is_file())
        self.assertTrue((ROOT / "api" / "payment-sessions" / "[token].js").is_file())


if __name__ == "__main__":
    unittest.main()
