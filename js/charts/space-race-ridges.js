// კოსმოსური რბოლა — „rows“ გრაფიკი (RevTrack-ის ridgeline სტილი, source/rows-chart-example.html).
// თითო გაშვება = ერთი პატარა გაუსის „ბორცვი“ დროის ღერძზე; ქვეყნის ხაზი = მისი გაშვებების ჯამი.
// მონაცემები: data/space-launch-events.csv (მზადდება source/prepare.py-ით).

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

// ინფორმაცია კუბიკისა და ფანჯრისთვის
export const meta = {
  title: "Space Race — Rows",
  date: "2026-12-01",   // ფორმატი: წწწწ-თთ-დდ → "1 Dec 2026"
  desc: "Every orbital launch from 1957 to 2020 drawn as a small bump on its country's line: busy years build hills, quiet years stay flat. Lines are ordered by each country's first launch. Hover a line for details; switch countries on and off below.",
  source: "Kaggle — All Space Missions from 1957",
  link: "https://www.kaggle.com/datasets/agirlcoding/all-space-missions-from-1957",
  tools: "Python (data prep), D3.js",
};

const DATA_URL = "data/space-launch-events.csv";
const START_YEAR = 1950;   // გრაფიკი აქედან იწყება: ჯერ სწორი ხაზი, 1957-დან ამოხტება
const DAY = 86400000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ───────── სივრცე და სტილი: ყველა რიცხვი ერთ ადგილას (ერთეულები = viewBox-ის ერთეულები) ─────────
const STYLE = {
  width: 900,                 // ნახაზის სიგანე
  padL: 12, padR: 12,
  step: 6,                    // მანძილი ორ ხაზს შორის
  maxPeak: 140,               // ყველაზე მაღალი ბორცვის სიმაღლე, მაქსიმუმ
  maxUnitScale: 40,           // ...მაგრამ ერთი გაშვება 40 ერთეულზე მეტად არ იჭიმება
  topPad: 8,
  axisGap: 14, bottomRoom: 30,
  lineWidth: 1, lineColor: "rgba(0,0,0,.92)", hoverWidth: 2,
  // ხაზის ფერი სიმაღლით: ბრტყელი ნაწილი შავი, ბორცვი წითლდება, უმაღლესი პიკი — მუქი წითელი.
  // [მდებარეობა 0…1 (0 = ხაზის ფუძე, 1 = ყველაზე მაღალი პიკი), ფერი]
  heightRamp: [[0, "#1a1a1a"], [0.08, "#1a1a1a"], [0.4, "#d7301f"], [1, "#5c0011"]],
  fillColor: "#fff",                          // გაუმჭვირვალე: ქედი მალავს უკანა ხაზებს
  offColor: "rgba(0,0,0,.18)",                // გამორთული ხაზი: მკრთალი, არაფერს ფარავს
  axisColor: "rgba(0,0,0,.35)", labelColor: "rgba(0,0,0,.75)", labelSize: 10,
  bumpSigmaDays: 45,          // ერთი გაშვების ბორცვის სიგანე (≈ 1.5 თვე)
  sampleDays: 7,              // რა სიხშირით იზომება ხაზი
  wobblePx: 0.9, shapeJitter: 0.1,           // უსწორმასწორობა: კანკალი და სიმაღლის ნელი ცვლა
  near: 6,                    // რა მანძილზე უნდა იყოს მაუსი ხაზთან, რომ tooltip გამოჩნდეს
};

// ───────── 1. მონაცემები → ხაზები ─────────
let dataPromise;
function loadData() {
  dataPromise ??= d3.csv(DATA_URL, d => ({ time: Date.parse(d.date), country: d.country }))
    .then(buildLines);
  return dataPromise;
}

