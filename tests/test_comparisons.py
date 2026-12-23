import csv
from datetime import date
import unittest
from unittest.mock import Mock

import payments
import refresh
import research


def indicator(key):
    return next(i for i in refresh.INDICATORS if i.key == key)


class ComparisonTests(unittest.TestCase):
    def test_upi_rounding_and_denominators(self):
        csv_rows = [
            'date,Person to merchant (value),Person to merchant (number),Person to person (value),'
            'Person to person (number),"UPI, all transactions (value)","UPI, all transactions (number)"',
            '2020-04-01,231107200000,449230000,1280299400000,550350000,1511406600000,999570000'
        ]
        row, = csv.DictReader(csv_rows)
        self.assertEqual(payments.read([row], 'volume')['P2P']['2020-04'], 550350000)
        self.assertAlmostEqual(payments.read([row], 'ticket')['P2M']['2020-04'], 231107200000 / 449230000)
        for field in row:
            if field != 'date':
                with self.assertRaises(ValueError):
                    payments.read([{**row, field: '0'}], 'volume')
        with self.assertRaises(ValueError):
            payments.read([row, row], 'ticket')

    def test_card_checks(self):
        row = {'date': '2025-07-01'}
        for i, field in enumerate(payments.MODES.values(), 1):
            row[field + ', number of transactions'] = str(i)
            row[field + ', value'] = str(i * i * 100)
        row['Card payments, all (excluding cash withdrawals), number of transactions'] = '5'
        row['Card payments, all (excluding cash withdrawals), value'] = '1300'
        result = payments.read([row], 'modes')
        self.assertEqual([v['2025-07'] for v in result.values()], [100, 200, 300, 400])
        row['Debit card payments, value'] = '9000'
        with self.assertRaises(ValueError):
            payments.read([row], 'modes')

    def test_validate_all_groups(self):
        item = indicator('poverty')
        feeds = Mock()
        today = date(2026, 12, 23)
        rows = {f'{y}-12': 15 for y in (2004, 2009, 2011, 2022, 2023)}
        feeds.comparison.return_value = ({'a': rows, 'b': rows}, None)
        points, meta = refresh.comparison_data(feeds, item, {}, today)
        self.assertEqual(points, rows)
        for second in ({**rows, '2024-12': 9}, {**rows, '2011-12': 101}):
            feeds.comparison.return_value = ({'a': rows, 'b': second}, None)
            with self.assertRaises(ValueError):
                refresh.comparison_data(feeds, item, {'points': rows, **meta}, today)
        with self.assertRaises(ValueError):
            refresh.validate(indicator('hunger'), rows.items(), {}, today)

    def test_patent_totals_and_history(self):
        rows = ['Sl No. State/Union Territory 2020-21 2021-22 2022-23 2023-24 2024-25']
        for i in range(15):
            rows.append(f'{i+1} State {chr(65+i)} 1 2 3 4 5')
        rows += ['Others (States/UTs) 1 2 3 4 5', 'TOTAL 16 32 48 64 80']
        groups = research.extract_patents('\n'.join(rows))
        self.assertEqual(groups['State A']['2025-03'], 5)
        feeds = Mock()
        feeds.comparison.return_value = (groups, 'report')
        prior = {'names': list(groups), 'points': {'2020-03': 2}, 'peers': [{'2020-03': 1}]*15}
        points, meta = refresh.comparison_data(feeds, indicator('statePatents'), prior, date(2026, 1, 1))
        self.assertEqual(points['2020-03'], 2)
        self.assertEqual(meta['peers'][0]['2020-03'], 1)
        with self.assertRaises(ValueError):
            research.extract_patents('\n'.join(rows).replace('64 80', '64 81'))

    def test_academic_years(self):
        text = ('Based on Actual response\nYear 2019-20 2020-21 2021-22 2022-23 2023-24\n'
                'Ph.D. 2,02,550 2,11,852 2,12,568 2,33,422 3,43,559\n'
                'Post Graduate 43,12,535 47,16,649 52,17,753 57,14,414 57,85,852')
        result = research.extract_enrolment(text)
        self.assertEqual(result['Post Graduate']['2024-06'], 5785852)
        self.assertEqual(result['Ph.D.']['2020-06'], 202550)
        for change in (text.replace(' 3,43,559', ''), text.replace('2020-21', '2020-22')):
            with self.assertRaises(ValueError):
                research.extract_enrolment(change)

    def test_year_completed(self):
        html = ('Indian Institute of Technology Madras Results 1-10 of 117 Year Completed '
                '<span class="badge">117</span> <a href="/handle/10603/398655/simple-search?'
                'filtername=dateIssued" title="Filter by 2024">')
        self.assertEqual(research.thesis_counts(html), {'2024-12': 117})
        for bad in ('of 120', 'dateaccessioned'):
            with self.assertRaises(ValueError):
                research.thesis_counts(html.replace('of 117' if ' ' in bad else 'dateIssued', bad))

    def test_country_data_and_fallback(self):
        import base64
        import json
        feeds = refresh.Feeds(date(2026, 12, 23))
        filename = "AI_Diffusion_Q22026_Update.csv"
        source = ("Economy,H1 2025 AI Diffusion,H2 2025 AI Diffusion,Q1 2026 AI Diffusion,Q2 2026 AI Diffusion\n"
                  "India,14.2%,15.7%,17.6%,18.5%\nChina,15.4%,16.3%,16.4%,17.5%\n"
                  "United States,26.3%,28.3%,31.3%,33.0%\nTŸrkiye,13.4%,14.6%,17.4%,18.9%\n")
        feeds.fetch = Mock(side_effect=[json.dumps([{"name": filename}]), TimeoutError(),
                                        json.dumps({"name": filename, "encoding": "base64",
                                                    "content": base64.b64encode(source.encode()).decode()})])
        points, meta = refresh.comparison_data(feeds, indicator('aiCountries'), {}, feeds.today)
        self.assertEqual(points, dict(feeds.diffusion()))
        self.assertEqual(meta["names"], ["India", "China", "Türkiye", "United States"])
        self.assertEqual(meta['peers'][0]['2026-06'], 17.5)
        self.assertEqual(feeds.fetch.call_count, 3)

    def test_currency_base_year(self):
        feeds = refresh.Feeds(date(2026, 12, 23))
        feeds.fetch = Mock(return_value='[{},[{"indicator":{"value":"constant 2020 US$"}}]]')
        with self.assertRaisesRegex(ValueError, "measurement basis"):
            list(feeds.bank("NE.EXP.GNFS.KD"))
