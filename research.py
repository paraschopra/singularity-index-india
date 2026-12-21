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
