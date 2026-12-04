import unittest
from datetime import datetime, timezone
from unittest.mock import patch

from events_scraper import _events_from_jsonld
import app


class EventJsonLdTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 1, 1, tzinfo=timezone.utc)

    def test_extracts_upcoming_event_and_date_only_deadline(self):
        events = _events_from_jsonld([r"""
          {
            "@graph": [
              {"@type": "MusicEvent", "name": "Winter concert",
               "startDate": "2026-02-10T19:00:00-05:00",
               "location": {"@type": "Place", "name": "Sanders Theatre"},
               "url": "/concert"},
              {"@type": "Thing", "name": "Audition applications close",
               "applicationDeadline": "2026-02-15"}
            ]
          }
        """], "https://club.example/events", self.now)

        self.assertEqual(len(events), 2)
        self.assertEqual(events[0]["title"], "Winter concert")
        self.assertEqual(events[0]["location"], "Sanders Theatre")
        self.assertEqual(events[0]["url"], "https://club.example/concert")
        self.assertEqual(events[1]["kind"], "Deadline")
        self.assertEqual(events[1]["start"], "2026-02-15")
        self.assertTrue(events[1]["allDay"])

    def test_ignores_past_undated_and_cancelled_items(self):
        events = _events_from_jsonld([r"""
          [
            {"@type": "Event", "name": "Past event", "startDate": "2025-12-01"},
            {"@type": "Event", "name": "No date"},
            {"@type": "Event", "name": "Cancelled", "startDate": "2026-02-01",
             "eventStatus": "https://schema.org/EventCancelled"}
          ]
        """], "https://club.example/", self.now)

        self.assertEqual(events, [])

    @patch("app.find_upcoming_events")
    def test_api_adds_website_events(self, scrape):
        scrape.return_value = [{
            "title": "Open house",
            "start": "2026-02-01",
            "end": None,
            "location": "Cambridge",
            "url": "https://club.example/events/open-house",
            "kind": "Event",
            "allDay": True,
        }]
        club = next(c for c in app._events_clubs() if c["web"])

        response = app.app.test_client().get(f"/api/events?club={club['id']}")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()[0]["title"], "Open house")
        scrape.assert_called_once_with(club["web"])


if __name__ == "__main__":
    unittest.main()
