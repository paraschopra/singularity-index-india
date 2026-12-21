"""Refresh aggregate work charts separately from the main indicator feeds."""
import copy
import io
import json
import math
import re
import subprocess
from calendar import month_name
from datetime import date
from urllib.request import Request, urlopen

from refresh import Feeds, SITE, TODAY, read_js

OUTPUT = SITE / "job-data.js"
PREFIX = "window.JOB_DATA = "
NAUKRI = "https://www.infoedge.in/InvestorRelations/NaukriJobSpeak/"
EPFO = "https://www.epfo.gov.in/data-hub/"
PLFS = "https://microdata.gov.in/NADA/index.php/api/catalog/search?sk=PLFS&ps=100"
MEASURES = ("junior", "senior", "ai", "it", "bpo", "all")
CELLS = ("young_H", "older_H", "young_L", "older_L")


def validate(source, rows):
    previous = None
    if len(rows) < 5:
        raise ValueError("Not enough data")
    for key, row in sorted(rows.items()):
        period = date.fromisoformat(key + "-01")
        index = period.year * 12 + period.month
        # November 2026 was a pooled festival report. It cannot be a monthly observation.
        if source == "naukri" and key == "2026-11":
            raise ValueError("Combined period on monthly axis")
        interval = 3 if source == "old" else 1
        if source == "naukri" and key == "2026-12":
            interval = 2
        if previous is not None and index - previous != interval:
            raise ValueError("Missing period")
        previous = index
        if source == "naukri":
            for field in MEASURES:
                # Only one isolated AI reading predates the continuous run.
                if field == "ai" and key < "2024-08" and key != "2024-06":
                    continue
                if not math.isfinite(row[field]) or not -100 <= row[field] <= 500:
                    raise ValueError("Implausible JobSpeak growth")
        elif source == "epfo":
            groups = [row[x] for x in ("18–21", "22–25", "29+")]
            if min(groups) <= 0 or sum(groups) >= row["total"]:
                raise ValueError("Invalid EPFO counts")
        else:
            for field in CELLS:
                if not 0 < row[field] < 100 or row["n_" + field] < 100:
                    raise ValueError("Small or invalid survey cell")


def read_percent(text):
    if not re.fullmatch(r"[+-]?\d{1,2}(?:\.\d+)?%", text):
        raise ValueError("Unrecognised chart value")
    return float(text[:-1])


def ocr(image, mode=7):
    payload = io.BytesIO()
    image.save(payload, format="PNG")
    result = subprocess.run(["tesseract", "stdin", "stdout", "--psm", str(mode)],
                            input=payload.getvalue(), capture_output=True, check=True, timeout=15)
    return result.stdout.decode().strip()


def printed_values(doc, scale):
    """Two recent JobSpeak panels have only raster numbers. Verify labels, colour signs and scale agreement."""
    from PIL import ImageChops, ImageOps
    industry = doc[3].render(scale=scale).to_pil().convert("L")

    def crop(box, inverse=False):
        image = industry.crop(tuple(round(n * scale / 3) for n in box))
        return image.point(lambda v: 255 if (v > 198) != inverse else 0)

    if ocr(crop((743, 1055, 991, 1117), True)) not in ("AI/ML", "Al/ML"):
        raise ValueError("Unknown AI/ML layout")
    ai = read_percent(ocr(crop((1152, 1065, 1258, 1106))))
    exp = doc[4].render(scale=scale).to_pil().convert("RGB")
    percentages = []
    for x in (0, .5):
        area = exp.crop((int(x * exp.width), int(.15 * exp.height),
                         int((x + .48) * exp.width), int(.29 * exp.height)))
        red, green, _ = area.split()
        mask = ImageChops.difference(red, green).point(lambda v: 255 if v > 90 else 0)
        if not mask.getbbox():
            raise ValueError("Unknown experience layout")
        digits = ImageOps.expand(ImageOps.invert(mask.crop(mask.getbbox())), 12, 255)
        value = read_percent(ocr(digits))
        negative = ImageChops.subtract(red, green).getextrema()[1] > 120
        if negative != (value < 0):
            raise ValueError("Colour and sign disagree")
        percentages.append(value)
    return {"junior": percentages[0], "senior": percentages[1], "ai": ai}


def index_growth(lines, label):
    matches = [line[len(label):].split() for line in lines if line.startswith(label + " ")]
    if len(matches) != 1:
        raise ValueError("Missing or duplicate JobSpeak index")
    values = matches[0]
    if len(values) != (13 if label == "Overall" else 14):
        raise ValueError("Expected thirteen monthly levels")
    delta = 100 * (int(values[12]) / int(values[0]) - 1)
    if len(values) == 14:
        printed = float(values[-1].replace("↑", "").replace("↓", "-").rstrip("%"))
        if abs(printed - delta) > .6:
            raise ValueError("Published growth disagrees with levels")
    return round(delta, 4)


