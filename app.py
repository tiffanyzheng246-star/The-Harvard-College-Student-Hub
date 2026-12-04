import os
import csv
import json
import re
import sqlite3
from datetime import datetime
from pathlib import Path
from flask import Flask, abort, jsonify, render_template, request, redirect

# Configure application
app = Flask(__name__)

@app.route("/calculator")
def calculator():
    return render_template("calculator.html")


EVENTS_DATA = Path(app.root_path) / "data"
EVENTS_DB = Path(app.root_path) / "events.db"
EVENTS_STATUSES = ("interested", "applying", "in", "out")
# ---------- Club recommendation settings ----------

STOP_WORDS = {
    "harvard", "college", "undergraduate", "undergraduates",
    "student", "students", "club", "society", "association",
    "organization", "group", "chapter", "university",
    "the", "of", "at", "and", "for", "in", "a", "an",
    "to", "with", "team", "program", "initiative",
    "board", "committee"
}

INTERESTS = {
    "medicine and healthcare": [
        "medicine", "medical", "health", "healthcare",
        "clinical", "hospital", "premed", "surgery",
        "cancer", "neuroscience", "ems", "global health"
    ],
    "biology and life sciences": [
        "biology", "biotech", "biotechnology", "genetics",
        "genomics", "biomedical", "neuroscience",
        "biochemistry", "life science", "synthetic biology"
    ],
    "computer science and technology": [
        "computer", "computing", "coding", "software",
        "technology", "robotics", "hackathon", "cybersecurity",
        "artificial intelligence", "ai", "data science"
    ],
    "engineering": [
        "engineering", "engineers", "robotics", "design",
        "aerospace", "mechanical", "electrical"
    ],
    "mathematics and statistics": [
        "math", "mathematics", "statistics", "statistical",
        "quantitative", "data", "actuarial"
    ],
    "science and research": [
        "science", "scientific", "research", "physics",
        "chemistry", "astronomy", "laboratory", "labs"
    ],
    "business and finance": [
        "business", "finance", "investment", "investing",
        "economics", "economic", "consulting", "capital",
        "entrepreneurship", "entrepreneur", "startup"
    ],
    "politics and government": [
        "politics", "political", "government", "democracy",
        "democrats", "republicans", "policy", "diplomacy",
        "international relations", "libertarian"
    ],
    "law and debate": [
        "law", "legal", "debate", "debating",
        "mock trial", "advocacy", "justice"
    ],
    "community service": [
        "service", "volunteer", "volunteering", "outreach",
        "community", "mentorship", "tutoring", "charity",
        "philanthropy", "education", "mentoring"
    ],
    "environment and sustainability": [
        "environment", "environmental", "climate",
        "sustainability", "sustainable", "energy",
        "conservation", "green", "ecology"
    ],
    "music": [
        "music", "musical", "orchestra", "choir",
        "chorus", "singing", "acapella", "a cappella",
        "a capella", "jazz", "band", "chamber", "opera"
    ],
    "dance and performance": [
        "dance", "dancing", "ballet", "theater",
        "theatre", "performance", "acting", "ballroom",
        "comedy", "improv"
    ],
    "visual arts": [
        "art", "arts", "painting", "drawing", "design",
        "photography", "fashion", "film", "cinema"
    ],
    "writing and journalism": [
        "writing", "journalism", "journal", "magazine",
        "newspaper", "publication", "literature",
        "literary", "review", "poetry", "press"
    ],
    "sports and fitness": [
        "sports", "athletics", "fitness", "running",
        "soccer", "basketball", "tennis", "swimming",
        "volleyball", "baseball", "badminton", "rugby",
        "boxing", "climbing", "rowing", "archery"
    ],
    "mental health and wellness": [
        "mental health", "wellness", "mindfulness",
        "psychology", "counseling", "wellbeing"
    ],
    "games and strategy": [
        "chess", "gaming", "games", "esports",
        "strategy", "poker", "board games"
    ]
}

STATUS_WEIGHTS = {
    "interested": 1.0,
    "applying": 1.25,
    "in": 1.5,
    "out": 0
}

def _events_run(sql, args=(), fetch=False):
    """Run one SQL statement. Returns rows if fetch=True, else the new row id."""
    con = sqlite3.connect(EVENTS_DB)
    con.row_factory = sqlite3.Row
    try:
        cur = con.execute(sql, args)
        rows = cur.fetchall() if fetch else None
        con.commit()
        return rows if fetch else cur.lastrowid
    finally:
        con.close()


