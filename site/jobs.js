// These comparisons share a time axis within each chart. Keep separate survey
// designs and non-monthly releases out of the monthly change calculations.
const jobProviders = {
  naukri: ["Naukri JobSpeak · Info Edge", "https://www.infoedge.in/InvestorRelations/NaukriJobSpeak/",
    "JobSpeak measures recruitment activity on Naukri, including job listings and recruiter résumé searches. Growth compares the same month a year earlier using that report’s figures. The methodology changed in November 2022. The two JobSpeak charts draw on the same platform."],
  epfo: ["EPFO · Payroll releases", "https://www.epfo.gov.in/data-hub/",
    "These are new Employees’ Provident Fund subscribers. Previously informal workers can enter coverage without changing jobs. The figures exclude rejoiners and do not subtract exits. The latest available wage month is July 2025. April–July 2025 figures remain provisional."],
  exposure: ["MoSPI PLFS · ILO exposure scores", "https://www.ilo.org/publications/generative-ai-and-jobs-refined-global-index-occupational-exposure",
    "These are survey-weighted estimates from India’s Periodic Labour Force Survey using current weekly status. We grouped occupations using the ILO task scores from Gmyrek et al. (2025, Working Paper 140). These groups estimate potential exposure. They cannot identify actual AI use or job losses caused by AI."],
};

const jobPalette = ["#bc4b0c", "#122d56", "#167544", "#775392"];
const exposureGroups = {young_H:"20–29 · High", older_H:"35–49 · High", young_L:"20–29 · Low", older_L:"35–49 · Low"};
const epfGroups = {"18–21":"18–21", "22–25":"22–25", "29+":"29+"};
const jobCharts = [
  {
    id:"juniorHiring", title:"Junior vs senior hiring", feed:"naukri", start:"2022-12",
    groups:{junior:"0–3 years", senior:"16+ years"}, unit:"YoY %",
    label:"India · Naukri · experience",
    note:"How fast is recruitment growing for people with 0–3 years of experience compared with those with 16 or more? These experience bands span industries. A positive percentage means more activity than in the same month last year.",
    detail:"Experience is different from age. These figures cannot isolate junior software roles or count people hired. The series starts after JobSpeak’s November 2022 method change.",
  },
  {
    id:"aiHiring", title:"AI hiring vs IT and BPO", feed:"naukri", start:"2024-08",
    groups:{ai:"AI/ML", it:"IT services", bpo:"BPO/ITES", all:"Overall"}, unit:"YoY %",
    label:"India · Naukri · hiring growth",
    note:"Year-over-year recruitment growth in AI and machine learning, IT software and services, and outsourcing and IT-enabled services. Overall covers all sectors. The categories overlap and can differ greatly in size.",
    detail:"Faster growth can start from a much smaller base. This chart cannot tell us how many jobs AI added or displaced. Continuous AI/ML coverage begins in August 2024 after a missing July observation.",
  },
  {
    id:"exposure2025", title:"AI exposure by age · 2025", feed:"new", start:"2025-04",
    groups:exposureGroups, unit:"%", label:"Urban India · PLFS · 3-month mean",
    note:"Share of each urban age group working in office occupations with high or low exposure to generative AI. Each point averages the latest three monthly estimates. June covers April–June 2025.",
    detail:"The denominator includes all urban residents of that age, including people outside the labour force. The 2025 survey redesign prevents a direct comparison with the earlier quarterly series.",
  },
  {
    id:"epfoEntry", title:"New EPF subscribers", feed:"epfo", start:"2019-04",
    groups:epfGroups, unit:"Subscribers", label:"India · EPFO · monthly registrations",
    note:"New provident fund registrations by age. The 29+ line combines ages 29–35 and over 35. These age groups have different sizes. Registration can reflect a move into formal coverage even without a new job.",
    detail:"The chart shows selected ages. The table includes the all-age total, including people under 18 and ages 26–28. Coverage begins with the continuous monthly series in April 2019.",
  },
  {
    id:"epfoShare", title:"Share of new EPF entries", feed:"epfo", start:"2019-04",
    groups:epfGroups, unit:"%", label:"India · EPFO · share by age",
    note:"Each line divides new subscribers in that age band by all new subscribers in the same month. The selected groups exclude under-18s and ages 26–28, so they do not sum to 100%.",
    detail:"A group’s share can rise even when its count falls, if registrations overall fall faster. These percentages use the same registrations as the subscriber count chart.",
  },
  {
    id:"exposureHistory", title:"AI exposure · 2021–24", feed:"old", start:"2021-09",
    groups:exposureGroups, unit:"%", label:"Urban India · PLFS · quarterly",
    note:"Share of urban residents aged 20–29 and 35–49 working in high- or low-exposure office jobs. The denominator is everyone in the corresponding age group. Medium-exposure jobs are excluded from the four numerators.",
    detail:"July 2021 to June 2024 uses consistent occupation codes and all survey visits. Later 2024 data cover first visits only. Changes in occupational coding and the IT hiring cycle complicate comparisons across exposure groups.",
  },
];

