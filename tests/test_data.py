import json
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

import refresh


class DataTests(unittest.TestCase):
    def setUp(self):
        self.points = [(f"2024-{m:02}", m) for m in range(1, 9)]

    def test_snapshot(self):
        series = refresh.read_snapshot()
        self.assertEqual(len(series), 21)
        for key, row in series.items():
            points = row["points"]
            self.assertEqual(points, refresh.validate(key, points.items(), row["step"], points))
            self.assertGreater(len(points), 12 // row["step"])

    def test_closed_periods(self):
        result = refresh.validate("example", self.points, 1, {}, date(2024, 7, 31))
        self.assertEqual(max(result), "2024-06")

    def test_reject_bad_feeds(self):
        bad = [[], self.points * 2, self.points[1:], self.points[:-1],
               self.points[:4] + self.points[5:], self.points + [("2024-09", 101)],
               self.points + [("2024-09", float("nan"))]]
        for observations in bad:
            with self.subTest(observations=observations), self.assertRaises(ValueError):
                refresh.validate("clean", observations, 1, dict(self.points))

    def test_failed_group_retains_every_series(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "data.js"
            old = {"step": 1, "checked": "2024-09-01", "points": dict(self.points)}
            path.write_text(refresh.PREFIX + json.dumps({"series": dict(a=old, b=old, c=old)}))
            groups = [("bad", 1, lambda: {"a": self.points, "b": []}),
                      ("ok", 1, lambda: {"c": self.points})]
            with patch("sys.stderr"), patch.object(refresh, "sources", return_value=groups):
                self.assertEqual(refresh.refresh(path), ["bad"])
            result = refresh.read_snapshot(path)
            self.assertEqual(result["a"], old)
            self.assertEqual(result["b"], old)
            self.assertEqual(result["c"]["checked"], str(refresh.TODAY))

    def test_total_failure_does_not_overwrite(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "data.js"
            path.write_text(refresh.OUTPUT.read_text())
            with patch("sys.stderr"), patch.object(refresh, "sources", return_value=[("bad", 1, lambda: {"a": []})]):
                with self.assertRaises(RuntimeError):
                    refresh.refresh(path)
            self.assertEqual(path.read_text(), refresh.OUTPUT.read_text())