_events_run("CREATE TABLE IF NOT EXISTS ev_profiles (uid TEXT PRIMARY KEY, picks TEXT NOT NULL DEFAULT '[]')")
_events_run("CREATE TABLE IF NOT EXISTS ev_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, name TEXT NOT NULL, color TEXT NOT NULL)")
_events_run("""CREATE TABLE IF NOT EXISTS ev_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL,
    start TEXT NOT NULL, finish TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '', club TEXT NOT NULL, priority INTEGER NOT NULL DEFAULT 2,
    done INTEGER NOT NULL DEFAULT 0)""")
_events_run("CREATE TABLE IF NOT EXISTS ev_status (uid TEXT NOT NULL, club TEXT NOT NULL, status TEXT NOT NULL, PRIMARY KEY (uid, club))")
try:   # upgrade an older events.db that was created before end times existed
    _events_run("ALTER TABLE ev_items ADD COLUMN finish TEXT NOT NULL DEFAULT ''")
except sqlite3.OperationalError:
    pass   # column already exists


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

# ---------- Club recommendation algorithm ----------

def get_keywords(name):
    """Extract meaningful words from a club's name."""

    words = re.findall(r"[a-z0-9]+", name.lower())

    return {
        word for word in words
        if word not in STOP_WORDS and len(word) > 2
    }


def get_interests(name):
    """Identify broader interests associated with a club."""

    name = name.lower()
    interests = set()

    for interest, keywords in INTERESTS.items():
        for keyword in keywords:

            # Match whole words instead of partial words
            pattern = r"\b" + re.escape(keyword) + r"\b"

            if re.search(pattern, name):
                interests.add(interest)
                break

    return interests


def club_features(club):
    """Extract the features used for recommendations."""

    return {
        "category": club["cat"],
        "keywords": get_keywords(club["name"]),
        "interests": get_interests(club["name"])
    }


def calculate_score(candidate, selected):
    """Compare two clubs and calculate their similarity."""

    score = 0

    # 1. Category similarity
    same_category = (
        candidate["category"] == selected["category"]
    )

    if same_category:
        score += 5

    # 2. Shared meaningful words
    shared_words = (
        candidate["keywords"] & selected["keywords"]
    )

    score += 3 * len(shared_words)

    # 3. Shared broader interests
    shared_interests = (
        candidate["interests"] & selected["interests"]
    )

    score += 2 * len(shared_interests)

    return score, same_category, shared_words, shared_interests


def recommend_clubs(clubs, picks, statuses, limit=10):
    """Generate personalized club recommendations."""

    selected_ids = {p["id"] for p in picks}

    # Extract each club's features only once
    features = {
        club["id"]: club_features(club)
        for club in clubs
    }

    # Selected clubs that indicate positive interest
    selected = [
        club for club in clubs
        if club["id"] in selected_ids
        and statuses.get(club["id"]) != "out"
    ]

    if not selected:
        return []

    recommendations = []

    for candidate in clubs:

        cid = candidate["id"]

        # Do not recommend already selected or rejected clubs
        if cid in selected_ids or statuses.get(cid) == "out":
            continue

        total_score = 0
        matched_categories = set()
        matched_words = set()
        matched_interests = set()

        best_match = None
        best_score = 0

        # Compare candidate against every selected club
        for chosen in selected:

            score, same_cat, words, interests = calculate_score(
                features[cid],
                features[chosen["id"]]
            )

            status = statuses.get(chosen["id"], "interested")
            weight = STATUS_WEIGHTS.get(status, 1.0)

            weighted_score = score * weight
            total_score += weighted_score

            if same_cat:
                matched_categories.add(chosen["cat"])

            matched_words.update(words)
            matched_interests.update(interests)

            if weighted_score > best_score:
                best_score = weighted_score
                best_match = chosen["name"]

        # Do not recommend completely unrelated clubs
        if total_score == 0:
            continue

        # Generate personalized explanations
        reasons = []

        if matched_interests:
            reasons.append(
                "Matches your interest in "
                + ", ".join(sorted(matched_interests))
            )

        if matched_words:
            reasons.append(
                "Shared keywords: "
                + ", ".join(sorted(matched_words))
            )

        if matched_categories:
            reasons.append(
                "Similar category: "
                + ", ".join(sorted(matched_categories))
            )

        recommendations.append({
            "id": cid,
            "name": candidate["name"],
            "cat": candidate["cat"],
            "web": candidate["web"],
            "score": round(total_score, 2),
            "reasons": reasons,
            "similar_to": best_match
        })

    # Highest scores first; alphabetical order breaks ties
    recommendations.sort(
        key=lambda club: (-club["score"], club["name"].lower())
    )

    return recommendations[:limit]

