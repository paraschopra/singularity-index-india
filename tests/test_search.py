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
