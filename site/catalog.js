const providers = {
  ...jobProviders,
  payments: ["Measure of India · NPCI and RBI", "https://measure.thisindianlife.today/data/",
    "Measure of India republishes NPCI ecosystem statistics and RBI Payment System Indicators. These charts use monthly counts and nominal rupee amounts under CC BY 4.0. A few large payments can raise the mean. Revisions and rounding can cause differences from the separate UPI totals."],
  aishe: ["Ministry of Education · AISHE", "https://aishe.gov.in/document-category/aishe-final-reports/",
    "The All India Survey on Higher Education reports national enrolment by level. Labels show academic years. AISHE carries forward some earlier responses and estimates postgraduate enrolment at some missing colleges."],
  statePatents: ["DST · State patent applications", "https://www.nstmis-dst.org/RegularPublication.aspx",
    "Table 32 of the 2025–26 S&T Indicators compiles patent office figures by fiscal year ending in March. The table groups the remaining states and union territories together."],
  shodh: ["Shodhganga · INFLIBNET", "https://shodhganga.inflibnet.ac.in/handle/10603/398655/",
    "The doctoral thesis repository reports the year of completion separately from the upload date. Only records with a completion year are counted."],
  iitm: ["IIT Madras annual reports", "https://www.iitm.ac.in/annual-reports",
    "The institute reports intellectual property filings by category for each financial year ending in March. The data table links to each report."],
  ncrb: ["National Crime Records Bureau", "https://www.ncrb.mha.gov.in/uploads/files/TABLE119.pdf",
    "Crime in India, Table 1.1. The denominator is the projected mid-year population. Reporting and enforcement practices influence how many cases police register."],
  github: ["GitHub Innovation Graph", "https://github.com/github/innovationgraph/blob/main/docs/datasheet.md",
    "GitHub covers public activity. It withholds activity figures below 100 developers. The same person can contribute to multiple topics or languages."],
  diffusion: ["Microsoft AI Economy Institute", "https://github.com/microsoft/ai-diffusion-report",
    "Microsoft adjusts aggregated usage signals for device mix, internet access and population. Some activity inside other applications or on local models may be missed. The estimates can be revised."],
  dst: ["DST · NSTMIS", "https://www.nstmis-dst.org/RegularPublication.aspx",
    "India’s Department of Science and Technology publishes fiscal-year figures ending in March. Dashed segments are the department’s estimates based on growth trends across sectors. Revisions to GDP can also change the ratio."],
  yougov: ["YouGov", "https://yougov.com/reports/55100-india-websearch-ai-report-2026",
    "India Web Search and AI Report 2026, pp. 9–10 and 26. Online fieldwork ran from 21 April to 29 May 2026. The India sample comprised 1,004 adults, weighted for urban India. More than 950 respondents who looked for information online at least weekly answered this question."],
  statcounter: ["Statcounter Global Stats", "https://gs.statcounter.com/search-vs-social-vs-ai-chatbot-market-share/all/india",
    "Statcounter classifies incoming traffic on participating websites by referral source. Answering a question without a click generates no referral. Search engines can include AI features. Tracking changes and the mix of participating sites also affect the series."],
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
  plfs: ["MoSPI · PLFS", "https://mospi.gov.in/uploads/publications_reports/publications_reports1797330065513_2b33cfec-5b9e-4518-8091-9a50c8b04506_Monthly_Bulletin_Nov_2026.pdf",
    "India’s Periodic Labour Force Survey uses current weekly status. The monthly series began in April 2025. Sampling variation and seasonal patterns affect single-month comparisons."],
  wiki: ["Wikimedia", "https://stats.wikimedia.org/",
    "Language editions across all countries and access methods. Views include repeat visits and exclude traffic classified as automated."],
};

// This is a view of the catalogue. Do not duplicate observations or count highlights twice.
const impactIds = ["hindi", "torch", "genAIUse", "nlp", "ml", "aiShare", "itSales", "staff", "tcs"];
const categories = ["All charts", "AI impact", ...new Set(window.INDICATORS.map(row => row[2]))];
const headings = {
  "AI impact": "AI impact", Singularity: "Singularity indicators", Research: "Research & invention",
  Software: "Software development", Hardware: "Chips & hardware",
  Energy: "Energy & electrification", Work: "Work & the economy", Society: "Digital life, education & welfare",
};

// Scope describes what was selected, independently of the publisher's location.
const coverageTypes = {india: "In India", linked: "India-linked", world: "Worldwide"};