def _events_uid():
    """Anonymous per-browser id sent by events.js. Swap for your login's user id if you add accounts."""
    uid = request.headers.get("X-User", "")
    if not re.fullmatch(r"[A-Za-z0-9-]{8,64}", uid):
        abort(400)
    return uid


def _events_valid_start(s):
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?", s):
        return False
    try:
        datetime.strptime(s, "%Y-%m-%dT%H:%M" if "T" in s else "%Y-%m-%d")
        return True
    except ValueError:
        return False


def _events_item(r):
    return {"id": r["id"], "kind": r["kind"], "title": r["title"], "start": r["start"], "end": r["finish"],
            "location": r["location"], "description": r["description"], "club": r["club"],
            "priority": r["priority"], "done": bool(r["done"])}


def _events_my_group_ids(uid):
    return {f"g{r['id']}" for r in _events_run("SELECT id FROM ev_groups WHERE uid=?", (uid,), fetch=True)}


@app.route("/")
def index():
    return redirect("/events")
    
@app.route("/events")
def events_page():
    return render_template("events.html")


@app.route("/api/state")
def api_state():
    uid = _events_uid()
    prof = _events_run("SELECT picks FROM ev_profiles WHERE uid=?", (uid,), fetch=True)
    picks = json.loads(prof[0]["picks"]) if prof else []
    groups = [{"id": f"g{r['id']}", "name": r["name"], "color": r["color"]}
              for r in _events_run("SELECT * FROM ev_groups WHERE uid=? ORDER BY id", (uid,), fetch=True)]
    items = [_events_item(r) for r in _events_run("SELECT * FROM ev_items WHERE uid=? ORDER BY start", (uid,), fetch=True)]
    statuses = {r["club"]: r["status"] for r in _events_run("SELECT club, status FROM ev_status WHERE uid=?", (uid,), fetch=True)}
    return jsonify({"clubs": _events_clubs(), "picks": picks, "groups": groups, "items": items, "statuses": statuses})

@app.route("/api/recommendations")
def api_recommendations():

    uid = _events_uid()

    # Retrieve the user's selected clubs
    prof = _events_run(
        "SELECT picks FROM ev_profiles WHERE uid=?",
        (uid,),
        fetch=True
    )

    picks = json.loads(prof[0]["picks"]) if prof else []

    # Retrieve the user's club status labels
    statuses = {
        r["club"]: r["status"]
        for r in _events_run(
            "SELECT club, status FROM ev_status WHERE uid=?",
            (uid,),
            fetch=True
        )
    }

    clubs = _events_clubs()

    recommendations = recommend_clubs(
        clubs,
        picks,
        statuses
    )

    return jsonify(recommendations)


@app.route("/api/picks", methods=["PUT"])
def api_picks():
    uid = _events_uid()
    data = request.get_json(silent=True) or {}
    valid = {c["id"] for c in _events_clubs()}
    picks = []
    for p in (data.get("picks") or [])[:15]:
        if isinstance(p, dict) and p.get("id") in valid and re.fullmatch(r"#[0-9a-fA-F]{6}", str(p.get("color", ""))):
            picks.append({"id": p["id"], "color": p["color"]})
    _events_run("INSERT INTO ev_profiles (uid, picks) VALUES (?, ?) "
                "ON CONFLICT(uid) DO UPDATE SET picks=excluded.picks", (uid, json.dumps(picks)))
    return jsonify(picks)


@app.route("/api/status", methods=["PUT"])
def api_status():
    """Save a tracking label (interested / applying / in / out) for one club or group."""
    uid = _events_uid()
    d = request.get_json(silent=True) or {}
    club, status = str(d.get("club", "")), d.get("status")
    if status not in EVENTS_STATUSES or (club not in _events_my_group_ids(uid) and club not in {c["id"] for c in _events_clubs()}):
        return jsonify({"error": "Unknown club or label."}), 400
    _events_run("INSERT INTO ev_status (uid, club, status) VALUES (?, ?, ?) "
                "ON CONFLICT(uid, club) DO UPDATE SET status=excluded.status", (uid, club, status))
    return jsonify({"club": club, "status": status})


@app.route("/api/groups", methods=["POST"])
def api_group_add():
    uid = _events_uid()
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()[:60]
    color = str(data.get("color", ""))
    if not name or not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
        return jsonify({"error": "Give the group a name and a color."}), 400
    gid = _events_run("INSERT INTO ev_groups (uid, name, color) VALUES (?, ?, ?)", (uid, name, color))
    return jsonify({"id": f"g{gid}", "name": name, "color": color})


