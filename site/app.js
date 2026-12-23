const $ = selector => document.querySelector(selector);
const snapshot = window.INDIA_DATA;
const search = $(".search input");
const coverage = $("#coverage");
const dialog = $("dialog");
const grid = $("#indicators");
let category = 0;
let years = 0;
let opener = null;
const dateLabel = date => new Date(date + "T12:00:00").toLocaleDateString("en-GB",
  {day: "numeric", month: "short", year: "numeric"});
const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const statusLabels = {archive:"Historical", paused:"Publication paused", review:"Pending review", failed: "Saved data", overdue: "Overdue", unchanged: "No new data", updated: "Updated"};
const needsNote = item => ["failed","overdue","review"].includes(item.state);
const statusOf = item => statusLabels[item.state];

function freshness(item) {
  if (item.survey) return '<p class="freshness">One survey, fielded April–May 2026. This comparison stays fixed until another comparable survey is available.</p>';
  if (item.state === "archive" && !item.feed) return `<p class="freshness">Historical series · Manually checked ${dateLabel(item.checked)}</p>`;
  if (item.feed) {
    const text = {
      archive: "Historical comparison. We keep different survey designs separate.",
      paused: "EPFO paused this payroll series after July 2025.",
      review: "A newer release needs verification. We kept the previous figures.",
      failed: "The release check failed. We’ll try again next week.",
      updated: "A new monthly report was added.",
      unchanged: "No additional monthly report was available."
    };
    return `<p class="freshness">${text[item.state]}<br>${item.feed === "old" ? "Series archived" : "Last successful source check"} ${dateLabel(item.checked)}</p>`;
  }
  const description = {
    failed: "The last check failed. We kept the saved readings and will try again next week.",
    overdue: "The feed responded, but the latest reporting period is older than expected.",
    unchanged: "No new data since the previous check.",
    updated: "New or revised readings were recorded."
  };
  return `<p class="freshness">${description[item.state]}<br>Last successful check ${dateLabel(item.checked)} · Last recorded change ${dateLabel(item.changed)}</p>`;
}

const periodOf = item => item.survey ? "Apr–May 2026" : periodName(item.data.at(-1).period, item.step) + (item.data.at(-1).estimated ? " est." : item.data.at(-1).provisional ? " provisional" : "");

$("#checked").innerHTML = `Checked ${dateLabel(snapshot.checked)}`;
const pendingCount = catalog.filter(item => item.feed && needsNote(item)).length + snapshot.failed.length;
if (pendingCount) {
  $("#checked").classList.add("warning");
  $("#checked").innerHTML += ` <a href="#sources">${pendingCount} pending</a>`;
}

function comparisonRows(item) {
  if (item.allLines) {
    return item.allLines.flatMap(line => line.data.map(d => ({...d, name:line.name, url:line.url})))
      .sort((a,b) => b.period.localeCompare(a.period));
  }
  const rows = [];
  for (const line of item.lines) {
    for (const {period, value} of line.data) {
      const source = item.record.rows[period];
      const sample = item.feed === "old" ? source["n_" + line.key] : "";
      rows.push({period, value: Number(value.toFixed(6)), name:line.name, unit:item.unit, sample,
        denominator:source.total || "", note:item.feed === "new" ? "Trailing three-month mean" :
          item.provider === "epfo" && period >= "2025-04" ? "Provisional" : ""});
    }
    if (item.feed === "new") {
      for (const [period,row] of Object.entries(item.record.rows)) {
        rows.push({period, value:row[line.key], name:line.name, unit:item.unit, sample:row["n_"+line.key], note:"Monthly estimate"});
      }
    }
    if (item.provider === "naukri") {
      const combined = item.record.combined;
      rows.push({period:"2026-11", label:combined.period, value:combined[line.key], name:line.name,
        unit:item.unit, note:"Two months pooled, compared with Oct–Nov 2025", url:combined.url});
    }
  }
  return rows.sort((a,b) => b.period.localeCompare(a.period));
}

function rowNote(row) {
  const provisional = row.provisional ? "Provisional publication year. Indexing incomplete." : "";
  if (row.ratio) return `${row.ratio[0]} / ${row.ratio[1]} × 100. ${provisional}`.trim();
  if (provisional) return provisional;
  if (row.estimated) return "DST estimate";
  if (row.shares) {
    const s = row.shares;
    return `Statcounter Global Stats, CC BY-SA 3.0. Referral shares: AI chatbot ${s.ai}%, search ${s.search}%, social ${s.social}%. Ratio from rounded shares.`;
  }
  return row.note || "";
}

