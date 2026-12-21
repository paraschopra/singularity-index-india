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
  if (item.lines) {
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

const periodOf = item => periodName(item.data.at(-1).period, item.step);

$("#checked").innerHTML = `Checked ${dateLabel(snapshot.checked)}`;
const pendingCount = catalog.filter(item => item.lines && needsNote(item)).length + snapshot.failed.length;
if (pendingCount) {
  $("#checked").classList.add("warning");
  $("#checked").innerHTML += ` <a href="#sources">${pendingCount} pending</a>`;
}

function jobRows(item) {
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

function download(items, name) {
  const rows = [["Indicator","Coverage","Geographic basis","Reporting period","Period ending month","Value","Unit","Source","URL","Last successful check","Last change","Status","Series","All new EPF subscribers","Survey cell n","Notes"]];
  for (const item of items) {
    for (const row of item.lines ? jobRows(item) : item.data) {
      rows.push([item.title, coverageTypes[item.scope.group], item.scope.label, row.label || periodName(row.period, item.step),
        row.period, row.value, item.unit, providers[item.provider][0], row.url || item.url, item.checked,
        item.changed, statusOf(item),row.name || "",row.denominator || "",row.sample || "",row.note || ""]);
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
  const measure = item.unit === "YoY %" ? "YoY growth" : item.unit === "Subscribers" ? "New registrations" :
    item.provider === "epfo" ? "Share of registrations" : "Share of age group";
  return `<div class="job-reading">
    <div>${measure}<span>${periodOf(item)}</span></div>
    <div class="job-legend">${item.lines.map(line => `<span style="color:${line.color}">
      <i></i>${line.name} <b>${formatValue(line.data.at(-1).value, item.unit)}</b></span>`).join("")}</div>
  </div>`;
}

function reading(item) {
  if (item.lines) return comparisonReading(item);
  return `<div class="reading">
    <span class="value">${formatValue(item.data.at(-1).value, item.unit)}</span>
    ${change(item)}<span class="period">${periodOf(item)}</span>
  </div>`;
}

function drawCards() {
  for (const node of grid.querySelectorAll(".plot")) {
    plot(node, byId.get(node.dataset.id));
  }
}

function description(item) {
  const cadence = {1:"Monthly", 3:"Quarterly", 12:"Annual"}[item.step];
  return `<p>${item.note}</p>
    <p class="scope-detail">${item.scope.detail}</p>
    <div class="preview-source">${providers[item.provider][0]} · ${cadence}<br>${periodName(item.data[0].period, item.step)} – ${periodOf(item)}</div>`;
}

function card(item) {
  const status = statusOf(item);
  const label = item.scope.label;
  const noteId = "note-" + item.id;
  const warning = item.state === "failed" ? "last successful check " + dateLabel(item.checked) :
    item.state === "review" ? "new release to verify" : "awaiting a newer period";
  const footer = item.lines && !needsNote(item) ? item.provider === "naukri" ? "Oct–Nov 2026 pooled result in details" :
    item.provider === "epfo" ? "Paused · Apr–Jul 2025 provisional" : "Historical · separate survey design" : "";
  const accessibleValue = item.lines ? item.lines.map(line => line.name + " " + formatValue(line.data.at(-1).value,item.unit)).join(", ") : formatValue(item.data.at(-1).value,item.unit);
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
      ${needsNote(item) ? `<small>${status} · ${warning}</small>` : footer ? `<small class="job-footer">${footer}</small>` : ""}
    </a>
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
    if (category && item.section !== categories[category]) return false;
    if (coverage.value && coverage.value !== item.scope.group) return false;
    const text = [item.title, item.note, item.lines?.map(l => l.name).join(" "), item.scope.label, coverageTypes[item.scope.group], headings[item.section], providers[item.provider][0]].join(" ").toLowerCase();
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
    const items = results.filter(item => item.section === section);
    if (!items.length) return "";
    return `<section class="collection" aria-labelledby="group-${i}">
      <div class="group-heading">
        <h2 id="group-${i}">${headings[section]} <span>${items.length}</span></h2>
      </div>
      <div class="chart-grid">${items.map(card).join("")}</div>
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
  if (location.hash === "#jobs") history.replaceState(null, "", location.pathname + location.search);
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

function jobTable(item) {
  const rows = jobRows(item);
  const extra = item.provider === "epfo" ? "All ages" : item.provider === "exposure" ? "Sample n" : "";
  return `<details><summary>Data table (${rows.length} observations)</summary>
    ${extra === "Sample n" ? "<p class='context'>Sample n counts surveyed workers in each cell. Estimates use survey weights and the full urban age group as denominator. Three-month means have no single sample size.</p>" : ""}
    <table class="job-table"><thead><tr><th>Period</th><th>Group</th><th>${item.unit}</th>${extra ? `<th>${extra}</th>` : ""}</tr></thead>
    <tbody>${rows.map(row => `<tr><td>${row.label || periodName(row.period,item.step)}${row.note ? `<small>${row.note}</small>` : ""}</td>
      <td>${row.name}</td><td>${number(row.value,4)}</td>${extra ? `<td>${row.denominator || row.sample ? number(row.denominator || row.sample) : "—"}</td>` : ""}</tr>`).join("")}</tbody></table>
  </details>`;
}

function details(item) {
  const [name, url, description] = providers[item.provider];
  return `<div class="detail-coverage" data-scope="${item.scope.group}">${item.scope.label}</div>
    ${reading(item)}
    <div class="plot expanded" data-id="${item.id}" tabindex="0"></div>
    ${item.provider === "naukri" ? jobNotes(item) : ""}
    <p>${item.note}</p>
    ${item.lines && item.provider !== "naukri" ? jobNotes(item) : ""}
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
    ${item.lines ? jobTable(item) : `<details>
      <summary>Data table (${item.data.length} observations)</summary>
      <table>
        <thead><tr><th>Period</th><th>${item.unit}</th></tr></thead>
        <tbody>${[...item.data].reverse().map(d =>
          `<tr><td>${periodName(d.period, item.step)}</td><td>${number(d.value,6)}</td></tr>`).join("")}</tbody>
      </table>
    </details>`}`;
}

function drawDetails() {
  const node = $(".expanded");
  if (node && dialog.open) plot(node, catalog.find(i => i.id === node.dataset.id));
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
  if (id === "jobs") {
    if (dialog.open) dialog.close();
    search.value = "";
    coverage.value = "";
    category = categories.indexOf("Work");
    filterIndicators();
    $(".toolbar").scrollIntoView({block:"start"});
    return;
  }
  const item = catalog.find(item => item.id === id);
  if (!item && !["methodology", "sources", "q4-2025"].includes(id)) {
    if (dialog.open) {
      dialog.close();
      opener?.focus({preventScroll:true});
    }
    return;
  }
  if (id === "q4-2025") {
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
