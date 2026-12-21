import unittest
from unittest.mock import Mock
from datetime import date

import refresh
from research import extract_tables, latest_report


class ResearchTests(unittest.TestCase):
    gdp = """2023-24 244767.81 28983909 0.84
2024-25* 276196.13 31807309 0.87
2025-26* 313007.02 34635638 0.90
5. *Estimated"""
    funding = """2023-24 117861.21(0.41) 48.15 126906.6(0.44) 51.85 244767.81(0.84)
2024-25* 124362.83(0.39) 45.03 151832.85(0.48) 54.97 276196.13(0.87)
2025-26* 131338.93(0.38) 41.96 181667.88(0.52) 58.04 313007.02(0.90)
4. * Estimated"""

    def test_discover_report(self):
        html = ('<a href="/Pdfs/ST%20INDICATORS%20TABLES%202025-26.pdf">'
                '<a href="Pdfs/ST INDICATORS TABLES 2022-23.pdf">')
        self.assertTrue(latest_report(html).endswith("2025-26.pdf"))

    def test_estimates_and_denominators(self):
        data, estimates = extract_tables(self.gdp, self.funding)
        self.assertEqual(estimates, ["2025-03", "2026-03"])
        self.assertEqual(data["intensity"]["2024-03"], .84)
        self.assertEqual(data["intensity"]["2026-03"], .90)
        self.assertEqual(data["spending"]["2026-03"], 313007.02)
        self.assertEqual(data["private"]["2026-03"], 58.04)

    def test_reject_inconsistent_tables(self):
        for error in (self.funding.replace("2024-25*", "2024-25"),
                      self.funding.replace("58.04", "0.52"),
                      self.funding.replace("244767.81", "245767.81"),
                      self.funding.replace("Estimated", "Provisional")):
            with self.subTest(error=error), self.assertRaises(ValueError):
                extract_tables(self.gdp, error)

    def test_global_share_uses_worldwide_ai_denominator(self):
        feeds = refresh.Feeds(date(2026, 12, 20))
        feeds.research = Mock(side_effect=[{2025: 20439}, {2025: 242927}])
        item = next(i for i in refresh.INDICATORS if i.key == "aiGlobal")
        rows = dict(feeds.observations(item, {}))
        self.assertAlmostEqual(rows["2025-12"], 8.413639, places=6)
        feeds.research.assert_called_with(item.ref, worldwide=True)

    def test_usage_periods_and_encoding(self):
        feeds = refresh.Feeds(date(2026, 12, 20))
        feeds.fetch = Mock(side_effect=[
            '[{"name":"AI_Diffusion_Q22026_Update.csv"}]',
            b'Economy,H1 2025 AI Diffusion,H2 2025 AI Diffusion,Q1 2026 AI Diffusion,Q2 2026 AI Diffusion\n'
            b'T\x9frkiye,13.4%,14.6%,17.4%,18.9%\nIndia,14.2%,15.7%,17.6%,18.5%\n'
        ])
        item = next(i for i in refresh.INDICATORS if i.key == "genAIUse")
        rows = list(feeds.observations(item, {}))
        self.assertEqual(refresh.validate(item, rows, {}, feeds.today),
                         {"2025-06": 14.2, "2025-12": 15.7, "2026-03": 17.6, "2026-06": 18.5})
        with self.assertRaises(ValueError):
            refresh.validate(item, rows[:2] + rows[3:] + [("2026-09", 20)], {}, feeds.today)

    def test_only_github_listing_gets_workflow_auth(self):
        from unittest.mock import patch
        feeds = refresh.Feeds(date(2026, 12, 20))
        with patch.dict("os.environ", GITHUB_TOKEN="fixture"), patch("refresh.urlopen") as call:
            call.return_value.__enter__.return_value.read.return_value = b"[]"
            feeds.fetch(refresh.DIFFUSION_LIST)
            request = call.call_args.args[0]
            self.assertEqual(request.unredirected_hdrs["Authorization"], "Bearer fixture")
            self.assertNotIn("Authorization", request.headers)
            feeds.fetch("https://raw.githubusercontent.com/microsoft/example.csv")
            self.assertFalse(call.call_args.args[0].has_header("Authorization"))
