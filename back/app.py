import os
import secrets
import time

import psycopg
from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from itsdangerous import BadData, URLSafeTimedSerializer
from psycopg.rows import dict_row
from werkzeug.security import check_password_hash, generate_password_hash

load_dotenv()  # read the settings from the .env file

app = Flask(__name__)
CORS(app, origins=["http://localhost:5173", "http://localhost:5174",
                   "https://contact-app-puce-theta.vercel.app"]) 

DATABASE_URL = os.environ["DATABASE_URL"]  # your Neon connection string

# Signs login tokens. Without SECRET_KEY set, a restart logs everyone out.
signer = URLSafeTimedSerializer(os.environ.get("SECRET_KEY") or secrets.token_hex(32))


def query(sql, params=()):
    """Run one SQL statement; return (rows, rows_changed)."""
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as conn:  # saves, then closes
        cur = conn.execute(sql, params)
        rows = cur.fetchall() if cur.description else []
        return rows, cur.rowcount


query("""CREATE TABLE IF NOT EXISTS contacts (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT ''
)""")

query("""CREATE TABLE IF NOT EXISTS users (
    username TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL
)""")


@app.before_request
def require_login():
    """Runs before every request and blocks people who are not logged in."""
    if request.method == "OPTIONS" or request.path in ("/api/login", "/api/register"):
        return None
    token = request.headers.get("Authorization", "").removeprefix("Bearer ")
    try:
        signer.loads(token, max_age=8 * 60 * 60)  # valid for 8 hours
    except BadData:
        return jsonify(error="Please log in"), 401


failures = {}  # who -> times of recent wrong tries


def is_locked(who):
    """5 wrong tries within 5 minutes locks that person out for a while."""
    failures[who] = [t for t in failures.get(who, []) if time.time() - t < 300]
    return len(failures[who]) >= 5


@app.post("/api/register")
def register():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip()
    password = str(data.get("password", ""))
    code = str(data.get("code", ""))
    who = ("signup", request.remote_addr)
    if is_locked(who):
        return jsonify(error="Too many tries. Wait 5 minutes."), 429

    real_code = os.environ.get("SIGNUP_CODE", "")  # no code set = sign up is closed
    if not real_code or not secrets.compare_digest(code.encode(), real_code.encode()):
        failures[who].append(time.time())
        return jsonify(error="Wrong invite code"), 403
    if len(username) < 3:
        return jsonify(error="Username needs at least 3 characters"), 400
    if (len(password) < 10 or not any(c.isalpha() for c in password)
            or not any(c.isdigit() for c in password)):
        return jsonify(error="Password needs 10+ characters with letters and numbers"), 400
    try:
        query("INSERT INTO users (username, password_hash) VALUES (%s, %s)",
              (username, generate_password_hash(password)))
    except psycopg.errors.UniqueViolation:
        return jsonify(error="That username is taken"), 409
    return jsonify(token=signer.dumps(username)), 201


@app.post("/api/login")
def login():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip()
    who = (username, request.remote_addr)
    if is_locked(who):
        return jsonify(error="Too many tries. Wait 5 minutes."), 429
    rows = query("SELECT * FROM users WHERE username=%s", (username,))[0]
    if not rows or not check_password_hash(rows[0]["password_hash"], str(data.get("password", ""))):
        failures[who].append(time.time())
        return jsonify(error="Wrong username or password"), 401
    failures.pop(who)
    return jsonify(token=signer.dumps(username))


def read_body():
    data = request.get_json(silent=True) or {}
    values = [str(data.get(k, "")).strip() for k in ("name", "email", "phone")]
    return values if values[0] and values[1] else None


@app.get("/api/contacts")
def list_contacts():
    return jsonify(query("SELECT * FROM contacts ORDER BY id DESC")[0])


@app.post("/api/contacts")
def create_contact():
    values = read_body()
    if not values:
        return jsonify(error="Name and email are required"), 400
    rows = query("INSERT INTO contacts (name, email, phone) VALUES (%s, %s, %s) RETURNING id", values)[0]
    return jsonify(id=rows[0]["id"]), 201


@app.put("/api/contacts/<int:contact_id>")
def update_contact(contact_id):
    values = read_body()
    if not values:
        return jsonify(error="Name and email are required"), 400
    changed = query("UPDATE contacts SET name=%s, email=%s, phone=%s WHERE id=%s",
                    values + [contact_id])[1]
    if not changed:
        return jsonify(error="Contact not found"), 404
    return jsonify(id=contact_id)


@app.delete("/api/contacts/<int:contact_id>")
def delete_contact(contact_id):
    if not query("DELETE FROM contacts WHERE id=%s", (contact_id,))[1]:
        return jsonify(error="Contact not found"), 404
    return "", 204


if __name__ == "__main__":
    app.run(debug=True, port=5001)