function download(items, name) {
  const rows = [["Indicator","Coverage","Geographic basis","Reporting period","Period ending month","Value","Unit","Source","URL","Last successful check","Last change","Status","Series","All new EPF subscribers","Survey cell n","Notes"]];
  for (const item of items) {
    for (const row of item.lines ? comparisonRows(item) : item.data) {
      rows.push([item.title, coverageTypes[item.scope.group], item.scope.label, row.label || periodName(row.period, row.months || item.step),
        row.provisional || item.id === "poverty" ? "" : row.period, row.value, item.unit, providers[item.provider][0], row.url || item.url, item.checked,
        item.changed, statusOf(item),row.name || "",row.denominator || "",row.sample || "", rowNote(row) || (item.provider === "payments" ? "Measure of India, CC BY 4.0" : item.provider === "shodh" ? "Repository coverage may be incomplete" : "")]);
    }
  }
  const csv = rows.map(row => row.map(v => '"' + String(v).replaceAll('"', '""') + '"').join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], {type: "text/csv;charset=utf-8"}));
  link.download = name + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}
$("#download-all").onclick = () => download(catalog, "singularity-index-india");

function drawComparison() {
  const lines = compare(years);
  if (!lines.length) {
    $(".comparison").hidden = true;
    return;
  }
  const missing = featured.filter(([id]) => !byId.has(id));
  const stale = lines.filter(line => needsNote(byId.get(line.id)));
  const warning = $("#comparison-status");
  warning.hidden = !missing.length && !stale.length;
  warning.textContent = [
    missing.length && "Unavailable this week — " + missing.map(line => line[1]).join(", "),
    stale.length && "Using older data for " + stale.map(line => line.name).join(", ")
  ].filter(Boolean).join(" · ");
  $("#through").textContent = "through " + periodName(lines[0].data.at(-1).period, 3);
  plot($("#overview"), null, lines);
}
$("#range").onclick = event => {
  if (!event.target.matches("button")) return;
  years = Number(event.target.dataset.years);
  for (const button of $("#range").children) button.setAttribute("aria-pressed", button === event.target);
  drawComparison();
};

function comparisonReading(item) {
  const measure = item.measure || (item.unit === "YoY %" ? "YoY growth" : item.unit === "Subscribers" ? "New registrations" :
    item.provider === "epfo" ? "Share of registrations" : "Share of age group");
  return `<div class="job-reading${comparisonDefaults[item.id] ? " area-reading" : ""}">
    <div>${measure}<span>${periodOf(item)}</span></div>
    <div class="job-legend">${item.lines.map(line => `<span style="color:${line.color}">
      <i></i>${line.name} <b>${formatValue(line.data.at(-1).value, item.unit)}</b></span>`).join("")}</div>
  </div>`;
}

function reading(item) {
  if (item.survey) return '<div class="survey-heading">Used in the past 30 days <span>Apr–May 2026</span></div>';
  if (item.provider === "statcounter") {
    const ratio = formatValue(item.data.at(-1).value,item.unit);
    return `<div class="reading"><span class="value">${ratio}</span><span class="ratio-unit">chatbot clicks per<br>10,000 search clicks</span><span class="period">${periodOf(item)}</span></div>`;
  }
  if (item.lines) return comparisonReading(item);
  const latest = item.data.at(-1);
  const value = item.id === "rnd" ? latest.value.toFixed(2) + "%" : formatValue(latest.value, item.unit);
  return `<div class="reading">
    <span class="value${item.unit === "₹ crore" ? " rupees" : ""}">${value}</span>
    ${change(item)}<span class="period">${periodOf(item)}</span>
  </div>`;
}

function drawCards() {
  for (const node of grid.querySelectorAll(".plot")) {
    plot(node, byId.get(node.dataset.id));
  }
}

function description(item) {
  if (item.survey) return `<p>${item.note}</p><p class="scope-detail">${item.scope.detail}</p><div class="preview-source">YouGov · April–May 2026</div>`;
  const cadence = item.id === "poverty" ? "Survey years" : item.provider === "diffusion" ? "Half-yearly, then quarterly" : {1:"Monthly", 3:"Quarterly", 12:"Annual"}[item.step];
  return `<p>${item.note}</p>
    <p class="scope-detail">${item.scope.detail}</p>
    <div class="preview-source">${providers[item.provider][0]} · ${cadence}<br>${periodName(item.data[0].period, item.data[0].months || item.step)} – ${periodOf(item)}</div>`;
}

