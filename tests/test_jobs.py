import json
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import Mock, patch

import jobs


class JobChecks(unittest.TestCase):
    def setUp(self):
        self.data = jobs.read_js(jobs.OUTPUT, jobs.PREFIX)
        self.feeds = Mock(today=date(2027, 1, 21))

    def test_stored_data(self):
        for source, record in self.data.items():
            jobs.validate(source, record["rows"])
        self.assertEqual(self.data["naukri"]["combined"]["junior"], -.5)
        self.assertNotIn("2026-11", self.data["naukri"]["rows"])
        self.assertEqual(max(self.data["old"]["rows"]), "2024-06")
        self.assertEqual(min(self.data["new"]["rows"]), "2025-04")
        self.assertIn("2025-07", self.data["epfo"]["rows"])

    def test_signed_rates_and_known_gap(self):
        rows = {k:v for k,v in self.data["naukri"]["rows"].items() if k <= "2026-10"}
        rows["2026-12"] = dict(rows["2026-10"], junior=0, senior=-1)
        jobs.validate("naukri", rows)
        rows["2026-11"] = rows["2026-12"]
        with self.assertRaises(ValueError):
            jobs.validate("naukri", rows)

    def test_reject_bad_growth(self):
        levels = " ".join(map(str, range(100,113)))
        self.assertEqual(jobs.index_growth(["IT " + levels + " ↑12%"], "IT"), 12)
        with self.assertRaises(ValueError):
            jobs.index_growth(["IT " + levels + " ↑7%"], "IT")

    def test_verification_failure_is_retried(self):
        self.feeds.fetch.return_value = '<a href="/pdfs/News_Events_pdfs/Naukri-Jobspeak-December-2026.pdf">'
        report = self.data["naukri"]
        report["latestReport"] = "2026-11"
        report["rows"] = {k:v for k,v in report["rows"].items() if k <= "2026-10"}
        with patch("jobs.urlopen"), patch("jobs.parse_report", side_effect=ValueError):
            self.assertEqual(jobs.check_naukri(report, self.feeds), "review")
            self.assertNotIn("2026-12", report["rows"])
        with patch("jobs.urlopen"), patch("jobs.parse_report", return_value=report["rows"]["2026-10"]):
            self.assertEqual(jobs.check_naukri(report, self.feeds), "updated")
            self.assertIn("2026-12", report["rows"])

    def test_misdated_epfo_tile_uses_document_date(self):
        self.feeds.fetch.return_value = ('<a href="/x/September-2025.pdf">'
                                         '<a href="/x/February-2021.pdf">October 2025</a>')
        self.assertEqual(jobs.check_epfo(self.feeds), "paused")
        self.feeds.fetch.return_value += '<a href="/x/January-2027.pdf">'
        self.assertEqual(jobs.check_epfo(self.feeds), "review")

    def test_unavailable_sources_keep_last_success(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "test.js"
            path.write_text(jobs.PREFIX + json.dumps(self.data))
            self.feeds.fetch.side_effect = TimeoutError()
            with patch("builtins.print"):
                jobs.refresh_jobs(path, self.feeds.today, self.feeds)
            after = jobs.read_js(path, jobs.PREFIX)
            for key in ("naukri", "epfo", "new"):
                self.assertEqual(after[key]["state"], "failed")
                self.assertEqual(after[key]["checked"], self.data[key]["checked"])
                self.assertEqual(after[key]["rows"], self.data[key]["rows"])
