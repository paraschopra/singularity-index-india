// Exercise the exact scripts served by Pages, without installing a DOM library.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const sandbox = vm.createContext({ window: {} });
for (const file of ["data.js", "indicators.js", "catalog.js", "charts.js"]) {
  vm.runInContext(fs.readFileSync("site/" + file, "utf8"), sandbox, {filename:file});
}
const catalog = vm.runInContext("catalog", sandbox);
const { compare, change, yScale, periodName } = sandbox;
assert.deepEqual(catalog.map(m => m.id).sort().join(), Object.keys(sandbox.window.INDIA_DATA.series).sort().join());
for (const item of catalog) {
  assert.ok(change(item).includes("YoY"));
  assert.equal(change(item).includes(" pp"), item.unit === "%");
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
  assert.ok(["updated", "overdue", "failed", "unchanged"].includes(item.state));
  if (sandbox.window.INDIA_DATA.failed.includes(item.id)) assert.equal(item.state, "failed");
}

// Verify that a missing series at bootstrap does not suppress other charts or stop the comparison.
const fallback = vm.createContext({window: JSON.parse(JSON.stringify(sandbox.window))});
delete fallback.window.INDIA_DATA.series.ml;
fallback.window.INDIA_DATA.failed = ["ml", "pushes"];
for (const file of ["catalog.js","charts.js"]) {
  vm.runInContext(fs.readFileSync("site/" + file, "utf8"), fallback, {filename:file});
}
assert.ok(!fallback.compare(0).some(line => line.id === "ml"));
assert.equal(vm.runInContext("byId.get('pushes')?.state",fallback),sandbox.window.INDIA_DATA.series.pushes ? 'failed' : undefined);
const { eventsInRange, eventPosition, monthIndex, quarterChange } = sandbox;
const events = (provider, from, to) => eventsInRange({provider},monthIndex(from),monthIndex(to)).map(e => e.date).join();
assert.equal(events("github", "2022-06", "2026-03"),"2022-11-30,2025-02-24,2025-10-06");
assert.equal(events("github", "2025-03", "2025-12"),"2025-10-06");
assert.equal(events("github", "2025-03", "2025-09"),"");
assert.equal(events("ember", "2022-06", "2026-03"),"2022-11-30");
assert.equal(eventPosition("2022-11-30"),monthIndex("2022-11"));
assert.ok(eventPosition("2025-10-06") < monthIndex("2025-10"));
assert.equal(quarterChange("unknown", "2026-03"), null);
vm.runInContext('byId.set("example", {data:[{period:"2025-09",value:120},{period:"2025-12",value:90},{period:"2026-03",value:135}]})', sandbox);
assert.equal(quarterChange("example", "2025-09"), null);
assert.equal(quarterChange("example", "2025-12"), -25);
assert.equal(quarterChange("example", "2026-03"), 50);
console.log("Chart checks passed.");