function estimateNote(item) {
  if (item.id === "iitTheses") return '<small class="estimate-note">Recent deposits may be incomplete</small>';
  if (item.id === "institutePapers" && item.data.at(-1).provisional) return '<small class="estimate-note">Dashed lines · indexing in progress</small>';
  if (item.data.at(-1).provisional) {
    const prior = item.data.at(-2);
    return `<small class="estimate-note">Dashed line · indexing in progress. ${prior.period.slice(0,4)}: ${formatValue(prior.value,item.unit)}</small>`;
  }
  const estimates = item.data.filter(d => d.estimated);
  if (!estimates.length) return "";
  const years = estimates.map(d => periodName(d.period, d.months || item.step)).join(", ");
  return `<small class="estimate-note">Dashed line · ${years} estimated</small>`;
}

// These labels compare like periods within a series, never across units.
function impactCaption(item) {
  const latest = item.data.at(-1);
  const at = period => item.data.find(d => d.period === period)?.value;
  const signed = n => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toFixed(1) + "%";
  if (item.id === "hindi") {
    const peak = item.data.reduce((a,b) => a.value > b.value ? a : b);
    return `Peak of ${formatValue(peak.value,item.unit)} views in ${periodName(peak.period,item.step)}`;
  }
  if (latest.ratio) return `${number(latest.ratio[0])} of ${number(latest.ratio[1])} India-affiliated works`;
  if (item.provider === "diffusion") return "Microsoft estimates · half-years in 2025, then quarters";
  if (item.provider === "github" && at("2025-12") && latest.period > "2025-12") {
    return `${(latest.value / at("2025-12")).toFixed(1)}× the ${number(at("2025-12"))} contributors in Q4 2025`;
  }
  if (item.provider === "it" && at("2023-03")) {
    const label = item.id === "itSales" ? "Revenue in US dollars" : "Worldwide headcount";
    return `${label} since FY2023 · ${signed(100 * (latest.value / at("2023-03") - 1))}`;
  }
  return "";
}

function card(item, section) {
  const status = statusOf(item);
  const label = item.scope.label;
  const noteId = (section === "AI impact" ? "impact-note-" : "note-") + item.id;
  const warning = item.state === "failed" ? "last successful check " + dateLabel(item.checked) :
    item.state === "review" ? "new release to verify" : "awaiting a newer period";
  const caption = item.survey ? "YouGov · Multiple answers allowed" : section === "AI impact" ? impactCaption(item) : "";
  let footer = caption;
  if (item.feed) footer = item.provider === "naukri" ? "Oct–Nov 2026 pooled result in details" :
    item.provider === "epfo" ? "Paused · Apr–Jul 2025 provisional" : "Historical · separate survey design";
  if (item.id === "exportVolume") footer = "Volume index · 2015 = 100";
  if (item.id === "exportsReal") footer = "Constant 2015 US dollars";
  if (item.id === "statePatents") footer = "Open to compare other states";
  if (item.id === "aiCountries") footer = "Open to compare other economies";
  const accessibleValue = item.survey ? item.data.map(row => row.name+" "+row.value+"%").join(", ") : item.lines ? item.lines.map(line => line.name + " " + formatValue(line.data.at(-1).value,item.unit)).join(", ") : formatValue(item.data.at(-1).value,item.unit);
  return `<article class="indicator" data-chart="${item.id}">
    <h3>${item.title} ${icon("arrow")}</h3>
    <button class="scope" data-scope="${item.scope.group}" aria-controls="${noteId}" aria-expanded="false" aria-label="About ${item.title}. ${label}">
      ${label} ${icon("info")}
    </button>
    <div id="${noteId}" class="preview" hidden>
      <strong>${item.title}</strong>
      <span>${label}</span>
      ${description(item)}
    </div>
    <a class="chart-link" href="#${item.id}" aria-describedby="${noteId}" aria-label="${item.title}, ${label}, ${periodOf(item)}, ${accessibleValue}. ${status}. Open chart">
      ${reading(item)}
      <div class="plot" data-id="${item.id}"></div>
      ${estimateNote(item)}
      ${needsNote(item) ? `<small>${status} · ${warning}</small>` : footer ? `<small class="job-footer">${footer}</small>` : ""}
    </a>
    ${item.provider === "statcounter" ? `<a class="chart-credit" href="${item.url}">Statcounter Global Stats</a>` : ""}
  </article>`;
}

