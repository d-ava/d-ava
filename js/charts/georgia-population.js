// საქართველოს მოსახლეობა 2024 — „ზუმიანი“ წრეების გრაფიკი (zoomable circle packing).
//
// იდეა: ყოველი დასახლება ერთი წრეა, მისი ფართობი = მოსახლეობა.
//       წრეები ჯგუფდება: დასახლება → ადმ. ერთეული → მუნიციპალიტეტი → რეგიონი → საქართველო.
//       წრის შეფერილობა = ქალების წილი (ღია = მეტი კაცი, მუქი = მეტი ქალი).
//       წრეზე დაჭერით შიგნით „შედიხარ“ (ზუმი), ფონზე დაჭერით — ერთი დონით უკან.
//
// მონაცემები: data/georgia-population-2024.json (მზადდება source/prepare_population.py-ით).
// საფუძველი: https://observablehq.com/@d3/zoomable-circle-packing

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

// ინფორმაცია კუბიკისა და ფანჯრისთვის
export const meta = {
  title: "Georgia — Population 2024",
  date: "2026-12-01",   // ფორმატი: წწწწ-თთ-დდ
  desc: "Every city, town and village of Georgia from the 2024 census as a circle sized by population, nested into administrative units, municipalities and regions. Shade shows the share of women. Click a circle to zoom in, click the background to zoom out. Occupied territories are not included in the census.",
  source: "Geostat — 2024 Population and Agricultural Census",
  link: "https://www.geostat.ge",
  tools: "Python (data prep), D3.js",
};

const DATA_URL = "data/georgia-population-2024.json";

// ───────── სტილი: ყველა რიცხვი და ფერი ერთ ადგილას ─────────
const STYLE = {
  // ქალების წილის ფერადი მასშტაბი: 40%-ზე ღია ნაცრისფერი, 60%-ზე თითქმის შავი.
  // ამ საზღვრებს გარეთ ფერი აღარ იცვლება (clamp), რომ 2-3 კაციანმა სოფელმა მასშტაბი არ „გაწელოს“.
  // სამი გაჩერება: 49% კრემისფერი → 52.5% წითელი → 56% მუქი წითელი.
  // საქართველოში მუნიციპალიტეტების უმეტესობა 50–54%-ის ფარგლებშია — ფართო შკალაზე (40–60%)
  // ყველაფერი ერთ ფერად ჩანდა. საზღვრებს გარეთ ფერი აღარ იცვლება (clamp).
  shareDomain: [0.49, 0.525, 0.56],
  shareRange: ["#f1e3cc", "#d7301f", "#5c0011"],
  undisclosed: "#fff",                       // სქესი დამალულია („...“ Excel-ში)
  parentFill: "#fff",                        // რეგიონის / მუნიციპალიტეტის წრე — თეთრი
  parentStroke: "rgba(0,0,0,.35)",
  leafStroke: "rgba(0,0,0,.25)",
  padding: { full: 2, thumb: 0.6 },          // დაშორება წრეებს შორის
  labelMinRadius: 22,                        // წარწერა ჩანს მხოლოდ ამაზე დიდ წრეზე (პიქსელი)
  zoomMs: 750,                               // ზუმის ანიმაციის ხანგრძლივობა
};

const color = d3.scaleLinear(STYLE.shareDomain, STYLE.shareRange).clamp(true);
const fmt = d3.format(",");          // 1331485 → "1,331,485"
const pct = d3.format(".1%");        // 0.5361 → "53.6%"

// ───────── 1. მონაცემები ─────────
// JSON-ის ველები: n = სახელი, t = სულ, m = კაცი, f = ქალი, c = შვილები.
// m და f შეიძლება null იყოს (პატარა დასახლებებში დამალულია კანონის მიხედვით).
let dataPromise;
function loadData() {
  dataPromise ??= d3.json(DATA_URL);
  return dataPromise;
}

// ქალების წილი კვანძისთვის; null, თუ უცნობია ან მოსახლეობა 0-ია
function womenShare(d) {
  const { t, f } = d.data;
  return f == null || !t ? null : f / t;
}

