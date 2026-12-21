import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

import refresh


class DataTests(unittest.TestCase):
    def setUp(self):
        self.today = date(2026, 12, 21)
        self.indicators = [refresh.Indicator(key, key, "Society", "npci", key, "%", "")
                           for key in ("one", "two")]
        self.points = [(f"{year}-{month:02}", month) for year in (2025, 2026)
                       for month in range(1, 13) if year == 2025 or month <= 10]
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "data.js"

    def run_check(self, one, two, today=None):
        class TestFeeds:
            def observations(self, item, old):
                rows = one if item.key == "one" else two
                if isinstance(rows, Exception):
                    raise rows
                return rows
        with patch("sys.stderr"):
            refresh.refresh(self.path, today or self.today, self.indicators, TestFeeds())
        return refresh.read_js(self.path, refresh.PREFIX)

    def test_snapshot(self):
        data = refresh.read_js(refresh.OUTPUT, refresh.PREFIX)
        series = data["series"]
        keys = [item.key for item in refresh.INDICATORS]
        self.assertEqual(len(keys), len(set(keys)))
        self.assertEqual(set(keys), series.keys() | set(data["failed"]))
        self.assertTrue(set(series).issubset(keys))
        for item in refresh.INDICATORS:
            if item.key in series:
                row = series[item.key]
                points = row["points"]
                self.assertEqual(row["step"], item.step)
                self.assertEqual(points, refresh.validate(item, points.items(), points, refresh.TODAY))
                self.assertLessEqual(row["changed"], row["checked"])
                self.assertLessEqual(row["checked"], data["checked"])

    def test_closed_periods(self):
        result = self.run_check(self.points + [("2026-11", 11), ("2026-12", 12)], self.points)
        self.assertEqual(max(result["series"]["one"]["points"]), "2026-11")

    def test_reject_bad_feeds(self):
        bad = [[], self.points * 2, self.points[1:], self.points[:-1],
               self.points[:4] + self.points[5:], self.points + [("2026-11", 101)],
               self.points + [("2026-11", float("nan"))], [(p, v / 1000) for p, v in self.points]]
        for pairs in bad:
            with self.subTest(pairs=pairs), self.assertRaises(ValueError):
                refresh.validate(self.indicators[0], pairs, dict(self.points), self.today)

    def test_bad_sibling_does_not_block_good_series_and_retries(self):
        old = self.run_check(self.points, self.points, date(2026, 12, 14))
        latest = self.points + [("2026-11", 11)]
        result = self.run_check([], latest)
        self.assertEqual(result["failed"], ["one"])
        self.assertEqual(result["series"]["one"], old["series"]["one"])
        self.assertEqual(result["series"]["two"]["points"], dict(latest))
        recovered = self.run_check(latest, latest, date(2026, 12, 28))
        self.assertEqual(recovered["failed"], [])
        self.assertEqual(recovered["unchanged"], ["two"])
        self.assertEqual(recovered["series"]["two"]["changed"], "2026-12-21")
        self.assertEqual(recovered["series"]["one"]["changed"], "2026-12-28")
        self.assertEqual(recovered["series"]["two"]["checked"], "2026-12-28")

    def test_all_offline_keep_history_and_mark_stale(self):
        old = self.run_check(self.points, self.points, date(2026, 12, 14))
        result = self.run_check(TimeoutError(), OSError())
        self.assertEqual(result["series"], old["series"])
        self.assertEqual(result["failed"], ["one", "two"])
        self.assertEqual(result["checked"], "2026-12-21")

    def test_first_run_and_overdue(self):
        result = self.run_check(OSError(), self.points[:-4])
        self.assertEqual(result["failed"], ["one"])
        self.assertEqual(result["overdue"], ["two"])
        self.assertNotIn("one", result["series"])
        self.assertFalse(refresh.overdue("2026-06", 3, self.today))
        self.assertFalse(refresh.overdue("2025-12", 12, self.today))
        self.assertTrue(refresh.overdue("2022-12", 12, self.today))

    def test_no_data_at_all(self):
        with self.assertRaises(RuntimeError):
            self.run_check(OSError(), OSError())
        self.assertFalse(self.path.exists())

    def test_time_budget(self):
        with patch("refresh.urlopen") as connect, self.assertRaises(TimeoutError):
            refresh.Feeds(self.today, seconds=0).fetch("https://example.org")
        connect.assert_not_called()

    def test_revisions_are_changes(self):
        self.run_check(self.points, self.points, date(2026, 12, 14))
        result = self.run_check(self.points, self.points[:-1] + [("2026-10", 99)])
        self.assertEqual(result["unchanged"], ["one"])
        self.assertEqual(result["series"]["two"]["changed"], "2026-12-21")

    def test_rate_limit_waits_and_recovers(self):
        error = refresh.HTTPError("https://example.org", 429, "Slow down", {"Retry-After": "12"}, None)
        with patch("refresh.urlopen") as connect, patch("refresh.time.sleep") as sleep:
            ok = connect.return_value
            ok.__enter__.return_value.read.return_value = b"ok"
            connect.side_effect = [error, ok]
            feeds = refresh.Feeds(self.today)
            self.assertEqual(feeds.fetch("https://example.org"), "ok")
            self.assertEqual(feeds.fetch("https://example.org"), "ok")
            sleep.assert_called_once_with(12)
            self.assertEqual(connect.call_count, 2)

    def test_long_retry_wait_is_deferred(self):
        error = refresh.HTTPError("https://example.org", 429, "Slow down", {"Retry-After": "3600"}, None)
        with patch("refresh.urlopen", side_effect=error) as connect, patch("refresh.time.sleep") as sleep:
            feeds = refresh.Feeds(self.today)
            for _ in range(2):
                with self.assertRaises(OSError):
                    feeds.fetch("https://example.org")
            sleep.assert_not_called()
            connect.assert_called_once()