@app.route("/api/groups/<gid>", methods=["DELETE"])
def api_group_delete(gid):
    uid = _events_uid()
    m = re.fullmatch(r"g(\d+)", gid)
    if not m:
        abort(404)
    _events_run("DELETE FROM ev_items WHERE uid=? AND club=?", (uid, gid))
    _events_run("DELETE FROM ev_status WHERE uid=? AND club=?", (uid, gid))
    _events_run("DELETE FROM ev_groups WHERE uid=? AND id=?", (uid, int(m.group(1))))
    return jsonify({"ok": True})


@app.route("/api/items", methods=["POST"])
def api_item_add():
    uid = _events_uid()
    d = request.get_json(silent=True) or {}
    kind = d.get("kind")
    title = str(d.get("title", "")).strip()[:120]
    start = str(d.get("start", ""))
    end = str(d.get("end", "")) if kind == "event" else ""
    club = str(d.get("club", ""))
    location = str(d.get("location", "")).strip()[:120] if kind == "event" else ""
    description = str(d.get("description", "")).strip()[:300]
    try:
        priority = int(d.get("priority", 2))
    except (TypeError, ValueError):
        priority = 2
    if kind not in ("event", "deadline") or not title or priority not in (1, 2, 3) or not _events_valid_start(start):
        return jsonify({"error": "Please fill in a name and a valid date."}), 400
    if end:
        if "T" not in start or "T" not in end or not _events_valid_start(end) or end[:10] != start[:10]:
            return jsonify({"error": "An end time needs a start time on the same date."}), 400
        if end <= start:
            return jsonify({"error": "The end time must be after the start time."}), 400
    if club not in _events_my_group_ids(uid) and club not in {c["id"] for c in _events_clubs()}:
        return jsonify({"error": "Pick a club or group first."}), 400
    iid = _events_run(
        "INSERT INTO ev_items (uid, kind, title, start, finish, location, description, club, priority) VALUES (?,?,?,?,?,?,?,?,?)",
        (uid, kind, title, start, end, location, description, club, priority))
    return jsonify({"id": iid, "kind": kind, "title": title, "start": start, "end": end, "location": location,
                    "description": description, "club": club, "priority": priority, "done": False})


@app.route("/api/items/<int:iid>", methods=["PATCH", "DELETE"])
def api_item_edit(iid):
    uid = _events_uid()

    rows = _events_run(
        "SELECT * FROM ev_items WHERE id=? AND uid=?",
        (iid, uid), fetch=True
    )

    if not rows:
        return jsonify({"error": "Item not found."}), 404

    if request.method == "DELETE":
        _events_run(
            "DELETE FROM ev_items WHERE id=? AND uid=?",
            (iid, uid)
        )
        return jsonify({"ok": True})

    d = request.get_json(silent=True) or {}
    old = rows[0]

    kind = d.get("kind", old["kind"])
    title = str(d.get("title", old["title"])).strip()[:120]
    start = str(d.get("start", old["start"]))
    end = str(d.get("end", old["finish"])) if kind == "event" else ""
    club = str(d.get("club", old["club"]))
    location = str(d.get("location", old["location"])).strip()[:120] if kind == "event" else ""
    description = str(d.get("description", old["description"])).strip()[:300]
    done = 1 if d.get("done", old["done"]) else 0

    try:
        priority = int(d.get("priority", old["priority"]))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid priority."}), 400

    if (
        kind not in ("event", "deadline")
        or not title
        or priority not in (1, 2, 3)
        or not _events_valid_start(start)
    ):
        return jsonify({"error": "Please enter valid event details."}), 400

    if end:
        if (
            "T" not in start
            or "T" not in end
            or not _events_valid_start(end)
            or end[:10] != start[:10]
        ):
            return jsonify({"error": "Start and end must be on the same date."}), 400

        if end <= start:
            return jsonify({"error": "End time must be after start time."}), 400

    if (
        club not in _events_my_group_ids(uid)
        and club not in {c["id"] for c in _events_clubs()}
    ):
        return jsonify({"error": "Pick a valid club or group."}), 400

    _events_run(
        """UPDATE ev_items
           SET kind=?, title=?, start=?, finish=?,
               location=?, description=?, club=?,
               priority=?, done=?
           WHERE id=? AND uid=?""",
        (
            kind, title, start, end, location,
            description, club, priority, done,
            iid, uid
        )
    )

    updated = _events_run(
        "SELECT * FROM ev_items WHERE id=? AND uid=?",
        (iid, uid), fetch=True
    )[0]

    return jsonify(_events_item(updated))



