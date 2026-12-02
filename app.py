import hmac
import json
import os
import re
import secrets
import sqlite3
from datetime import date, datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from functools import wraps
from pathlib import Path
from urllib.parse import urlparse

from flask import Flask, g, jsonify, render_template, request, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash


ROOT = Path(__file__).resolve().parent
DATABASE = ROOT / "database.db"
TAX_RATE = 18
WALLET_BALANCE_PAISE = 5_000_000
UPI_PATTERN = re.compile(r"^[A-Za-z0-9.\-_]{2,}@[A-Za-z0-9._-]{2,}$")
EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
PAYMENT_METHODS = {"UPI", "NETBANKING", "WALLET"}
DEMO_BANKS = {"SBI", "HDFC Bank", "ICICI Bank", "Axis Bank", "Kotak Mahindra Bank"}

CATEGORY_SEEDS = [
    ("music", "Music & Concerts", "fa-music", "#ff3cac"),
    ("technology", "Technology", "fa-microchip", "#00f5ff"),
    ("business", "Business & Networking", "fa-briefcase", "#a855f7"),
    ("art", "Art & Culture", "fa-palette", "#39ff88"),
    ("sports", "Sports", "fa-basketball", "#3b82f6"),
    ("gaming", "Gaming & Esports", "fa-gamepad", "#ff6b35"),
    ("workshops", "Workshops", "fa-chalkboard-user", "#ffc147"),
    ("festivals", "Festivals", "fa-star", "#ff4d6d"),
]