function makeComparison(spec) {
  const record = window.JOB_DATA[spec.feed];
  const provider = spec.feed === "new" || spec.feed === "old" ? "exposure" : spec.feed;
  const entries = Object.entries(record.rows).filter(([period]) => period >= spec.start);
  const smooth = spec.feed === "new";
  const lines = Object.entries(spec.groups).map(([key, name], i) => {
    const data = entries.map(([period, row], j) => {
      let value = row[key];
      if (spec.id === "epfoShare") value = 100 * value / row.total;
      if (smooth && j >= 2) value = (value + entries[j-1][1][key] + entries[j-2][1][key]) / 3;
      return {period, value};
    }).slice(smooth ? 2 : 0);
    return {key, name, data, color:jobPalette[i]};
  });
  const url = provider === "exposure"
    ? "https://microdata.gov.in/nada/index.php/catalog/" + (smooth ? "291" : "213")
    : jobProviders[provider][1];
  return {...spec, section:"Work", scope:{group:"india",label:spec.label,detail:spec.detail},
    provider, url, step:spec.feed === "old" ? 3 : 1, state:record.state,
    lines, data:lines[0].data, checked:record.checked, changed:record.changed, record};
}

function jobNotes(item) {
  if (item.provider === "naukri") {
    const pooled = item.record.combined;
    const readings = item.lines.map(l => l.name + " " + formatValue(pooled[l.key], item.unit)).join(" · ");
    return `<div class="pooled"><strong>${pooled.period} compared with Oct–Nov 2025</strong>
      <p>${readings}</p><a href="${pooled.url}">The November report</a> combined two months because Diwali shifted between them. October’s standalone reading remains on the chart. We leave November blank.</div>`;
  }
  if (item.provider === "epfo") {
    return '<p class="context">The last four months are provisional. <a href="https://pmvbry-cdn.epfindia.gov.in/wp-content/uploads/2025/10/September-2025.pdf">September 2025 payroll release</a> · <a href="https://pmvbry-cdn.epfindia.gov.in/wp-content/uploads/2026/10/NMDS-2.0-METADATA-EPFO.xlsx">EPFO publication status</a></p>';
  }
  const historical = item.feed === "old";
  return `<p class="context">High exposure means an average task score of at least 0.5. Low means below 0.4 with no underlying occupation in ILO gradients 2–4. We averaged the scores within three-digit occupations and restricted the numerators to office jobs (occupation groups 1–4). These are our groupings. Estimates are subject to sampling error.</p>
    ${historical ? '<p>In the pre-registered comparison, the young-to-older employment-rate ratio in high-exposure jobs relative to that in low-exposure jobs rose 9.7% (90% bootstrap interval −2.1% to +25.1%). The interval includes zero. The young-to-older ratio fell within high-exposure jobs but fell further within low-exposure jobs. Changing occupation codes for proprietors may have affected this comparison. The baseline was July 2021–September 2022 and the follow-up was January 2023–June 2024.</p>' : ''}
    <p class="context"><a href="#${historical ? "exposure2025" : "exposureHistory"}">See the separate ${historical ? "2025 monthly" : "2021–24 quarterly"} series</a></p>`;
}