// იერარქია + განლაგება. ყოველ ჯერზე ახლიდან ვაშენებთ (კუბიკი და ფანჯარა სხვადასხვა ზომისაა,
// d3.pack კი კოორდინატებს პირდაპირ კვანძებში წერს).
function layout(raw, size, padding) {
  const root = d3.hierarchy(raw, d => d.c)
    // წრის ფართობი = მოსახლეობა. ვჯამავთ მხოლოდ ფოთლებს (დასახლებებს); მშობლის მნიშვნელობა
    // ავტომატურად შვილების ჯამი ხდება — prepare_population.py ამოწმებს, რომ ეს Excel-ს ემთხვევა.
    .sum(d => (d.c ? 0 : d.t))
    // დიდები ჯერ — ასე წრეები უფრო მჭიდროდ და ლამაზად ლაგდება
    .sort((a, b) => b.value - a.value);
  return d3.pack().size([size, size]).padding(padding)(root);
}

export async function draw(container, { mode = "full" } = {}) {
  const raw = await loadData();
  if (mode === "thumb") drawThumb(container, raw);
  else drawFull(container, raw);
}

// შეფერილობა: ფოთოლი — ქალების წილის მიხედვით, მშობელი — თეთრი
function fillOf(d) {
  if (d.children) return STYLE.parentFill;
  const share = womenShare(d);
  return share == null ? STYLE.undisclosed : color(share);
}

// ───────── 2. კუბიკის ვერსია: სტატიკური სურათი, წარწერების გარეშე ─────────
function drawThumb(container, raw) {
  const { width, height } = container.getBoundingClientRect();
  const S = Math.min(width, height);
  const root = layout(raw, S, STYLE.padding.thumb);

  const svg = d3.create("svg").attr("viewBox", `0 0 ${S} ${S}`);
  svg.append("g")
    .selectAll("circle")
    .data(root.descendants().slice(1))      // საქართველოს (ფესვის) წრე არ ვხატავთ
    .join("circle")
    .attr("cx", d => d.x).attr("cy", d => d.y).attr("r", d => d.r)
    .attr("fill", fillOf)
    .attr("stroke", d => (d.children ? STYLE.parentStroke : "none"))
    .attr("stroke-width", 0.4);
  container.append(svg.node());
}

