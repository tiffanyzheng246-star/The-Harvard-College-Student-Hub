import os
import csv
import json
import re
import sqlite3
from datetime import datetime, timedelta, time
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

@app.route("/smart-scheduler")
def smart_scheduler():
    return render_template("smart_scheduler.html")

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

# ==========================================
# SMART SCHEDULER
# ==========================================

def scheduler_minutes(start, end):
    return max(0, int((end - start).total_seconds() / 60))


def scheduler_subtract(slots, busy_start, busy_end):
    """Remove an occupied interval from available time."""

    result = []

    for start, end in slots:

        # No overlap
        if busy_end <= start or busy_start >= end:
            result.append((start, end))
            continue

        # Available time before the commitment
        if start < busy_start:
            result.append((start, busy_start))

        # Available time after the commitment
        if busy_end < end:
            result.append((busy_end, end))

    return result


def scheduler_capacity(slots, session, rest):
    """Calculate effective study time, accounting for breaks."""

    total = 0

    for start, end in slots:

        minutes = scheduler_minutes(start, end)

        # Each cycle consists of studying and resting
        cycles, remaining = divmod(minutes, session + rest)

        total += cycles * session
        total += min(remaining, session)

    return total


def scheduler_due(item):
    """Convert a deadline into an exact datetime."""

    value = item["start"]

    # Untimed deadlines are due at the end of the day
    if "T" not in value:
        return datetime.fromisoformat(value) + timedelta(days=1)

    return datetime.fromisoformat(value)


def scheduler_score(task, now, slots, session, rest):
    """Rank tasks by importance, urgency and workload."""

    priority_points = {
        1: 10,
        2: 5,
        3: 1
    }

    priority = priority_points.get(task["priority"], 5)

    days = max(
        0,
        (task["due"] - now).total_seconds() / 86400
    )

    urgency = 10 / (days + 1)

    workload = min(task["remaining"] / 60, 5)

    # Calculate available study time before this deadline
    before_due = []

    for start, end in slots:

        start = max(start, now)
        end = min(end, task["due"])

        if start < end:
            before_due.append((start, end))

    available = scheduler_capacity(
        before_due, session, rest
    )

    pressure = min(
        10,
        10 * task["remaining"] / max(available, 1)
    )

    return priority + urgency + workload + pressure


