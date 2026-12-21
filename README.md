# Singularity Index India

[Explore the charts](https://paraschopra.github.io/singularity-index-india/) · [Data sources and candidates](SOURCES.md) · [Update history](https://github.com/paraschopra/singularity-index-india/commits/main/site/data.js)

A static collection of 21 charts about AI, software, energy, the economy and society in India. Inspired by [Will DePue’s Singularity Index](https://singularity-index.org/). This is an independent project.

The overview compares four series with a common history starting in 2020. Each quarter is divided by the series’ own Q4 2022 reading. Monthly electricity data are summed over each complete calendar quarter. The overview ends at the latest common quarter. Individual charts show the newest complete period available in their own source.

A vertical line marks the [launch of ChatGPT](https://openai.com/index/chatgpt/). The base quarter includes the launch. Weather, adoption of digital infrastructure, platform policies, coverage and business cycles can all shift the indicators. The charts are descriptive and share some underlying data.

## Run locally

Open `site/index.html` directly or run `python -m http.server 8000 --bind 127.0.0.1 --directory site` and visit [localhost](http://127.0.0.1:8000). The page uses local fonts and native SVG. No build or browser-side API access is required.

Press `/` to search, select a chart to open its source and data table, and use the left and right arrow keys on the focused comparison or expanded plot. Each chart has a permanent URL such as [UPI transactions](https://paraschopra.github.io/singularity-index-india/#upi). Download one series or all raw readings as CSV.

## Refresh and verify

Use Python 3.12 and Node.js 22 or newer. No packages are required.

```sh
python refresh.py
python -m unittest discover -s tests
node tests/charts.cjs
```

- [The GitHub Actions workflow](.github/workflows/pages.yml) runs at 07:17 IST each Monday (01:47 UTC). The **Run workflow** button on `main` starts the same refresh on demand. Pushes to `main` test and deploy the checked-in snapshot.
- `refresh.py` checks cadence, closed periods, ranges, missing history and alignment within each source group. Observations use the last month of their reporting period as a sorting key. Annual readings are annual figures even when the key ends in December.
- Each successful check records an India-local date. The workflow commits changes to `site/data.js` and publishes only `site/` to GitHub Pages. Historical values can change when a publisher revises a release. Inspect the Git diff for those revisions.
- A partial refresh exits with code 2. Valid sources update while affected charts keep the previous observations and check dates. A warning appears in the workflow and on the page. If all sources fail or tests fail, the published site stays in place. A feed that responds successfully with unchanged data can still be behind schedule.
- The OpenAlex requests can run without a key. If shared request limits become an issue, set the optional `OPENALEX_API_KEY` repository secret or local environment variable. The key is used only during refresh.
- To add a series, define its collector in `refresh.py`, describe its coverage and units in `site/catalog.js`, and update the tests and [source guide](SOURCES.md).

## Credits

Sources and limitations are linked on every chart. The [Ashoka Chakra](https://commons.wikimedia.org/wiki/File:Ashoka_Chakra.svg) is from Wikimedia Commons. [Newsreader](https://github.com/productiontype/Newsreader) is distributed under the [SIL Open Font License](site/fonts/OFL.txt).