// ───────── 3. სრული ვერსია: ზუმი, წარწერები, hover, „ბრედქრამბი“, ლეგენდა ─────────
function drawFull(container, raw) {
  const S = Math.min(Math.max(container.clientWidth - 32, 300), 600);   // კვადრატის გვერდი
  const root = layout(raw, S, STYLE.padding.full);

  const wrap = d3.select(container).append("div").attr("class", "chart-wrap");
  const crumbs = wrap.append("div").attr("class", "crumbs");             // საქართველო › იმერეთი › …
  const plot = wrap.append("div").attr("class", "chart-plot");
  const tooltip = plot.append("div").attr("class", "chart-tooltip").attr("hidden", true);

  // viewBox ცენტრშია (0,0) — ზუმის მათემატიკა ასე მარტივია (როგორც Observable-ის მაგალითში)
  const svg = plot.append("svg")
    .attr("viewBox", `${-S / 2} ${-S / 2} ${S} ${S}`)
    .style("display", "block").style("width", "100%").style("max-width", `${S}px`)
    .style("height", "auto").style("margin", "0 auto")
    .style("font-family", "inherit")
    .on("click", () => zoom(focus.parent ?? root));   // ფონზე დაჭერა → ერთი დონით უკან

  const nodes = root.descendants().slice(1);

  // წრეები
  const circle = svg.append("g")
    .selectAll("circle")
    .data(nodes)
    .join("circle")
    .attr("fill", fillOf)
    .attr("stroke", d => (d.children ? STYLE.parentStroke : STYLE.leafStroke))
    .attr("stroke-width", d => (d.children ? 0.8 : 0.4))
    // დამალული სქესი: წყვეტილი კონტური, რომ თეთრი ფოთოლი მშობლის ფონში არ „დაიკარგოს“
    .attr("stroke-dasharray", d => (!d.children && womenShare(d) == null ? "1.5 1.5" : null))
    .style("cursor", d => (d.children ? "pointer" : null))
    .on("click", (event, d) => {
      event.stopPropagation();                     // რომ svg-ის „უკან“ დაჭერა არ ამოქმედდეს
      const target = d.children ? d : d.parent;    // ფოთოლზე დაჭერა → მის მშობელში შესვლა
      if (focus !== target) zoom(target);
    })
    .on("pointerenter pointermove", (event, d) => showTooltip(event, d))
    .on("pointerleave", () => tooltip.attr("hidden", true));

  // წარწერები: ყველა კვანძს აქვს, მაგრამ ჩანს მხოლოდ მიმდინარე ფოკუსის შვილებზე და საკმარისად დიდ წრეზე
  const label = svg.append("g")
    .style("font-size", "10px")
    .attr("pointer-events", "none")
    .attr("text-anchor", "middle")
    .selectAll("text")
    .data(nodes)
    .join("text")
    .attr("class", "pack-label")
    .attr("dy", "0.35em")
    .text(d => shortName(d.data.n));

  // ── ზუმი ──
  // view = [x, y, დიამეტრი] — რა არე ჩანს ამჟამად. k = მასშტაბი (რამდენჯერ არის გადიდებული).
  let focus = root;
  let view;

  function zoomTo(v) {
    const k = S / v[2];
    view = v;
    circle
      .attr("transform", d => `translate(${(d.x - v[0]) * k},${(d.y - v[1]) * k})`)
      .attr("r", d => d.r * k);
    label
      .attr("transform", d => `translate(${(d.x - v[0]) * k},${(d.y - v[1]) * k})`)
      // წარწერა ჩანს, თუ: (1) მისი მშობელი არის ფოკუსი და (2) წრე საკმარისად დიდია
      .style("display", d => (d.parent === focus && d.r * k >= STYLE.labelMinRadius ? null : "none"));
  }

  function zoom(d) {
    focus = d;
    updateCrumbs();
    tooltip.attr("hidden", true);
    // d3.interpolateZoom გლუვ „გაფრენას“ ქმნის ერთი ხედიდან მეორეზე
    const interp = d3.interpolateZoom(view, [focus.x, focus.y, focus.r * 2]);
    svg.transition().duration(STYLE.zoomMs).tween("zoom", () => t => zoomTo(interp(t)));
  }

  // ── „ბრედქრამბი“: სად ვართ ახლა; ყოველ სახელზე დაჭერა იქ დაგაბრუნებს ──
  function updateCrumbs() {
    const path = focus.ancestors().reverse();
    crumbs.selectAll("*").remove();
    path.forEach((d, i) => {
      if (i > 0) crumbs.append("span").attr("class", "crumb-sep").text(" › ");
      crumbs.append(i < path.length - 1 ? "button" : "span")
        .attr("class", i < path.length - 1 ? "crumb" : "crumb crumb-current")
        .attr("type", "button")
        .text(d.data.n)
        .on("click", () => zoom(d));
    });
  }

  // ── tooltip: სახელი · მოსახლეობა · ქალების წილი ──
  function showTooltip(event, d) {
    const share = womenShare(d);
    const parts = [`<strong>${d.data.n}</strong>`, `${fmt(d.value)} people`];
    if (d.data.t === 0) parts[1] = "no residents";
    else parts.push(share == null ? "sex split not disclosed" : `${pct(share)} women`);
    if (d.children) parts.push(`${fmt(d.leaves().length)} settlements`);
    tooltip.attr("hidden", null).html(parts.join(" · "));

    // tooltip მაუსის თავზე, მაგრამ გრაფიკის საზღვრებში
    const [mx, my] = d3.pointer(event, plot.node());
    const pw = plot.node().clientWidth;
    const tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight;
    const left = Math.max(4, Math.min(mx - tw / 2, pw - tw - 4));
    const top = my - th - 12 >= 0 ? my - th - 12 : my + 16;
    tooltip.style("left", `${left}px`).style("top", `${top}px`);
  }

  // ── ლეგენდა: ფერის შკალა (ქალების წილი) + „დამალულია“ ──
  const legend = wrap.append("div").attr("class", "pack-legend");
  const lo = STYLE.shareDomain[0], hi = STYLE.shareDomain.at(-1);
  legend.append("span").text(`≤${Math.round(lo * 100)}%`);
  legend.append("span").attr("class", "pack-legend-bar")
    .style("background", `linear-gradient(to right, ${STYLE.shareRange.join(", ")})`);
  legend.append("span").text(`≥${Math.round(hi * 100)}% women`);
  legend.append("span").attr("class", "pack-legend-undisclosed");
  legend.append("span").text("not disclosed");

  zoomTo([root.x, root.y, root.r * 2]);
  updateCrumbs();
}

// წარწერისთვის სახელის შემოკლება: „ქედის მუნიციპალიტეტი“ → „ქედის მუნ.“ და ა.შ.
function shortName(name) {
  return name
    .replace(" მუნიციპალიტეტი", " მუნ.")
    .replace(" ადმინისტრაციული ერთეული", " ა.ე.")
    .replace("ავტონომიური რესპუბლიკა", "ა.რ.");
}
