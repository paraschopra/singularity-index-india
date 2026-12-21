"""Refresh the static India time series. Only the standard library is needed."""
import csv
import io
import json
import math
import os
import sys
import time
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

OUTPUT = Path(__file__).parent / "site" / "data.js"
PREFIX = "window.INDIA_DATA = "
TODAY = datetime.now(ZoneInfo("Asia/Kolkata")).date()

GITHUB = "https://raw.githubusercontent.com/github/innovationgraph/main/data/"
EMBER = "https://files.ember-energy.org/public-downloads/generation/outputs/release_generation_monthly_global.csv"
OPENALEX = "https://api.openalex.org/works"
PAYMENTS = "https://bharat.digital/data/upi-daily.csv"
IT = "https://fastnusgroup.com/research/indian-it-hiring-headcount/data/combined.csv"
WIKI = "https://wikimedia.org/api/rest_v1/metrics/pageviews/aggregate/hi.wikipedia.org/all-access/user/monthly"
BANK = {
    "patents": "IP.PAT.RESD",
    "ict": "BX.GSR.CCIS.CD",
    "tech": "TX.VAL.TECH.CD",
    "productivity": "SL.GDP.PCAP.EM.KD",
    "youth": "SL.UEM.1524.ZS",
    "internet": "IT.NET.USER.ZS",
    "broadband": "IT.NET.BBND.P2",
}
PERCENT = {"aiShare", "clean", "youth", "internet"}


def fetch(url):
    request = Request(url, headers={"User-Agent": "SingularityIndexIndia/1.0 (weekly public statistics refresh)"})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=45) as response:
                return response.read().decode("utf-8-sig")
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2 ** (attempt + 1))


def rows(url):
    return csv.DictReader(io.StringIO(fetch(url)))


def github():
    result = {"ml": [], "llm": [], "pushes": [], "developers": [], "repos": []}
    for file, key in [("topics", None), ("git_pushes", "pushes"),
                      ("developers", "developers"), ("repositories", "repos")]:
        for row in rows(GITHUB + file + ".csv"):
            if row["iso2_code"] != "IN":
                continue
            target = key or {"machine-learning": "ml", "llm": "llm"}.get(row["topic"])
            if target:
                month = 3 * int(row["quarter"])
                result[target].append((f"{row['year']}-{month:02}", int(row[file if key else "num_pushers"])))
    return result


def energy():
    result = {"solar": [], "demand": [], "clean": []}
    for row in rows(EMBER):
        if row["ISO 3 code"] != "IND":
            continue
        key = {"Solar": "solar", "Demand": "demand", "Clean": "clean"}.get(row["Electricity source"])
        if key:
            column = "Share of generation (%)" if key == "clean" else "Generation (TWh)"
            result[key].append((row["Date"][:7], float(row[column])))
    return result


def research():
    def counts(extra=""):
        query = dict(filter="institutions.country_code:IN" + extra, group_by="publication_year")
        if os.getenv("OPENALEX_API_KEY"):
            query["api_key"] = os.environ["OPENALEX_API_KEY"]
        payload = json.loads(fetch(OPENALEX + "?" + urlencode(query, safe=",:")))
        return {x["key"] + "-12": x["count"] for x in payload["group_by"]
                if "2010" <= x["key"] < str(TODAY.year)}

    ai = counts(",primary_topic.subfield.id:1702")
    total = counts()
    return {"aiWorks": ai.items(), "aiShare": [(k, 100 * v / total[k]) for k, v in ai.items()]}


def india_it():
    headcount, per_employee = [], []
    for row in rows(IT):
        period = f"20{int(row['fy'].removeprefix('FY')):02}-03"
        headcount.append((period, int(row["headcount"])))
        if row["rev_per_avg_employee_usd"]:
            per_employee.append((period, int(row["rev_per_avg_employee_usd"])))
    return {"staff": headcount, "revenue": per_employee}


def upi():
    for row in rows(PAYMENTS):
        if row["month"] >= "2019-01":
            yield row["month"], round(float(row["transactions_million"]) * 1_000_000)


