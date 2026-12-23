"""Update the static dashboard one indicator at a time, retaining the previous values on failure."""
import base64
import csv
import io
import json
import math
import os
import re
import sys
import time
from calendar import month_name
from collections import Counter
from datetime import date, datetime, timedelta
from email.utils import parsedate_to_datetime
from functools import cache
from pathlib import Path
from typing import NamedTuple
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

import payments
import research

SITE = Path(__file__).parent / "site"
OUTPUT = SITE / "data.js"
PREFIX = "window.INDIA_DATA = "
TODAY = datetime.now(ZoneInfo("Asia/Kolkata")).date()

GITHUB = "https://raw.githubusercontent.com/github/innovationgraph/main/data/"
EMBER = "https://files.ember-energy.org/public-downloads/generation/outputs/release_generation_monthly_global.csv"
PAYMENTS = "https://bharat.digital/data/upi-daily.csv"
IT = "https://fastnusgroup.com/research/indian-it-hiring-headcount/data/"
WIKI = "https://wikimedia.org/api/rest_v1/metrics/pageviews/aggregate"
TRADE = "https://comtradeapi.un.org/public/v1/preview/C/A/HS"
DIFFUSION_LIST = "https://api.github.com/repos/microsoft/ai-diffusion-report/contents/data"
QUARTERLY = {"topic", "language", "github", "hub", "diffusion"}
MONTHLY = {"npci", "wiki", "ember", "plfs", "statcounter", "payments"}
INSTITUTIONS = {"IIT Madras": "I24676775", "IISc": "I59270414", "IIT Delhi": "I68891433"}
POVERTY = {"$3.00": "SI.POV.DDAY", "$4.20": "SI.POV.LMIC"}
OVERVIEW = {"ml", "nlp", "automation", "pushes"}


class Indicator(NamedTuple):
    key: str
    title: str
    section: str
    source: str
    ref: str
    unit: str
    note: str

    @property
    def step(self):
        if self.source in MONTHLY:
            return 1
        return 3 if self.source in QUARTERLY else 12


def read_js(path, prefix):
    return json.loads(path.read_text(encoding="utf-8").removeprefix(prefix).rstrip(";\n"))


INDICATORS = [Indicator(*row) for row in read_js(SITE / "indicators.js", "window.INDICATORS = ")]
TRADE_CODES = ",".join(i.ref for i in INDICATORS if i.source == "trade")


def retry_delay(error):
    if not isinstance(error, HTTPError) or error.code >= 500:
        return 2
    if error.code != 429:
        return None
    after = error.headers.get("Retry-After", "") if error.headers else ""
    if after.isdecimal():
        return int(after)
    try:
        return max(1, math.ceil(parsedate_to_datetime(after).timestamp() - time.time()))
    except (ValueError, TypeError, OverflowError):
        return 15