// Keep the plot clear for inspecting values. In a single column the same
// description expands under the coverage button, without covering the chart.
let activeCard = null;
let hoverTimer;
let pinned = false;
function hidePreview() {
  clearTimeout(hoverTimer);
  if (!activeCard) return;
  activeCard.querySelector(".preview").hidden = true;
  activeCard.querySelector(".scope").setAttribute("aria-expanded", "false");
  activeCard = null;
  pinned = false;
}

function showPreview(card, pin = false) {
  hidePreview();
  activeCard = card;
  pinned = pin;
  card.querySelector(".scope").setAttribute("aria-expanded", "true");
  card.querySelector(".preview").hidden = false;
  positionPreview(card);
}

function positionPreview(card) {
  const preview = card.querySelector(".preview");
  if (getComputedStyle(preview).position !== "fixed") return;
  const box = card.getBoundingClientRect();
  if (box.bottom < 0 || box.top > innerHeight) return hidePreview();
  const gutter = 12;
  const left = box.left > innerWidth - box.right
    ? box.left - preview.offsetWidth - gutter : box.right + gutter;
  const top = Math.min(box.top + 8, innerHeight - preview.offsetHeight - gutter);
  preview.style.left = Math.max(gutter, Math.min(left, innerWidth - preview.offsetWidth - gutter)) + "px";
  preview.style.top = Math.max(gutter, top) + "px";
}

function attachPreviews() {
  for (const card of grid.querySelectorAll(".indicator")) {
    const button = card.querySelector(".scope");
    const link = card.querySelector(".chart-link");
    card.onpointerenter = event => {
      if (event.pointerType !== "mouse" || innerWidth <= 680 || pinned) return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => showPreview(card), 320);
    };
    card.onpointerleave = () => {
      clearTimeout(hoverTimer);
      if (card === activeCard && !pinned && !card.matches(":focus-within")) hidePreview();
    };
    button.onclick = () => {
      if (activeCard === card && pinned) hidePreview();
      else showPreview(card, true);
    };
    // Keyboard focus reveals the same information as hover. On touch the
    // button, separate from the full-chart link, is the explicit toggle.
    link.onfocus = () => requestAnimationFrame(() => {
      if (link.matches(":focus-visible") && innerWidth > 680 && !dialog.open) showPreview(card);
    });
    card.onfocusout = event => {
      if (activeCard === card && !card.contains(event.relatedTarget)) hidePreview();
    };
  }
}
document.addEventListener("pointerdown", event => {
  if (activeCard && !activeCard.contains(event.target)) hidePreview();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !dialog.open && activeCard) {
    event.preventDefault();
    hidePreview();
  }
});
window.addEventListener("scroll", () => {
  clearTimeout(hoverTimer);
  if (!activeCard || innerWidth <= 680) return;
  if (activeCard.querySelector(".chart-link:focus-visible") || pinned) positionPreview(activeCard);
  else hidePreview();
}, {passive:true});

function filterIndicators() {
  hidePreview();
  const terms = search.value.toLowerCase().trim().split(/\s+/);
  const results = catalog.filter(item => {
    if (category && (categories[category] === "AI impact" ? !impactIds.includes(item.id) :
        item.section !== categories[category])) return false;
    if (coverage.value && coverage.value !== item.scope.group) return false;
    const text = [item.title, item.note, (item.allLines || item.lines)?.map(l => l.name).join(" "), item.scope.label, coverageTypes[item.scope.group], headings[item.section], providers[item.provider][0]].join(" ").toLowerCase();
    return terms.every(term => term === "ai" ? /\bai\b|artificial intelligence|ai4bharat/.test(text) : text.includes(term));
  });
  for (const button of $("#categories").children) {
    button.setAttribute("aria-pressed", Number(button.dataset.category) === category);
  }
  const allCount = coverage.value ? catalog.filter(item => item.scope.group === coverage.value).length : catalog.length;
  $("#categories button").textContent = "All " + allCount;
  $("#results").textContent = results.length + " charts";
  $("#empty").hidden = results.length !== 0;
  const key = $(".chart-key");
  const refocus = document.activeElement === coverage;
  grid.innerHTML = categories.slice(1).map((section, i) => {
    const impact = section === "AI impact";
    if (category && categories[category] !== section) return "";
    if (impact && !category && search.value.trim()) return "";
    const items = sectionItems(section, results);
    if (!items.length) return "";
    return `<section class="collection${impact ? " impact" : ""}" aria-labelledby="group-${i}">
      <div class="group-heading">
        <h2 id="group-${i}">${headings[section]} <span>${items.length}</span></h2>
        ${impact ? '<p class="impact-intro">Selected changes in reading, coding and work. These charts alone can’t establish cause.</p>' : ""}
      </div>
      <div class="chart-grid">${items.map(item => card(item, section)).join("")}</div>
    </section>`;
  }).join("");
  (grid.querySelector(".group-heading") || grid).append(key);
  if (refocus) coverage.focus({preventScroll: true});
  attachPreviews();
  drawCards();
}

