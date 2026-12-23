const featured = [
  ["nlp", "NLP contributors", "#e86900", "#bd4d00"],
  ["automation", "Automation", "#0a214e", "#0a214e"],
  ["ml", "ML contributors", "#13732d", "#076423"],
  ["pushes", "GitHub pushes", "#527fa5", "#37698e"],
];

function compare(years) {
  const lines = featured.filter(([id]) => byId.has(id)).map(([id, name, color, ink]) => {
    const data = byId.get(id).data;
    const base = data.find(d => d.period === "2022-12").value;
    return {id, name, color, ink, data: data.map(d => ({period: d.period, value: d.value / base}))};
  });
  const first = lines.map(l => l.data[0].period).sort().at(-1);
  const last = lines.map(l => l.data.at(-1).period).sort()[0];
  for (const line of lines) {
    line.data = line.data.filter(d => first <= d.period && d.period <= last).slice(years ? -years * 4 : 0);
  }
  return lines;
}

function periodName(period, step) {
  const [year, month] = period.split("-").map(Number);
  if (step === 6) return `H${month / 6} ${year}`;
  if (step === 3) return `Q${month / 3} ${year}`;
  if (step === 12 && month === 6) return (year-1) + "–" + String(year).slice(-2);
  if (step === 12) return month === 3 ? "FY" + year : String(year);
  return new Date(year, month - 1).toLocaleDateString("en-GB", {month: "short", year: "numeric"});
}

function number(value, decimals = 0) {
  return value.toLocaleString("en-US", {maximumFractionDigits: decimals});
}

function formatValue(value, unit, full = false) {
  if (unit === "×") return value.toFixed(full ? 2 : 1) + "×";
  if (unit === "YoY %") return (value > 0 ? "+" : "") + number(value, full ? 4 : 1) + "%";
  if (unit === "%") return number(value, full ? 6 : 2) + "%";
  if (unit === "TWh") return number(value, full ? 3 : 1) + " TWh";
  if (unit === "Per 100 people") return number(value, full ? 6 : 2) + " / 100";
  if (unit === "₹ crore") return full ? "₹" + number(value, 2) + " crore" :
    "₹" + number(value / 100000, 2) + " lakh cr";
  if (unit === "Per 10,000 search referrals") return value === 0 ? "≈0" : "≈" + number(value, 0);
  if (unit === "INR") return "₹" + number(value, full ? 2 : 0);
  if (unit === "Per million") return number(value, full ? 6 : 0) + " / M";
  if (unit === "Per 1,000 live births") return number(value, 1) + " / 1k";
  if (unit === "Per 100,000 people") return number(value, 1) + " / 100k";
  if (unit.endsWith("= 100")) return number(value, full ? 4 : 1);
  const prefix = unit === "US$" || unit === "2015 US$" ? "$" : unit === "PPP $" ? "Int$ " : "";
  if (!full && value >= 1e6) {
    const [scale, suffix] = value >= 1e9 ? [1e9, "B"] : [1e6, "M"];
    return prefix + number(value / scale, value < scale * 10 ? 2 : 1) + suffix;
  }
  return prefix + number(value, full ? 6 : 0);
}

function change(item) {
  if (item.data.at(-1).provisional || item.provider === "statcounter" || item.provider === "shodh" || item.survey) return "";
  const value = item.data.at(-1).value;
  const latest = monthIndex(item.data.at(-1).period);
  const quarterly = item.provider === "diffusion";
  const previous = item.data.find(d => monthIndex(d.period) === latest - (quarterly ? 3 : 12))?.value;
  if (!previous) return "";
  const pp = item.unit === "%";
  const diff = pp ? value - previous : (value / previous - 1) * 100;
  const amount = number(Math.abs(diff), pp || Math.abs(diff) < 1 ? 2 : Math.abs(diff) >= 100 ? 0 : 1);
  return `<span class="delta ${diff > 0 ? 'rise' : diff < 0 ? 'fall' : ''}">${diff > 0 ? '+' : diff < 0 ? '−' : ''}${amount}${pp ? " pp" : "%"} ${quarterly ? "QoQ" : "YoY"}</span>`;
}

function yScale(max, min = 0) {
  if (min < 0) {
    const span = Math.max(0, max) - min;
    const power = 10 ** Math.floor(Math.log10(span / 4));
    const step = [1, 2, 2.5, 5, 10].find(v => v * power >= span / 4) * power;
    const base = Math.floor(min / step) * step;
    const count = Math.ceil((Math.max(0, max) - base) / step);
    return {base, limit:base + step * count, ticks:Array.from({length:count+1}, (_,i) => base + i * step)};
  }
  if (max === 0) return {limit:1,ticks:[0,0.5,1]};
  const power = 10 ** Math.floor(Math.log10(max / 5));
  const step = [1, 2, 2.5, 5, 10].find(v => max * 1.035 / power <= v * 6) * power;
  const count = Math.ceil(max * 1.035 / step);
  return {limit: step * count, ticks: Array.from({length: count + 1}, (_, i) => i * step)};
}

