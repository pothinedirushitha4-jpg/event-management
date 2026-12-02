import re
import tempfile
import unittest
from pathlib import Path

from werkzeug.security import check_password_hash

from app import create_app


class EventAppTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.database_path = Path(self.temp_dir.name) / "test.db"
        self.app = create_app({
            "TESTING": True,
            "SECRET_KEY": "test-secret-key",
            "DATABASE": str(self.database_path),
            "ADMIN_EMAIL": "admin@example.com",
            "ADMIN_PASSWORD": "A-Secure-Admin-Password-123",
        })
        self.client = self.app.test_client()
        page = self.client.get("/")
        match = re.search(r'<meta name="csrf-token" content="([^"]+)"', page.get_data(as_text=True))
        self.assertIsNotNone(match)
        self.csrf = match.group(1)
        self.headers = {"X-CSRF-Token": self.csrf}

    def tearDown(self):
        self.temp_dir.cleanup()

    def register_user(self, email="guest@example.com"):
        response = self.client.post(
            "/api/auth/register",
            json={
                "name": "Event Guest",
                "email": email,
                "phone": "+91 98765 43210",
                "password": "Guest-Password-123",
            },
            headers=self.headers,
        )
        self.assertEqual(response.status_code, 201)
        return response.get_json()["user"]

    def test_registration_hashes_password_and_does_not_expose_it(self):
        user = self.register_user()
        with self.app.app_context():
            from app import get_db

            stored = get_db().execute("SELECT password_hash FROM users WHERE id=?", (user["id"],)).fetchone()
            self.assertTrue(check_password_hash(stored["password_hash"], "Guest-Password-123"))
        bootstrap = self.client.get("/api/bootstrap").get_json()
        self.assertEqual(bootstrap["user"]["email"], "guest@example.com")
        self.assertNotIn("password", bootstrap["user"])
        self.assertNotIn("password_hash", bootstrap["user"])

    def test_static_assets_are_served_from_vercel_public_directory(self):
        response = self.client.get("/static/css/style.css")
        self.assertEqual(response.status_code, 200)
        self.assertIn("--bg:#070710", response.get_data(as_text=True))
        response.close()

    def test_duplicate_email_and_weak_password_are_rejected(self):
        self.register_user()
        duplicate = self.client.post(
            "/api/auth/register",
            json={
                "name": "Another Guest",
                "email": "GUEST@example.com",
                "phone": "123456789",
                "password": "Guest-Password-123",
            },
            headers=self.headers,
        )
        weak = self.client.post(
            "/api/auth/register",
            json={
                "name": "Another Guest",
                "email": "weak@example.com",
                "phone": "123456789",
                "password": "short",
            },
            headers=self.headers,
        )
        self.assertEqual(duplicate.status_code, 409)
        self.assertEqual(weak.status_code, 400)

    def test_checkout_is_persistent_and_cancellation_restores_inventory(self):
        self.register_user()
        event = self.client.get("/api/bootstrap").get_json()["events"][0]
        ticket = event["ticketTypes"][0]
        original_available = event["available"]
        response = self.client.post(
            "/api/checkout",
            json={
            "checkoutId": "CHECKOUT-ONE-0001",
                "eventId": event["id"],
                "ticketType": ticket["name"],
                "quantity": 2,
                "couponCode": "NEON10",
                "paymentMethod": "UPI",
                "details": {"upiId": "guest@upi", "demoScenario": "SUCCESS"},
            },
            headers=self.headers,
        )
        self.assertEqual(response.status_code, 200)
        result = response.get_json()
        self.assertEqual(result["status"], "SUCCESS")
        self.assertEqual(result["booking"]["quantity"], 2)
        self.assertEqual(result["payment"]["paymentStatus"], "SUCCESS")
        ticket_id = self.client.get("/api/bootstrap").get_json()["tickets"][0]["id"]
        self.assertLess(result["payment"]["amount"], 2 * ticket["price"] * 100 * 1.18)
        retried = self.client.post(
            "/api/checkout",
            json={
                "checkoutId": "CHECKOUT-ONE-0001",
                "eventId": event["id"],
                "ticketType": ticket["name"],
                "quantity": 2,
                "couponCode": "NEON10",
                "paymentMethod": "UPI",
                "details": {"upiId": "guest@upi", "demoScenario": "SUCCESS"},
            },
            headers=self.headers,
        ).get_json()
        self.assertEqual(retried["transactionId"], result["transactionId"])
        updated = self.client.get("/api/bootstrap").get_json()["events"][0]
        self.assertEqual(updated["available"], original_available - 2)

        cancelled = self.client.post(
            f"/api/bookings/{result['booking']['id']}/cancel", headers=self.headers
        )
        self.assertEqual(cancelled.status_code, 200)
        invalid_ticket = self.client.get(f"/tickets/{ticket_id}")
        invalid_page = invalid_ticket.get_data(as_text=True)
        self.assertIn("INVALID TICKET", invalid_page)
        self.assertNotIn("DEMO PAYMENT SUCCESSFUL", invalid_page)
        restored = self.client.get("/api/bootstrap").get_json()["events"][0]
        self.assertEqual(restored["available"], original_available)

    def test_ticket_qr_verifies_and_checks_in_once_for_admin(self):
        self.register_user()
        event = self.client.get("/api/bootstrap").get_json()["events"][0]
        response = self.client.post(
            "/api/checkout",
            json={
                "checkoutId": "CHECKIN-TEST-0001",
                "eventId": event["id"],
                "ticketType": event["ticketTypes"][0]["name"],
                "quantity": 1,
                "paymentMethod": "UPI",
                "details": {"upiId": "guest@upi", "demoScenario": "SUCCESS"},
            },
            headers=self.headers,
        )
        self.assertEqual(response.status_code, 200)
        booking_id = response.get_json()["booking"]["id"]
        ticket = self.client.get("/api/bootstrap").get_json()["tickets"][0]
        ticket_path = f"/tickets/{ticket['id']}"
        self.assertRegex(ticket["id"], r"^TKT-[A-F0-9]{32}$")
        verified_page = self.client.get(ticket_path).get_data(as_text=True)
        self.assertIn("TICKET VERIFIED", verified_page)
        self.assertIn("DEMO PAYMENT SUCCESSFUL", verified_page)
        self.assertIn("Play celebration sound", verified_page)
        denied = self.client.post(ticket_path, data={"csrf_token": self.csrf})
        self.assertEqual(denied.status_code, 403)

        admin_client = self.app.test_client()
        admin_home = admin_client.get("/")
        admin_csrf = re.search(
            r'<meta name="csrf-token" content="([^"]+)"',
            admin_home.get_data(as_text=True),
        ).group(1)
        admin_login = admin_client.post(
            "/api/auth/login",
            json={"email": "admin@example.com", "password": "A-Secure-Admin-Password-123"},
            headers={"X-CSRF-Token": admin_csrf},
        )
        self.assertEqual(admin_login.status_code, 200)
        admin_page = admin_client.get(ticket_path)
        self.assertIn("CHECK IN TICKET", admin_page.get_data(as_text=True))
        form_csrf = re.search(
            r'name="csrf_token" value="([^"]+)"',
            admin_page.get_data(as_text=True),
        ).group(1)
        checked_in = admin_client.post(ticket_path, data={"csrf_token": form_csrf})
        self.assertIn("Ticket checked in successfully.", checked_in.get_data(as_text=True))
        repeated = admin_client.post(ticket_path, data={"csrf_token": form_csrf})
        self.assertIn("This ticket has already been checked in.", repeated.get_data(as_text=True))

        with self.app.app_context():
            from app import get_db

            row = get_db().execute(
                "SELECT checked_in, checked_in_at FROM tickets WHERE id=?", (ticket["id"],)
            ).fetchone()
            self.assertEqual(row["checked_in"], 1)
            self.assertTrue(row["checked_in_at"])
            checked_in_page = admin_client.get(ticket_path).get_data(as_text=True)
            self.assertIn("ALREADY CHECKED IN", checked_in_page)
            self.assertNotIn("DEMO PAYMENT SUCCESSFUL", checked_in_page)
        cancelled = self.client.post(
            f"/api/bookings/{booking_id}/cancel", headers=self.headers
        )
        self.assertEqual(cancelled.status_code, 409)

    def test_failed_demo_payment_does_not_consume_inventory(self):
        self.register_user()
        event = self.client.get("/api/bootstrap").get_json()["events"][0]
        response = self.client.post(
            "/api/checkout",
            json={
            "checkoutId": "CHECKOUT-FAIL-0001",
                "eventId": event["id"],
                "ticketType": "General",
                "quantity": 1,
                "paymentMethod": "UPI",
                "details": {"upiId": "guest@upi", "demoScenario": "FAIL"},
            },
            headers=self.headers,
        )
        self.assertEqual(response.get_json()["status"], "FAILED")
        state = self.client.get("/api/bootstrap").get_json()
        self.assertEqual(state["events"][0]["available"], event["available"])
        self.assertEqual(state["bookings"], [])
        self.assertEqual(len(state["payments"]), 1)

    def test_administrator_routes_require_admin_and_csrf(self):
        self.register_user()
        response = self.client.post(
            "/api/events",
            json={"title": "Blocked event"},
            headers=self.headers,
        )
        self.assertEqual(response.status_code, 403)
        no_csrf = self.client.post("/api/auth/logout", json={})
        self.assertEqual(no_csrf.status_code, 400)

        logout = self.client.post(
            "/api/auth/logout", json={}, headers=self.headers
        )
        self.headers["X-CSRF-Token"] = logout.get_json()["csrfToken"]
        login = self.client.post(
            "/api/auth/login",
            json={"email": "admin@example.com", "password": "A-Secure-Admin-Password-123"},
            headers=self.headers,
        )
        self.headers["X-CSRF-Token"] = login.get_json()["csrfToken"]
        admin_event = {
            "title": "Test experience",
            "description": "A test event",
            "category": "music",
            "date": "2027-04-02",
            "startTime": "18:00",
            "endTime": "20:00",
            "venue": "Test venue",
            "city": "Mumbai",
            "price": 100,
            "totalTickets": 10,
            "organizer": "Test organizer",
            "image": "https://example.com/event.jpg",
            "status": "published",
            "featured": False,
        }
        created = self.client.post("/api/events", json=admin_event, headers=self.headers)
        self.assertEqual(created.status_code, 201)


if __name__ == "__main__":
    unittest.main()
