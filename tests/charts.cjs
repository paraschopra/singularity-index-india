// Exercise the exact scripts served by Pages, without installing a DOM library.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const sandbox = vm.createContext({ window: {} });
for (const file of ["data.js", "indicators.js", "job-data.js", "jobs.js", "catalog.js", "charts.js"]) {
  vm.runInContext(fs.readFileSync("site/" + file, "utf8"), sandbox, {filename:file});
}
const catalog = vm.runInContext("catalog", sandbox);
const { compare, change, yScale, periodName } = sandbox;
assert.deepEqual(catalog.filter(item => !item.feed && !item.survey && item.state !== 'archive').map(m => m.id).sort().join(), Object.keys(sandbox.window.INDIA_DATA.series).sort().join());
for (const item of catalog.filter(item => !item.lines && !item.survey)) {
  if (item.data.at(-1).provisional || ["statcounter", "shodh"].includes(item.provider)) {
    assert.equal(change(item), "");
    if (item.data.at(-1).provisional) assert.ok(change({...item, data:item.data.slice(0,-1)}).includes("YoY"));
  } else {
    assert.ok(change(item).includes(item.provider === "diffusion" ? "QoQ" : "YoY"));
    assert.equal(change(item).includes(" pp"), item.unit === "%");
  }
  assert.ok(item.url.startsWith("https://"));
  const max = Math.max(...item.data.map(d => d.value));
  assert.ok(yScale(max).limit >= max);
}
const registry = vm.runInContext("registry", sandbox);
for (const item of registry) {
  assert.ok(["india", "linked", "world"].includes(item.scope.group), item.id);
  assert.ok(item.scope.label && item.scope.detail.length > 30, item.id);
}
for (const [id, group] of Object.entries({
  vision:"india", visionWorks:"linked", staff:"world", tcs:"world", hindi:"world",
  sarvamModels:"linked", upi:"linked", repos:"linked", urbanEmployment:"india",
  urbanUnemployment:"india", urbanParticipation:"india",
})) {
  assert.equal(registry.find(item => item.id === id).scope.group, group, id);
}
const all = compare(0);
for (const line of all) {
  assert.equal(line.data.find(d => d.period === "2022-12").value, 1);
  assert.equal(line.data.map(d => d.period).join(), all[0].data.map(d => d.period).join());
}
for (const years of [3,5]) {
  compare(years).forEach((line, i) => assert.deepEqual(line.data, all[i].data.slice(-4 * years)));
}
assert.ok(sandbox.window.INDICATORS.length >= 100);
assert.equal(sandbox.window.INDICATORS[0][2], "Singularity");
assert.equal(sandbox.window.INDICATORS.filter(row => row[2] === "Singularity").length, 18);
assert.equal(periodName("2025-06",3),"Q2 2025");
assert.equal(periodName("2025-03",12),"FY2025");
for (const item of catalog) {
  assert.ok(item.note.length > 20, item.id);
  assert.ok(["updated", "overdue", "failed", "unchanged", "paused","review","archive"].includes(item.state));
  if (sandbox.window.INDIA_DATA.failed.includes(item.id)) assert.equal(item.state, "failed");
}

