import os
import csv
import re
from pathlib import Path
from cs50 import SQL
from flask import Flask, flash, redirect, render_template, request, session, jsonify
from flask_session import Session
from werkzeug.security import check_password_hash, generate_password_hash


# from helpers import apology, login_required, lookup, usd

# Configure application
app = Flask(__name__)

EVENTS_DATA = Path(app.root_path) / "data"


def _events_read(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def _events_slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def _events_clubs():
    seen, clubs = {}, []
    for r in _events_read(EVENTS_DATA / "clubs.csv"):
        base = _events_slug(r["name"]) or "club"
        seen[base] = seen.get(base, 0) + 1
        cid = base if seen[base] == 1 else f"{base}-{seen[base]}"
        web = r.get("website", "")
        if "soco.college.harvard.edu" in web:
            web = ""   # SOCO pages are login-only, so treat as "no website"
        clubs.append({"id": cid, "name": r["name"], "cat": r.get("category") or "Other", "web": web})
    return clubs


@app.route("/events")
def events_page():
    return render_template("events.html")


@app.route("/api/clubs")
def api_clubs():
    return jsonify(_events_clubs())


@app.route("/api/events")
def api_events():
    # Reads data/events.csv if it exists. No file yet -> 404 and the page uses demo data.
    path = EVENTS_DATA / "events.csv"
    if not path.exists():
        return jsonify({"error": "no events source yet"}), 404
    club_id = request.args.get("club", "")
    names = {c["name"]: c["id"] for c in _events_clubs()}
    out = []
    for r in _events_read(path):
        cid = names.get(r.get("club", "").strip()) or _events_slug(r.get("club", ""))
        if cid != club_id or not r.get("title") or not r.get("start"):
            continue
        out.append({
            "title": r["title"].strip(),
            "start": r["start"].strip().replace(" ", "T"),
            "end": (r.get("end") or "").strip().replace(" ", "T") or None,
            "location": (r.get("location") or "").strip(),
            "url": (r.get("link") or "").strip(),
        })
    return jsonify(out)