def wiki():
    last = TODAY.replace(day=1) - timedelta(days=1)
    for row in json.loads(fetch(f"{WIKI}/2016010100/{last:%Y%m%d}00"))["items"]:
        if row["project"] == "hi.wikipedia" and row["agent"] == "user":
            stamp = row["timestamp"]
            yield stamp[:4] + "-" + stamp[4:6], row["views"]


def world_bank(code):
    url = f"https://api.worldbank.org/v2/country/IND/indicator/{code}?format=json&per_page=100"
    for row in json.loads(fetch(url))[1]:
        if row["countryiso3code"] != "IND" or row["indicator"]["id"] != code:
            raise ValueError("Unexpected World Bank series")
        if row["date"] >= "2010" and row["value"] is not None:
            yield row["date"] + "-12", row["value"]


def sources():
    # Related series refresh together, so their inputs always come from one vintage.
    yield "GitHub", 3, github
    yield "Ember", 1, energy
    yield "OpenAlex", 12, research
    yield "Indian IT", 12, india_it
    yield "NPCI", 1, lambda: {"upi": upi()}
    yield "Wikimedia", 1, lambda: {"hindi": wiki()}
    for name, code in BANK.items():
        yield code, 12, lambda key=name, metric=code: {key: world_bank(metric)}


def validate(key, pairs, step, old, today=TODAY):
    """Use the last month of each period as its key. Reject gaps and lost history."""
    points = {}
    previous = None
    for period, value in sorted(pairs):
        start = date.fromisoformat(period + "-01")
        if start >= today.replace(day=1):
            continue
        year_end = 3 if key in {"staff", "revenue"} else 12
        if (step == 3 and start.month % 3) or (step == 12 and start.month != year_end):
            raise ValueError(f"{key} has a misaligned period {period}")
        month = start.year * 12 + start.month
        if previous is not None and month - previous != step:
            raise ValueError(f"{key} gap or duplicate at {period}")
        if not math.isfinite(value) or value <= 0 or (key in PERCENT and value > 100):
            raise ValueError(f"{key} out of range at {period}")
        points[period] = round(value, 6)
        previous = month
    if len(points) < 5 or not points.keys() >= old.keys():
        raise ValueError(f"{key} lost historical observations")
    if key in {"ml", "pushes", "solar", "demand"} and "2022-12" not in points:
        raise ValueError(f"{key} missing the reference quarter")
    return points


def read_snapshot(path=OUTPUT):
    if not path.exists():
        return {}
    return json.loads(path.read_text().removeprefix(PREFIX).rstrip(";\n"))["series"]


def refresh(path=OUTPUT):
    previous = read_snapshot(path)
    series = {}
    failed = []
    for name, step, load in sources():
        try:
            group = {}
            for key, observations in load().items():
                points = validate(key, observations, step, previous.get(key, {}).get("points", {}))
                group[key] = {"step": step, "checked": str(TODAY), "points": points}
            if len({max(item["points"]) for item in group.values()}) > 1:
                raise ValueError("Incomplete release with inconsistent end dates")
            series.update(group)
            print(f"{name} through {max(next(iter(group.values()))['points'])}", flush=True)
        except Exception as error:
            # Never log request URLs with optional credentials.
            message = str(error) if isinstance(error, (ValueError, KeyError)) else type(error).__name__
            print(f"::warning::{name} refresh failed ({message}). Keeping previous data.", file=sys.stderr)
            failed.append(name)
            if not previous:
                raise

    if not series:
        raise RuntimeError("All sources failed. No update written.")
    if previous.keys() - series.keys() and not failed:
        raise RuntimeError("Unexpected change in the set of indicators")
    snapshot = {"checked": str(TODAY), "failed": failed,
                "retained": sorted(previous.keys() - series.keys()), "series": previous | series}
    temp = path.with_suffix(".tmp")
    temp.write_text(PREFIX + json.dumps(snapshot, indent=2, sort_keys=True, allow_nan=False) + ";\n")
    temp.replace(path)
    return failed


if __name__ == "__main__":
    if refresh():
        sys.exit(2)