class Feeds:
    """Responses (including network failures) are shared only within this run."""

    def __init__(self, today, seconds=540):
        self.today = today
        self.deadline = time.monotonic() + seconds
        self.failed_urls = set()
        self.next_trade_request = 0

    @cache
    def fetch(self, url, *, binary=False):
        if url in self.failed_urls:
            raise OSError("Request already failed during this check")
        request = Request(url, headers={
            "User-Agent": "SingularityIndexIndia/1.0 (https://github.com/paraschopra/singularity-index-india)"
        })
        # The shared runner can exhaust anonymous API requests. Never send
        # the workflow token to CSV hosts or forward it on a redirect.
        if url == DIFFUSION_LIST and os.getenv("GITHUB_TOKEN"):
            request.add_unredirected_header("Authorization", "Bearer " + os.environ["GITHUB_TOKEN"])
        trade = url.startswith(TRADE + "?")
        for attempt in range(2):
            if trade:
                time.sleep(max(0, self.next_trade_request - time.monotonic()))
            remaining = self.deadline - time.monotonic()
            if remaining < 1:
                raise TimeoutError("Refresh budget exhausted")
            try:
                with urlopen(request, timeout=min(22, remaining)) as response:
                    # A page cap could otherwise masquerade as a drop in the repository count.
                    if 'rel="next"' in response.headers.get("Link", "") and "huggingface.co" in url:
                        raise ValueError("Incomplete Hub listing")
                    data = response.read()
                    return data if binary else data.decode("utf-8-sig")
            except OSError as error:
                delay = retry_delay(error)
                if attempt or delay is None or delay > 60 or time.monotonic() + delay >= self.deadline:
                    self.failed_urls.add(url)
                    raise
                time.sleep(delay)
            finally:
                if trade:
                    self.next_trade_request = time.monotonic() + 6

    def rows(self, url):
        return csv.DictReader(io.StringIO(self.fetch(url)))

    @cache
    def github(self, file):
        return [r for r in self.rows(GITHUB + file + ".csv") if r["iso2_code"] == "IN"]

    @cache
    def energy(self):
        return [r for r in self.rows(EMBER) if r["ISO 3 code"] == "IND"]

    @cache
    def research(self, extra, *, worldwide=False):
        filters = extra if worldwide else "institutions.country_code:IN" + ("," + extra if extra else "")
        query = dict(filter=filters,
                     group_by="publication_year")
        if os.getenv("OPENALEX_API_KEY"):
            query["api_key"] = os.environ["OPENALEX_API_KEY"]
        payload = json.loads(self.fetch("https://api.openalex.org/works?" + urlencode(query, safe=",:")))
        start = 2014 if extra == 'title.search:"quantum computing"' else 2010
        years = {}
        for row in payload["group_by"]:
            year = int(row["key"])
            if start <= year <= self.today.year:
                if year in years:
                    raise ValueError("Duplicate research year")
                years[year] = row["count"]
        return years

    @cache
    def research_ratios(self, item):
        counts = self.research(item.ref)
        total = self.research(item.ref, worldwide=True) if item.key == "aiGlobal" else self.research("")
        if counts.keys() != total.keys():
            raise ValueError("Research numerator and denominator years differ")
        return {f"{year}-12": [count, total[year]] for year, count in counts.items()}

    def hub(self, ref):
        kind, author = ref.split("/")
        url = f"https://huggingface.co/api/{kind}?author={author}&limit=1000&expand%5B%5D=createdAt"
        repos = json.loads(self.fetch(url))
        if not repos or len(repos) >= 1000 or len({r["id"] for r in repos}) != len(repos):
            raise ValueError("Incomplete or duplicate Hub records")
        created = Counter()
        for row in repos:
            if row["id"].split("/")[0].lower() != author:
                raise ValueError("Unexpected Hub author")
            day = date.fromisoformat(row["createdAt"][:10])
            created[day.year * 4 + (day.month - 1) // 3] += 1
        count = 0
        for quarter in range(min(created), self.today.year * 4 + (self.today.month - 1) // 3):
            count += created[quarter]
            yield f"{quarter // 4}-{3 * (quarter % 4 + 1):02}", count

    @cache
    def trade_year(self, year):
        url = (f"{TRADE}?period={year}&cmdCode={TRADE_CODES}&flowCode=M&reporterCode=699"
               "&partnerCode=0&partner2Code=0&customsCode=C00&motCode=0")
        payload = json.loads(self.fetch(url))
        if payload.get("error") or payload["count"] != len(payload["data"]):
            raise ValueError("Incomplete Comtrade results")
        return payload["data"]

    def trade(self, ref, old):
        # Preview accepts one year per call. Recheck the last two reported years and any newer years.
        start = max(2011, int(max(old)[:4]) - 1) if old else 2011
        for period, value in old.items():
            if int(period[:4]) < start:
                yield period, value
        for year in range(start, self.today.year):
            rows = self.trade_year(year)
            if not rows:
                continue
            records = [r for r in rows if r["cmdCode"] == ref]
            if len(records) != 1:
                raise ValueError("Missing or duplicate customs code")
            r = records[0]
            if (r["reporterCode"], r["flowCode"], r["partnerCode"], r["refYear"]) != (699, "M", 0, year):
                raise ValueError("Wrong trade series")
            yield f"{year}-12", r["primaryValue"]

    def urban_youth(self, code):
        """MoSPI monthly published estimates. Pages can span calendar years in any order."""
        indicator = {"1": "LFPR", "2": "WPR", "3": "UR"}[code]
        expected = None
        count = 0
        page = 1
        while True:
            url = (f"https://api.mospi.gov.in/api/plfs/getData?indicator_code={code}"
                   f"&frequency_code=3&limit=200&page={page}")
            response = json.loads(self.fetch(url))
            meta = response["meta_data"]
            if expected is None:
                expected = meta["totalRecords"]
            if (not response["statusCode"] or meta["page"] != page
                    or expected != meta["totalRecords"] or not response["data"]):
                raise ValueError("Inconsistent PLFS pages")
            for row in response["data"]:
                count += 1
                if (row["state"], row["sector"], row["gender"], row["AgeGroup"]) != (
                        "All India", "urban", "person", "15-29 years"):
                    continue
                if (row["frequency"], row["indicator"].split()[0], row["unit"]) != (
                        "Monthly", indicator, "%"):
                    raise ValueError("Unexpected PLFS measure")
                month = list(month_name).index(row["month"])
                yield f"{row['year']}-{month:02}", float(row["value"])
            if page == meta["totalPages"]:
                break
            page += 1
        if count != expected:
            raise ValueError("Incomplete PLFS response")

    @cache
    def diffusion_data(self):
        # Microsoft's releases contain two half-years followed by calendar quarters.
        base = "microsoft/ai-diffusion-report"
        files = json.loads(self.fetch(DIFFUSION_LIST))
        releases = []
        for entry in files:
            match = re.fullmatch(r"AI_Diffusion_Q([1-4])(20[0-9]{2})_Update.csv", entry["name"])
            if match:
                releases.append((match[2], match[1], entry["name"]))
        _, _, name = max(releases)
        try:
            raw = self.fetch(f"https://raw.githubusercontent.com/{base}/main/data/{name}", binary=True)
        except OSError:
            blob = json.loads(self.fetch(f"{DIFFUSION_LIST}/{name}"))
            if blob["name"] != name or blob["encoding"] != "base64":
                raise ValueError("Unexpected diffusion file")
            raw = base64.b64decode(blob["content"])
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            # The Q2 2026 release encodes Türkiye using Mac Roman.
            text = raw.decode("mac_roman")
        return list(csv.DictReader(io.StringIO(text)))

    @staticmethod
    def diffusion_periods(row):
        for field, value in row.items():
            match = re.fullmatch(r"([HQ])([1-4]) (20[0-9]{2}) AI Diffusion", field)
            if not match:
                continue
            kind, part, year = match.groups()
            if (kind == "H") != (year == "2025") or not value.endswith("%"):
                raise ValueError("Unexpected AI diffusion interval or unit")
            month = int(part) * (6 if kind == "H" else 3)
            yield f"{year}-{month:02}", float(value[:-1])

    def diffusion(self):
        india, = [r for r in self.diffusion_data() if r["Economy"] == "India"]
        yield from self.diffusion_periods(india)

    @cache
    def referrals(self):
        # One cross-channel table, not shares within separate chatbot/search markets.
        end = self.today.replace(day=1) - timedelta(days=1)
        query = urlencode(dict(device="Desktop & Mobile & Tablet & Console",
                               device_hidden="desktop+mobile+tablet+console",
                               statType="Search vs Social vs AI Chatbot",
                               statType_hidden="search_vs_social_vs_ai_chatbot",
                               region="India", region_hidden="IN", granularity="monthly",
                               fromInt="202504", toInt=end.strftime("%Y%m"),
                               fromMonthYear="2025-04", toMonthYear=end.strftime("%Y-%m"), csv=1))
        shares = {}
        for row in self.rows("https://gs.statcounter.com/chart.php?" + query):
            period = row["Date"]
            if period < "2025-04" or period > end.strftime("%Y-%m"):
                continue
            search, social, ai = (float(row[field]) for field in ("Search", "Social", "AI Chatbot"))
            if (period in shares or search <= 0 or min(social, ai) < 0 or
                    not math.isclose(search + social + ai, 100, abs_tol=.021)):
                raise ValueError("Invalid combined referral shares")
            shares[period] = {"search": search, "social": social, "ai": ai}
        return shares

    def bank(self, ref, start="2010"):
        url = f"https://api.worldbank.org/v2/country/IND/indicator/{ref}?format=json&per_page=100"
        payload = json.loads(self.fetch(url))
        fixed_basis = {"SI.POV.DDAY": "$3.00 a day (2021 PPP)", "SI.POV.LMIC": "$4.20 a day (2021 PPP)",
                       "NE.EXP.GNFS.KD": "constant 2015 US$", "TX.QTY.MRCH.XD.WD": "2015 = 100"}
        if ref in fixed_basis and fixed_basis[ref] not in payload[1][0]["indicator"]["value"]:
            raise ValueError("World Bank measurement basis changed")
        for row in payload[1]:
            if row["countryiso3code"] != "IND" or row["indicator"]["id"] != ref:
                raise ValueError("Unexpected World Bank series")
            if row["date"] >= start and row["value"] is not None:
                yield row["date"] + "-12", row["value"]

    def comparison(self, item):
        if item.key == "aiCountries":
            groups = {}
            for row in self.diffusion_data():
                # The Q2 CSV uses a capital Y with diaeresis for the Turkish ü.
                name = row["Economy"].replace("TŸrkiye", "Türkiye")
                if not re.fullmatch(r"[\w .,'()–-]+", name) or name in groups:
                    raise ValueError("Invalid or duplicate economy")
                groups[name] = list(self.diffusion_periods(row))
            if not {"India", "China", "United States"} <= groups.keys():
                raise ValueError("Missing comparison economies")
            return {k: groups[k] for k in sorted(groups, key=lambda k: (k != "India", k))}, None
        if item.source == "payments":
            return payments.comparison(self, item.ref)
        if item.source == "statePatents":
            return research.state_patents(self)
        if item.key == "poverty":
            return {label: list(self.bank(ref, "2004")) for label, ref in POVERTY.items()}, None
        if item.key == "institutePapers":
            return {name: {f"{year}-12": value for year, value in
                           self.research(f"institutions.id:{code},type:article").items()}
                    for name, code in INSTITUTIONS.items()}, None
        if item.key == "itComparison":
            fields = {"Staff": "headcount", "Sales": "revenue_usd_m", "Sales/staff": "rev_per_avg_employee_usd"}
            lines = {}
            for label, ref in fields.items():
                raw = dict(self.observations(item._replace(ref=ref), {}))
                lines[label] = {p: 100 * v / raw["2023-03"] for p, v in raw.items() if p >= "2021-03"}
            return lines, None
        raise ValueError("Unknown comparison")

    def observations(self, item, old):
        source, ref = item.source, item.ref
        if source in {"github", "language", "topic"}:
            file = ref if source == "github" else source + "s"
            for row in self.github(file):
                if source == "github" or row[source] == ref:
                    yield f"{row['year']}-{3 * int(row['quarter']):02}", int(row[file if source == "github" else "num_pushers"])
        elif source == "openalex":
            if item.key in {"aiShare", "aiGlobal"}:
                for period, (count, total) in self.research_ratios(item).items():
                    yield period, 100 * count / total
            else:
                for year, value in self.research(ref).items():
                    yield f"{year}-12", value
        elif source == "hub":
            yield from self.hub(ref)
        elif source == "trade":
            yield from self.trade(ref, old)
        elif source == "ember":
            column = "Share of generation (%)" if item.unit == "%" else "Generation (TWh)"
            for row in self.energy():
                if row["Electricity source"] == ref:
                    yield row["Date"][:7], float(row[column])
        elif source in {"it", "firm"}:
            combined = source == "it"
            for row in self.rows(IT + ("combined.csv" if combined else "by_firm.csv")):
                if not combined and row["company"] != ref:
                    continue
                period = f"20{int(row['fy'].removeprefix('FY')):02}-03"
                value = row[ref if combined else "headcount"]
                if value:
                    yield period, round(float(value) * 1e6) if ref == "revenue_usd_m" else int(value)
        elif source == "npci":
            for row in self.rows(PAYMENTS):
                if row["month"] >= "2019-01":
                    value = float(row[ref])
                    yield row["month"], round(value * 1e6) if ref == "transactions_million" else value
        elif source == "statcounter":
            for period, shares in self.referrals().items():
                yield period, 10000 * shares["ai"] / shares["search"]
        elif source == "wiki":
            last = self.today.replace(day=1) - timedelta(days=1)
            url = f"{WIKI}/{ref}.wikipedia.org/all-access/user/monthly/2016010100/{last:%Y%m%d}00"
            for row in json.loads(self.fetch(url))["items"]:
                if row["project"] == ref + ".wikipedia" and row["agent"] == "user":
                    stamp = row["timestamp"]
                    yield stamp[:4] + "-" + stamp[4:6], row["views"]
        elif source == "diffusion":
            yield from self.diffusion()
        elif source == "plfs":
            yield from self.urban_youth(ref)
        elif source == "shodh":
            end = self.today.year - 1
            url = ("https://shodhganga.inflibnet.ac.in/handle/10603/398655/simple-search?"
                   f"filterquery=%5B2019+TO+{end}%5D&filtername=dateIssued&filtertype=equals")
            yield from research.thesis_counts(self.fetch(url)).items()
        elif source == "bank":
            yield from self.bank(ref)
        elif source == "ev":
            for row in csv.reader(io.StringIO(self.fetch(f"https://ourworldindata.org/grapher/{ref}.csv"))):
                if row[1] == "IND":
                    _, _, year, value = row
                    yield year + "-12", float(value)
        else:
            raise ValueError("Unknown feed")


def validate(item, pairs, old, today):
    points = {}
    previous = None
    for period, value in sorted(pairs):
        start = date.fromisoformat(period + "-01")
        # December is the sort key for an annual publication-year bucket.
        # It is not a claim that this year's observations run through December.
        if item.source == "openalex":
            if start.year > today.year:
                continue
        elif start >= today.replace(day=1):
            continue
        year_end = {"it": 3, "firm": 3, "dst": 3, "statePatents": 3, "aishe": 6}.get(item.source, 12)
        if (item.step == 3 and start.month % 3) or (item.step == 12 and start.month != year_end):
            raise ValueError("Misaligned period")
        month = start.year * 12 + start.month
        interval = 6 if item.source == "diffusion" and period == "2025-12" else item.step
        if previous is not None and (month == previous or (item.key != "poverty" and month - previous != interval)):
            raise ValueError("Gap or duplicate")
        capped = item.unit == "%" and item.key not in {"college", "school"}
        if (not math.isfinite(value) or value < 0 or
                (value == 0 and item.source != "statcounter") or (capped and value > 100)):
            raise ValueError("Invalid value")
        points[period] = round(value, 6)
        previous = month
    minimum = 4 if item.source == "diffusion" else max(5, 1 + 12 // item.step)
    if len(points) < minimum or not points.keys() >= old.keys():
        raise ValueError("Insufficient or lost history")
    if item.key in OVERVIEW and "2022-12" not in points:
        raise ValueError("Missing reference quarter")
    if old and all(points[p] >= v * 10 or points[p] <= v / 10 for p, v in old.items()):
        raise ValueError("Possible change of units")
    return points


def overdue(last, step, today):
    year, month = map(int, last.split("-"))
    age = (today.year - year) * 12 + today.month - month
    return age > {1: 3, 3: 7, 12: 24}[step]


def comparison_data(feeds, item, prior, today):
    """Only publish a comparison when all lines cover exactly the same periods."""
    groups, url = feeds.comparison(item)
    names = list(groups)
    if item.source == "statePatents" and prior and set(prior["names"]) != set(names):
        raise ValueError("State grouping changed")
    if len(names) < 2 or (prior and not set(prior["names"]).issubset(names)):
        raise ValueError("Comparison groups changed")
    saved = dict(zip(prior["names"], [prior["points"], *prior["peers"]], strict=True)) if prior else {}
    lines = []
    for name, readings in groups.items():
        old = saved.get(name, {})
        pairs = readings.items() if isinstance(readings, dict) else readings
        if item.source == "statePatents":
            # DST publishes a rolling five-year table. Preserve earlier editions.
            pairs = [(k, v) for k, v in old.items() if k < min(readings)] + list(pairs)
        points = validate(item, pairs, old, today)
        if lines and points.keys() != lines[0].keys():
            raise ValueError("Misaligned comparison")
        lines.append(points)
    metadata = {"names": names, "peers": lines[1:]}
    if url:
        metadata["url"] = url
    return lines[0], metadata


def refresh(path=OUTPUT, today=TODAY, indicators=INDICATORS, feeds=None):
    feeds = feeds or Feeds(today)
    previous = read_js(path, PREFIX)["series"] if path.exists() else {}
    series, failed, unchanged = {}, [], []
    for item in indicators:
        key = item.key
        prior = previous.get(key, {})
        old = prior.get("points", {})
        try:
            metadata = {}
            if item.source == "dst":
                fiscal, metadata = research.read_report(feeds)[item.ref]
                points = validate(item, fiscal.items(), old, today)
                if not set(metadata["estimates"]) <= points.keys():
                    raise ValueError("Unclosed fiscal year in estimates")
            elif item.source == "aishe":
                counts, url = research.enrolment(feeds)
                latest = counts[item.ref]
                pairs = [(k, v) for k, v in old.items() if k < min(latest)] + list(latest.items())
                points = validate(item, pairs, old, today)
                metadata = {"url": url}
            elif (item.source in {"payments", "statePatents"}
                  or item.key in {"poverty", "institutePapers", "itComparison", "aiCountries"}):
                points, metadata = comparison_data(feeds, item, prior, today)
            else:
                points = validate(item, feeds.observations(item, old), old, today)
                if item.key in {"aiShare", "aiGlobal"}:
                    metadata["ratios"] = feeds.research_ratios(item)
                if item.source == "statcounter":
                    metadata["shares"] = feeds.referrals()
            if item.source == "openalex" and f"{today.year}-12" in points:
                metadata["provisional"] = f"{today.year}-12"
        except Exception as error:
            # Error URLs can contain an optional API key. Keep logs to the ID and error type.
            reason = f"HTTP {error.code}" if isinstance(error, HTTPError) else type(error).__name__
            print(f"::warning::{key} unavailable ({reason}). Will retry next run.", file=sys.stderr)
            failed.append(key)
            if old:
                series[key] = prior
            continue

        same = old == points and all(prior.get(k) == metadata.get(k)
                                     for k in ("estimates", "provisional", "shares", "ratios", "names", "peers"))
        if same:
            unchanged.append(key)
        changed = str(today) if not same else prior.get("changed", prior.get("checked"))
        series[key] = {"step": item.step, "checked": str(today), "changed": changed, "points": points, **metadata}

    if not series:
        raise RuntimeError("No usable data or saved snapshot")
    snapshot = {"checked": str(today), "failed": failed, "unchanged": unchanged, "series": series,
                "overdue": [k for k, s in series.items() if k != "poverty" and overdue(max(s["points"]), s["step"], today)]}
    temp = path.with_suffix(".tmp")
    temp.write_text(PREFIX + json.dumps(snapshot, indent=2, sort_keys=True, allow_nan=False) + ";\n", encoding="utf-8")
    temp.replace(path)
    summary = f"{len(indicators) - len(failed)} checked, {len(failed)} unavailable, {len(series)} published."
    if path == OUTPUT:
        print(summary)
    if os.getenv("GITHUB_STEP_SUMMARY") and path == OUTPUT:
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as log:
            print(summary, file=log)
            if failed:
                print("Retrying next week — " + ", ".join(failed), file=log)
    return failed


if __name__ == "__main__":
    refresh()
