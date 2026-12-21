from datetime import date
from unittest import TestCase
from unittest.mock import Mock
import json

from refresh import Feeds, INDICATORS, validate


class SearchAndResearchTests(TestCase):
    def setUp(self):
        self.today = date(2026, 12, 21)
        self.feeds = Feeds(self.today)
        self.items = {i.key: i for i in INDICATORS}

    def test_publication_years(self):
        response = {"group_by": [{"key": str(y), "count": y - 2000} for y in range(2020, 2028)]}
        self.feeds.fetch = Mock(return_value=json.dumps(response))
        ai = self.items["aiWorks"]
        points = validate(ai, self.feeds.observations(ai, {}), {}, self.today)
        self.assertEqual(max(points), "2026-12")
        self.assertNotIn("2027-12", points)
        # The exception for OpenAlex never leaks into ordinary annual data.
        other = validate(self.items["internet"], points.items(), {}, self.today)
        self.assertEqual(max(other), "2025-12")

    def test_referral_denominator(self):
        self.feeds.fetch = Mock(return_value=(
            '"Date","Search","Social","AI Chatbot"\n'
            '2025-03,0,0,0\n2026-12,98,1.8,.2\n2026-11,98.03,1.96,.01\n'
            '2026-10,97,3,0\n'))
        result = dict(self.feeds.observations(self.items["searchReferrals"], {}))
        self.assertEqual(set(result), {"2026-11", "2026-10"})
        self.assertAlmostEqual(result["2026-11"], 100 / 98.03)
        self.assertEqual(result["2026-10"], 0)
        self.assertIn("region_hidden=IN", self.feeds.fetch.call_args.args[0])

    def test_invalid_referral_shares(self):
        for row in ["0,0,0", "99,10,1", "0,99,1", "95,-1,6", "95,5,NaN"]:
            feed = Feeds(self.today)
            feed.fetch = Mock(return_value="Date,Search,Social,AI Chatbot\n2026-11," + row)
            with self.assertRaises(ValueError):
                feed.referrals()

    def test_research_percentages_store_the_two_different_denominators(self):
        def counts(ref, worldwide=False):
            return {2026: 403300 if worldwide else 24090 if ref else 581802}
        self.feeds.research = counts
        for key, expected in [("aiShare", 581802), ("aiGlobal", 403300)]:
            item = self.items[key]
            self.assertEqual(self.feeds.research_ratios(item)["2026-12"], [24090, expected])
            self.assertAlmostEqual(dict(self.feeds.observations(item, {}))["2026-12"],
                                   24090 / expected * 100)

    def test_year_rollover_moves_provisional_marker(self):
        import tempfile
        from pathlib import Path
        import refresh
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "research.js"
            for year in (2026, 2027):
                today = date(year, 2, 1)
                feed = Feeds(today)
                feed.fetch = Mock(return_value=json.dumps({"group_by": [
                    {"key": str(y), "count": 20} for y in range(2020, 2029)]}))
                refresh.refresh(path, today, [self.items["aiWorks"]], feed)
                saved = refresh.read_js(path, refresh.PREFIX)["series"]["aiWorks"]
                self.assertEqual(saved["provisional"], f"{year}-12")
                self.assertEqual(saved["provisional"], max(saved["points"]))