function buildLines(events) {
  const startTime = Date.UTC(START_YEAR, 0, 1);
  const endTime = d3.max(events, e => e.time) + 30 * DAY;
  const step = STYLE.sampleDays * DAY;
  const n = Math.floor((endTime - startTime) / step) + 1;

  // გაუსის ბირთვი (±3σ)
  const sigma = STYLE.bumpSigmaDays / STYLE.sampleDays;
  const reach = Math.ceil(3 * sigma);
  const kernel = d3.range(-reach, reach + 1).map(k => Math.exp(-(k * k) / (2 * sigma * sigma)));

  const lines = [];
  for (const [country, list] of d3.group(events, e => e.country)) {
    // გაშვებები ნიმუშების უჯრებში, შემდეგ ბირთვით გლუვდება (= ბორცვების ჯამი)
    const counts = new Float64Array(n);
    for (const e of list) counts[Math.round((e.time - startTime) / step)] += 1;
    const pattern = rowsPattern(country, n);
    const points = new Array(n);
    for (let j = 0; j < n; j++) {
      let v = 0;
      for (let k = -reach; k <= reach; k++) {
        const c = counts[j + k];
        if (c) v += c * kernel[k + reach];
      }
      points[j] = {
        x: startTime + j * step,
        y: v * (1 + STYLE.shapeJitter * pattern.shape[j]),
        n: STYLE.wobblePx * pattern.wobble[j],
      };
    }
    const byYear = d3.rollup(list, v => v.length, e => new Date(e.time).getUTCFullYear());
    lines.push({ key: country, first: d3.min(list, e => e.time), total: list.length, byYear, points });
  }
  // ქვეყნები პირველი გაშვების რიგით (როგორც RevTrack-ში: ვინ როდის გააქტიურდა)
  lines.sort((a, b) => a.first - b.first || a.key.localeCompare(b.key));
  const maxV = d3.max(lines, l => d3.max(l.points, p => p.y));
  return { lines, startTime, endTime, maxV };
}

// ხაზის უსწორმასწორობა. სახელი = SEED, ამიტომ ხაზი ყოველთვის ერთნაირად გამოიყურება (RevTrack-ის კოდი)
function rowsPattern(key, n) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  const rand = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
  const white = Array.from({ length: n }, rand);
  const wobble = white.map((v, j) => (white[Math.max(0, j - 1)] + v + white[Math.min(n - 1, j + 1)]) / 3);
  const knots = Array.from({ length: Math.ceil(n / 8) + 2 }, rand);
  const shape = Array.from({ length: n }, (_, j) => {
    const t = j / 8, i0 = Math.floor(t), f = t - i0;
    return knots[i0] * (1 - f) + knots[i0 + 1] * f;
  });
  return { wobble, shape };
}

// ───────── 2. ხაზების დახატვა ─────────
// ზემოდან ქვემოთ: ჯერ ფონის ფერით ივსება (მალავს ზედა ხაზების ნაწილს), მერე ივლება.
// ყოველ ხაზს თავისი ვერტიკალური გრადიენტი აქვს (SVG linearGradient, userSpaceOnUse):
// ფუძიდან (base) ყველაზე მაღალი პიკის სიმაღლემდე (peak). ხაზი, რომელიც ამ გრადიენტით ივლება,
// იმ ფერს იღებს, რა სიმაღლეზეც არის — ასე ბორცვები წითლდება, ბრტყელი ნაწილი შავი რჩება.
let gradientId = 0;
function paintRows(svg, lines, { x, perUnit, topPad, step, off, strokeWidth, peak }) {
  const g = svg.append("g");
  const defs = g.append("defs");
  lines.forEach((l, i) => {
    const base = topPad + i * step, isOff = off.has(l.key);
    const id = `row-grad-${++gradientId}`;
    defs.append("linearGradient")
      .attr("id", id).attr("gradientUnits", "userSpaceOnUse")
      .attr("x1", 0).attr("x2", 0).attr("y1", base).attr("y2", base - peak)
      .selectAll("stop").data(STYLE.heightRamp).join("stop")
      .attr("offset", d => d[0]).attr("stop-color", d => d[1]);
    const yOf = p => base - p.y * perUnit + p.n;
    if (!isOff) g.append("path").attr("fill", STYLE.fillColor)
      .attr("d", d3.area().x(p => x(p.x)).y0(base).y1(yOf)(l.points));
    g.append("path").attr("class", "row-line").datum(l.key)
      .attr("fill", "none").attr("stroke", isOff ? STYLE.offColor : `url(#${id})`)
      .attr("stroke-width", strokeWidth).attr("stroke-linejoin", "round")
      .attr("d", d3.line().x(p => x(p.x)).y(yOf)(l.points));
  });
  return g;
}