EVENT_SEEDS = [
    ("NEON NIGHTS 2026", "Electronic Music Festival", "music", "2026-12-18", "21:00", "02:00", "Nova Arena", "Mumbai", 1299, 2400, "Pulse Collective", "https://images.unsplash.com/photo-1501386761578-eac5c94b800a"),
    ("TECHVERSE SUMMIT", "Technology Conference", "technology", "2026-12-21", "09:30", "17:30", "Skyline Convention Centre", "Bengaluru", 2499, 1200, "FutureLab", "https://images.unsplash.com/photo-1540575467063-178a50c2df87"),
    ("BEYOND AI", "Artificial Intelligence Expo", "technology", "2027-01-09", "10:00", "18:00", "Innovation Hub", "Hyderabad", 1899, 900, "Neural Works", "https://images.unsplash.com/photo-1485827404703-89b55fcc595e"),
    ("COSMIC RAVE", "EDM Night", "music", "2026-12-31", "22:00", "04:00", "Orbit Grounds", "Goa", 1599, 1800, "Cosmos Events", "https://images.unsplash.com/photo-1514525253161-7a46d19cd819"),
    ("DESIGN DISTRICT", "Creative Design Workshop", "workshops", "2027-01-14", "11:00", "16:00", "Canvas House", "Pune", 799, 300, "Studio Prism", "https://images.unsplash.com/photo-1558655146-d09347e92766"),
    ("STARTUP IGNITE", "Entrepreneurship Summit", "business", "2027-02-06", "09:00", "18:00", "The Foundry", "Delhi", 2199, 800, "Ignite Network", "https://images.unsplash.com/photo-1556761175-b413da4baf72"),
    ("GAMER'S ARENA", "Esports Championship", "gaming", "2027-01-28", "12:00", "22:00", "Arena X", "Mumbai", 999, 1600, "Xtreme Gaming", "https://images.unsplash.com/photo-1542751371-adc38448a05e"),
    ("THE ART ESCAPE", "Art Exhibition", "art", "2027-02-12", "10:30", "20:00", "Modern Art Gallery", "Jaipur", 499, 650, "Canvas Collective", "https://images.unsplash.com/photo-1547891654-e66ed7ebb968"),
    ("FUTURE SOUND", "Live Music Concert", "music", "2027-02-20", "19:00", "23:30", "Echo Stadium", "Chennai", 1799, 2200, "Echo Live", "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f"),
    ("CODE STORM", "Developer Conference", "technology", "2027-03-05", "09:00", "17:00", "Tech Park Auditorium", "Bengaluru", 1299, 1100, "DevStorm", "https://images.unsplash.com/photo-1505373877841-8d25f7d46678"),
    ("CULTURE CARNIVAL", "Cultural Festival", "festivals", "2027-03-15", "16:00", "23:00", "Riverside Fest Grounds", "Kolkata", 699, 3000, "Culture Society", "https://images.unsplash.com/photo-1533174072545-7a4b6ad7a6c3"),
    ("DIGITAL FRONTIERS", "Innovation Expo", "business", "2027-03-27", "10:00", "19:00", "World Trade Centre", "Delhi", 1999, 1500, "Frontier Labs", "https://images.unsplash.com/photo-1497366811353-6870744d04b2"),
]

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    phone TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    icon TEXT NOT NULL,
    color TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    venue TEXT NOT NULL,
    city TEXT NOT NULL,
    price INTEGER NOT NULL CHECK (price >= 0),
    total_tickets INTEGER NOT NULL CHECK (total_tickets >= 1),
    available INTEGER NOT NULL CHECK (available >= 0),
    organizer TEXT NOT NULL,
    image TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'published',
    featured INTEGER NOT NULL DEFAULT 0,
    views INTEGER NOT NULL DEFAULT 0,
    ticket_types TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    checkout_id TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL REFERENCES users(id),
    event_id TEXT NOT NULL REFERENCES events(id),
    ticket_type TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity >= 1),
    ticket_price INTEGER NOT NULL,
    subtotal REAL NOT NULL,
    discount REAL NOT NULL,
    tax REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL,
    coupon_code TEXT NOT NULL DEFAULT '',
    transaction_id TEXT NOT NULL,
    payment_status TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
    transaction_id TEXT PRIMARY KEY,
    checkout_id TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL REFERENCES users(id),
    event_id TEXT NOT NULL REFERENCES events(id),
    amount INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    payment_method TEXT NOT NULL,
    payment_status TEXT NOT NULL,
    booking_id TEXT,
    reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tickets (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL REFERENCES bookings(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    event_id TEXT NOT NULL REFERENCES events(id),
    event_name TEXT NOT NULL,
    attendee_name TEXT NOT NULL,
    ticket_type TEXT NOT NULL,
    event_date TEXT NOT NULL,
    event_time TEXT NOT NULL,
    venue TEXT NOT NULL,
    city TEXT NOT NULL,
    payment_status TEXT NOT NULL,
    checked_in INTEGER NOT NULL DEFAULT 0 CHECK (checked_in IN (0, 1)),
    checked_in_at TEXT,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS wishlist (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, event_id)
);
CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS coupons (
    code TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    value INTEGER NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_date ON events(date);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_tickets_user ON tickets(user_id, created_at);
"""


def utc_now():
    return datetime.now(timezone.utc).isoformat()


def paise(amount):
    return int((Decimal(str(amount)) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def rupees(amount_paise):
    return float((Decimal(amount_paise) / 100).quantize(Decimal("0.01")))


def make_id(prefix):
    return f"{prefix}-{secrets.token_hex(8).upper()}"


def create_app(test_config=None):
    app = Flask(
        __name__,
        template_folder=str(ROOT / "event"),
        static_folder=None,
    )
    app.config.update(
        SECRET_KEY=os.environ.get("FLASK_SECRET_KEY") or secrets.token_hex(32),
        DATABASE=str(DATABASE),
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=os.environ.get("FLASK_COOKIE_SECURE", "").lower() == "true",
        PERMANENT_SESSION_LIFETIME=60 * 60 * 8,
        MAX_CONTENT_LENGTH=1 * 1024 * 1024,
        ADMIN_EMAIL=os.environ.get("ADMIN_EMAIL", "admin@neonverse.com").strip().lower(),
        ADMIN_PASSWORD=os.environ.get("ADMIN_PASSWORD", ""),
    )
    if test_config:
        app.config.update(test_config)
    app.jinja_env.globals["csrf_token"] = csrf_token
    app.teardown_appcontext(close_db)

    with app.app_context():
        initialize_database()

    @app.get("/static/<path:filename>", endpoint="static")
    def serve_static_file(filename):
        return send_from_directory(ROOT / "public" / "static", filename)

    @app.before_request
    def protect_api_writes():
        if request.path.startswith("/api/") and request.method in {"POST", "PUT", "PATCH", "DELETE"}:
            expected = session.get("_csrf_token", "")
            supplied = request.headers.get("X-CSRF-Token", "")
            if not expected or not hmac.compare_digest(expected, supplied):
                return jsonify(error="Invalid or missing CSRF token."), 400

    @app.get("/")
    def index():
        return render_template("index.html")

    @app.route("/tickets/<ticket_id>", methods=["GET", "POST"])
    def verify_ticket(ticket_id):
        db = get_db()

        def find_ticket():
            return db.execute(
                "SELECT t.*, b.status AS booking_status, b.payment_status AS booking_payment_status "
                "FROM tickets t JOIN bookings b ON b.id=t.booking_id WHERE t.id=?",
                (ticket_id,),
            ).fetchone()

        def ticket_state(ticket):
            if (
                not ticket
                or ticket["payment_status"] != "SUCCESS"
                or ticket["booking_payment_status"] != "SUCCESS"
                or ticket["booking_status"] != "confirmed"
            ):
                return "invalid"
            return "checked_in" if ticket["checked_in"] else "valid"

        ticket = find_ticket()
        state = ticket_state(ticket)
        user = current_user()
        is_admin = bool(user and user["active"] and user["role"] == "admin")
        message = ""
        status_code = 404 if ticket is None else 200

        if request.method == "POST":
            if not is_admin:
                message = "Only event administrators can check in tickets. Sign in as an administrator, then scan again."
                return render_template(
                    "ticket_verify.html", ticket=ticket, state=state, is_admin=False,
                    message=message, csrf=csrf_token(),
                ), 403
            expected = session.get("_csrf_token", "")
            supplied = request.form.get("csrf_token", "")
            if not expected or not hmac.compare_digest(expected, supplied):
                message = "Your session expired. Reload this page and try again."
                return render_template(
                    "ticket_verify.html", ticket=ticket, state=state, is_admin=True,
                    message=message, csrf=csrf_token(),
                ), 400
            try:
                db.execute("BEGIN IMMEDIATE")
                ticket = find_ticket()
                state = ticket_state(ticket)
                if state == "valid":
                    db.execute(
                        "UPDATE tickets SET checked_in=1, checked_in_at=? "
                        "WHERE id=? AND checked_in=0",
                        (utc_now(), ticket_id),
                    )
                    db.commit()
                    ticket = find_ticket()
                    state = "checked_in"
                    message = "Ticket checked in successfully."
                else:
                    db.rollback()
                    if state == "checked_in":
                        message = "This ticket has already been checked in."
                    else:
                        message = "This ticket is not valid for admission."
            except sqlite3.Error:
                db.rollback()
                app.logger.exception("Ticket check-in failed")
                message = "The ticket could not be checked in. Please try again."
                status_code = 500

        return render_template(
            "ticket_verify.html", ticket=ticket, state=state, is_admin=is_admin,
            message=message, csrf=csrf_token(),
        ), status_code

    @app.get("/api/bootstrap")
    def bootstrap():
        user = current_user()
        if user and not user["active"]:
            session.clear()
            user = None
        db = get_db()
        is_admin = bool(user and user["role"] == "admin")
        event_rows = db.execute(
            "SELECT * FROM events WHERE status = 'published' OR ? ORDER BY featured DESC, date, title",
            (int(is_admin),),
        ).fetchall()
        categories = [dict(row) for row in db.execute("SELECT * FROM categories ORDER BY name")]
        users = []
        bookings = []
        payments = []
        tickets = []
        notifications = []
        wishlist = []
        if user:
            if is_admin:
                user_query = "SELECT id, name, email, phone, role, active FROM users WHERE role='user'"
                user_params = ()
            else:
                user_query = "SELECT id, name, email, phone, role, active FROM users WHERE id=? AND role='user'"
                user_params = (user["id"],)
            users = [
                public_user(row)
                for row in db.execute(user_query, user_params)
            ]
            bookings = [
                booking_row(row)
                for row in db.execute(
                    "SELECT * FROM bookings " + ("" if is_admin else "WHERE user_id = ?") + " ORDER BY created_at",
                    () if is_admin else (user["id"],),
                )
            ]
            payments = [
                payment_row(row)
                for row in db.execute(
                    "SELECT * FROM payments " + ("" if is_admin else "WHERE user_id = ?") + " ORDER BY created_at",
                    () if is_admin else (user["id"],),
                )
            ]
            tickets = [
                ticket_row(row)
                for row in db.execute(
                    "SELECT * FROM tickets " + ("" if is_admin else "WHERE user_id = ?") + " ORDER BY created_at",
                    () if is_admin else (user["id"],),
                )
            ]
            notifications = [
                notification_row(row)
                for row in db.execute(
                    "SELECT * FROM notifications " + ("" if is_admin else "WHERE user_id = ?") + " ORDER BY created_at DESC",
                    () if is_admin else (user["id"],),
                )
            ]
            wishlist = [
                row["event_id"]
                for row in db.execute("SELECT event_id FROM wishlist WHERE user_id = ?", (user["id"],))
            ]
        return jsonify(
            user=public_user(user) if user else None,
            events=[event_row(row) for row in event_rows],
            categories=categories,
            users=users,
            bookings=bookings,
            payments=payments,
            tickets=tickets,
            notifications=notifications,
            wishlist=wishlist,
            coupons=[
                {"code": row["code"], "type": row["kind"], "value": row["value"], "active": bool(row["active"])}
                for row in db.execute("SELECT * FROM coupons WHERE active = 1")
            ],
            settings=get_settings(),
            csrfToken=csrf_token(),
        )

    @app.post("/api/auth/register")
    def register():
        data = json_body()
        name = clean_text(data.get("name"), 80)
        email = clean_text(data.get("email"), 254).lower()
        phone = clean_text(data.get("phone"), 32)
        password = data.get("password", "")
        if len(name) < 2:
            return api_error("Name must contain at least 2 characters.")
        if not EMAIL_PATTERN.fullmatch(email):
            return api_error("Enter a valid email address.")
        if len(phone) < 7:
            return api_error("Enter a valid phone number.")
        if not isinstance(password, str) or not 8 <= len(password) <= 128:
            return api_error("Password must contain 8 to 128 characters.")
        user_id = make_id("USR")
        try:
            get_db().execute(
                "INSERT INTO users (id, name, email, phone, password_hash, role, created_at) "
                "VALUES (?, ?, ?, ?, ?, 'user', ?)",
                (user_id, name, email, phone, generate_password_hash(password), utc_now()),
            )
            get_db().commit()
        except sqlite3.IntegrityError:
            get_db().rollback()
            return api_error("An account already exists for that email.", 409)
        csrf = session.get("_csrf_token")
        session.clear()
        if csrf:
            session["_csrf_token"] = csrf
        session["user_id"] = user_id
        session.permanent = True
        return jsonify(user=public_user(current_user()), csrfToken=csrf_token()), 201

    @app.post("/api/auth/login")
    def login():
        data = json_body()
        email = clean_text(data.get("email"), 254).lower()
        password = data.get("password", "")
        user = get_db().execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not user or not isinstance(password, str) or not check_password_hash(user["password_hash"], password):
            return api_error("Email or password is incorrect.", 401)
        if not user["active"]:
            return api_error("This account is inactive. Contact NEONVERSE support.", 403)
        csrf = session.get("_csrf_token")
        session.clear()
        if csrf:
            session["_csrf_token"] = csrf
        session["user_id"] = user["id"]
        session.permanent = True
        return jsonify(user=public_user(user), csrfToken=csrf_token())

    @app.post("/api/auth/logout")
    def logout():
        session.clear()
        return jsonify(ok=True, csrfToken=csrf_token())

    @app.put("/api/profile")
    @login_required
    def update_profile():
        data = json_body()
        name = clean_text(data.get("name"), 80)
        email = clean_text(data.get("email"), 254).lower()
        phone = clean_text(data.get("phone"), 32)
        password = data.get("password", "")
        if len(name) < 2 or not EMAIL_PATTERN.fullmatch(email) or len(phone) < 7:
            return api_error("Enter a valid name, email address, and phone number.")
        if password and (not isinstance(password, str) or not 8 <= len(password) <= 128):
            return api_error("A new password must contain 8 to 128 characters.")
        db = get_db()
        try:
            if password:
                db.execute(
                    "UPDATE users SET name=?, email=?, phone=?, password_hash=? WHERE id=?",
                    (name, email, phone, generate_password_hash(password), g.user["id"]),
                )
            else:
                db.execute(
                    "UPDATE users SET name=?, email=?, phone=? WHERE id=?",
                    (name, email, phone, g.user["id"]),
                )
            db.commit()
        except sqlite3.IntegrityError:
            return api_error("That email address is already in use.", 409)
        return jsonify(user=public_user(current_user()))

    @app.post("/api/events")
    @admin_required
    def create_event():
        data, error = validate_event(json_body())
        if error:
            return api_error(error)
        event_id = make_id("EVT")
        total = data["totalTickets"]
        data.update(
            id=event_id,
            available=total,
            views=0,
            ticketTypes=make_ticket_types(data["price"], total),
        )
        save_event(data)
        return jsonify(event=data), 201

    @app.put("/api/events/<event_id>")
    @admin_required
    def update_event(event_id):
        existing = get_db().execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
        if not existing:
            return api_error("Event not found.", 404)
        data, error = validate_event(json_body())
        if error:
            return api_error(error)
        old_event = event_row(existing)
        sold = old_event["totalTickets"] - old_event["available"]
        if data["totalTickets"] < sold:
            return api_error("Total ticket inventory cannot be lower than tickets already sold.")
        types = make_ticket_types(data["price"], data["totalTickets"])
        old_capacity = {
            "General": old_event["totalTickets"],
            "VIP": int(old_event["totalTickets"] * 0.12),
            "Backstage": int(old_event["totalTickets"] * 0.05),
        }
        old_types = {ticket["name"]: ticket for ticket in old_event["ticketTypes"]}
        for ticket in types:
            previous = old_types.get(ticket["name"])
            if previous:
                sold_type = old_capacity[ticket["name"]] - previous["available"]
                if ticket["available"] < sold_type:
                    return api_error(f"Inventory for {ticket['name']} cannot be lower than tickets already sold.")
                ticket["available"] -= sold_type
        data.update(
            id=event_id,
            available=data["totalTickets"] - sold,
            views=old_event["views"],
            ticketTypes=types,
        )
        save_event(data)
        return jsonify(event=data)

    @app.patch("/api/events/<event_id>/status")
    @admin_required
    def change_event_status(event_id):
        status = json_body().get("status")
        if status not in {"published", "unpublished", "draft"}:
            return api_error("Choose a valid event status.")
        cursor = get_db().execute("UPDATE events SET status=? WHERE id=?", (status, event_id))
        get_db().commit()
        if cursor.rowcount == 0:
            return api_error("Event not found.", 404)
        return jsonify(ok=True, status=status)

    @app.delete("/api/events/<event_id>")
    @admin_required
    def delete_event(event_id):
        db = get_db()
        if db.execute("SELECT 1 FROM events WHERE id=?", (event_id,)).fetchone() is None:
            return api_error("Event not found.", 404)
        if db.execute(
            "SELECT 1 FROM bookings WHERE event_id=? UNION ALL "
            "SELECT 1 FROM payments WHERE event_id=? LIMIT 1",
            (event_id, event_id),
        ).fetchone():
            return api_error("An event with booking or payment history cannot be deleted. Unpublish it instead.", 409)
        db.execute("DELETE FROM events WHERE id=?", (event_id,))
        db.commit()
        return jsonify(ok=True)

    @app.post("/api/categories")
    @admin_required
    def create_category():
        return save_category(json_body())

    @app.put("/api/categories/<category_id>")
    @admin_required
    def update_category(category_id):
        if get_db().execute("SELECT 1 FROM categories WHERE id=?", (category_id,)).fetchone() is None:
            return api_error("Category not found.", 404)
        return save_category(json_body(), category_id)

    @app.delete("/api/categories/<category_id>")
    @admin_required
    def delete_category(category_id):
        db = get_db()
        if db.execute("SELECT 1 FROM categories WHERE id=?", (category_id,)).fetchone() is None:
            return api_error("Category not found.", 404)
        if db.execute("SELECT 1 FROM events WHERE category=? LIMIT 1", (category_id,)).fetchone():
            return api_error("A category used by events cannot be deleted.", 409)
        db.execute("DELETE FROM categories WHERE id=?", (category_id,))
        db.commit()
        return jsonify(ok=True)

    @app.post("/api/events/<event_id>/wishlist")
    @login_required
    def toggle_wishlist(event_id):
        db = get_db()
        if db.execute("SELECT 1 FROM events WHERE id=? AND status='published'", (event_id,)).fetchone() is None:
            return api_error("Event not found.", 404)
        existing = db.execute(
            "SELECT 1 FROM wishlist WHERE user_id=? AND event_id=?", (g.user["id"], event_id)
        ).fetchone()
        if existing:
            db.execute("DELETE FROM wishlist WHERE user_id=? AND event_id=?", (g.user["id"], event_id))
            saved = False
        else:
            db.execute("INSERT INTO wishlist (user_id, event_id) VALUES (?, ?)", (g.user["id"], event_id))
            saved = True
        db.commit()
        return jsonify(saved=saved)

    @app.post("/api/checkout")
    @login_required
    def checkout():
        data = json_body()
        event_id = clean_text(data.get("eventId"), 80)
        ticket_type = clean_text(data.get("ticketType"), 40)
        quantity = data.get("quantity")
        method = data.get("paymentMethod")
        coupon_code = clean_text(data.get("couponCode"), 40).upper()
        details = data.get("details") if isinstance(data.get("details"), dict) else {}
        if not isinstance(quantity, int) or isinstance(quantity, bool) or not 1 <= quantity <= 20:
            return api_error("Choose between 1 and 20 tickets.")
        if method not in PAYMENT_METHODS:
            return api_error("Select a supported demo payment method.")
        if method == "UPI" and not UPI_PATTERN.fullmatch(str(details.get("upiId", ""))):
            return api_error("Enter a valid UPI ID.")
        if method == "NETBANKING" and details.get("bank") not in DEMO_BANKS:
            return api_error("Select a supported demo bank.")
        scenario = details.get("demoScenario", "SUCCESS")
        if scenario not in {"SUCCESS", "FAIL", "CANCEL"}:
            return api_error("Choose a valid demo payment result.")
        checkout_id = clean_text(data.get("checkoutId"), 100)
        if not re.fullmatch(r"[A-Za-z0-9_-]{8,100}", checkout_id):
            return api_error("Invalid checkout reference.")
        db = get_db()
        try:
            db.execute("BEGIN IMMEDIATE")
            existing = db.execute(
                "SELECT * FROM payments WHERE checkout_id=?", (checkout_id,)
            ).fetchone()
            if existing:
                if existing["user_id"] != g.user["id"]:
                    db.rollback()
                    return api_error("This checkout reference is already in use.", 409)
                previous_booking = db.execute(
                    "SELECT * FROM bookings WHERE id=?", (existing["booking_id"],)
                ).fetchone() if existing["booking_id"] else None
                db.commit()
                return jsonify(
                    status=existing["payment_status"], reason=existing["reason"],
                    transactionId=existing["transaction_id"],
                    booking=booking_row(previous_booking), payment=payment_row(existing),
                )
            event = db.execute(
                "SELECT * FROM events WHERE id=? AND status='published'", (event_id,)
            ).fetchone()
            if not event:
                db.rollback()
                return api_error("This event is no longer available.", 404)
            types = json.loads(event["ticket_types"])
            selected = next((ticket for ticket in types if ticket["name"] == ticket_type), None)
            if not selected:
                db.rollback()
                return api_error("Choose a valid ticket type.")
            if quantity > event["available"] or quantity > selected["available"]:
                db.rollback()
                return api_error("Not enough tickets are available.", 409)

            subtotal_paise = paise(selected["price"]) * quantity
            coupon = db.execute(
                "SELECT * FROM coupons WHERE code=? AND active=1", (coupon_code,)
            ).fetchone() if coupon_code else None
            if coupon_code and not coupon:
                db.rollback()
                return api_error("That coupon code is invalid.")
            discount_paise = min(
                subtotal_paise,
                int((Decimal(subtotal_paise) * Decimal(coupon["value"]) / 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP)),
            ) if coupon else 0
            discounted = subtotal_paise - discount_paise
            tax_paise = int((Decimal(discounted) * Decimal(TAX_RATE) / 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
            amount = discounted + tax_paise

            status = "SUCCESS"
            reason = ""
            if method == "WALLET" and amount > WALLET_BALANCE_PAISE:
                status, reason = "FAILED", "Insufficient demo wallet balance."
            elif scenario == "FAIL":
                status, reason = "FAILED", "Payment declined."
            elif scenario == "CANCEL":
                status, reason = "CANCELLED", "Payment cancelled."

            transaction_id = make_id("TXN")
            now = utc_now()
            booking_id = None
            if status == "SUCCESS":
                available = event["available"] - quantity
                selected["available"] -= quantity
                db.execute(
                    "UPDATE events SET available=?, ticket_types=? WHERE id=?",
                    (available, json.dumps(types), event_id),
                )
                booking_id = make_id("BK")
                db.execute(
                    "INSERT INTO bookings "
                    "(id, checkout_id, user_id, event_id, ticket_type, quantity, ticket_price, subtotal, "
                    "discount, tax, total, coupon_code, transaction_id, payment_status, status, created_at) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SUCCESS', 'confirmed', ?)",
                    (
                        booking_id, checkout_id, g.user["id"], event_id, ticket_type, quantity,
                        selected["price"], rupees(subtotal_paise), rupees(discount_paise), rupees(tax_paise),
                        rupees(amount), coupon_code, transaction_id, now,
                    ),
                )
                for _ in range(quantity):
                    db.execute(
                        "INSERT INTO tickets "
                        "(id, booking_id, user_id, event_id, event_name, attendee_name, ticket_type, "
                        "event_date, event_time, venue, city, payment_status, created_at) "
                        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SUCCESS', ?)",
                        (
                            f"TKT-{secrets.token_hex(16).upper()}", booking_id, g.user["id"], event_id, event["title"],
                            g.user["name"], ticket_type, event["date"], event["start_time"],
                            event["venue"], event["city"], now,
                        ),
                    )
                db.execute(
                    "INSERT INTO notifications (id, user_id, type, title, message, created_at) "
                    "VALUES (?, ?, 'booking', 'Payment confirmed', ?, ?)",
                    (make_id("NTF"), g.user["id"], f"{quantity} ticket(s) confirmed for {event['title']}.", now),
                )
            db.execute(
                "INSERT INTO payments "
                "(transaction_id, checkout_id, user_id, event_id, amount, payment_method, payment_status, "
                "booking_id, reason, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    transaction_id, checkout_id, g.user["id"], event_id, amount, method, status,
                    booking_id, reason, now, now,
                ),
            )
            db.commit()
        except sqlite3.Error:
            db.rollback()
            app.logger.exception("Checkout transaction failed")
            return api_error("Checkout could not be completed. Please try again.", 500)

        payment = payment_row(db.execute(
            "SELECT * FROM payments WHERE transaction_id=?", (transaction_id,)
        ).fetchone())
        booking = booking_row(db.execute(
            "SELECT * FROM bookings WHERE id=?", (booking_id,)
        ).fetchone()) if booking_id else None
        return jsonify(status=status, reason=reason, transactionId=transaction_id, booking=booking, payment=payment)

    @app.post("/api/bookings/<booking_id>/cancel")
    @login_required
    def cancel_booking(booking_id):
        db = get_db()
        try:
            db.execute("BEGIN IMMEDIATE")
            booking = db.execute("SELECT * FROM bookings WHERE id=?", (booking_id,)).fetchone()
            if not booking:
                db.rollback()
                return api_error("Booking not found.", 404)
            if g.user["role"] != "admin" and booking["user_id"] != g.user["id"]:
                db.rollback()
                return api_error("You cannot cancel another user's booking.", 403)
            if booking["status"] == "cancelled":
                db.rollback()
                return api_error("This booking has already been cancelled.", 409)
            checked_in = db.execute(
                "SELECT COUNT(*) FROM tickets WHERE booking_id=? AND checked_in=1",
                (booking_id,),
            ).fetchone()[0]
            if checked_in:
                db.rollback()
                return api_error("A booking with checked-in tickets cannot be cancelled.", 409)
            event = db.execute("SELECT * FROM events WHERE id=?", (booking["event_id"],)).fetchone()
            if event:
                types = json.loads(event["ticket_types"])
                for ticket in types:
                    if ticket["name"] == booking["ticket_type"]:
                        ticket["available"] += booking["quantity"]
                        break
                db.execute(
                    "UPDATE events SET available=available+?, ticket_types=? WHERE id=?",
                    (booking["quantity"], json.dumps(types), event["id"]),
                )
            db.execute("UPDATE bookings SET status='cancelled' WHERE id=?", (booking_id,))
            db.execute(
                "INSERT INTO notifications (id, user_id, type, title, message, created_at) "
                "VALUES (?, ?, 'cancellation', 'Booking cancelled', ?, ?)",
                (make_id("NTF"), booking["user_id"], f"{booking_id} has been cancelled.", utc_now()),
            )
            db.commit()
        except sqlite3.Error:
            db.rollback()
            app.logger.exception("Booking cancellation failed")
            return api_error("The booking could not be cancelled. Please try again.", 500)
        return jsonify(ok=True)

    @app.post("/api/notifications/read")
    @login_required
    def mark_notifications_read():
        get_db().execute("UPDATE notifications SET is_read=1 WHERE user_id=?", (g.user["id"],))
        get_db().commit()
        return jsonify(ok=True)

    @app.post("/api/announcements")
    @admin_required
    def announce():
        data = json_body()
        title = clean_text(data.get("title"), 100)
        message = clean_text(data.get("message"), 500)
        if not title or not message:
            return api_error("A title and message are required.")
        db = get_db()
        now = utc_now()
        db.executemany(
            "INSERT INTO notifications (id, user_id, type, title, message, created_at) "
            "VALUES (?, ?, 'event', ?, ?, ?)",
            [(make_id("NTF"), row["id"], title, message, now) for row in db.execute("SELECT id FROM users WHERE role='user'")],
        )
        db.commit()
        return jsonify(ok=True)

    @app.patch("/api/users/<user_id>/active")
    @admin_required
    def update_user_active(user_id):
        active = json_body().get("active")
        if not isinstance(active, bool):
            return api_error("Choose an active or inactive state.")
        cursor = get_db().execute(
            "UPDATE users SET active=? WHERE id=? AND role='user'", (int(active), user_id)
        )
        get_db().commit()
        if cursor.rowcount == 0:
            return api_error("User not found.", 404)
        return jsonify(ok=True)

    @app.delete("/api/users/<user_id>")
    @admin_required
    def delete_user(user_id):
        db = get_db()
        if db.execute(
            "SELECT 1 FROM bookings WHERE user_id=? UNION ALL "
            "SELECT 1 FROM payments WHERE user_id=? LIMIT 1",
            (user_id, user_id),
        ).fetchone():
            return api_error("This account has booking or payment history. Deactivate it instead to preserve records.", 409)
        cursor = db.execute("DELETE FROM users WHERE id=? AND role='user'", (user_id,))
        db.commit()
        if cursor.rowcount == 0:
            return api_error("User not found.", 404)
        return jsonify(ok=True)

    @app.put("/api/settings")
    @admin_required
    def update_settings():
        data = json_body()
        settings = {
            "portalName": clean_text(data.get("portalName"), 80) or "NEONVERSE",
            "adminName": clean_text(data.get("adminName"), 80) or "Nova Admin",
            "theme": data.get("theme") if data.get("theme") in {"midnight", "ultraviolet"} else "midnight",
            "emailNotifications": bool(data.get("emailNotifications")),
            "bookingAlerts": bool(data.get("bookingAlerts")),
        }
        db = get_db()
        db.execute(
            "INSERT INTO settings (key, value) VALUES ('portal', ?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (json.dumps(settings),),
        )
        db.commit()
        return jsonify(settings=settings)

    @app.post("/api/admin/reset-demo")
    @admin_required
    def reset_demo():
        db = get_db()
        for table in ("tickets", "payments", "bookings", "notifications", "wishlist", "events", "categories", "coupons", "settings"):
            db.execute(f"DELETE FROM {table}")
        db.execute("DELETE FROM users WHERE role='user'")
        db.commit()
        initialize_database()
        return jsonify(ok=True)

    @app.errorhandler(413)
    def request_too_large(_error):
        return jsonify(error="Request body is too large."), 413

    return app


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(current_app_config_database())
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
        g.db.execute("PRAGMA busy_timeout = 5000")
    return g.db


def current_app_config_database():
    from flask import current_app

    return current_app.config["DATABASE"]


def close_db(_error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def csrf_token():
    if "_csrf_token" not in session:
        session["_csrf_token"] = secrets.token_urlsafe(32)
    return session["_csrf_token"]


def initialize_database():
    db = get_db()
    db.executescript(SCHEMA)
    ticket_columns = {row["name"] for row in db.execute("PRAGMA table_info(tickets)")}
    if "checked_in" not in ticket_columns:
        db.execute(
            "ALTER TABLE tickets ADD COLUMN checked_in INTEGER NOT NULL DEFAULT 0 "
            "CHECK (checked_in IN (0, 1))"
        )
    if "checked_in_at" not in ticket_columns:
        db.execute("ALTER TABLE tickets ADD COLUMN checked_in_at TEXT")
    if db.execute("SELECT COUNT(*) FROM categories").fetchone()[0] == 0:
        db.executemany("INSERT INTO categories (id, name, icon, color) VALUES (?, ?, ?, ?)", CATEGORY_SEEDS)
    if db.execute("SELECT COUNT(*) FROM events").fetchone()[0] == 0:
        for index, event in enumerate(EVENT_SEEDS):
            title, description, category, event_date, start, end, venue, city, price, total, organizer, image = event
            available = total - ((index % 3 + 1) * 67)
            ticket_types = make_ticket_types(price, total, available)
            db.execute(
                "INSERT INTO events "
                "(id, title, description, category, date, start_time, end_time, venue, city, price, "
                "total_tickets, available, organizer, image, status, featured, views, ticket_types) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?)",
                (
                    f"EVT-{index + 1:03d}", title, f"{description}. Discover an unforgettable experience in {city}.",
                    category, event_date, start, end, venue, city, price, total, available, organizer,
                    f"{image}?auto=format&fit=crop&w=900&q=85", int(index < 6), 120 + index * 37,
                    json.dumps(ticket_types),
                ),
            )
    if db.execute("SELECT COUNT(*) FROM coupons").fetchone()[0] == 0:
        db.executemany(
            "INSERT INTO coupons (code, kind, value, active) VALUES (?, 'percent', ?, 1)",
            [("NEON10", 10), ("WELCOME20", 20), ("FEST50", 50)],
        )
    if db.execute("SELECT 1 FROM settings WHERE key='portal'").fetchone() is None:
        db.execute(
            "INSERT INTO settings (key, value) VALUES ('portal', ?)",
            (json.dumps({
                "portalName": "NEONVERSE", "adminName": "Nova Admin", "theme": "midnight",
                "emailNotifications": True, "bookingAlerts": True,
            }),),
        )
    admin_password = current_app_config_value("ADMIN_PASSWORD")
    admin_email = current_app_config_value("ADMIN_EMAIL").strip().lower()
    if admin_password:
        if len(admin_password) < 12:
            raise RuntimeError("ADMIN_PASSWORD must contain at least 12 characters.")
        admin = db.execute("SELECT id FROM users WHERE email=? AND role='admin'", (admin_email,)).fetchone()
        if admin:
            db.execute(
                "UPDATE users SET password_hash=? WHERE id=?",
                (generate_password_hash(admin_password), admin["id"]),
            )
        else:
            db.execute(
                "INSERT INTO users (id, name, email, phone, password_hash, role, created_at) "
                "VALUES (?, 'Nova Admin', ?, '', ?, 'admin', ?)",
                (make_id("USR"), admin_email, generate_password_hash(admin_password), utc_now()),
            )
    db.commit()
    from flask import current_app

def current_app_config_value(key):
    from flask import current_app

    return current_app.config[key]


def json_body():
    body = request.get_json(silent=True)
    return body if isinstance(body, dict) else {}


def clean_text(value, max_length):
    if not isinstance(value, str):
        return ""
    return value.strip()[:max_length]


def api_error(message, status=400):
    return jsonify(error=message), status


def current_user():
    user_id = session.get("user_id")
    if not user_id:
        return None
    return get_db().execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()


def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        user = current_user()
        if not user or not user["active"]:
            session.clear()
            return api_error("Please sign in to continue.", 401)
        g.user = user
        return view(*args, **kwargs)

    return wrapped


def admin_required(view):
    @wraps(view)
    @login_required
    def wrapped(*args, **kwargs):
        if g.user["role"] != "admin":
            return api_error("Administrator access is required.", 403)
        return view(*args, **kwargs)

    return wrapped


def public_user(user):
    if not user:
        return None
    return {
        "id": user["id"],
        "name": user["name"],
        "email": user["email"],
        "phone": user["phone"],
        "role": user["role"],
        "active": bool(user["active"]),
        "avatar": "",
    }


def event_row(row):
    return {
        "id": row["id"], "title": row["title"], "description": row["description"],
        "category": row["category"], "date": row["date"], "startTime": row["start_time"],
        "endTime": row["end_time"], "venue": row["venue"], "city": row["city"],
        "price": row["price"], "totalTickets": row["total_tickets"], "available": row["available"],
        "organizer": row["organizer"], "image": row["image"], "status": row["status"],
        "featured": bool(row["featured"]), "views": row["views"],
        "ticketTypes": json.loads(row["ticket_types"]),
    }


def booking_row(row):
    if not row:
        return None
    return {
        "id": row["id"], "checkoutId": row["checkout_id"], "userId": row["user_id"],
        "eventId": row["event_id"], "ticketType": row["ticket_type"], "quantity": row["quantity"],
        "ticketPrice": row["ticket_price"], "subtotal": row["subtotal"], "discount": row["discount"],
        "tax": row["tax"], "total": row["total"], "couponCode": row["coupon_code"],
        "transactionId": row["transaction_id"], "paymentStatus": row["payment_status"],
        "bookingStatus": row["status"].upper(), "status": row["status"],
        "date": row["created_at"], "ticketNumber": row["id"],
    }


def payment_row(row):
    return {
        "transactionId": row["transaction_id"], "checkoutId": row["checkout_id"],
        "userId": row["user_id"], "eventId": row["event_id"], "amount": row["amount"],
        "currency": row["currency"], "paymentMethod": row["payment_method"],
        "paymentStatus": row["payment_status"], "bookingId": row["booking_id"],
        "reason": row["reason"], "createdAt": row["created_at"], "updatedAt": row["updated_at"],
    }


def ticket_row(row):
    return {
        "id": row["id"], "bookingId": row["booking_id"], "userId": row["user_id"],
        "eventId": row["event_id"], "eventName": row["event_name"],
        "attendeeName": row["attendee_name"], "ticketType": row["ticket_type"],
        "eventDate": row["event_date"], "eventTime": row["event_time"],
        "venue": row["venue"], "city": row["city"], "paymentStatus": row["payment_status"],
        "checkedIn": bool(row["checked_in"]), "checkedInAt": row["checked_in_at"],
        "createdAt": row["created_at"],
    }


def notification_row(row):
    return {
        "id": row["id"], "userId": row["user_id"], "type": row["type"], "title": row["title"],
        "message": row["message"], "read": bool(row["is_read"]), "date": row["created_at"],
    }


def get_settings():
    row = get_db().execute("SELECT value FROM settings WHERE key='portal'").fetchone()
    return json.loads(row["value"]) if row else {}


def make_ticket_types(price, total, general_available=None):
    general_available = total if general_available is None else general_available
    return [
        {"name": "General", "price": int(price), "available": max(0, int(general_available))},
        {"name": "VIP", "price": int(price) * 2, "available": max(0, int(total * 0.12))},
        {"name": "Backstage", "price": int(price) * 3, "available": max(0, int(total * 0.05))},
    ]


def validate_event(payload):
    title = clean_text(payload.get("title"), 120)
    description = clean_text(payload.get("description"), 2000)
    category = clean_text(payload.get("category"), 60)
    event_date = clean_text(payload.get("date"), 10)
    start_time = clean_text(payload.get("startTime"), 5)
    end_time = clean_text(payload.get("endTime"), 5)
    venue = clean_text(payload.get("venue"), 120)
    city = clean_text(payload.get("city"), 80)
    organizer = clean_text(payload.get("organizer"), 120)
    image = clean_text(payload.get("image"), 1000)
    status = payload.get("status", "published")
    try:
        price = int(payload.get("price"))
        total = int(payload.get("totalTickets"))
        date.fromisoformat(event_date)
        datetime.strptime(start_time, "%H:%M")
        datetime.strptime(end_time, "%H:%M")
    except (TypeError, ValueError):
        return None, "Enter a valid date, ticket price, and ticket quantity."
    if not all((title, description, category, start_time, end_time, venue, city, organizer, image)):
        return None, "Complete all event details."
    image_url = urlparse(image)
    if (
        image_url.scheme != "https"
        or not image_url.netloc
        or image_url.username
        or image_url.password
        or any(character in image for character in "'\"()\\<> \n\r\t")
    ):
        return None, "Image URL must be a safe HTTPS address."
    if price < 0 or total < 1:
        return None, "Ticket price must be non-negative and inventory must be at least one."
    if status not in {"published", "draft", "unpublished"}:
        return None, "Choose a valid event status."
    category_exists = get_db().execute("SELECT 1 FROM categories WHERE id=?", (category,)).fetchone()
    if not category_exists:
        return None, "Choose an existing event category."
    return {
        "title": title, "description": description, "category": category, "date": event_date,
        "startTime": start_time, "endTime": end_time, "venue": venue, "city": city,
        "price": price, "totalTickets": total, "organizer": organizer, "image": image,
        "status": status, "featured": bool(payload.get("featured")),
    }, None


def save_event(event):
    get_db().execute(
        "INSERT INTO events "
        "(id, title, description, category, date, start_time, end_time, venue, city, price, "
        "total_tickets, available, organizer, image, status, featured, views, ticket_types) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) "
        "ON CONFLICT(id) DO UPDATE SET title=excluded.title, description=excluded.description, "
        "category=excluded.category, date=excluded.date, start_time=excluded.start_time, "
        "end_time=excluded.end_time, venue=excluded.venue, city=excluded.city, price=excluded.price, "
        "total_tickets=excluded.total_tickets, available=excluded.available, organizer=excluded.organizer, "
        "image=excluded.image, status=excluded.status, featured=excluded.featured, ticket_types=excluded.ticket_types",
        (
            event["id"], event["title"], event["description"], event["category"], event["date"],
            event["startTime"], event["endTime"], event["venue"], event["city"], event["price"],
            event["totalTickets"], event["available"], event["organizer"], event["image"], event["status"],
            int(event["featured"]), event["views"], json.dumps(event["ticketTypes"]),
        ),
    )
    get_db().commit()


def save_category(payload, category_id=None):
    name = clean_text(payload.get("name"), 80)
    icon = clean_text(payload.get("icon"), 80)
    color = clean_text(payload.get("color"), 7)
    if (
        not name
        or not re.fullmatch(r"fa-[a-z0-9-]{1,70}", icon)
        or not re.fullmatch(r"#[0-9a-fA-F]{6}", color)
    ):
        return api_error("Enter a category name, icon class, and six-digit hex color.")
    category_id = category_id or re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    if not category_id or len(category_id) > 60:
        return api_error("Category name cannot be used to create an identifier.")
    db = get_db()
    try:
        db.execute(
            "INSERT INTO categories (id, name, icon, color) VALUES (?, ?, ?, ?) "
            "ON CONFLICT(id) DO UPDATE SET name=excluded.name, icon=excluded.icon, color=excluded.color",
            (category_id, name, icon, color),
        )
        db.commit()
    except sqlite3.IntegrityError:
        return api_error("A category with that identifier already exists.", 409)
    return jsonify(category={"id": category_id, "name": name, "icon": icon, "color": color})


app = create_app()


if __name__ == "__main__":
    app.run(
        host=os.environ.get("HOST", "127.0.0.1"),
        port=int(os.environ.get("PORT", "5000")),
        debug=os.environ.get("FLASK_DEBUG", "").lower() == "true",
    )