function coverageFor(id, source, ref) {
  const india = (label, detail) => ({group:"india", label, detail});
  const linked = (label, detail) => ({group:"linked", label, detail});
  const world = (label, detail) => ({group:"world", label, detail});
  switch (source) {
    case "topic":
    case "language":
    case "github":
      if (id === "repos") return linked("India by maintainer location",
        "GitHub uses the most common location among members with triage access or higher. Other contributors can be anywhere.");
      if (id === "orgs") return linked("India by member location",
        "GitHub uses the most common location of organisation members. This can differ from the organisation’s legal headquarters.");
      return india("Developers in India",
        "GitHub estimates each developer’s location from their most frequent daily IP location. The project can be based anywhere.");
    case "diffusion":
      if (id === "aiCountries") return world("India and other economies",
        "Each bar uses that economy’s working-age population. Compare the same reporting periods. The estimates depend on device use, connectivity and the tools Microsoft can observe.");
      return india("India · Working-age population",
        "Usage estimates do not measure time spent, productivity or jobs displaced. Bar widths reflect the length of the reporting period.");
    case "dst":
      return india("India · National R&D",
        "This covers research across the Indian economy, including government, industry and higher education. The national total does not isolate AI spending.");
    case "statcounter":
      return india("India · Outbound web clicks",
        "We divide the AI chatbot share by the search engine share in one all-platform referral dataset. Published percentages are rounded to 0.01 percentage points. The ratio is approximate, especially at very low values.");
    case "payments":
      return linked(id === "paymentSize" ? "Indian payment systems" : "India’s UPI network",
        "Coverage follows payment systems. The data count transactions, including repeat payments by the same person.");
    case "statePatents":
      return india("India · States and territories",
        "The distribution covers domestic filings across all fields. It does not identify AI patents or the location of the research.");
    case "aishe":
      return india("India · Higher education",
        "Counts cover all fields of study in Indian higher education, regardless of student nationality.");
    case "shodh":
      return linked("IIT Madras · Repository",
        "Only theses deposited in IIT Madras’s collection are visible. A change in coverage can resemble a change in research output.");
    case "openalex":
      if (id === "institutePapers") return linked("Three Indian institutions",
        "Affiliation determines inclusion. International co-authors count. The three institutions illustrate individual histories and do not represent all Indian universities.");
      return linked("Indian institutional affiliation",
        "Each work counts once if any author lists an Indian institution. International collaborations qualify, even if most authors work abroad.");
    case "it":
      return world("Worldwide · 5 Indian firms",
        "The figures combine worldwide operations of TCS, Infosys, HCLTech, Wipro and Tech Mahindra. They cannot isolate jobs in India.");
    case "firm":
      return world("Worldwide · Indian IT firm",
        "The company reports staff across all countries. A rise or fall can reflect changes outside India.");
    case "hub":
      return linked(ref.endsWith("/ai4bharat") ? "Indian organisation · AI4Bharat" : "Indian organisation · Sarvam AI",
        "Only this organisation’s account is included. Contributors and users can be anywhere, and each variant may have a separate repository.");
    case "wiki":
      return world(`Worldwide · ${{hi:"Hindi", ta:"Tamil", mr:"Marathi"}[ref]} edition`,
        "The language of the Wikipedia edition determines inclusion. Views from outside India count, and readers in India also use other editions.");
    case "npci":
      return linked("India’s UPI network",
        "Coverage follows the payments network. These figures do not identify a user’s location or nationality.");
    case "trade":
      return india("Imports into India",
        "India is the reporting importer. Purchases from all trading partners are included. Prices and product mix affect the value.");
    case "ember":
      return india("India’s power system",
        "These are India-wide electricity figures across all uses. They cannot isolate electricity use by AI or data centres.");
    case "ev":
      return india("Car sales in India",
        "The figures cover annual new car sales in the Indian market. Cars already on the road are outside this measure.");
    case "plfs":
      return india("Urban India · ages 15–29",
        "MoSPI surveys urban residents across India. These three monthly estimates share the same survey and do not isolate AI-exposed jobs.");
    case "bank":
      if (id === "servers") return india("Hosting location in India",
        "Hosting location can differ from the location of the website owner and its visitors.");
      if (id === "youth") return india("All India · ages 15–24",
        "This modelled annual estimate includes urban and rural residents. The monthly urban survey uses ages 15–29.");
      if (["ict", "ictShare", "tech", "ictGoods", "exportsReal", "exportVolume", "manufacturedShare"].includes(id)) return india("Exports from India",
        "India is the exporting economy. Its customers can be in any country.");
      if (id === "ictImports") return india("Imports into India",
        "India is the importing economy. Suppliers can be in any country.");
      return india("India · National data",
        "The World Bank reports this series for India as a whole. The latest available year depends on the underlying agency.");
    default:
      throw new Error("Missing coverage for " + source);
  }
}


