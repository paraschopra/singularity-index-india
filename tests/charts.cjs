// Exercise the exact scripts served by Pages, without installing a DOM library.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const sandbox = vm.createContext({ window: {} });
for (const file of ["data.js", "catalog.js", "charts.js"]) {
  vm.runInContext(fs.readFileSync("site/" + file, "utf8"), sandbox, {filename:file});
}
const catalog = vm.runInContext("catalog", sandbox);
const { compare, change, yScale, periodName, quarterData } = sandbox;
assert.deepEqual(catalog.map(m => m.id).sort().join(), Object.keys(sandbox.window.INDIA_DATA.series).sort().join());
for (const item of catalog) {
  assert.ok(change(item).includes("YoY"));
  assert.equal(change(item).includes(" pp"), item.unit === "%");
  assert.ok(item.url.startsWith("https://"));
  const max = Math.max(...item.data.map(d => d.value));
  assert.ok(yScale(max).limit >= max);
}
const all = compare(0);
for (const line of all) {
  assert.equal(line.data.find(d => d.period === "2022-12").value, 1);
  assert.equal(line.data.map(d => d.period).join(), all[0].data.map(d => d.period).join());
}
for (const years of [3,5]) {
  compare(years).forEach((line, i) => assert.deepEqual(line.data, all[i].data.slice(-4 * years)));
}
const monthly = [1,2,3,4,5].map(m => ({period: "2025-0" + m, value:m}));
const quarters = quarterData({data:monthly, step:1});
assert.equal(quarters.length,1);
assert.equal(quarters[0].value,6);
assert.equal(periodName("2025-06",3),"Q2 2025");
assert.equal(periodName("2025-03",12),"FY2025");
console.log("Chart checks passed.");
