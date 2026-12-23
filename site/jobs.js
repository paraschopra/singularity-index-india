const jobProviders = {
  naukri: ["Naukri JobSpeak · Info Edge", "https://www.infoedge.in/InvestorRelations/NaukriJobSpeak/",
    "JobSpeak measures recruitment activity on Naukri, including job listings and recruiter résumé searches. Growth compares the same month a year earlier using that report’s figures. The methodology changed in November 2022. The two JobSpeak charts draw on the same platform."],
};

const jobPalette = ["#bc4b0c", "#122d56", "#167544", "#775392"];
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
];

function makeComparison(spec) {
  const record = window.JOB_DATA[spec.feed];
  const entries = Object.entries(record.rows).filter(([period]) => period >= spec.start);
  const lines = Object.entries(spec.groups).map(([key, name], i) => ({
    key, name, color:jobPalette[i], data:entries.map(([period, row]) => ({period, value:row[key]}))
  }));
  return {...spec, section:"Work", scope:{group:"india",label:spec.label,detail:spec.detail},
    provider:spec.feed, url:jobProviders[spec.feed][1], step:1, state:record.state,
    lines, data:lines[0].data, checked:record.checked, changed:record.changed, record};
}

function jobNotes(item) {
  const pooled = item.record.combined;
  const readings = item.lines.map(l => l.name + " " + formatValue(pooled[l.key], item.unit)).join(" · ");
  return `<div class="pooled"><strong>${pooled.period} compared with Oct–Nov 2025</strong>
    <p>${readings}</p><a href="${pooled.url}">The November report</a> combined two months because Diwali shifted between them. October’s standalone reading remains on the chart. We leave November blank.</div>`;
}