function axisValue(y, unit) {
  if (unit === "YoY %") return number(y, 1) + "%";
  if (unit === "×" || unit === "%") return number(y, 2) + unit;
  if (unit === "Subscribers" && y >= 1000) return number(y / 1e3,1) + "k";
  if (y >= 1e9) return number(y / 1e9, 2) + "B";
  if (y >= 1e6) return number(y / 1e6, 2) + "M";
  return number(y, 2);
}

// Month-end positions preserve the spacing of monthly, quarterly and annual series.
function monthIndex(period) {
  return Number(period.slice(0, 4)) * 12 + Number(period.slice(5)) - 1;
}

// Growth for a specific pair of adjacent quarters, independent of the chart zoom and baseline.
function quarterChange(id, period) {
  const points = byId.get(id)?.data || [];
  const current = points.find(d => d.period === period);
  const previous = points.find(d => monthIndex(d.period) === monthIndex(period) - 3);
  return current && previous?.value ? 100 * (current.value / previous.value - 1) : null;
}

// Observations sit at month end. Position product events within the actual month.
function eventPosition(date) {
  const [year, month, day] = date.split("-").map(Number);
  return monthIndex(date.slice(0, 7)) - 1 + day / new Date(year, month, 0).getDate();
}

// In date order, so each visible date range gets only its latest launch.
const launches = [
  {date:"2022-11-30", label:"ChatGPT launch", key:"chatgpt"},
  {date:"2025-02-24", label:"Claude Code launch", key:"claude"},
  {date:"2025-10-06", label:"Codex launch", key:"codex"},
];

// General-purpose AI is the earlier reference for readership, research and work.
function latestLaunch(start, end, item) {
  const chat = launches[0];
  const atChat = eventPosition(chat.date);
  if (item && ["wiki","openalex","it","naukri","exposure","epfo","plfs","dst"].includes(item.provider)
      && start <= atChat && atChat <= end) return chat;
  return launches.findLast(event => {
    const at = eventPosition(event.date);
    return at >= start && at <= end;
  });
}

