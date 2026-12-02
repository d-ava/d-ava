// კოსმოსური რბოლა: გაშვებები ქვეყნებისა და წლების მიხედვით (1957–2020).
// მონაცემები: data/space-launches.csv (მზადდება source/prepare.py-ით).
// საფუძველი: https://observablehq.com/@d3/multi-line-chart/2

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

// ინფორმაცია კუბიკისა და ფანჯრისთვის
export const meta = {
  title: "Space Race",
  date: "2025-10-21",   // ფორმატი: წწწწ-თთ-დდ → "21 Oct 2025"
  desc: "Number of orbital launches per year, 1957–2020. Country is determined by launch site and operator.",
  source: "Kaggle — All Space Missions from 1957",
  link: "https://www.kaggle.com/datasets/agirlcoding/all-space-missions-from-1957",
  tools: "Python (data prep), D3.js",
};

const DATA_URL = "data/space-launches.csv";

// თავიდან ჩართული ქვეყნები. დანარჩენები მკრთალად ჩანს და ჩიპებით ირთვება.
const DEFAULT_ON = ["Russia / USSR", "USA"];

// ხაზების გამჭვირვალობა
const OPACITY = { on: 1, off: 0.15, dimmed: 0.25, offDimmed: 0.08 };
const WIDTH = { on: 1.4, off: 1 };
const MASTER_COLOR = "#9a9a9a";

// Y ღერძის მაქსიმუმი 12-ზე ნაკლები არ ხდება: პატარა რიცხვები არ იბერება
// და ქვეყნების გადართვისას მასშტაბი ნაკლებად ხტება
const MIN_Y_MAX = 12;

// პასტელური, მაგრამ თეთრ ფონზე საკმარისად მკვეთრი ფერები (CSV-ის რიგით).
// ყველა შავისთვის: const COLORS = ["#000"];
const COLORS = [
  "#E3807F", "#6FA3D6", "#7FBF9A", "#EDA85F", "#A98BD1",
  "#E38FBF", "#5FB3B3", "#C2A266", "#8E9FE0", "#D49A8A",
  "#7CC3D9", "#A9C46B", "#C98AD6", "#8FB9A8", "#DDA67F",
];

// ათვლა 1950-დან: 1957-მდე ხაზები ნულზე მიდის, როგორც #002-ში
const START_YEAR = 1950;

// 2020 წლის მონაცემები მხოლოდ აგვისტომდეა
const PARTIAL_YEAR = 2020;

let dataPromise;
function loadData() {
  dataPromise ??= d3.csv(DATA_URL, d => ({
    year: +d.year,
    country: d.country,
    launches: +d.launches,
  })).then(rows => {
    const countries = [...new Set(rows.map(d => d.country))];
    // 1950-დან პირველ წლამდე ნულები
    const firstYear = d3.min(rows, d => d.year);
    for (const country of countries)
      for (let year = START_YEAR; year < firstYear; year++) rows.push({ year, country, launches: 0 });
    const series = d3.group(rows, d => d.country);
    for (const list of series.values()) list.sort((a, b) => a.year - b.year);
    const color = d3.scaleOrdinal(countries, COLORS);
    return { rows, countries, series, color };
  });
  return dataPromise;
}

export async function draw(container, { mode = "full" } = {}) {
  const data = await loadData();
  if (mode === "thumb") drawThumb(container, data);
  else drawFull(container, data);
}