for (const [key, label] of Object.entries(coverageTypes)) {
  coverage.add(new Option(label, key));
}
coverage.onchange = () => { filterIndicators(); revealTop(); };

$("#categories").innerHTML = categories.map((name,i) =>
  `<button data-category="${i}">${i ? name : "All " + catalog.length}</button>`).join("");
function revealTop() {
  const bar = $(".toolbar");
  const offset = grid.getBoundingClientRect().top - bar.offsetHeight;
  if (offset < 0) window.scrollBy(0, offset);
}
$("#categories").onclick = event => {
  if (!event.target.matches("button")) return;
  if (["#jobs", "#impact"].includes(location.hash)) history.replaceState(null, "", location.pathname + location.search);
  category = Number(event.target.dataset.category);
  filterIndicators();
  revealTop();
};
$(".search").onclick = event => {
  if (event.target.matches(".clear-search")) {
    search.value = "";
    filterIndicators();
    event.target.blur();
  } else search.focus();
};
search.oninput = () => { filterIndicators(); revealTop(); };
$("#empty button").onclick = () => {
  search.value = "";
  category = 0;
  coverage.value = "";
  filterIndicators();
  revealTop();
  $("#categories button").focus({preventScroll: true});
};
document.addEventListener("keydown", event => {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || dialog.open) return;
  if (event.key === "/" && event.target !== search) {
    event.preventDefault();
    search.focus();
    search.select();
  }
  if (event.key === "Escape" && event.target === search) {
    search.value = "";
    filterIndicators();
    search.blur();
  }
});

function sourceList() {
  const missing = registry.filter(item => !item.data.length);
  const notice = missing.length ? `<p>Awaiting the first reading for ${missing.map(i => i.title).join(", ")}. We retry every week.</p>` : "";
  const saved = catalog.filter(item => item.state === "failed" || item.state === "review");
  const warning = saved.length ? `<p class="freshness">We couldn’t refresh ${saved.length === 1 ? "one chart" : saved.length + " charts"} on ${dateLabel(snapshot.checked)}. We kept the previous readings and will retry next week.</p>
    <div class="pending">${saved.map(item => `<a href="#${item.id}">${item.title}</a>`).join(" · ")}</div>` : "";
  return notice + warning + Object.entries(providers).map(([key,[name, url, description]]) => {
    const items = catalog.filter(item => item.provider === key);
    if (!items.length) return "";
    return `<section class="source">
      <h3><a href="${url}">${name} ${icon("arrow")}</a></h3>
      <p>${description}</p>
      ${items.map(item => `<a class="source-row" href="#${item.id}">
        <span>${item.title}${needsNote(item) ? " · " + statusOf(item) : ""}<small>${item.scope.label}</small></span><span>${periodOf(item)}</span>
      </a>`).join("")}
    </section>`;
  }).join("") + '<a href="https://github.com/paraschopra/singularity-index-india/blob/main/SOURCES.md">More sources under consideration</a>';
}

function comparisonTable(item) {
  const rows = comparisonRows(item);
  const extra = item.provider === "epfo" ? "All ages" : item.provider === "exposure" ? "Sample n" : "";
  return `<details><summary>Data table (${rows.length} observations)</summary>
    ${extra === "Sample n" ? "<p class='context'>Sample n counts surveyed workers in each cell. Estimates use survey weights and the full urban age group as denominator. Three-month means have no single sample size.</p>" : ""}
    <table class="job-table"><thead><tr><th>Period</th><th>Group</th><th>${item.unit}</th>${extra ? `<th>${extra}</th>` : ""}</tr></thead>
    <tbody>${rows.map(row => `<tr><td>${row.label || periodName(row.period,row.months || item.step)}${rowNote(row) ? `<small>${rowNote(row)}</small>` : ""}</td>
      <td>${row.url ? `<a href="${row.url}">${row.name}</a>` : row.name}</td><td>${number(row.value,item.unit === "INR" ? 2 : 4)}</td>${extra ? `<td>${row.denominator || row.sample ? number(row.denominator || row.sample) : "—"}</td>` : ""}</tr>`).join("")}</tbody></table>
  </details>`;
}