// Verify that a missing series at bootstrap does not suppress other charts or stop the comparison.
const fallback = vm.createContext({window: JSON.parse(JSON.stringify(sandbox.window))});
delete fallback.window.INDIA_DATA.series.ml;
fallback.window.INDIA_DATA.failed = ["ml", "pushes"];
for (const file of ["jobs.js","catalog.js","charts.js"]) {
  vm.runInContext(fs.readFileSync("site/" + file, "utf8"), fallback, {filename:file});
}
assert.ok(!fallback.compare(0).some(line => line.id === "ml"));
assert.equal(vm.runInContext("byId.get('pushes')?.state",fallback),sandbox.window.INDIA_DATA.series.pushes ? 'failed' : undefined);
const { latestLaunch, eventPosition, monthIndex, quarterChange } = sandbox;
const marker = (from, to) => latestLaunch(monthIndex(from),monthIndex(to))?.label;
assert.equal(marker("2022-06","2026-03"), "Codex launch");
assert.equal(marker("2022-06","2025-09"), "Claude Code launch");
assert.equal(marker("2022-06","2025-01"), "ChatGPT launch");
assert.equal(marker("2022-11","2022-12"), "ChatGPT launch");
assert.equal(marker("2025-03","2025-09"), undefined);
assert.equal(marker("2025-10","2026-03"), undefined);
assert.equal(marker("2020-01","2022-10"), undefined);
assert.equal(eventPosition("2022-11-30"),monthIndex("2022-11"));
assert.ok(eventPosition("2025-10-06") < monthIndex("2025-10"));
assert.equal(quarterChange("unknown", "2026-03"), null);
vm.runInContext('byId.set("example", {data:[{period:"2025-09",value:120},{period:"2025-12",value:90},{period:"2026-03",value:135}]})', sandbox);
assert.equal(quarterChange("example", "2025-09"), null);
assert.equal(quarterChange("example", "2025-12"), -25);
assert.equal(quarterChange("example", "2026-03"), 50);
const jobs = catalog.filter(item => item.feed);
assert.equal(jobs.length,6);
assert.equal(new Set(catalog.map(item => item.id)).size,catalog.length);
for (const chart of catalog.filter(item => item.lines)) {
  for (const line of chart.allLines || chart.lines) {
    assert.ok(line.data.every(p => Number.isFinite(p.value)));
    assert.equal(line.data.map(d=>d.period).join(), chart.data.map(d=>d.period).join());
  }
}
const charts = Object.fromEntries(jobs.map(item => [item.id, item]));
assert.equal(charts.exposureHistory.data.at(-1).period,"2024-06");
assert.equal(charts.exposure2025.data[0].period,"2025-06");
assert.equal(charts.exposure2025.data.at(-1).value.toFixed(2),"6.02");
assert.equal(charts.aiHiring.data[0].period,"2024-08");
assert.ok(charts.aiHiring.lines[1].data.some(p=>p.value<0));
assert.ok(!charts.juniorHiring.data.some(p=>p.period==="2026-11"));
assert.ok(yScale(32,-42).base<=-42 && yScale(32,-42).limit>=32);
assert.ok(yScale(-1,-3).limit>=0);
assert.equal(charts.epfoShare.lines[1].data.at(-1).value.toFixed(2),"26.90");
const picks = vm.runInContext("sectionItems('AI impact', catalog)", sandbox);
assert.equal(new Set(picks.map(item => item.id)).size, picks.length);
assert.ok(picks.every(item => catalog.includes(item)));
assert.ok(new Set(picks.map(item => item.provider)).size >= 4);
const local = sandbox.sectionItems("AI impact", catalog.filter(item => item.scope.group === "india"));
assert.ok(local.every(item => item.scope.group === "india"));
assert.equal(sandbox.sectionItems("AI impact", []).length,0);
for (const provider of ["wiki","it","openalex","dst"]) {
  assert.equal(latestLaunch(monthIndex("2020-01"),monthIndex("2026-06"),{provider}).key, "chatgpt");
}
assert.equal(latestLaunch(monthIndex("2020-01"),monthIndex("2026-06"),{provider:"github"}).key, "codex");
assert.equal(latestLaunch(monthIndex("2024-01"),monthIndex("2026-06"),{provider:"wiki"}).key, "codex");
const rd = catalog.filter(item => item.provider === "dst");
for (const item of rd) {
  assert.ok(item.data.every(d => d.period.endsWith("-03")));
  const first = item.data.findIndex(d => d.estimated);
  if (first >= 0) assert.ok(item.data.slice(first).every(d => d.estimated));
}
const survey = catalog.find(item => item.id === "aiSearch");
assert.equal(survey.state,"archive");
assert.equal(survey.data.map(x => x.value).join(),"65,57,49,48");
assert.ok(!picks.some(item => ["aiHiring", "aiSearch", "searchReferrals"].includes(item.id)));
assert.equal(survey.section, "Society");
assert.equal(charts.aiHiring.section, "Work");
for (const item of catalog.filter(item => ["aiShare", "aiGlobal"].includes(item.id))) {
  for (const d of item.data) assert.ok(Math.abs(d.value - 100 * d.ratio[0] / d.ratio[1]) < 1e-5);
}
for (const item of catalog.filter(i => i.provider === "statcounter")) {
  for (const {value, shares} of item.data) assert.ok(Math.abs(value - 10000 * shares.ai / shares.search) < 1e-5);
}
const get = id => catalog.find(item => item.id === id);
assert.equal(periodName("2024-06",12),"2023–24");
assert.equal(sandbox.formatValue(23.3,"Per 1,000 live births"), "23.3 / 1k");
assert.equal(sandbox.formatValue(141.6,"2015 = 100"), "141.6");
assert.equal(sandbox.formatValue(123e9,"2015 US$"), "$123B");
for (const chart of catalog.filter(i => i.allLines)) {
  assert.ok(chart.measure && chart.lines.length <= 4);
  assert.ok(chart.lines.every(line => line.color && line.name));
  assert.equal(new Set(chart.allLines.map(l => l.name)).size, chart.allLines.length);
}
const states = get("statePatents");
assert.equal(states.allLines.length,16);
assert.equal(states.lines.map(l => l.name).join(), "Tamil Nadu,Karnataka,Maharashtra");
assert.equal(sandbox.selectedLines(states.allLines, ["Bihar"])[0].data[0].value, 62);
assert.equal(states.allLines.reduce((sum,l) => sum + l.data.find(d => d.period === "2025-03").value, 0), 68201);
for (const line of get("itComparison").lines) {
  assert.equal(line.data.find(d => d.period === "2023-03").value,100);
}
assert.equal(get("paymentSize").lines.length,4);
assert.equal(get("poverty").lines[1].url.includes("SI.POV.LMIC"),true);
assert.ok(get("institutePapers").lines.every(l => l.url.includes("institutions.id:") &&
  l.data.at(-1).provisional === get("institutePapers").data.at(-1).provisional));
for (const id of ["crime","iitPatents"]) {
  assert.ok(get(id).data.every(d => d.url.includes(".pdf")));
  assert.equal(get(id).state,"archive");
}
const countries = get("aiCountries");
assert.equal(countries.lines.map(l => l.name).join(), "India,China,United States");
assert.ok(countries.allLines.length >= 147);
assert.ok(countries.allLines.some(l => l.name === "Türkiye"));
assert.equal(countries.scope.group,"world");
assert.equal(countries.data.slice(0,4).map(d=>d.months).join(), "6,6,3,3");
assert.equal(countries.lines[0].name, "India");
assert.equal(countries.lines[0].data[0].period,"2025-06");
assert.equal(get("poverty").state === "overdue",false);
console.log("Chart checks passed.");