// ---------- უჯრის ვერსია: მხოლოდ ხაზები ----------
function drawThumb(container, { countries, series, color }) {
  const { width, height } = container.getBoundingClientRect();
  const W = Math.max(width, 100), H = Math.max(height, 100);

  const onRows = DEFAULT_ON.flatMap(c => series.get(c) ?? []);
  const x = d3.scaleLinear(d3.extent(onRows, d => d.year), [0, W]);
  const y = d3.scaleLinear([0, d3.max(onRows, d => d.launches)], [H - 1, 1]);
  const line = d3.line(d => x(d.year), d => y(d.launches)).curve(d3.curveMonotoneX);
  const order = [...countries.filter(c => !DEFAULT_ON.includes(c)), ...DEFAULT_ON.slice().reverse()];

  const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`);
  svg.append("line").attr("x1", 0).attr("x2", W).attr("y1", H).attr("y2", H)
    .attr("stroke", "#000").attr("stroke-width", 0.5);
  svg.append("g").attr("fill", "none")
    .selectAll("path").data(order).join("path")
    .attr("stroke", c => color(c))
    .attr("stroke-width", c => (DEFAULT_ON.includes(c) ? 1.1 : 0.8))
    .attr("opacity", c => (DEFAULT_ON.includes(c) ? OPACITY.on : OPACITY.off))
    .attr("d", c => line(series.get(c)));

  container.append(svg.node());
}

// ---------- სრული ვერსია: ჩიპები, ღერძები, hover ----------
function drawFull(container, { countries, series, color }) {
  const active = new Set(DEFAULT_ON);

  const wrap = d3.select(container).append("div").attr("class", "chart-wrap");
  const chips = wrap.append("div").attr("class", "chips");
  const plot = wrap.append("div").attr("class", "chart-plot");
  const tooltip = plot.append("div").attr("class", "chart-tooltip").attr("hidden", true);
  wrap.append("p").attr("class", "chart-note")
    .text(`* ${PARTIAL_YEAR} data covers January–August only.`);

  // ზომები
  const W = Math.max(container.clientWidth - 32, 320);
  const H = Math.round(Math.min(Math.max(W * 0.55, 300), 480));
  const m = { top: 30, right: 16, bottom: 30, left: 40 };

  const allRows = countries.flatMap(c => series.get(c));
  const x = d3.scaleLinear(d3.extent(allRows, d => d.year), [m.left, W - m.right]);
  const y = d3.scaleLinear().range([H - m.bottom, m.top]);
  const line = d3.line(d => x(d.year), d => y(d.launches)).curve(d3.curveMonotoneX);

  const svg = plot.append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`)
    .attr("width", W).attr("height", H)
    .style("max-width", "100%").style("height", "auto")
    .style("font-family", "inherit").style("font-size", "10px");

  // გამორთული ხაზები შეიძლება მასშტაბს ასცდეს — ვჭრით გრაფიკის არით
  const clipId = `clip-${Math.random().toString(36).slice(2)}`;
  svg.append("clipPath").attr("id", clipId).append("rect")
    .attr("x", m.left).attr("y", m.top - 4)
    .attr("width", W - m.left - m.right).attr("height", H - m.top - m.bottom + 4);

  // 2020 — არასრული წლის ზოლი
  svg.append("rect")
    .attr("x", x(PARTIAL_YEAR - 0.5)).attr("width", x(PARTIAL_YEAR) - x(PARTIAL_YEAR - 0.5) + 2)
    .attr("y", m.top).attr("height", H - m.top - m.bottom)
    .attr("fill", "#000").attr("opacity", 0.05);

  // X ღერძი
  svg.append("g")
    .attr("transform", `translate(0,${H - m.bottom})`)
    .call(d3.axisBottom(x).ticks(W / 80).tickFormat(d3.format("d")).tickSizeOuter(0));

  // ბადის ჰორიზონტალური ხაზები
  const grid = svg.append("g").attr("stroke", "#000").attr("stroke-opacity", 0.08);

  // Y ღერძი (განახლებადი)
  const yAxis = svg.append("g").attr("transform", `translate(${m.left},0)`);
  svg.append("text")
    .attr("x", m.left - 36).attr("y", m.top - 16)
    .attr("text-anchor", "start").attr("fill", "#000")
    .text("↑ Launches");

  // ყველა ქვეყნის ხაზი ყოველთვის არსებობს; ჩართვა მხოლოდ სისქეს და სიმკრთალეს ცვლის
  const paths = svg.append("g").attr("fill", "none").attr("clip-path", `url(#${clipId})`)
    .attr("stroke-linejoin", "round").attr("stroke-linecap", "round")
    .selectAll("path").data(countries).join("path")
    .attr("stroke", c => color(c));

  const dot = svg.append("g").attr("display", "none");
  dot.append("circle").attr("r", 3.5).attr("stroke", "#fff").attr("stroke-width", 1.5);

  // მთავარი კვადრატი „ყველა“: სავსე / დიაგონალი / ცარიელი
  const master = chips.append("button").attr("class", "chip").attr("type", "button")
    .on("click", () => {
      if (active.size === countries.length) active.clear();
      else countries.forEach(c => active.add(c));
      update();
    });
  master.append("span").attr("class", "swatch").style("border-color", MASTER_COLOR);
  master.append("span").attr("class", "chip-label").text("All");

  // ქვეყნების კვადრატები
  const chip = chips.selectAll("button.chip.country").data(countries).join("button")
    .attr("class", "chip country")
    .attr("type", "button")
    .on("click", (e, c) => {
      active.has(c) ? active.delete(c) : active.add(c);
      update();
    });
  chip.append("span").attr("class", "swatch").style("border-color", c => color(c));
  chip.append("span").attr("class", "chip-label").text(c => c);

  function update(animate = true) {
    // კვადრატების მდგომარეობა
    chip.attr("aria-pressed", c => active.has(c))
      .select(".swatch").style("background", c => (active.has(c) ? color(c) : "transparent"));

    const n = active.size, all = countries.length;
    master.attr("aria-pressed", n === all ? "true" : n === 0 ? "false" : "mixed")
      .select(".swatch").style("background",
        n === all ? MASTER_COLOR
        : n === 0 ? "transparent"
        : `linear-gradient(to top left, ${MASTER_COLOR} 50%, transparent 50%)`);

    // Y მასშტაბი ჩართული ქვეყნების მიხედვით
    const visible = countries.filter(c => active.has(c));
    const max = Math.max(MIN_Y_MAX, d3.max(visible, c => d3.max(series.get(c), d => d.launches)) || 0);
    y.domain([0, max]).nice();

    const t = svg.transition().duration(500);
    const ticks = y.ticks(H / 50);
    yAxis.transition(t).call(d3.axisLeft(y).ticks(H / 50).tickSizeOuter(0));
    yAxis.select(".domain").remove();   // ვერტიკალური ხაზი მაშინვე ქრება, ანიმაციის დასრულებას არ ელოდება
    grid.selectAll("line").data(ticks, d => d).join(
      enter => enter.append("line").attr("x1", m.left).attr("x2", W - m.right)
        .attr("y1", d => y(d)).attr("y2", d => y(d)),
      upd => upd.call(l => l.transition(t).attr("y1", d => y(d)).attr("y2", d => y(d))),
    );

    paths.filter(c => active.has(c)).raise();
    (animate ? paths.transition(t) : paths)
      .attr("d", c => line(series.get(c)))
      .attr("stroke-width", c => (active.has(c) ? WIDTH.on : WIDTH.off))
      .attr("opacity", c => (active.has(c) ? OPACITY.on : OPACITY.off));
  }

  // hover: უახლოესი წერტილი ჩართულ ხაზებზე
  svg.on("pointerenter pointermove", (event) => {
    const visible = countries.filter(c => active.has(c));
    if (!visible.length) return;
    const [mx, my] = d3.pointer(event);
    const pts = visible.flatMap(c => series.get(c));
    const p = d3.least(pts, d => Math.hypot(x(d.year) - mx, y(d.launches) - my));
    if (!p) return;

    // hover იყენებს style-ს, რომ ხაზების დახატვის ანიმაცია არ შეწყდეს
    paths
      .style("opacity", c => (c === p.country ? OPACITY.on : active.has(c) ? OPACITY.dimmed : OPACITY.offDimmed))
      .filter(c => c === p.country).raise();
    dot.attr("display", null).attr("transform", `translate(${x(p.year)},${y(p.launches)})`)
      .select("circle").attr("fill", color(p.country));

    // tooltip: გრაფიკის საზღვრებში რჩება, რომ ზომა არ შეიცვალოს
    const scale = svg.node().getBoundingClientRect().width / W;
    tooltip.attr("hidden", null)
      .html(`<strong>${p.country}</strong> · ${p.year}${p.year === PARTIAL_YEAR ? "*" : ""}: ${p.launches} ${p.launches === 1 ? "launch" : "launches"}`);
    const tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight;
    const px = x(p.year) * scale, py = y(p.launches) * scale;
    const left = Math.max(4, Math.min(px - tw / 2, W * scale - tw - 4));
    const top = py - th - 7 >= 0 ? py - th - 7 : py + 8;   // ზემოთ თუ არ ეტევა — ქვემოთ
    tooltip.style("left", `${left}px`).style("top", `${top}px`);
  });
  svg.on("pointerleave", () => {
    paths.style("opacity", null);
    dot.attr("display", "none");
    tooltip.attr("hidden", true);
  });

  update(false);   // პირველი დახატვა ანიმაციის გარეშე
}