function relatedContext(item) {
  if (item.id === "aiCountries") return '<p class="context">Compare the same period across economies. Several have identical estimates across all four periods in the Q2 2026 release. The source CSV gives no uncertainty intervals. See <a href="#genAIUse">India’s series</a>.</p>';
  if (item.id === "genAIUse") return '<p class="context"><a href="#aiCountries">Compare India with other economies</a> using the same Microsoft estimates.</p>';
  if (["staff","revenue"].includes(item.id)) return '<p class="context"><a href="#itComparison">Compare staffing, revenue and sales per employee</a> on one chart.</p>';
  if (item.id === "patents") return '<p class="context">The <a href="#statePatents">state breakdown</a> uses fiscal years ending in March. These calendar-year totals overlap with the state data.</p>';
  if (item.id === "upi" || item.id === "upiTicket") return '<p class="context">Compare <a href="#upiSplit">transfers and merchant payments</a>, their <a href="#upiMeans">average sizes</a> and <a href="#paymentSize">UPI with cards and wallets</a>. Revisions can differ across sources.</p>';
  if (item.id === "itComparison") return '<p class="context">See the raw <a href="#staff">workforce</a>, <a href="#itSales">revenue</a> and <a href="#revenue">revenue per employee</a>. All three lines share company data and each equals 100 in FY2023.</p>';
  if (item.id === "poverty") return '<p class="context">The World Bank labels survey rounds by their starting year. The 2023 point covers 2023–24. Both <a href="https://data.worldbank.org/indicator/SI.POV.DDAY?locations=IN">$3.00</a> and <a href="https://data.worldbank.org/indicator/SI.POV.LMIC?locations=IN">$4.20</a> are international poverty lines.</p>';
  if (item.id === "institutePapers") return `<p class="context">OpenAlex queries · ${item.allLines.map(l => `<a href="${l.url}">${l.name}</a>`).join(" · ")}. See also IIT Madras <a href="#iitPatents">patent filings</a> and <a href="#iitTheses">theses</a>.</p>`;
  if (item.provider === "payments") return '<p class="context">Compare <a href="#upiSplit">UPI counts</a>, <a href="#upiMeans">UPI averages</a> and <a href="#paymentSize">payment methods</a>. The first two share NPCI data. The third uses RBI figures. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></p>';
  if (item.survey) return '<p class="context">See the <a href="https://www.businesstoday.in/technology/artificial-intelligence/story/ai-assistants-close-in-on-search-engines-as-indias-online-discovery-habits-shift-yougov-542181-2026-07-10">published survey results</a> or compare with <a href="#searchReferrals">website referrals</a>, which measure clicks.</p>';
  if (item.provider === "statcounter") return '<p class="context">The ratio fell sharply in October and November 2026. The source does not establish why or whether chatbot use fell. See <a href="#aiSearch">what people say they use</a>. This ratio adapts <a href="https://gs.statcounter.com/search-vs-social-vs-ai-chatbot-market-share/all/india">Statcounter Global Stats</a> under <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</p>';
  if (item.provider === "openalex" && item.data.at(-1).provisional) {
    const prior = item.data.at(-2);
    return `<p class="context">OpenAlex had indexed these works with a ${item.data.at(-1).period.slice(0,4)} publication date by ${dateLabel(item.checked)}. Records can appear late or carry issue dates later this year. Future years are excluded. The last full year was ${prior.period.slice(0,4)} (${formatValue(prior.value,item.unit)}). ${change({...item,data:item.data.slice(0,-1)})}</p>` + researchLinks(item);
  }
  return researchLinks(item);
}

function researchLinks(item) {
  if (item.provider === "dst") {
    const last = item.data.findLast(d => !d.estimated);
    return `<p class="context">${last ? `The last observed value was ${formatValue(last.value,item.unit,true)} in ${periodName(last.period, item.step)}. ` : ""}${item.data.some(d => d.estimated) ? "The department projects the dashed portion from sector growth trends. " : ""}This chart follows India’s April–March fiscal years throughout. The <a href="https://api.worldbank.org/v2/country/IND/indicator/GB.XPD.RSDV.GD.ZS?format=json&amp;per_page=100">World Bank series</a> has a different reporting schedule.</p>`;
  }
  if (item.id === "aiGlobal") return '<p class="context">The denominator includes <a href="https://api.openalex.org/works?filter=primary_topic.subfield.id:1702&amp;group_by=publication_year">all AI works worldwide</a>. Compare with <a href="#aiShare">AI’s share of Indian research</a>.</p>';
  if (item.id === "aiShare") return '<p class="context">The denominator includes <a href="https://api.openalex.org/works?filter=institutions.country_code:IN&amp;group_by=publication_year">all India-affiliated works</a>. Compare with <a href="#aiGlobal">India’s share of global AI research</a>.</p>';
  if (item.id === "tcs") return '<p class="context">TCS is one of five companies in the <a href="#staff">IT workforce</a> chart. Compare that group with <a href="#itSales">the same firms’ revenue</a>.</p>';
  if (item.id === "itSales") return '<p class="context">Compare <a href="#staff">headcount at the same five firms</a> and <a href="#revenue">revenue per employee</a>. Exchange rates, prices and outsourcing also affect these figures.</p>';
  return "";
}

