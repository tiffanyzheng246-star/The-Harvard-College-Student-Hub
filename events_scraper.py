"""Small, bounded scraper for explicitly dated club events and deadlines."""

import ipaddress
import json
import logging
import re
import socket
import threading
import time as clock
from datetime import date, datetime, time, timezone
from html.parser import HTMLParser
from urllib.error import URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


logger = logging.getLogger(__name__)
MAX_BYTES = 1_000_000
MAX_PAGES = 4
FETCH_TIMEOUT = 4
LINK_TERMS = ("event", "calendar", "deadline", "audition", "application", "register", "tickets", "performance")
CACHE_SECONDS = 900
_cache = {}
_cache_lock = threading.Lock()


def _public_http_url(url):
    """Reject non-HTTP URLs and hosts that resolve to non-public IP addresses."""
    try:
        parsed = urlsplit(url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username or parsed.password:
            return False
        addresses = socket.getaddrinfo(parsed.hostname, parsed.port or (443 if parsed.scheme == "https" else 80))
        return bool(addresses) and all(ipaddress.ip_address(item[4][0]).is_global for item in addresses)
    except (OSError, ValueError):
        return False


class _SafeRedirectHandler(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not _public_http_url(newurl):
            raise URLError("redirect to a non-public or unsupported URL was blocked")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class _PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.jsonld = []
        self.links = []
        self._script = False
        self._script_data = []
        self._anchor = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "script" and "ld+json" in attrs.get("type", "").lower():
            self._script = True
            self._script_data = []
        elif tag == "a" and attrs.get("href"):
            self._anchor = [attrs["href"], []]

    def handle_endtag(self, tag):
        if tag == "script" and self._script:
            self.jsonld.append("".join(self._script_data))
            self._script = False
        elif tag == "a" and self._anchor:
            self.links.append((self._anchor[0], "".join(self._anchor[1]).strip()))
            self._anchor = None

    def handle_data(self, data):
        if self._script:
            self._script_data.append(data)
        if self._anchor:
            self._anchor[1].append(data)


def _parse_date(value):
    if not isinstance(value, str) or not value.strip():
        return None
    raw = value.strip()
    try:
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw):
            parsed = datetime.combine(date.fromisoformat(raw), time.min, timezone.utc)
        else:
            parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed
    except ValueError:
        return None


def _event_objects(value):
    if isinstance(value, list):
        for item in value:
            yield from _event_objects(item)
    elif isinstance(value, dict):
        types = value.get("@type", [])
        if isinstance(types, str):
            types = [types]
        deadline = next((value.get(k) for k in ("applicationDeadline", "deadline", "validThrough") if value.get(k)), None)
        if any(str(t).lower().endswith("event") for t in types) or (deadline and (value.get("name") or value.get("title"))):
            yield value
        for key, child in value.items():
            if key not in ("location", "offers", "organizer", "performer", "publisher"):
                yield from _event_objects(child)


def _location_name(value):
    if isinstance(value, dict):
        return str(value.get("name") or "").strip()
    return str(value or "").strip()


def _events_from_jsonld(documents, page_url, now=None):
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    found = []
    seen = set()
    for document in documents:
        try:
            data = json.loads(document)
        except (json.JSONDecodeError, TypeError):
            logger.debug("Skipping invalid JSON-LD on %s", page_url)
            continue
        for item in _event_objects(data):
            is_deadline = not item.get("startDate")
            start = _parse_date(item.get("startDate") or item.get("applicationDeadline") or item.get("deadline") or item.get("validThrough"))
            title = str(item.get("name") or item.get("title") or "").strip()
            if not start or not title:
                continue
            if start.date() < now.date():
                continue
            if item.get("eventStatus") in ("https://schema.org/EventCancelled", "EventCancelled"):
                continue
            location = _location_name(item.get("location"))
            target = urljoin(page_url, str(item.get("url") or page_url))
            key = (title.casefold(), start.isoformat(), target)
            if key in seen:
                continue
            seen.add(key)
            end = _parse_date(item.get("endDate"))
            start_value = item.get("startDate") or item.get("applicationDeadline") or item.get("deadline") or item.get("validThrough")
            all_day = bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(start_value)))
            found.append({
                "title": title,
                "start": str(start_value) if all_day else start.isoformat(),
                "end": end.isoformat() if end else None,
                "location": location,
                "url": target,
                "kind": "Deadline" if is_deadline else "Event",
                "allDay": all_day,
            })
    return found


def _fetch_page(url):
    if not _public_http_url(url):
        raise ValueError("website URL is not public HTTP(S)")
    opener = build_opener(_SafeRedirectHandler())
    req = Request(url, headers={"User-Agent": "ClubEventsCalendar/1.0 (+public event discovery)"})
    with opener.open(req, timeout=FETCH_TIMEOUT) as response:
        content_type = response.headers.get_content_type()
        if content_type != "text/html":
            return "", response.geturl()
        body = response.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ValueError("website page exceeded the size limit")
        charset = response.headers.get_content_charset() or "utf-8"
        return body.decode(charset, errors="replace"), response.geturl()


def find_upcoming_events(website, now=None):
    """Read up to four same-site pages and return explicitly dated upcoming items."""
    if not website or not _public_http_url(website):
        return []
    with _cache_lock:
        cached = _cache.get(website)
        if cached and cached[0] > clock.monotonic():
            return [event.copy() for event in cached[1]]
    root_host = urlsplit(website).hostname
    pages = [website]
    visited = set()
    events = []
    while pages and len(visited) < MAX_PAGES:
        page_url = pages.pop(0)
        if page_url in visited:
            continue
        visited.add(page_url)
        try:
            html, final_url = _fetch_page(page_url)
            parser = _PageParser()
            parser.feed(html)
            events.extend(_events_from_jsonld(parser.jsonld, final_url, now))
            if len(visited) + len(pages) < MAX_PAGES:
                for href, label in parser.links:
                    candidate = urljoin(final_url, href)
                    parsed = urlsplit(candidate)
                    searchable = (label + " " + parsed.path).lower()
                    if (parsed.hostname == root_host and any(term in searchable for term in LINK_TERMS)
                            and candidate not in visited and candidate not in pages
                            and _public_http_url(candidate)):
                        pages.append(candidate)
                        if len(visited) + len(pages) >= MAX_PAGES:
                            break
        except (OSError, ValueError, URLError, UnicodeError) as exc:
            logger.warning("Could not read club events page %s: %s", page_url, exc)
    unique = {}
    for event in events:
        unique[(event["title"].casefold(), event["start"], event["url"])] = event
    result = sorted(unique.values(), key=lambda event: event["start"])
    with _cache_lock:
        if len(_cache) >= 512:
            _cache.pop(next(iter(_cache)))
        _cache[website] = (clock.monotonic() + CACHE_SECONDS, result)
    return [event.copy() for event in result]