function plot(container, item, lines) {
  if (item?.survey) {
    container.removeAttribute("tabindex");
    container.classList.add("survey-plot");
    container.innerHTML = item.data.map(row =>
      `<div><span>${row.name}</span><div><i style="width:${row.value}%"></i></div><b>${row.value}%</b></div>`
    ).join("");
    return;
  }
  const hero = !item;
  const step = item?.step ?? 3;
  const unit = item?.unit ?? "×";
  if (!hero) lines = item.lines || [{name: item.title, data: item.data, color: "#11100e"}];
  const values = lines[0].data;
  const width = container.clientWidth, height = container.clientHeight;
  if (!width || !height) return;
  const size = Math.max(12, Math.min(hero ? 18 : 14, width / (hero ? 54 : 32)));
  const readings = lines.flatMap(l => l.data.map(d => d.value));
  const {ticks, limit, base = 0} = yScale(Math.max(...readings), Math.min(0, ...readings));
  const labels = ticks.map(v => axisValue(v, unit));
  const left = Math.ceil(Math.max(...labels.map(l => l.length)) * size * .56 + 12);
  const direct = hero && width >= 680;
  const labelSize = Math.min(19, Math.max(15, width / 55));
  const right = width - (direct ? Math.ceil(labelSize * 10.6 + 12) : 10);
  const bars = item?.provider === "diffusion";
  const centre = d => monthIndex(d.period) - (d.months || 0) / 2;
  const start = monthIndex(values[0].period) - (values[0].months || 0), end = monthIndex(values.at(-1).period);
  const dots = item?.id === "poverty";
  const event = dots ? null : latestLaunch(start, end, item);
  const top = event && !hero ? 26 : 10, bottom = height - size - 13;
  const x = month => left + (month - start) / (end - start) * (right - left);
  const y = value => bottom - (value - base) / (limit - base) * (bottom - top);
  const pieces = [];
  const rule = (a,b,c,d,kind) => pieces.push(`<path class="${kind}" d="M${a} ${b}L${c} ${d}"/>`);
  const textAt = (a,b,text,anchor,attrs = "") =>
    pieces.push(`<text x="${a}" y="${b}" text-anchor="${anchor}" ${attrs}>${text}</text>`);
  ticks.forEach((tick,i) => {
    rule(left, y(tick), right + 6, y(tick), "guide");
    textAt(left - 9, y(tick) + size * .33, labels[i], "end");
    rule(left - 4, y(tick), left, y(tick), "axis");
  });
  rule(left, top, left, bottom, "axis");
  rule(left, bottom, right + 6, bottom, "axis");
  if (base < 0) rule(left, y(0), right, y(0), "axis");
  const firstYear = Math.floor(start / 12), lastYear = Math.floor(end / 12);
  const stride = Math.ceil((lastYear - firstYear) * (size * 3.3) / (right - left));
  const yearX = year => x(Math.min(end, Math.max(start, year * 12 + (step === 12 ? start % 12 : 0))));
  if (bars) {
    const space = (right - left) * 3 / (end - start);
    values.forEach((d,i) => {
      if (space < 46 && d.months === 3 && i % Math.ceil(46 / space)) return;
      const label = periodName(d.period, d.months).replace(" 20", " ’");
      textAt(x(centre(d)), height - 2, label, "middle");
    });
  } else if (lastYear === firstYear) {
    values.forEach(({period}, i) => {
      if (i % 2 === 0) textAt(x(monthIndex(period)),height - 2,periodName(period,1).split(" ")[0],"middle");
    });
  }
  for (let year = firstYear; !bars && firstYear < lastYear && year <= lastYear; year++) {
    if (year === firstYear && yearX(firstYear+1) - yearX(firstYear) < size*3.4 && stride === 1) continue;
    if (year !== lastYear && ((year - firstYear) % stride || yearX(lastYear) - yearX(year) < size * 3.4)) continue;
    const a = yearX(year);
    rule(a, bottom, a, bottom + 4, "axis");
    textAt(Math.max(size * 1.25, Math.min(width - size * 1.3, a)), height - 2, year, "middle");
  }
  const barWidth = d => (right - left) * d.months / (end - start) / lines.length;
  const pointX = (d, line) => x(centre(d)) + (bars ? (lines.indexOf(line) - (lines.length-1)/2) * barWidth(d) : 0);
  if (bars) {
    for (const line of lines) {
      for (const d of line.data) {
        const w = barWidth(d) * .86;
        const fill = item.lines ? line.color : d.months === 6 ? "#80939d" : "#35586a";
        pieces.push(`<rect x="${pointX(d,line) - w/2}" width="${w}" y="${y(d.value)}" height="${bottom - y(d.value)}" fill="${fill}"/>`);
      }
    }
  }
  const interactive = hero || container.classList.contains("expanded");
  let annotation = "";
  if (event) {
    const at = x(eventPosition(event.date));
    const label = event.label;
    const leftSide = at - left > (label.length * .52 + (interactive ? 2 : 1)) * size;
    const anchor = leftSide ? "end" : "start";
    const delta = leftSide ? -5 : 5;
    rule(at, 10, at, bottom, "marker " + event.key + "-marker");
    if (interactive) {
      const side = leftSide ? "right:" + (width - at + 5) : "left:" + (at + 5);
      const title = label + " · " + event.date;
      const target = event.key === "chatgpt" ? "#chatgpt-launch" : "#q4-2025";
      annotation += `<a href="${target}" class="quarter-link ${event.key}-label"
        style="${side}px;font-size:${size}px;top:${10 + size * .8 - 14}px"
        title="${title}" aria-label="${title}. View timeline and comparison.">${label} ${icon("info")}</a>`;
    } else {
      textAt(at + delta, 10 + size * 1.12, label, anchor,
        `class="launch ${event.key}-label" font-size="${size * .96}"`);
    }
  }

  for (const line of lines) {
    const firstEstimate = line.data.findIndex(d => d.estimated || d.provisional);
    const draw = (points, estimated) => {
      const path = points.map(({period, value}, i) => {
        const move = i === 0 || monthIndex(period) - monthIndex(points[i - 1].period) !== step;
        return (move ? "M" : "L") + x(monthIndex(period)).toFixed(2) + "," + y(value).toFixed(2);
      }).join(" ");
      pieces.push(`<path d="${path}" ${estimated ? 'stroke-dasharray="4 4" class="estimated"' : ''} stroke="${line.color}" stroke-width="${hero ? 2.6 : item.lines ? 1.8 : 2}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`);
    };
    if (dots) {
      for (const point of line.data.slice(0,-1)) {
        pieces.push(`<circle cx="${x(centre(point))}" cy="${y(point.value)}" r="3.6" fill="${line.color}"/>`);
      }
    } else if (!bars) draw(firstEstimate < 0 ? line.data : line.data.slice(0, firstEstimate), false);
    if (firstEstimate >= 0) draw(line.data.slice(Math.max(0, firstEstimate - 1)), true);
    const state = hero ? byId.get(line.id).state : item.state;
    const color = hero || item.lines ? line.color : "#e5740b";
    const hollow = state !== "updated";
    pieces.push(`<circle cx="${pointX(line.data.at(-1),line)}" cy="${y(line.data.at(-1).value)}" r="${hero ? 5 : 4.3}" fill="${hollow ? 'var(--paper)' : color}" stroke="${hollow ? color : 'var(--paper)'}" stroke-width="${hollow ? 2 : 1.4}"/>`);
  }
  // Reserve a line of space for each end label, even if series converge.
  if (direct) {
    let prev = top - labelSize * 1.3;
    [...lines].sort((a,b) => b.data.at(-1).value - a.data.at(-1).value).forEach((line,i) => {
      const v = line.data.at(-1).value;
      const pos = Math.min(bottom - (lines.length - 1 - i) * labelSize * 1.3,
        Math.max(prev + labelSize * 1.3, y(v)));
      if (Math.abs(pos - y(v)) > 3) rule(right + 5,y(v),right + 14,pos,"marker");
      textAt(right + 16, pos + labelSize * .33, line.name + " (" + formatValue(v, unit) + ")", "start",
        `class="line-name" fill="${line.ink}" font-size="${labelSize}"`);
      prev = pos;
    });
  }
  const summary = lines.map(line => line.name + " " + formatValue(line.data.at(-1).value, unit) + (line.data.at(-1).estimated ? " estimated" : line.data.at(-1).provisional ? " provisional" : "")).join(", ");
  if (hero) {
    document.querySelector("#legend").innerHTML = direct ? "" : lines.map(l =>
      `<span style="color:${l.ink}">${l.name} <b>${formatValue(l.data.at(-1).value, unit)}</b></span>`).join("");
  }
  container.innerHTML = `<svg width="${width}" height="${height}" font-size="${size}" aria-hidden="true">
    ${pieces.join("")}<g class="cursor"></g></svg>${annotation}<div class="tip" role="status" hidden></div>`;
  if (container.hasAttribute("tabindex")) {
    container.setAttribute("role", "group");
    const hint = event ? " " + event.label + " " + event.date + "." : "";
    container.setAttribute("aria-label", summary + ". Use left and right arrows to read values." + hint);
  }
  const tip = container.querySelector(".tip");
  const cursor = container.querySelector(".cursor");
  let index = values.length - 1;
  function show(i) {
    index = Math.max(0, Math.min(values.length - 1, i));
    const at = x(centre(values[index]));
    cursor.innerHTML = `<path class="cross" d="M${at} ${top}V${bottom}"/>` +
      lines.map(l => `<circle cx="${pointX(l.data[index],l)}" cy="${y(l.data[index].value)}" r="4" fill="${l.color}" stroke="white"/>`).join("");
    tip.innerHTML = `<strong>${periodName(values[index].period, values[index].months || step)}${values[index].estimated ? " · Estimate" : values[index].provisional ? " · Provisional" : ""}</strong>` +
      lines.map(l => `<div>${hero || item.lines ? l.name : ""} <b>${formatValue(l.data[index].value, unit, true)}</b></div>`).join("");
    if (item?.provider === "statcounter") {
      tip.insertAdjacentHTML("beforeend", '<p class="comparison-note">Chatbot referrals per 10,000 search engine referrals</p>');
    }
    if (hero) {
      tip.insertAdjacentHTML("beforeend", '<p class="comparison-note">Each line compares activity in India with Q4 2022. The first three count developers on tagged public projects. The last counts pushes.</p>');
    }
    tip.hidden = false;
    const pos = at + tip.offsetWidth + 16 > width ? at - tip.offsetWidth - 12 : at + 12;
    tip.style.left = Math.max(0, pos) + "px";
  }
  function hide() {
    tip.hidden = true;
    cursor.replaceChildren();
  }
  container.onpointermove = container.onpointerdown = event => {
    if (event.target.closest(".quarter-link")) return hide();
    if (event.pointerType === "touch" && container.closest(".indicator")) return;
    const position = event.clientX - container.getBoundingClientRect().left;
    const month = start + (position - left) / (right - left) * (end - start);
    if (bars) {
      const hit = values.findIndex(d => month <= monthIndex(d.period));
      return show(hit === -1 ? values.length - 1 : hit);
    }
    let closest = 0;
    for (let i = 1; i < values.length; i++) {
      if (Math.abs(monthIndex(values[i].period) - month) < Math.abs(monthIndex(values[closest].period) - month)) closest = i;
    }
    show(closest);
  };
  container.onpointerleave = container.onblur = hide;
  container.onkeydown = event => {
    const delta = {ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity}[event.key];
    if (delta !== undefined) {
      event.preventDefault();
      show(index + delta);
    } else if (event.key === "Escape") hide();
  };
}