function researchMath(item) {
  const latest = item.data.at(-1);
  if (!latest.ratio) return "";
  const [ai, total] = latest.ratio;
  const base = item.id === "aiGlobal" ? "AI works worldwide" : "works in all fields with an Indian affiliation";
  return `<div class="ratio-math"><b>${number(ai)} ÷ ${number(total)} × 100 = ${formatValue(latest.value, "%")}</b>
    ${periodOf(item)} · <a href="#aiWorks">India-affiliated AI works</a> as a share of ${base}.</div>`;
}

function dataTable(item) {
  if (item.data.at(-1).ratio) return `<details><summary>Calculation by publication year</summary>
    <table class="share-table"><thead><tr><th>Year</th><th>AI with India</th><th>${item.id === "aiGlobal" ? "AI worldwide" : "All with India"}</th><th>Share</th></tr></thead>
    <tbody>${[...item.data].reverse().map(d => `<tr><td>${d.period.slice(0,4)}${d.provisional ? " (prov.)" : ""}</td><td>${number(d.ratio[0])}</td><td>${number(d.ratio[1])}</td><td>${formatValue(d.value,"%")}</td></tr>`).join("")}</tbody></table></details>`;
  if (item.lines) return comparisonTable(item);
  if (item.survey) return `<details><summary>Survey responses</summary><table><thead><tr><th>Channel</th><th>Used in past 30 days</th></tr></thead>
    <tbody>${item.data.map(d => `<tr><td>${d.name}</td><td>${d.value}%</td></tr>`).join("")}</tbody></table></details>`;
  if (item.provider === "statcounter") return `<details><summary>Monthly referral data</summary>
    <p class="context">Shares of the three sources combined, rounded by Statcounter. The last column divides chatbot share by search share and multiplies by 10,000.</p>
    <table class="job-table"><thead><tr><th>Month</th><th>Search</th><th>Social</th><th>AI</th><th>Per 10k</th></tr></thead>
    <tbody>${[...item.data].reverse().map(d => `<tr><td>${periodName(d.period,1)}</td><td>${d.shares.search}%</td><td>${d.shares.social}%</td><td>${d.shares.ai}%</td><td>${formatValue(d.value,item.unit)}</td></tr>`).join("")}</tbody></table></details>`;
  return `<details>
      <summary>Data table (${item.data.length} observations)</summary>
      <table>
        <thead><tr><th>Period</th><th>${item.unit}</th></tr></thead>
        <tbody>${[...item.data].reverse().map(d =>
          `<tr><td>${d.url ? `<a href="${d.url}">${periodName(d.period,item.step)}</a>` : periodName(d.period, d.months || item.step)}${d.estimated ? " · Estimate" : d.provisional ? " · Provisional" : ""}</td><td>${number(d.value,6)}</td></tr>`).join("")}</tbody>
      </table>
    </details>`;
}

function areaChooser(item) {
  const countries = item.id === "aiCountries";
  const options = item.allLines.map(line => line.name);
  return `<fieldset class="area-picker"><legend>${countries ? "Compare India with up to two economies" : "Compare up to three states or territories"}</legend>
    ${item.lines.map((line, i) => `<select aria-label="Area ${i+1}" ${countries && i === 0 ? "disabled" : ""}>
      ${i ? '<option value="">None</option>' : ""}
      ${options.map(name => `<option ${line.name === name ? "selected" : ""}>${name}</option>`).join("")}
    </select>`).join("")}
    <small>The table and download include all areas.</small></fieldset>`;
}

