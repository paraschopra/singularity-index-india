"""Read the national R&D and GDP tables in India's S&T Indicators release."""

from functools import cache
import re
from urllib.parse import quote, unquote

PUBLICATIONS = "https://www.nstmis-dst.org/RegularPublication.aspx"


def latest_report(html):
    links = re.findall(r'href="([^"]+)"', html, re.I)
    paths = [unquote(link).lstrip("/") for link in links]
    reports = [path for path in paths if re.fullmatch(
        r"Pdfs/ST INDICATORS TABLES 20\d\d-\d\d\.pdf", path, re.I)]
    if not reports:
        raise ValueError("No S&T indicators publication")
    return "https://www.nstmis-dst.org/" + quote(max(reports, key=lambda path: path[-11:-4]))


def extract_tables(gdp_text, funding_text):
    """Table 3 reports crore and GDP intensity. Table 5 reports private share of GERD."""
    def fiscal_rows(text):
        if not re.search(r"\*\s*Estimated", text, re.I):
            raise ValueError("Unrecognised estimate notation")
        result = {}
        for line in text.splitlines():
            match = re.match(r"^(20\d\d)-(\d\d)(\*?)\s+(.+)$", line.strip())
            if not match or int(match[1]) < 2010:
                continue
            year = int(match[1]) + 1
            period = f"{year}-03"
            if year % 100 != int(match[2]) or period in result:
                raise ValueError("Invalid fiscal year")
            # Parentheses in Table 5 contain shares of GDP, not of R&D spending.
            values = re.sub(r"\([0-9.]+\)", "", match[4])
            result[period] = (bool(match[3]), list(map(float, values.split())))
        return result

    gdp = fiscal_rows(gdp_text)
    funding = fiscal_rows(funding_text)
    if gdp.keys() != funding.keys() or "2026-03" not in gdp:
        raise ValueError("Incomplete R&D release")

    points = {"intensity": {}, "spending": {}, "private": {}}
    estimates = []
    for period, (estimate, (total, output, share)) in sorted(gdp.items()):
        flag, (public, public_share, private, private_share, combined) = funding[period]
        # Table 5's two estimated sector sums differ from the published
        # national totals by ₹0.45 and ₹0.21 crore. Keep the published totals.
        tolerance = .5 if estimate else .02
        if (estimate != flag or (estimates and not estimate)
                or abs(total - combined) > .02 or abs(public + private - total) > tolerance
                or abs(100 * total / output - share) > .006
                or abs(private_share + public_share - 100) > .01
                or abs(100 * private / total - private_share) > .051):
            raise ValueError("Inconsistent R&D totals or estimate flags")
        if estimate:
            estimates.append(period)
        points["intensity"][period] = share
        points["spending"][period] = total
        points["private"][period] = private_share
    return points, estimates


@cache
def read_report(feeds):
    import pypdfium2 as pdf

    url = latest_report(feeds.fetch(PUBLICATIONS))
    with pdf.PdfDocument(feeds.fetch(url, binary=True)) as document:
        tables = {}
        for index, page in enumerate(document):
            text = page.get_textpage().get_text_range()
            for key, heading in (("gdp", "NATIONAL EXPENDITURE ON R&D IN RELATION TO GDP"),
                                 ("funding", "PUBLIC AND PRIVATE INVESTMENT IN NATIONAL R&D")):
                if heading in text and "2010-11" in text:
                    tables[key] = (text, index + 1)
            if len(tables) == 2:
                break
    gdp, funding = tables["gdp"], tables["funding"]
    points, estimates = extract_tables(gdp[0], funding[0])
    return {key: (series, {"estimates": estimates,
                           "url": f"{url}#page={funding[1] if key == 'private' else gdp[1]}"})
            for key, series in points.items()}


AISHE = "https://aishe.gov.in/document-category/aishe-final-reports/"