function heightScale(maxV, maxPeak) {
  const perUnit = Math.min(maxPeak / (maxV || 1), STYLE.maxUnitScale);
  return { perUnit, topPad: STYLE.topPad + maxV * perUnit };
}

export async function draw(container, { mode = "full" } = {}) {
  const data = await loadData();
  if (mode === "thumb") drawThumb(container, data);
  else drawFull(container, data);
}

// ───────── 3. კუბიკის ვერსია ─────────
function drawThumb(container, { lines, startTime, endTime, maxV }) {
  const { width, height } = container.getBoundingClientRect();
  const W = Math.max(width, 100), H = Math.max(height, 100);
  // კიდიდან კიდემდე: ყველაზე მაღალი პიკი ზედა კიდეს ეხება, ბოლო ხაზი — ქვედას
  const step = (H * 0.34) / (lines.length - 1);
  const peak = H - 2 - step * (lines.length - 1);
  const perUnit = peak / maxV;
  const x = d3.scaleLinear([startTime, endTime], [0, W]);

  const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`);
  paintRows(svg, lines, { x, perUnit, topPad: peak + 1, step, off: new Set(), strokeWidth: 0.8, peak });
  container.append(svg.node());
}

// ───────── 4. სრული ვერსია ─────────
function drawFull(container, data) {
  const { lines, startTime, endTime, maxV } = data;
  const off = new Set();

  const wrap = d3.select(container).append("div").attr("class", "chart-wrap");
  const plot = wrap.append("div").attr("class", "chart-plot");
  const tooltip = plot.append("div").attr("class", "chart-tooltip").attr("hidden", true);
  const chips = wrap.append("div").attr("class", "chips").style("margin", "12px 0 0");
  wrap.append("p").attr("class", "chart-note").text("* 2020 data covers January–August only.");

  const { width: W, padL, padR, step, maxPeak } = STYLE;
  const { perUnit, topPad } = heightScale(maxV, maxPeak);
  const baseOf = i => topPad + i * step;
  const axisY = baseOf(lines.length - 1) + STYLE.axisGap;
  const H = axisY + STYLE.bottomRoom;
  const x = d3.scaleLinear([startTime, endTime], [padL, W - padR]);

  const svg = plot.append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`)
    .style("display", "block").style("width", "100%").style("height", "auto")
    .style("font-family", "inherit");

  let rowsG;
  function repaint() {
    rowsG?.remove();
    rowsG = paintRows(svg, lines, { x, perUnit, topPad, step, off, strokeWidth: STYLE.lineWidth, peak: maxV * perUnit });
    rowsG.lower();
  }

  // დროის ღერძი: ყოველ წელს პატარა ხაზი, ყოველ ათწლეულს — გრძელი, წარწერით
  const axis = svg.append("g");
  axis.append("line").attr("x1", padL).attr("x2", W - padR).attr("y1", axisY).attr("y2", axisY)
    .attr("stroke", STYLE.axisColor);
  const y0 = START_YEAR, y1 = new Date(endTime).getUTCFullYear();
  for (let yr = y0; yr <= y1; yr++) {
    const tx = x(Date.UTC(yr, 0, 1)), decade = yr % 10 === 0;
    axis.append("line").attr("x1", tx).attr("x2", tx).attr("y1", axisY).attr("y2", axisY + (decade ? 6 : 3))
      .attr("stroke", STYLE.axisColor);
    if (decade) axis.append("text").attr("x", tx).attr("y", axisY + 18)
      .attr("text-anchor", yr === START_YEAR ? "start" : "middle")
      .attr("font-size", STYLE.labelSize).attr("fill", STYLE.labelColor).text(yr);
  }

  // ჩამრთველები: „All“ (სავსე / დიაგონალი / ცარიელი) და თითო ქვეყანა
  const INK = "#000";
  const master = chips.append("button").attr("class", "chip").attr("type", "button")
    .on("click", () => {
      if (off.size === 0) lines.forEach(l => off.add(l.key)); else off.clear();
      update();
    });
  master.append("span").attr("class", "swatch").style("border-color", "#9a9a9a");
  master.append("span").attr("class", "chip-label").text("All");

  const chip = chips.selectAll("button.chip.country").data(lines).join("button")
    .attr("class", "chip country").attr("type", "button")
    .on("click", (e, l) => { off.has(l.key) ? off.delete(l.key) : off.add(l.key); update(); });
  chip.append("span").attr("class", "swatch").style("border-color", INK);
  chip.append("span").attr("class", "chip-label").text(l => l.key);

  function update() {
    chip.attr("aria-pressed", l => !off.has(l.key))
      .select(".swatch").style("background", l => (off.has(l.key) ? "transparent" : INK));
    const on = lines.length - off.size;
    master.attr("aria-pressed", on === lines.length ? "true" : on === 0 ? "false" : "mixed")
      .select(".swatch").style("background",
        on === lines.length ? "#9a9a9a"
        : on === 0 ? "transparent"
        : "linear-gradient(to top left, #9a9a9a 50%, transparent 50%)");
    repaint();
  }

  // hover: უახლოესი ხაზი (მხოლოდ იქ, სადაც აქტივობაა — არა ბრტყელ ნაწილზე)
  svg.on("pointermove", (event) => {
    const [mx, my] = d3.pointer(event);
    let best = null;
    lines.forEach((l, i) => {
      if (off.has(l.key)) return;
      const base = baseOf(i), pts = l.points;
      for (let j = 1; j < pts.length; j++) {
        if (pts[j - 1].y < 0.03 && pts[j].y < 0.03) continue;
        const ax = x(pts[j - 1].x), bx = x(pts[j].x);
        if (bx < mx - STYLE.near) continue;
        if (ax > mx + STYLE.near) break;
        const d = segmentDistance(mx, my,
          ax, base - pts[j - 1].y * perUnit + pts[j - 1].n,
          bx, base - pts[j].y * perUnit + pts[j].n);
        if (!best || d.dist < best.dist) best = { ...d, line: l };
      }
    });
    if (!best || best.dist > STYLE.near) return hide();

    rowsG.selectAll(".row-line").attr("stroke-width", k => (k === best.line.key ? STYLE.hoverWidth : STYLE.lineWidth));
    const date = new Date(x.invert(best.cx));
    const yr = date.getUTCFullYear(), count = best.line.byYear.get(yr) || 0;
    tooltip.attr("hidden", null).html(
      `<strong>${best.line.key}</strong> · ${MONTHS[date.getUTCMonth()]} ${yr} · ${count} ${count === 1 ? "launch" : "launches"} in ${yr}${yr === 2020 ? "*" : ""}`);

    const scale = svg.node().getBoundingClientRect().width / W;
    const tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight;
    const px = mx * scale, py = my * scale;
    const left = Math.max(4, Math.min(px - tw / 2, W * scale - tw - 4));
    const top = py - th - 12 >= 0 ? py - th - 12 : py + 14;
    tooltip.style("left", `${left}px`).style("top", `${top}px`);
  });
  svg.on("pointerleave", hide);

  function hide() {
    rowsG?.selectAll(".row-line").attr("stroke-width", STYLE.lineWidth);
    tooltip.attr("hidden", true);
  }

  update();
}

function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
  let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cy = ay + t * dy;
  return { dist: Math.hypot(px - cx, py - cy), cx };
}