function details(item) {
  const [name, url, description] = providers[item.provider];
  return `<div class="detail-coverage" data-scope="${item.scope.group}">${item.scope.label}</div>
    ${comparisonDefaults[item.id] ? areaChooser(item) : ""}
    ${reading(item)}
    <div class="plot expanded" data-id="${item.id}" tabindex="0"></div>
    ${estimateNote(item)}
    ${researchMath(item)}
    ${item.provider === "naukri" ? jobNotes(item) : ""}
    <p>${item.note}</p>
    ${relatedContext(item)}
    ${item.feed && item.provider !== "naukri" ? jobNotes(item) : ""}
    <p class="scope-detail">${item.scope.detail}</p>
    <div class="citation">
      <a href="${item.url}">${name} ${icon("arrow")}</a>
      <span>${statusOf(item)}</span>
    </div>
    <p class="context">${description} ${item.url !== url ? '<a href="' + url + '">Source notes</a>' : ""}</p>
    ${freshness(item)}
    <div class="detail-actions">
      <button id="csv">${icon("download")} Download CSV</button>
      <a href="#sources">All sources</a>
    </div>
    ${dataTable(item)}`;
}

function drawDetails() {
  const node = $(".expanded");
  if (!node || !dialog.open) return;
  const item = byId.get(node.dataset.id);
  const picker = $(".area-picker");
  if (!picker) return plot(node, item);
  const selects = [...picker.querySelectorAll("select")];
  const selected = selects.map(s => s.value).filter(Boolean);
  for (const select of selects) {
    for (const option of select.options) {
      option.disabled = option.value !== select.value && selected.includes(option.value);
    }
  }
  const view = {...item, lines:selectedLines(item.allLines, selected)};
  $("#dialog-body .job-reading").outerHTML = comparisonReading(view);
  plot(node, view);
}

function quarterNote() {
  const note = $("#quarter-note").content.cloneNode(true);
  const rows = note.querySelector("tbody");
  for (const [id, label] of [["nlp","NLP"], ["automation","Automation"], ["ml","ML"], ["pushes","Pushes"]]) {
    const title = byId.has(id) ? `<a href="#${id}">${label}</a>` : label;
    const cells = ["2025-12", "2026-03", "2026-06"].map(period => {
      const delta = quarterChange(id, period);
      if (delta === null) return "<td>—</td>";
      return `<td>${delta < 0 ? "−" : delta > 0 ? "+" : ""}${Math.abs(delta).toFixed(1)}%</td>`;
    });
    rows.insertAdjacentHTML("beforeend", `<tr><th scope="row">${title}</th>${cells.join("")}</tr>`);
  }
  return note;
}

function route() {
  hidePreview();
  const id = location.hash.slice(1);
  if (id === "jobs" || id === "impact") {
    if (dialog.open) dialog.close();
    search.value = "";
    coverage.value = "";
    category = categories.indexOf(id === "impact" ? "AI impact" : "Work");
    filterIndicators();
    $(".toolbar").scrollIntoView({block:"start"});
    return;
  }
  const item = catalog.find(item => item.id === id);
  if (!item && !["methodology", "sources", "q4-2025", "chatgpt-launch"].includes(id)) {
    if (dialog.open) {
      dialog.close();
      opener?.focus({preventScroll:true});
    }
    return;
  }
  if (id === "chatgpt-launch") {
    $("#dialog-title").textContent = "ChatGPT launch";
    $("#dialog-body").innerHTML = $("#chatgpt-note").innerHTML;
  } else if (id === "q4-2025") {
    $("#dialog-title").textContent = "Coding tools and Q4 2025";
    $("#dialog-body").replaceChildren(quarterNote());
  } else {
    $("#dialog-title").textContent = item?.title ?? (id === "sources" ? "Sources" : "Methodology");
    $("#dialog-body").innerHTML = item ? details(item) : id === "sources" ? sourceList() : $("#method").innerHTML;
  }
  if (!dialog.open) {
    opener = document.activeElement;
    dialog.showModal();
  }
  $("#dismiss").focus({preventScroll:true});
  dialog.scrollTop = 0;
  if (item) {
    if (comparisonDefaults[item.id]) $(".area-picker").onchange = drawDetails;
    $("#csv").onclick = () => download([item], "india-" + item.id);
    drawDetails();
  }
}

function closeDialog() {
  history.replaceState(null, "", location.pathname + location.search);
  route();
}
dialog.oncancel = event => { event.preventDefault(); closeDialog(); };
$("#dismiss").onclick = closeDialog;
dialog.onclick = event => {
  if (event.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom) closeDialog();
};
window.addEventListener("hashchange", route);

function redraw() {
  drawComparison();
  drawCards();
  drawDetails();
}
filterIndicators();
drawComparison();
route();
let pending;
window.addEventListener("resize", () => {
  hidePreview();
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(redraw);
});
document.fonts.ready.then(redraw);
