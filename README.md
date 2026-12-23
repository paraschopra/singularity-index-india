# Singularity Index India

[Explore the charts](https://paraschopra.github.io/singularity-index-india/) · [Data sources and candidates](SOURCES.md) · [Update history](https://github.com/paraschopra/singularity-index-india/commits/main/site/data.js)

A static collection of 133 charts about AI, software, energy, the economy and society in India. Inspired by [Will DePue’s Singularity Index](https://singularity-index.org/). This is an independent project.

[AI impact](https://paraschopra.github.io/singularity-index-india/#impact) leads the chart grid with nine selected shifts in readership, public software activity, adoption, research and staffing. The same charts also appear under their original topics. Search, the source list and CSV exports count each only once. We chose this mix after looking at the series, so it cannot estimate how common these changes are or establish that AI caused them.

The overview compares public GitHub activity in India. It shows developers who pushed to projects tagged `nlp`, `automation` and `machine-learning`, alongside the number of public pushes. Each series is divided by its own Q4 2022 reading. The comparison ends at the latest shared quarter. Most charts show the latest complete period from their source. OpenAlex also shows the current publication year as provisional.

Each chart uses at most one milestone. Readership, research, IT company and labour series favour ChatGPT when visible. Other series mark the most recent launch in range. The milestones are [ChatGPT on 30 November 2022](https://openai.com/index/chatgpt/), [Claude Code’s limited preview on 24 February 2025](https://www.anthropic.com/news/claude-3-7-sonnet) and the [Codex launch on 6 October 2025](https://openai.com/index/codex-now-generally-available/) after its [May preview](https://openai.com/index/introducing-codex/). Changing the marker leaves the Q4 2022 baseline intact. [The linked comparison](https://paraschopra.github.io/singularity-index-india/#q4-2025) calculates each change from the previous calendar quarter using the saved data. We selected the markers after seeing the data. Event dates alone cannot identify the cause of a change. The cross-country and topic comparisons use [GitHub’s Q2 2026 data release](https://github.com/github/innovationgraph/tree/db6ccdf6a8938e10a4304447e3e302562fda3e64/data). We matched Indian topics reported in both Q4 2025 and Q1 2026 by exact tag. An unreported tag has no assumed value. Weather, adoption of digital infrastructure, platform policies, coverage and business cycles can all shift the indicators. The charts are descriptive and share some underlying data.

## Comparisons and historical data

- [AI use across economies](https://paraschopra.github.io/singularity-index-india/#aiCountries) keeps India visible and lets you choose two other economies from Microsoft's release. [Patent filings by state](https://paraschopra.github.io/singularity-index-india/#statePatents) compares up to three areas. Both data tables and CSV files include every area.
- [IT staffing and revenue](https://paraschopra.github.io/singularity-index-india/#itComparison) indexes the five firms’ headcount, sales and sales per employee to FY2023. The Work section also covers real exports, goods export volume and the share of goods exports accounted for by manufactures.
- [UPI counts](https://paraschopra.github.io/singularity-index-india/#upiSplit) and [mean payments](https://paraschopra.github.io/singularity-index-india/#upiMeans) compare personal transfers with merchant payments. [Payment methods](https://paraschopra.github.io/singularity-index-india/#paymentSize) compares UPI with credit cards, debit cards and wallets.
- [Research papers by institute](https://paraschopra.github.io/singularity-index-india/#institutePapers) covers IIT Madras, IISc and IIT Delhi. The Research section also includes IIT Madras's Indian patent applications and deposited theses, plus all-India postgraduate and PhD enrolment.
- Society covers infant mortality, undernourishment, [poverty](https://paraschopra.github.io/singularity-index-india/#poverty) and registered crime. The poverty chart plots survey years only. The crime and IIT Madras patent charts are manually checked historical tables. See the [source guide](SOURCES.md) for their update procedures.

## Search and referrals

- [AI vs traditional search](https://paraschopra.github.io/singularity-index-india/#aiSearch) is a fixed YouGov survey of urban adults in India who search online at least weekly. Respondents could report multiple channels.
- [AI vs search referrals](https://paraschopra.github.io/singularity-index-india/#searchReferrals) is checked weekly against [Statcounter Global Stats](https://gs.statcounter.com/search-vs-social-vs-ai-chatbot-market-share/all/india). It compares clicks through to participating websites. It cannot capture searches that end without a click. The adapted referral data and chart are available under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

## Research and adoption

- [Generative AI use](https://paraschopra.github.io/singularity-index-india/#genAIUse) uses Microsoft’s population-adjusted estimates. The two 2025 observations cover half-years and the 2026 observations cover quarters. The latest change is in percentage points from the preceding quarter.
- [R&D intensity](https://paraschopra.github.io/singularity-index-india/#rnd), [nominal R&D spending](https://paraschopra.github.io/singularity-index-india/#rndSpend) and the [private share](https://paraschopra.github.io/singularity-index-india/#rndPrivate) use Indian fiscal years. A dashed segment marks projections, also identified in the data table and exports.
- [India’s share of AI research worldwide](https://paraschopra.github.io/singularity-index-india/#aiGlobal) and [AI’s share of India-affiliated research](https://paraschopra.github.io/singularity-index-india/#aiShare) have different denominators. Both count international collaborations with an Indian affiliation. A dashed last segment marks in-progress indexing for the current publication year. We exclude future publication years. The annual change in the expanded note compares the last two completed years.

## Jobs comparisons

[The Work section](https://paraschopra.github.io/singularity-index-india/#jobs) opens with six charts covering four questions. The chart notes explain the population, period, definition and reporting gaps. The tables include the all-age denominator for EPFO and the survey cell counts for unsmoothed PLFS estimates.

- [Junior and senior hiring](https://paraschopra.github.io/singularity-index-india/#juniorHiring) compares JobSpeak growth for 0–3 and 16+ years of experience.
- [AI hiring versus IT and BPO](https://paraschopra.github.io/singularity-index-india/#aiHiring) also shows the overall JobSpeak index growth rate. The categories overlap.
- [EPF registrations](https://paraschopra.github.io/singularity-index-india/#epfoEntry) and [age shares](https://paraschopra.github.io/singularity-index-india/#epfoShare) use the same counts. The series is paused.
- The [2021–24 quarterly](https://paraschopra.github.io/singularity-index-india/#exposureHistory) and [2025 monthly](https://paraschopra.github.io/singularity-index-india/#exposure2025) PLFS analyses compare employment in occupations with high and low AI exposure, by age. The sample design changed. The two charts are separate historical estimates.

## Geographic coverage

Each chart has a coverage label. Hover over a chart, focus the chart link with the keyboard or tap the coverage label for its definition, source and reporting interval. Use **All coverage** to filter the chart grid. Downloads include each chart’s coverage and geographic basis.

- **In India** measures people, markets or activity located in India. For GitHub contributors this refers to the developer’s estimated location.
- **India-linked** selects by affiliation, member location, organisation or payment network. Research includes international collaborations with an Indian institution.
- **Worldwide** includes comparisons across economies, the global operations of Indian firms and the global readership of Wikipedia language editions.

## Reading the markers

| Marker | Meaning |
|---|---|
| Filled endpoint | The last check found new or revised data. |
| Hollow endpoint | The check brought no new data. Monthly, quarterly and annual series often stay the same for several weeks. |
| Saved data | The request or validation failed. The chart retains the previous observations and last successful check date. |
| Overdue | The feed responded, but its latest period ended more than 3 months ago for monthly series, 7 months for quarterly series or 24 months for annual series. These editorial thresholds allow for publication lag. |

Chart details and CSV files distinguish the last successful check from the last time the index recorded a change. Neither date measures the publication date of a report.

## Run locally

Open `site/index.html` directly or run `python -m http.server 8000 --bind 127.0.0.1 --directory site` and visit [localhost](http://127.0.0.1:8000). The page uses local fonts and native SVG. No build or browser-side API access is required.

Press `/` to search, select a chart to open its source and data table, and use the left and right arrow keys on the focused comparison or expanded plot. Each chart has a permanent URL such as [UPI transactions](https://paraschopra.github.io/singularity-index-india/#upi). Download one series or all raw readings as CSV.

## Refresh and verify

Use Python 3.12 and Node.js 22 or newer. The offline tests use standard libraries. Refreshing the R&D, state patent and enrolment tables requires pypdfium2. JobSpeak also uses Pillow and Tesseract with English support. To install the Python dependencies, run `pip install pypdfium2==5.15.2 Pillow==13.0.0`. The weekly workflow prepares these readers separately so missing PDF tools do not block other updates.

```sh
python refresh.py
python jobs.py
python -m unittest discover -s tests
node tests/charts.cjs
```

- [The GitHub Actions workflow](.github/workflows/pages.yml) runs at 07:17 IST each Monday (01:47 UTC). The live link stays the same after every deployment. The social preview is a dated, static snapshot of the overview. The **Run workflow** button on `main` starts the same refresh on demand. Pushes to `main` test and deploy the checked-in snapshot.
- `refresh.py` checks cadence, closed periods, ranges, gaps and lost history for each chart separately. Observations use the last month of their reporting period as a sorting key. Academic years use June of the ending year as a sort key. The poverty series allows gaps between surveys and has no annual overdue threshold. Annual readings are annual figures even when the key ends in December. For OpenAlex the current publication year is an exception to the closed-period rule. Its CSV rows have a blank period-end field and a provisional note.
- `jobs.py` checks Info Edge, EPFO and the MoSPI survey catalogue. New individual JobSpeak months are added only when the date, layout, numerical checks and two OCR passes agree. A new survey file, an EPFO restart or a reporting-format change needs review before inclusion. Failed checks retry on the next run. The older quarterly PLFS series is closed.
- Each successful check records an India-local date. The workflow commits changes to `site/data.js` and `site/job-data.js` and publishes only `site/` to GitHub Pages. Historical values can change when a publisher revises a release. Inspect the Git diff for those revisions.
- An unavailable source produces a workflow warning. Each run retries all sources. Even if all requests fail, the saved snapshot can publish with the affected charts marked. A first-time failure with no saved readings is listed in Sources and omitted from charts until it succeeds. Without any usable snapshot, or if verification fails, the existing site stays in place. The refresh has a nine-minute request budget to leave time for validation and deployment.
- The OpenAlex requests can run without a key. If shared request limits become an issue, set the optional `OPENALEX_API_KEY` repository secret or local environment variable. The key is used only during refresh.
- To add a series, add a row to [site/indicators.js](site/indicators.js) with the ID, title, section, source, query or field, unit and note. Both Python and the browser use this registry. Add any new collectors in `refresh.py` or its source modules, source descriptions and geographic coverage in `site/catalog.js`, and update the tests and [source guide](SOURCES.md).

## Credits

Sources and limitations are linked on every chart. The [Ashoka Chakra](https://commons.wikimedia.org/wiki/File:Ashoka_Chakra.svg) is from Wikimedia Commons. [Newsreader](https://github.com/productiontype/Newsreader) is distributed under the [SIL Open Font License](site/fonts/OFL.txt).
