const providers = {
  github: ["GitHub Innovation Graph", "https://github.com/github/innovationgraph/blob/main/docs/datasheet.md",
    "Public activity only. GitHub assigns developers to economies by their most frequent daily location. It suppresses activity below 100 developers. Counts overlap across topics and languages."],
  openalex: ["OpenAlex", "https://openalex.org/subfields/1702",
    "Works with at least one Indian institutional affiliation, including international collaborations. Title searches can overlap and extend beyond the AI subfield. Recent years change as indexing catches up."],
  hub: ["Hugging Face", "https://huggingface.co/docs/hub/repositories",
    "Cumulative count of repositories still publicly listed by the organisation, grouped by creation quarter in UTC. Variants and formats can have separate repositories. Private, deleted and renamed projects can alter the history."],
  trade: ["UN Comtrade", "https://comtradeplus.un.org/",
    "Indian imports from the world in current US dollars, by Harmonized System (HS) code. Spending reflects prices and product mix as well as quantities. It excludes domestic production."],
  ember: ["Ember", "https://ember-energy.org/data/monthly-electricity-data/",
    "Monthly electricity data for India. Solar output includes estimates. Weather, seasonality and industrial activity affect the series."],
  it: ["FastNus Group", "https://fastnusgroup.com/research/indian-it-hiring-headcount/",
    "Annual company filings compiled for TCS, Infosys, HCLTech, Wipro and Tech Mahindra. Figures cover worldwide operations. Fiscal years end in March."],
  npci: ["NPCI via bharat.digital", "https://bharat.digital/charts/upi-transactions/",
    "Monthly national UPI statistics from the National Payments Corporation of India. We show data from January 2019, after the exclusion of same-account payments."],
  bank: ["World Bank", "https://data.worldbank.org/country/india",
    "World Development Indicators for India. Different agencies supply the underlying series, so the latest year varies by measure."],
  ev: ["IEA via Our World in Data", "https://ourworldindata.org/electric-car-sales",
    "Annual India data from the International Energy Agency’s Global EV Outlook, processed by Our World in Data. Sales are a flow, distinct from the total number of cars in use."],
  wiki: ["Wikimedia", "https://stats.wikimedia.org/",
    "Language editions across all countries and access methods. Views include repeat visits and exclude traffic classified as automated."],
};

const categories = ["All charts", ...new Set(window.INDICATORS.map(row => row[2]))];
const headings = {
  Singularity: "Singularity indicators", Research: "Research & invention",
  Software: "Software development", Hardware: "Chips & hardware",
  Energy: "Energy & electrification", Work: "Work & the economy", Society: "Digital life & education",
};

function entry([id, title, section, source, ref, unit, note]) {
  const provider = ({topic:"github", language:"github", firm:"it"})[source] || source;
  let url = providers[provider][1];
  if (provider === "github") {
    const file = source === "github" ? ref : source + "s";
    url = `https://github.com/github/innovationgraph/blob/main/data/${file}.csv`;
    if (source === "topic" && !note) {
      note = `Distinct developers in India who pushed to at least one public repository tagged “${ref}” during the quarter. Owners choose these tags. Changes in tagging or platform participation can affect the count.`;
    }
    if (source === "language") {
      note = `Developers in India who pushed to a public repository containing ${ref} during the quarter. Their own contribution could be in any language in that repository.`;
    }
  } else if (provider === "openalex") {
    url = "https://api.openalex.org/works?filter=institutions.country_code:IN," + encodeURIComponent(ref) + "&group_by=publication_year";
  } else if (provider === "bank") {
    url = "https://data.worldbank.org/indicator/" + ref + "?locations=IN";
  } else if (provider === "hub") {
    const [kind, author] = ref.split("/");
    url = `https://huggingface.co/${author}/${kind}`;
    note = `Publicly listed ${kind === "models" ? "model" : "dataset"} repositories on the ${author === "ai4bharat" ? "AI4Bharat" : "Sarvam AI"} account created by each quarter end. One release can include multiple language variants. This measures the size of the public catalogue.`;
  } else if (provider === "trade") {
    note = `HS ${ref}. ${note}`;
    url = `https://comtradeapi.un.org/public/v1/preview/C/A/HS?period=${window.INDIA_DATA.series[id] ? Object.keys(window.INDIA_DATA.series[id].points).at(-1).slice(0,4) : ""}&cmdCode=${ref}&flowCode=M&reporterCode=699&partnerCode=0&partner2Code=0&customsCode=C00&motCode=0`;
  } else if (provider === "npci") {
    url = "https://www.npci.org.in/product/upi/product-statistics";
  } else if (provider === "wiki") {
    url = `https://stats.wikimedia.org/#/${ref}.wikipedia.org/reading/total-page-views/normal|line|all|~total|monthly`;
  } else if (provider === "ev") {
    url = "https://ourworldindata.org/grapher/" + ref;
  } else if (provider === "it") {
    url += "data/" + (source === "firm" ? "by_firm" : "combined") + ".csv";
  }
  const record = window.INDIA_DATA.series[id];
  const data = Object.entries(record?.points || {}).map(([period, value]) => ({period, value}));
  const state = ["failed", "overdue", "unchanged"].find(key => window.INDIA_DATA[key]?.includes(id)) || "updated";
  return {id, title, section, provider, unit, note, url, data, state,
    step: record?.step, checked: record?.checked, changed: record?.changed};
}

const registry = window.INDICATORS.map(entry);
const catalog = registry.filter(item => item.data.length);
const byId = new Map(catalog.map(item => [item.id, item]));