def year_columns(header, month):
    years = []
    for start, end in re.findall(r"(20\d\d)-(\d\d)\b", header):
        year = int(start) + 1
        if year % 100 != int(end):
            raise ValueError("Invalid year range")
        years.append(f"{year}-{month}")
    if len(years) < 5 or years != sorted(set(years)):
        raise ValueError("Incomplete or unordered years")
    return years


def extract_enrolment(text):
    if "Based on Actual response" not in text:
        raise ValueError("Missing survey basis")
    _, body = re.split(r"(?m)^Year\s+(?=20\d\d-)", text)
    periods = year_columns(body.splitlines()[0], "06")
    result = {}
    for label in ("Ph.D.", "Post Graduate"):
        values, = re.findall(r"(?m)^" + re.escape(label) + r" ([\d, ]+)", body)
        counts = [int(s.replace(",", "")) for s in values.split()]
        result[label] = dict(zip(periods, counts, strict=True))
    return result


@cache
def enrolment(feeds):
    import pypdfium2 as pdf

    reports = re.findall(r'href="(https://cdnbbsr\.s3waas\.gov\.in/[^"]+\.pdf)"'
                         r'\s+aria-label="View, AISHE Final Report (20\d\d)-\d\d PDF', feeds.fetch(AISHE))
    url, start = max(reports, key=lambda pair: pair[1])
    with pdf.PdfDocument(feeds.fetch(url, binary=True)) as doc:
        for page, sheet in enumerate(doc, 1):
            text = sheet.get_textpage().get_text_range()
            if "Level wise enrolment over past 5 years" in text and "Based on Actual response" in text:
                data = extract_enrolment(text)
                if max(data["Ph.D."]) != f"{int(start)+1}-06":
                    raise ValueError("Unexpected survey vintage")
                return data, f"{url}#page={page}"
    raise ValueError("Missing enrolment table")


def extract_patents(text):
    header, = [line for line in text.splitlines() if "State/Union Territory" in line]
    periods = year_columns(header, "03")
    series = {}
    for line in text.splitlines():
        match = re.fullmatch(r"(?:\d+ )?([A-Za-z /()]+?) ((?:\d+ )+\d+)", line.strip())
        if not match:
            continue
        label, values = match.groups()
        if label in series:
            raise ValueError("Duplicate patent row")
        series[label] = dict(zip(periods, map(int, values.split()), strict=True))
    totals = series.pop("TOTAL")
    if ("Others (States/UTs)" not in series or len(series) < 16
            or any(sum(row[p] for row in series.values()) != totals[p] for p in periods)):
        raise ValueError("Incomplete state patent counts")
    return series


@cache
def state_patents(feeds):
    import pypdfium2 as pdf

    url = latest_report(feeds.fetch(PUBLICATIONS))
    with pdf.PdfDocument(feeds.fetch(url, binary=True)) as doc:
        for page, sheet in enumerate(doc, 1):
            text = sheet.get_textpage().get_text_range()
            if "PATENT APPLICATIONS FILED BY DIFFERENT STATES IN INDIA" in text and "State/Union Territory" in text:
                return extract_patents(text), f"{url}#page={page}"
    raise ValueError("Missing state patent statistics")


def thesis_counts(html):
    """Read the Year Completed filter, never the upload dates in the results."""
    total, = re.findall(r"Results \d+-\d+ of (\d+) ", html)
    if "Indian Institute of Technology Madras" not in html or "Year Completed" not in html:
        raise ValueError("Unexpected collection")
    matches = re.findall(r'<span class="badge">(\d+)</span>\s*<a href="/handle/10603/398655/'
                         r'[^"]*filtername=dateIssued[^"]*"\s+title="Filter by (\d{4})">', html)
    counts = {year + "-12": int(count) for count, year in matches}
    if not counts or len(matches) != len(counts) or sum(counts.values()) != int(total):
        raise ValueError("Incomplete completion-year counts")
    return counts
