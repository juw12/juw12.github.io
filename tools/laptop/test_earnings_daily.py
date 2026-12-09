"""Checks of the laptop half's own reading, with no network: python tools/laptop/test_earnings_daily.py"""
import datetime
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import earnings_daily as daily

NOW = datetime.datetime(2026, 12, 9, 16, 40, tzinfo=daily.WIB)
QUEUE = {"items": [
    {"id": "a", "kind": "first", "not_before": "2026-12-09T09:00:00+07:00"},
    {"id": "b", "kind": "first", "not_before": "2026-12-09T11:00:00+07:00"},
    {"id": "c", "kind": "follow-up", "not_before": "2026-12-09T16:00:00+07:00"},
    {"id": "d", "kind": "first", "not_before": "2026-12-09T12:00:00+07:00"},
    {"id": "e", "kind": "first", "not_before": "2026-12-10T09:00:00+07:00"},
    {"id": "count", "kind": "report", "not_before": "2026-12-09T09:00:00+07:00"},
]}
STATE = {
    "a": {"state": "sent", "at": "2026-12-09T09:06:00+07:00"},
    "d": {"state": "already-written", "why": "in Sent"},
    "old": {"state": "sent", "at": "2026-12-08T19:05:40+07:00", "came_back": "answered"},
    "_watch": {"state": "watched", "at": "2026-12-09T09:06:00+07:00"},
}


class Reading(unittest.TestCase):
    def test_the_outbox_of_today(self):
        counts = daily.outbox_counts(QUEUE, STATE, NOW)
        self.assertEqual((counts["planned_today"], counts["left_today"], counts["settled_without_sending"]), (4, 1, 1))
        self.assertEqual(counts["late"], ["b"])  # c is only 40 minutes late, d was settled, e is tomorrow
        self.assertEqual(counts["answered"], ["old"])
        self.assertEqual(counts["sent_in_all"], 2)

    def test_nothing_is_late_at_night(self):
        night = NOW.replace(hour=22)
        self.assertEqual(daily.outbox_counts(QUEUE, STATE, night)["late"], [])

    def test_visits_are_kept_and_counted(self):
        kept = daily.merge_visits(
            {"2020-01-01": {"x": [1, 1]}, "2026-12-08": {"goalie": [9, 4]}},
            {"2026-12-08": {"goalie": [12, 5], "cairn": [3, 2]}, "2026-12-07": {"cairn": [1, 1]}},
            datetime.date(2026, 12, 9),
        )
        self.assertNotIn("2020-01-01", kept)
        self.assertEqual(daily.people_on(kept, datetime.date(2026, 12, 8)), (7, [("goalie", 5), ("cairn", 2)]))
        self.assertEqual(daily.week(kept, datetime.date(2026, 12, 8)), 8)

    def test_problems(self):
        counts = daily.outbox_counts(QUEUE, STATE, NOW)
        fine_check = {"ok": True, "checked_at": "2026-12-09T16:31:00+07:00"}
        sponsors = {"at": "2026-12-09T16:20:00+07:00"}
        found = daily.problems_of(counts, sponsors, fine_check, {"Outbox trigger": "0", "hone-status-push": "1"}, NOW)
        self.assertEqual(len(found), 2)
        self.assertIn("have not left", found[0])
        self.assertIn("hone-status-push", found[1])
        counts["late"] = []
        old = daily.problems_of(counts, {"at": "2026-12-09T09:20:00+07:00"}, {"ok": False, "problems": ["x"], "checked_at": "2026-12-07T06:30:00+07:00"}, {}, NOW)
        self.assertEqual(len(old), 3)
        self.assertEqual(len(daily.problems_of(counts, None, None, {}, NOW)), 2)

    def test_a_problem_is_queued_once_and_again_when_it_returns(self):
        said, state = [], {}
        add = lambda line: said.append(line) or True
        self.assertEqual(daily.queue_new_problems(["p1", "p2"], state, NOW, add), ["p1", "p2"])
        self.assertEqual(daily.queue_new_problems(["p1", "p2"], state, NOW, add), [])
        self.assertEqual(daily.queue_new_problems(["p2"], state, NOW, add), [])
        self.assertEqual(daily.queue_new_problems(["p1", "p2"], state, NOW, add), ["p1"])
        self.assertEqual(len(said), 3)
        self.assertTrue(all("#queue #auto" in line for line in said))

    def test_a_problem_that_could_not_be_queued_is_tried_again(self):
        state = {}
        self.assertEqual(daily.queue_new_problems(["p1"], state, NOW, lambda line: False), [])
        self.assertEqual(daily.queue_new_problems(["p1"], state, NOW, lambda line: True), ["p1"])

    def test_the_row_and_the_mail_lines(self):
        counts = daily.outbox_counts(QUEUE, STATE, NOW)
        day = datetime.date(2026, 12, 7)
        row = daily.log_row("2026-12-09", "Rp 0 / USD 0", {"monthly_sponsors": 0, "one_time_payments": 0}, day, 7, [("goalie", 5), ("cairn", 2)], counts, [])
        self.assertEqual(row, "| 2026-12-09 | Rp 0 / USD 0 | 0 monthly, 0 one-time | 07 Dec: 7 (goalie 5, cairn 2) | 1 / 4 | 1 | all fine |")
        lines = daily.lines_for_mail(day, 7, [("goalie", 5)], 30, 20, {"ok": True, "apps": {"named_on_the_pass_page": 39}, "checked_at": "2026-12-09T16:31:00+07:00"}, ["x"])
        self.assertIn("on Mon 07 Dec: 7 (goalie 5)", lines[0])
        self.assertIn("30 people, the 7 days before: 20", lines[1])
        self.assertIn("16:31", lines[2])
        self.assertIn("    - x", lines)

    def test_the_newest_day_github_has_counted(self):
        kept = {"2026-12-07": {"goalie": [9, 4]}}
        self.assertEqual(daily.last_counted_day(kept, datetime.date(2026, 12, 9)), datetime.date(2026, 12, 7))
        self.assertEqual(daily.last_counted_day({}, datetime.date(2026, 12, 9)), datetime.date(2026, 12, 8))

    def test_a_task_that_runs_or_could_not_be_read_is_not_a_problem(self):
        counts = daily.outbox_counts(QUEUE, STATE, NOW.replace(hour=22))
        tasks = {"GitHub runner job-digest": "running", "Outbox trigger": "unknown", "x": "2147946720", "gone": "missing"}
        found = daily.problems_of(counts, {"at": "2026-12-09T21:20:00+07:00"}, {"ok": True, "checked_at": "2026-12-09T16:31:00+07:00"}, tasks, NOW.replace(hour=22))
        self.assertEqual(found, ["the task 'gone' ended with missing"])


if __name__ == "__main__":
    unittest.main()
