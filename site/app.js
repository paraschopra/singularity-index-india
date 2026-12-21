const $ = selector => document.querySelector(selector);
const snapshot = window.INDIA_DATA;
const search = $(".search input");
const dialog = $("dialog");
const grid = $("#indicators");
let category = 0;
let years = 0;
let opener = null;
const dateLabel = date => new Date(date + "T12:00:00").toLocaleDateString("en-GB",
  {day: "numeric", month: "short", year: "numeric"});
const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const retained = item => snapshot.retained.includes(item.id);
const periodOf = item => periodName(item.data.at(-1).period, item.step);

$("#checked").innerHTML = `Checked ${dateLabel(snapshot.checked)}`;
if (snapshot.failed.length) {
  $("#checked").classList.add("warning");
  $("#checked").innerHTML += ' · <a href="#sources">Partial update</a>';
}

function download(items, name) {
  const rows = [["Indicator", "Reporting period", "Period ending month", "Value", "Unit", "Source", "URL", "Checked"]];
  for (const item of items) {
    for (const {period, value} of item.data) {
      rows.push([item.title, periodName(period, item.step), period, value, item.unit,
        providers[item.provider][0], item.url, item.checked]);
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
  $("#through").textContent =  "through " + periodName(lines[0].data.at(-1).period, 3);
  plot($("#overview"), null, lines);
}
$("#range").onclick = event => {
  if (!event.target.matches("button")) return;
  years = Number(event.target.dataset.years);
  for (const button of $("#range").children) button.setAttribute("aria-pressed", button === event.target);
  drawComparison();
};

function reading(item) {
  return `<div class="reading">
    <span class="value">${formatValue(item.data.at(-1).value, item.unit)}</span>
    ${change(item)}<span class="period">${periodOf(item)}</span>
  </div>`;
}

function drawCards() {
  for (const node of grid.querySelectorAll(".plot")) {
    plot(node, catalog.find(item => item.id === node.dataset.id));
  }
}

function filterIndicators() {
  const terms = search.value.toLowerCase().trim().split(/\s+/);
  const results = catalog.filter(item => {
    if (category && item.category !== category) return false;
    const text = [item.title, item.note, categories[item.category], providers[item.provider][0]].join(" ").toLowerCase();
    return terms.every(term => text.includes(term));
  });
  for (const button of $("#categories").children) {
    button.setAttribute("aria-pressed", Number(button.dataset.category) === category);
  }
  $("#results").textContent = results.length + " indicators";
  $("#empty").hidden = results.length !== 0;
  grid.innerHTML = results.map(item => `
    <a class="indicator" href="#${item.id}" aria-label="${item.title}, ${periodOf(item)}, ${formatValue(item.data.at(-1).value, item.unit)}. Open chart">
      <h2>${item.title} ${icon("arrow")}</h2>
      ${reading(item)}
      <div class="plot" data-id="${item.id}"></div>
      ${retained(item) ? '<small>Update failed · last checked ' + dateLabel(item.checked) + '</small>' : ''}
    </a>`).join("");
  drawCards();
}

$("#categories").innerHTML = categories.map((name,i) => `<button data-category="${i}">${name}</button>`).join("");
$("#categories").onclick = event => {
  if (!event.target.matches("button")) return;
  category = Number(event.target.dataset.category);
  filterIndicators();
  event.target.scrollIntoView({block: "nearest", inline: "nearest"});
};
$(".search").onclick = event => {
  if (event.target.matches(".clear-search")) {
    search.value = "";
    filterIndicators();
    event.target.blur();
  } else search.focus();
};
search.oninput = filterIndicators;
$("#empty button").onclick = () => {
  search.value = "";
  category = 0;
  filterIndicators();
  search.focus();
};
document.addEventListener("keydown", event => {
  if (event.metaKey || event.ctrlKey || event.altKey || dialog.open) return;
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
  return Object.entries(providers).map(([key,[name, url, description]]) => {
    const items = catalog.filter(item => item.provider === key);
    return `<section class="source">
      <h3><a href="${url}">${name} ${icon("arrow")}</a></h3>
      <p>${description}</p>
      ${items.map(item => `<a class="source-row" href="#${item.id}">
        <span>${item.title}${retained(item) ? " · update failed" : ""}</span><span>${periodOf(item)}</span>
      </a>`).join("")}
      <small>Checked ${dateLabel(items.map(i => i.checked).sort()[0])}</small>
    </section>`;
  }).join("") + '<a href="https://github.com/paraschopra/singularity-index-india/blob/main/SOURCES.md">More sources under consideration</a>';
}

function details(item) {
  const [name, url, description] = providers[item.provider];
  return `${reading(item)}
    <div class="plot expanded" data-id="${item.id}" tabindex="0"></div>
    <p>${item.note}</p>
    <div class="citation">
      <a href="${item.url}">${name} ${icon("arrow")}</a>
      <span>${retained(item) ? "Update failed · last checked" : "Checked"} ${dateLabel(item.checked)}</span>
    </div>
    <p class="context">${description} ${item.url !== url ? '<a href="' + url + '">Source notes</a>' : ""}</p>
    <div class="detail-actions">
      <button id="csv">${icon("download")} Download CSV</button>
      <a href="#sources">All sources</a>
    </div>
    <details>
      <summary>Data table (${item.data.length} observations)</summary>
      <table>
        <thead><tr><th>Period</th><th>${item.unit}</th></tr></thead>
        <tbody>${[...item.data].reverse().map(d =>
          `<tr><td>${periodName(d.period, item.step)}</td><td>${number(d.value,6)}</td></tr>`).join("")}</tbody>
      </table>
    </details>`;
}

function drawDetails() {
  const node = $(".expanded");
  if (node && dialog.open) plot(node, catalog.find(i => i.id === node.dataset.id));
}

function route() {
  const id = location.hash.slice(1);
  const item = catalog.find(item => item.id === id);
  if (!item && id !== "methodology" && id !== "sources") {
    if (dialog.open) {
      dialog.close();
      opener?.focus({preventScroll:true});
    }
    return;
  }
  $("#dialog-title").textContent = item?.title ?? (id === "sources" ? "Sources" : "Methodology");
  $("#dialog-body").innerHTML = item ? details(item) : id === "sources" ? sourceList() : $("#method").innerHTML;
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
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(redraw);
});
document.fonts.ready.then(redraw);