const comparisonDefaults = {
  statePatents:["Tamil Nadu","Karnataka","Maharashtra"],
  aiCountries:["India","China","United States"]
};
const comparisonMeasures = {
  aiCountries:"Working-age population",
  statePatents:"Applications", institutePapers:"Articles", itComparison:"FY2023 = 100",
  upiSplit:"Transactions", upiMeans:"Mean payment", paymentSize:"Mean payment",
  poverty:"Population below each line"
};

function selectedLines(lines, names) {
  return names.map((name, i) => ({...lines.find(line => line.name === name), color:jobPalette[i]}));
}

function entry([id, title, section, source, ref, unit, note]) {
  const scope = coverageFor(id, source, ref);
  const record = window.INDIA_DATA.series[id];
  const provider = ({topic:"github", language:"github", firm:"it"})[source] || source;
  let url = providers[provider][1];
  if (provider === "github") {
    const file = source === "github" ? ref : source + "s";
    url = `https://github.com/github/innovationgraph/blob/main/data/${file}.csv`;
    if (source === "topic" && !note) {
      note = `GitHub counts each developer once per quarter if they push code to a public repository tagged “${ref}”. Project owners choose the tags. A developer can appear under several topics.`;
    }
    if (source === "language") {
      note = `Developers in India who pushed to a public repository containing ${ref} during the quarter. Their own contribution could be in any language in that repository.`;
    }
  } else if (provider === "diffusion") {
    url += "/tree/main/data";
  } else if (["dst","statePatents","aishe","payments"].includes(provider)) {
    url = record?.url || url;
  } else if (provider === "plfs") {
    url = `https://api.mospi.gov.in/api/plfs/getData?indicator_code=${ref}&frequency_code=3&limit=200&page=1`;
  } else if (provider === "openalex") {
    if (id === "institutePapers") url = "https://api.openalex.org/works?filter=institutions.id:I24676775%7CI59270414%7CI68891433,type:article&group_by=publication_year";
    else url = "https://api.openalex.org/works?filter=institutions.country_code:IN," + encodeURIComponent(ref) + "&group_by=publication_year";
  } else if (provider === "bank") {
    url = "https://data.worldbank.org/indicator/" + ref + "?locations=IN";
  } else if (provider === "hub") {
    const [kind, author] = ref.split("/");
    url = `https://huggingface.co/${author}/${kind}`;
    note = `Cumulative count of ${kind === "models" ? "model" : "dataset"} repositories that are still publicly listed on the ${author === "ai4bharat" ? "AI4Bharat" : "Sarvam AI"} account, grouped by their creation quarter. Removing a repository can change past counts.`;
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
  const data = Object.entries(record?.points || {}).map(([period, value]) => ({
    period, value, estimated:record.estimates?.includes(period) ?? false,
    provisional:record.provisional === period, ratio:record.ratios?.[period],
    ...(record.shares ? {shares:record.shares[period]} : {}),
    ...(source === "diffusion" ? {months:period.startsWith("2025-") ? 6 : 3, note:"Microsoft estimate"} : {})
  }));
  const state = ["failed", "overdue", "unchanged"].find(key => window.INDIA_DATA[key]?.includes(id)) || "updated";
  const comparison = {};
  const links = {
    institutePapers:["I24676775","I59270414","I68891433"].map(code =>
      "https://api.openalex.org/works?filter=institutions.country_code:IN,institutions.id:"+code+",type:article&group_by=publication_year"),
    poverty:[url,"https://data.worldbank.org/indicator/SI.POV.LMIC?locations=IN"]
  }[id];
  if (record?.names) {
    const columns = [record.points, ...record.peers];
    const allLines = record.names.map((name, i) => ({
      name, url:links?.[i], data:data.map(d => ({...d, value:columns[i][d.period]}))
    }));
    const names = comparisonDefaults[id] || record.names;
    Object.assign(comparison, {measure:comparisonMeasures[id], allLines, lines:selectedLines(allLines, names)});
  }
  return {id, title, section, provider, scope, unit, note, url, data, state, ...comparison,
    step: record?.step, checked: record?.checked, changed: record?.changed};
}

// A cross-sectional survey has categories, not monthly observations.
const searchSurvey = {
  id:"aiSearch", title:"AI vs traditional search", section:"Society", provider:"yougov",
  scope:{group:"india", label:"Urban India · Online searchers",
    detail:"Respondents could select several tools. The same person may use both. These percentages describe people, not shares of queries or market share."},
  note:"Which tools did people use to find information in the past 30 days? YouGov asked adults who search online at least weekly. These four options are a selection from the survey.",
  survey:true, state:"archive", url:providers.yougov[1], unit:"%", checked:"2026-12-21", changed:"2026-12-21",
  data:[["Search engines",65],["AI assistants",57],["Social media",49],["Video platforms",48]]
    .map(([name,value]) => ({period:"2026-05",label:"Apr–May 2026",name,value,
      note:"YouGov survey, urban India, weekly online searchers, n > 950, multiple answers allowed"}))
};

// Fixed readings transcribed from reporting tables. Keep a page link for each observation.
const archiveDate = "2026-12-23";
const patentArchive = {
  id:"iitPatents", title:"IIT Madras patent filings", section:"Research", provider:"iitm", unit:"Applications",
  url:providers.iitm[1], step:12, checked:archiveDate, changed:archiveDate, state:"archive",
  scope:{group:"linked",label:"IIT Madras · Indian filings",
    detail:"The applicant is IIT Madras. The institute may collaborate with researchers elsewhere."},
  note:"Indian patent applications filed by IIT Madras. The count excludes PCT and international filings, other forms of intellectual property and grants on earlier applications.",
  data:[
    [2022,144,"Annual%20Reports/Annual-Report-2021-2022-Final.pdf",393],
    [2023,163,"Annual%20Reports/IITMadras-Annual-Report-22-23.pdf",392],
    [2024,293,"Annual%20Reports/Annual%20Report%202023-20224_Final_Printing.pdf",519],
    [2025,298,"Others/Annual%20Report%202024-25%20final%20upload.pdf",384],
    [2026,352,"Annual%20Reports/IITM_Annual_Report_2025-2026__WEB.pdf",739]
  ].map(([year,value,path,page]) => ({period:year+"-03",value,url:"https://www.iitm.ac.in/sites/default/files/"+path+"#page="+page}))
};

const crimeArchive = {
  id:"crime", title:"Registered crime rate", section:"Society", provider:"ncrb", unit:"Per 100,000 people",
  url:providers.ncrb[1], step:12, checked:archiveDate, changed:archiveDate, state:"archive",
  scope:{group:"india",label:"India · Police registrations",
    detail:"These figures count first information reports (FIRs) under the main criminal code and special and local laws. Unreported crimes are missing."},
  note:"Cases registered per 100,000 residents. Enforcement of COVID restrictions affected 2020. The Bharatiya Nyaya Sanhita replaced the Indian Penal Code in July 2024, changing the offences recorded.",
  data:[383.5,385.5,487.8,445.9,422.2,448.3,418.9].map((value, i) => ({period:(2018+i)+"-12",value,
    url:i < 3 ? "https://www.ncrb.mha.gov.in/uploads/2022/July/11/custom/crime-in-india/Table-1-1_4-2020.pdf" :
      i === 3 ? "https://www.ncrb.mha.gov.in/uploads/files/TABLE11.pdf" : providers.ncrb[1]}))
};

const registry = window.INDICATORS.map(entry);
registry.splice(registry.findIndex(item => item.id === "iitTheses"), 0, patentArchive);
registry.splice(registry.findIndex(item => item.id === "poverty") + 1, 0, crimeArchive);
registry.splice(registry.findIndex(item => item.id === "searchReferrals"), 0, searchSurvey);
registry.splice(registry.findIndex(item => item.section === "Work"), 0, ...jobCharts.map(makeComparison));
const catalog = registry.filter(item => item.data.length);
const byId = new Map(catalog.map(item => [item.id, item]));

function sectionItems(section, results) {
  if (section === "AI impact") {
    const matches = new Map(results.map(item => [item.id,item]));
    return impactIds.map(id => matches.get(id)).filter(Boolean);
  }
  return results.filter(item => item.section === section);
}