def parse_report(payload, period):
    import pypdfium2 as pdf
    with pdf.PdfDocument(payload) as doc:
        def text(page):
            return doc[page].get_textpage().get_text_range()
        title = text(1)
        experience = text(4)
        annex = text(7) + "\n" + text(8)
        # Never silently use a two-month festival comparison as a single month.
        if re.search(r"compare.{0,20}[-–].{0,8}20\d\d|oct.?nov", annex, re.I):
            raise ValueError("Combined reporting period")
        if "0-3yrs" not in experience or "16+yrs" not in experience:
            raise ValueError("Experience bands changed")
        year, month = map(int, period.split("-"))
        stamp = month_name[month][:3] + "'" + str(year)[2:]
        if stamp.lower() not in annex.lower():
            raise ValueError("Report date mismatch")
        values = printed_values(doc, 3)
        if printed_values(doc, 4) != values:
            raise ValueError("Inconsistent extraction")
        values["it"] = index_growth(annex.splitlines(), "IT-Software/Software Services")
        values["bpo"] = index_growth(annex.splitlines(), "BPO/ITES")
        values["all"] = index_growth(title.splitlines(), "Overall")
        return values


def reports(html):
    found = {}
    for path, month, year in re.findall(
            r'href="(/pdfs/News_Events_pdfs/Naukri-Jobspeak-([A-Za-z]+)-(20\d\d)\.pdf)"', html, re.I):
        if month.title() in month_name:
            found[f"{year}-{list(month_name).index(month.title()):02}"] = "https://www.infoedge.in" + path
    if not found:
        raise ValueError("No JobSpeak reports")
    return found


def check_naukri(record, feeds):
    links = reports(feeds.fetch(NAUKRI))
    last = record["latestReport"]
    if max(links) < last:
        raise ValueError("Outdated report listing")
    for period, url in sorted(links.items()):
        if period <= last or period >= feeds.today.strftime("%Y-%m"):
            continue
        try:
            with urlopen(Request(url, headers={"User-Agent": "SingularityIndexIndia/1.0"}), timeout=25) as response:
                payload = response.read(12_000_000)
            values = parse_report(payload, period)
            record["rows"][period] = values
            validate("naukri", record["rows"])
        except Exception:
            record["rows"].pop(period, None)
            record["pending"] = period
            return "review"
        record["latestReport"] = period
    return "updated" if record["latestReport"] != last else "unchanged"


def check_epfo(feeds):
    html = feeds.fetch(EPFO)
    # Check the file rather than the tile date. One October 2025 tile links to February 2021.
    names = re.findall(r'href="[^"]+/([a-zA-Z]+)-(20[0-9]{2})[.]pdf"', html, re.I)
    releases = [(int(year), list(month_name).index(month.title()))
                for month, year in names if month.title() in month_name]
    if (2025, 9) not in releases:
        raise ValueError("Unknown EPFO archive format")
    return "review" if max(releases) > (2025, 9) else "paused"


def check_survey(feeds):
    rows = json.loads(feeds.fetch(PLFS))["result"]["rows"]
    monthly = [r for r in rows if "monthly" in r["title"].lower() and "plfs" in r["title"].lower()]
    if not any(str(r["id"]) == "291" for r in monthly):
        raise ValueError("Monthly PLFS catalogue unavailable")
    return "review" if any(int(r["id"]) > 291 for r in monthly) else "archive"


def refresh_jobs(path=OUTPUT, today=TODAY, feeds=None):
    feeds = feeds or Feeds(today, seconds=155)
    data = read_js(path, PREFIX)
    for key, saved in data.items():
        validate(key, saved["rows"])
        if key == "old":
            continue  # The quarterly design ended. A new survey cannot extend this series.
        record = copy.deepcopy(saved)
        record.pop("pending", None)
        try:
            if key == "naukri":
                state = check_naukri(record, feeds)
            elif key == "epfo":
                state = check_epfo(feeds)
            else:
                state = check_survey(feeds)
            validate(key, record["rows"])
            if record["rows"] != saved["rows"]:
                record["changed"] = str(today)
            record.update(checked=str(today), state=state)
            data[key] = record
            if state == "review":
                print(f"::warning::{key} has a release awaiting verification. Saved values retained.")
        except Exception as exc:
            saved["state"] = "failed"
            print(f"::warning::{key} unavailable ({type(exc).__name__}). Retrying next week.")
    tmp = path.with_suffix(".tmp")
    tmp.write_text(PREFIX + json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True) + ";\n")
    tmp.replace(path)


if __name__ == "__main__":
    refresh_jobs()
