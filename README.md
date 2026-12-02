# NEONVERSE

NEONVERSE is an event-booking demo with a Flask/SQLite local backend and a browser-only Vercel deployment. The Flask template is in `event/`; shared CSS and JavaScript assets are in `public/static/`.

## Deploy to Vercel (static demo)

Import this repository into Vercel and deploy with the included `vercel.json`. It serves the static `public/` site and the small functions in `api/`.

For cross-device checkout QR confirmation, create/connect an Upstash Redis database in Vercel and set its REST environment variables in **Vercel → Project Settings → Environment Variables**:

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`

The app also accepts `KV_REST_API_URL` and `KV_REST_API_TOKEN` from a Vercel KV-compatible integration. Set a matching URL/token pair for the deployment environments you use, then redeploy. The QR opens an animated confirmation page on the scanned device; after the simulated confirmation, the original checkout page creates and displays the ticket. Temporary checkout sessions expire after 15 minutes. Keep the original checkout page open until its ticket appears.

Accounts, bookings, and tickets remain in the original browser's local storage and do not sync across devices. The QR payment button is simulated and never charges money. Admin tools and secure ticket check-in are unavailable on the static deployment. Do not enter real passwords or payment information.

For shared accounts, bookings, or real ticket validation, deploy the Flask backend with a persistent database instead of the static Vercel demo.

## Run on Windows

> Do not use VS Code **Go Live** for this application. Live Server only serves static files; it cannot start Flask or render the Jinja template. Use **Run Without Debugging** with the `Run NEONVERSE (Flask)` profile, or start Flask in PowerShell. The site should load from `http://127.0.0.1:5000`, not port `5500`.

1. Install Python 3.10 or newer.
2. Open PowerShell in this project folder and create/activate a virtual environment:

   ```powershell
   py -3 -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

3. Install Flask:

   ```powershell
   python -m pip install -r requirements.txt
   ```

4. Configure an administrator account and a long random Flask session key for this terminal:

   ```powershell
   $env:ADMIN_EMAIL = "admin@neonverse.com"
   $env:ADMIN_PASSWORD = "Choose-a-long-unique-password"
   $env:FLASK_SECRET_KEY = (python -c "import secrets; print(secrets.token_hex(32))")
   ```

   Keep the administrator password and session key private. The application stores only a password hash. If no `ADMIN_PASSWORD` is configured, no administrator account is created.

5. Start Flask:

   ```powershell
   python app.py
   ```

6. Visit <http://127.0.0.1:5000> in a browser. Flask creates `database.db` and seeds the event categories, events, and demo coupons on first start.

For local development, the server runs on `127.0.0.1:5000`. Set `FLASK_COOKIE_SECURE=true` only when serving over HTTPS. Do not use Flask's development server or debug mode as a public production server.

## Run from VS Code

Open the project root folder (the folder containing `app.py`). In **Run and Debug**, select **Run NEONVERSE (Flask)**, then click **Run Without Debugging**. The launch profile starts Flask and opens the browser after the server reports its listening address.

## Files

- `app.py` defines Flask pages and JSON APIs, validates requests, manages sessions, and reads/writes SQLite.
- `database.db` is generated on first run and contains accounts, events, bookings, payments, tickets, wishlists, notifications, coupons, and settings.
- `requirements.txt` lists the Python package needed by the backend.
- `event/index.html` is the existing NEONVERSE page rendered by Flask.
- `public/static/css/style.css` preserves the existing design.
- `public/static/js/app.js` runs the interface and calls the Flask API locally or the browser-local demo adapter on Vercel.
- `public/static/js/payment.js` handles demo payment display and calculations.
- `public/static/js/storage.js` stores browser-side UI and demo data.
- `tests/test_app.py` checks authentication, password hashing, access control, and booking inventory behavior.

## Security and payment notes

Registration and login use password hashes and server-side sessions. Authenticated write requests require a CSRF token; SQL statements use parameters. Administrator access is controlled by the account configured through `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

When running with the local Flask backend, each paid ticket gets a QR link to a server-side verification page. Scanning a valid ticket opens a celebratory demo payment-success page; tap its sound button to play the chime because mobile browsers block autoplay. Cancelled or unpaid tickets are rejected, and only an administrator can check in a valid ticket once. On Vercel's static demo, ticket data is browser-local and cannot be verified on another device.

Payments are demonstrations only. UPI, net-banking, wallet, and payment-result controls do not connect to a real payment provider or charge money. Do not enter real payment credentials.

## Run tests

With the virtual environment active:

```powershell
python -m unittest discover -s tests -v
```