def generate_smart_schedule(
    items,
    week,
    earliest,
    latest,
    session,
    rest,
    estimates,
    weekends,
    meals,
    now
):

    # Normalize selected date to Monday
    monday = week - timedelta(days=week.weekday())

    week_end = monday + timedelta(days=7)

    # Consider deadlines up to one week beyond this week
    lookahead = week_end + timedelta(days=7)

    days = {}
    slots = []
    tasks = []

    # --------------------------------------
    # STEP 1: Establish daily working hours
    # --------------------------------------

    for i in range(7):

        day = monday + timedelta(days=i)
        key = day.date().isoformat()

        days[key] = {
            "date": key,
            "blocks": [],
            "available": 0,
            "scheduled": 0
        }

        start = datetime.combine(day.date(), earliest)
        end = datetime.combine(day.date(), latest)

        start = max(start, now)

        if not weekends and i >= 5:
            continue

        if start < end:
            slots.append((start, end))

    # --------------------------------------
    # STEP 2: Block out existing events
    # --------------------------------------

    for item in items:

        if item["kind"] != "event":
            continue

        start = datetime.fromisoformat(item["start"])

        if "T" not in item["start"]:

            # Untimed events are treated as all-day events
            end = start + timedelta(days=1)

        elif item.get("end"):

            end = datetime.fromisoformat(item["end"])

        else:

            # Default duration for events without an end time
            end = start + timedelta(hours=1)

        if end <= monday or start >= week_end:
            continue

        slots = scheduler_subtract(slots, start, end)

        # Display events on their corresponding days
        for key in days:

            day_start = datetime.fromisoformat(key)
            day_end = day_start + timedelta(days=1)

            a = max(start, day_start)
            b = min(end, day_end)

            if a < b:

                days[key]["blocks"].append({
                    "title": item["title"],
                    "type": "event",
                    "start": a.isoformat(),
                    "end": b.isoformat()
                })

    # --------------------------------------
    # STEP 3: Protect meal times
    # --------------------------------------

    if meals:

        for key in days:

            day = datetime.fromisoformat(key)

            for hour, title in [
                (12, "Lunch"),
                (18, "Dinner")
            ]:

                start = day + timedelta(hours=hour)
                end = start + timedelta(hours=1)

                work_start = datetime.combine(
                    day.date(), earliest
                )

                work_end = datetime.combine(
                    day.date(), latest
                )

                start = max(start, work_start, now)
                end = min(end, work_end)

                if start >= end:
                    continue

                # Only display meal blocks in free intervals
                for a, b in slots:

                    meal_start = max(a, start)
                    meal_end = min(b, end)

                    if meal_start < meal_end:

                        days[key]["blocks"].append({
                            "title": title,
                            "type": "meal",
                            "start": meal_start.isoformat(),
                            "end": meal_end.isoformat()
                        })

                slots = scheduler_subtract(
                    slots, start, end
                )

    slots.sort()

    # --------------------------------------
    # STEP 4: Calculate available study time
    # --------------------------------------

    for start, end in slots:

        key = start.date().isoformat()

        days[key]["available"] += scheduler_capacity(
            [(start, end)], session, rest
        )

    total_available = sum(
        day["available"] for day in days.values()
    )

    # --------------------------------------
    # STEP 5: Retrieve unfinished deadlines
    # --------------------------------------

    for item in items:

        if item["kind"] != "deadline" or item["done"]:
            continue

        due = scheduler_due(item)

        if due <= max(monday, now) or due > lookahead:
            continue

        # Estimates are supplied in minutes
        remaining = estimates.get(str(item["id"]), 60)

        if remaining <= 0:
            continue

        tasks.append({
            "id": item["id"],
            "title": item["title"],
            "priority": item["priority"],
            "due": due,
            "remaining": remaining,
            "allocated": 0
        })

        # Display the actual deadline on the calendar
        key = item["start"][:10]

        if key in days:

            days[key]["blocks"].append({
                "title": item["title"],
                "type": "deadline",
                "start": item["start"],
                "end": None
            })

    # --------------------------------------
    # STEP 6: Allocate study sessions
    # --------------------------------------

    for index, (slot_start, slot_end) in enumerate(slots):

        cursor = slot_start

        while cursor < slot_end:

            eligible = [
                task for task in tasks
                if task["remaining"] > 0
                and task["due"] > cursor
            ]

            if not eligible:
                break

            remaining_slots = [
                (cursor, slot_end),
                *slots[index + 1:]
            ]

            # Recalculate rankings as the schedule fills
            eligible.sort(
                key=lambda task: (
                    -scheduler_score(
                        task,
                        cursor,
                        remaining_slots,
                        session,
                        rest
                    ),
                    task["due"],
                    task["priority"],
                    task["id"]
                )
            )

            task = eligible[0]

            # Protect earlier deadlines from being crowded out
            for other in eligible:

                if other["due"] >= task["due"]:
                    continue

                before_due = []

                for a, b in remaining_slots:

                    b = min(b, other["due"])

                    if a < b:
                        before_due.append((a, b))

                capacity = scheduler_capacity(
                    before_due, session, rest
                )

                if capacity - other["remaining"] < session + rest:
                    task = other
                    break

            # Limit session length by availability and deadline
            duration = min(
                session,
                task["remaining"],
                scheduler_minutes(cursor, slot_end),
                scheduler_minutes(cursor, task["due"])
            )

            if duration <= 0:
                break

            end = cursor + timedelta(minutes=duration)

            key = cursor.date().isoformat()

            days[key]["blocks"].append({
                "title": task["title"],
                "type": "study",
                "start": cursor.isoformat(),
                "end": end.isoformat(),
                "minutes": duration,
                "priority": task["priority"],
                "task_id": task["id"]
            })

            task["remaining"] -= duration
            task["allocated"] += duration

            days[key]["scheduled"] += duration

            cursor = end

            # Insert a break before another study session
            if rest > 0 and cursor < slot_end:

                break_end = min(
                    cursor + timedelta(minutes=rest),
                    slot_end
                )

                if any(
                    t["remaining"] > 0
                    and t["due"] > break_end
                    for t in tasks
                ) and break_end < slot_end:

                    days[key]["blocks"].append({
                        "title": "Study break",
                        "type": "break",
                        "start": cursor.isoformat(),
                        "end": break_end.isoformat()
                    })

                cursor = break_end

    # --------------------------------------
    # STEP 7: Return recommended schedule
    # --------------------------------------

    for day in days.values():

        day["blocks"].sort(
            key=lambda block: block["start"]
        )

    return {
        "week": monday.date().isoformat(),
        "week_end": (
            week_end - timedelta(days=1)
        ).date().isoformat(),

        "available": total_available,

        "scheduled": sum(
            day["scheduled"] for day in days.values()
        ),

        "days": list(days.values())
    }

@app.route("/api/smart-schedule", methods=["POST"])
def api_smart_schedule():

    uid = _events_uid()

    data = request.get_json(silent=True) or {}

    try:

        week = datetime.strptime(
            data["week"], "%Y-%m-%d"
        )

        earliest = time.fromisoformat(data["earliest"])
        latest = time.fromisoformat(data["latest"])

        session = int(data.get("session", 60))
        rest = int(data.get("rest", 15))

        now = datetime.fromisoformat(data["now"])

        if now.tzinfo is not None:
            raise ValueError()

        estimates = {
            str(key): int(value)
            for key, value in data.get("estimates", {}).items()
        }

        if earliest >= latest:
            return jsonify({
                "error": "Latest working time must be after earliest."
            }), 400

        if not 15 <= session <= 180:
            raise ValueError()

        if not 0 <= rest <= 60:
            raise ValueError()

        if any(
            value < 0 or value > 60000
            for value in estimates.values()
        ):
            raise ValueError()

    except (ValueError, KeyError, TypeError, AttributeError):

        return jsonify({
            "error": "Invalid scheduling preferences."
        }), 400

    # Retrieve existing events and deadlines
    rows = _events_run(
        "SELECT * FROM ev_items WHERE uid=?",
        (uid,),
        fetch=True
    )

    items = [
        _events_item(row)
        for row in rows
    ]

    result = generate_smart_schedule(
        items,
        week,
        earliest,
        latest,
        session,
        rest,
        estimates,
        data.get("weekends", True),
        data.get("meals", True),
        now
    )

    return jsonify(result)