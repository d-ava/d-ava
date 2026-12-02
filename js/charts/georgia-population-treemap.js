// საქართველოს მოსახლეობა 2024 — „ზუმიანი“ მართკუთხედების გრაფიკი (zoomable treemap).
//
// იდეა: ეკრანზე ყოველთვის ერთი დონე ჩანს — ამჟამინდელი „ფოკუსის“ შვილები, მართკუთხედებად.
//       მართკუთხედის ფართობი = მოსახლეობა. ყოველი მართკუთხედის შიგნით მისი შვილები (ერთი დონით
//       ქვემოთ) პატარა უჯრებად ჩანს — ისინი შეფერილია ქალების წილით (ღია = მეტი კაცი, მუქი = მეტი ქალი).
//       მართკუთხედზე დაჭერით მასში „შედიხარ“, ზემოთ ბრედქრამბით — უკან ბრუნდები.
//
// მონაცემები: data/georgia-population-2024.json (იგივე, რაც წრეების ვერსიას —
//             მზადდება source/prepare_population.py-ით).
// საფუძველი: https://observablehq.com/@d3/zoomable-treemap

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

// ინფორმაცია კუბიკისა და ფანჯრისთვის
export const meta = {
  title: "Georgia — Population 2024",
  date: "2026-12-01",   // ფორმატი: წწწწ-თთ-დდ
  desc: "Georgia's population from the 2024 census, from regions down to every city, town and village. Rectangle area shows population; the smaller cells inside are one level down, shaded by the share of women. Click a rectangle to step inside, use the path above to go back. Occupied territories are not included in the census.",
  source: "Geostat — 2024 Population and Agricultural Census",
  link: "https://www.geostat.ge",
  tools: "Python (data prep), D3.js",
};

const DATA_URL = "data/georgia-population-2024.json";

// ───────── სტილი: ყველა რიცხვი და ფერი ერთ ადგილას ─────────
const STYLE = {
  // ქალების წილი → ფერი: 40%-ზე ღია ნაცრისფერი, 60%-ზე თითქმის შავი (საზღვრებს გარეთ არ იცვლება)
  // სამი გაჩერება: 49% კრემისფერი → 52.5% წითელი → 56% მუქი წითელი.
  // საქართველოში მუნიციპალიტეტების უმეტესობა 50–54%-ის ფარგლებშია — ფართო შკალაზე (40–60%)
  // ყველაფერი ერთ ფერად ჩანდა. საზღვრებს გარეთ ფერი აღარ იცვლება (clamp).
  shareDomain: [0.49, 0.525, 0.56],
  shareRange: ["#f1e3cc", "#d7301f", "#5c0011"],
  undisclosed: "#fff",                 // სქესი დამალულია („...“ Excel-ში)
  tileStroke: "#000",                  // მართკუთხედის (ფოკუსის შვილის) კონტური
  tileStrokeWidth: 1,
  cellStroke: "#fff",                  // შიდა უჯრებს შორის თეთრი ხაზი
  cellStrokeWidth: 0.5,
  gap: 2,                              // დაშორება მართკუთხედებს შორის (პიქსელი)
  label: { nameMinW: 46, nameMinH: 16, numberMinH: 30, charW: 6.2 },   // როდის ეტევა წარწერა
  zoomMs: 600,
};

const color = d3.scaleLinear(STYLE.shareDomain, STYLE.shareRange).clamp(true);
const fmt = d3.format(",");          // 1331485 → "1,331,485"
const pct = d3.format(".1%");        // 0.5361 → "53.6%"

// ───────── 1. მონაცემები ─────────
// JSON-ის ველები: n = სახელი, t = სულ, m = კაცი, f = ქალი, c = შვილები.
let dataPromise;
function loadData() {
  dataPromise ??= d3.json(DATA_URL);
  return dataPromise;
}

function buildHierarchy(raw) {
  // 0-მოსახლეობიან დასახლებებს (200 მიტოვებული სოფელი) ფართობი არ აქვს და treemap-ს „ჩაშლიდა“ —
  // გამოვრიცხავთ (წრეების ვერსიაშიც უხილავი იყო)
  return d3.hierarchy(raw, d => d.c?.filter(k => k.t > 0))
    .sum(d => (d.c ? 0 : d.t))              // ფართობი = მოსახლეობა (ვჯამავთ ფოთლებს)
    .sort((a, b) => b.value - a.value);      // დიდები ჯერ — მართკუთხედები ზემოდან მარცხნიდან ლაგდება
}

// ქალების წილი; null, თუ უცნობია ან მოსახლეობა 0-ია
function womenShare(d) {
  const { t, f } = d.data;
  return f == null || !t ? null : f / t;
}
function fillOf(d) {
  const share = womenShare(d);
  return share == null ? STYLE.undisclosed : color(share);
}

// განლაგება: `node`-ის შთამომავლებს ვანაწილებთ W×H არეზე (node თავად მთელ არეს იკავებს).
// ყოველ ზუმზე ხელახლა ვითვლით — ასე ფოკუსის შვილები ყოველთვის მთელ ეკრანს ავსებს.
//
// ხრიკი: d3.treemap შიგნით კვანძის „აბსოლუტურ“ სიღრმეს (depth) იყენებს და თუ მას ხის შუა კვანძს
// მივცემთ (მაგ. იმერეთს, depth = 1), კოორდინატები NaN გამოდის. ამიტომ ვანაწილებთ ასლს
// (node.copy() — სიღრმე 0-დან იწყება) და მზა კოორდინატებს უკან ორიგინალ კვანძებზე გადავიტანთ.
// ორივე ხეში descendants() ერთნაირი რიგითაა, ამიტომ i-ური i-ურს შეესაბამება.
function layout(node, W, H, gap) {
  const copy = node.copy();
  d3.treemap()
    .tile(d3.treemapSquarify)                    // რაც შეიძლება კვადრატული მართკუთხედები
    .size([W, H])
    .paddingInner(d => (d.depth === 0 ? gap : 0))   // დაშორება მხოლოდ ფოკუსის შვილებს შორის
    .round(false)(copy);
  const from = copy.descendants(), to = node.descendants();
  for (let i = 0; i < to.length; i++) {
    to[i].x0 = from[i].x0; to[i].y0 = from[i].y0;
    to[i].x1 = from[i].x1; to[i].y1 = from[i].y1;
  }
}

export async function draw(container, { mode = "full" } = {}) {
  const raw = await loadData();
  if (mode === "thumb") drawThumb(container, raw);
  else drawFull(container, raw);
}

// ───────── 2. კუბიკის ვერსია: რეგიონები → მუნიციპალიტეტები, წარწერების გარეშე ─────────
function drawThumb(container, raw) {
  const { width: W, height: H } = container.getBoundingClientRect();
  const root = buildHierarchy(raw);
  layout(root, W, H, 1.5);

  const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`);
  const regions = svg.selectAll("g").data(root.children).join("g");
  // მუნიციპალიტეტების უჯრები, ქალების წილით შეფერილი
  regions.selectAll("rect")
    .data(d => d.children ?? [d])
    .join("rect")
    .attr("x", d => d.x0).attr("y", d => d.y0)
    .attr("width", d => d.x1 - d.x0).attr("height", d => d.y1 - d.y0)
    .attr("fill", fillOf)
    .attr("stroke", STYLE.cellStroke).attr("stroke-width", 0.4);
  // რეგიონის კონტური
  regions.append("rect")
    .attr("x", d => d.x0).attr("y", d => d.y0)
    .attr("width", d => d.x1 - d.x0).attr("height", d => d.y1 - d.y0)
    .attr("fill", "none").attr("stroke", STYLE.tileStroke).attr("stroke-width", 0.6);
  container.append(svg.node());
}

// ───────── 3. სრული ვერსია ─────────
function drawFull(container, raw) {
  const root = buildHierarchy(raw);
  const W = Math.max(container.clientWidth - 32, 300);
  const H = Math.round(Math.min(Math.max(W * 0.68, 300), 520));

  const wrap = d3.select(container).append("div").attr("class", "chart-wrap");
  const crumbs = wrap.append("div").attr("class", "crumbs");        // საქართველო › იმერეთი › …
  const plot = wrap.append("div").attr("class", "chart-plot");
  const tooltip = plot.append("div").attr("class", "chart-tooltip").attr("hidden", true);

  const svg = plot.append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`)
    .style("display", "block").style("width", "100%").style("height", "auto")
    .style("font-family", "inherit");

  let focus = root;
  let current = render(root);            // ამჟამად ეკრანზე მყოფი ჯგუფი (<g>)
  let busy = false;                      // ანიმაციის დროს ახალი დაჭერა არ მიიღება

  // ── ერთი დონის დახატვა: ფოკუსის შვილები = მართკუთხედები, შიგნით მათი შვილები = უჯრები ──
  function render(node) {
    layout(node, W, H, STYLE.gap);
    const g = svg.append("g");

    const tile = g.selectAll("g")
      .data(node.children)
      .join("g")
      .style("cursor", d => (d.children ? "pointer" : null))
      .on("click", (event, d) => { if (d.children) zoomIn(d); })
      .on("pointerenter pointermove", (event, d) => showTooltip(event, d))
      .on("pointerleave", () => tooltip.attr("hidden", true));

    // შიდა უჯრები (ერთი დონით ქვემოთ). თუ მართკუთხედს შვილები არ აქვს (მაგ. სოფელი),
    // თავად ის იხატება ერთ უჯრად.
    tile.selectAll("rect.cell")
      .data(d => d.children ?? [d])
      .join("rect")
      .attr("class", "cell")
      .attr("x", d => d.x0).attr("y", d => d.y0)
      .attr("width", d => Math.max(0, d.x1 - d.x0)).attr("height", d => Math.max(0, d.y1 - d.y0))
      .attr("fill", fillOf)
      .attr("stroke", STYLE.cellStroke).attr("stroke-width", STYLE.cellStrokeWidth);

    // მართკუთხედის კონტური (თავზე, რომ შიდა უჯრებმა არ დაფაროს)
    tile.append("rect")
      .attr("x", d => d.x0).attr("y", d => d.y0)
      .attr("width", d => d.x1 - d.x0).attr("height", d => d.y1 - d.y0)
      .attr("fill", "none")
      .attr("stroke", STYLE.tileStroke).attr("stroke-width", STYLE.tileStrokeWidth);

    // წარწერა: სახელი და მოსახლეობა, მარცხენა ზედა კუთხეში — თუ ეტევა
    const L = STYLE.label;
    const text = tile.append("text")
      .attr("class", "pack-label")
      .attr("pointer-events", "none")
      .style("font-size", "11px")
      .attr("x", d => d.x0 + 5).attr("y", d => d.y0 + 14);
    text.append("tspan")
      .style("font-weight", 700)
      .text(d => {
        const w = d.x1 - d.x0, h = d.y1 - d.y0;
        if (w < L.nameMinW || h < L.nameMinH) return "";
        return fit(shortName(d.data.n), Math.floor((w - 10) / L.charW));
      });
    text.append("tspan")
      .attr("x", d => d.x0 + 5).attr("dy", "1.25em")
      .text(d => (d.x1 - d.x0 >= L.nameMinW && d.y1 - d.y0 >= L.numberMinH ? fmt(d.value) : ""));

    return g;
  }

  // ── ზუმი შიგნით: დაჭერილი მართკუთხედი იზრდება და მთელ ეკრანს იკავებს ──
  function zoomIn(d) {
    if (busy) return;
    const r = rectOf(d);                 // მართკუთხედის ადგილი ძველ განლაგებაში (სანამ layout გადაწერს)
    focus = d;
    const next = render(d);
    animate({ old: current, next, from: r, zoomingIn: true });
    current = next;
    updateCrumbs();
  }

  // ── ზუმი გარეთ (ნებისმიერ წინაპარზე, ბრედქრამბიდან) ──
  function zoomOut(ancestor) {
    if (busy || ancestor === focus) return;
    const child = focus;
    focus = ancestor;
    const next = render(ancestor);       // ახალი განლაგება — ახლა `child`-ის კოორდინატები მასშია
    animate({ old: current, next, from: rectOf(child), zoomingIn: false });
    current = next;
    updateCrumbs();
  }

  // ანიმაცია: transform-ით „ვზრდით“ ან „ვამცირებთ“ ჯგუფებს.
  //   ზუმი შიგნით: ახალი ჯგუფი იწყება პატარა (დაჭერილი მართკუთხედის ზომით) და იზრდება მთელ ეკრანზე;
  //                ძველი ჯგუფი პარალელურად ისე იზრდება, რომ დაჭერილი მართკუთხედი ეკრანს „გაავსოს“.
  //   ზუმი გარეთ:  იგივე, პირიქით.
  function animate({ old, next, from: r, zoomingIn }) {
    busy = true;
    tooltip.attr("hidden", true);
    const small = `translate(${r.x0},${r.y0}) scale(${(r.x1 - r.x0) / W},${(r.y1 - r.y0) / H})`;
    const kx = W / (r.x1 - r.x0), ky = H / (r.y1 - r.y0);
    const big = `translate(${-r.x0 * kx},${-r.y0 * ky}) scale(${kx},${ky})`;
    const identity = "translate(0,0) scale(1,1)";

    next.attr("transform", zoomingIn ? small : big).style("opacity", 0);
    if (zoomingIn) next.raise(); else old.raise();

    const t = svg.transition().duration(STYLE.zoomMs).ease(d3.easeCubicInOut);
    next.transition(t).attr("transform", identity).style("opacity", 1);
    old.transition(t).attr("transform", zoomingIn ? big : small).style("opacity", 0)
      .remove()
      .on("end", () => { busy = false; });
  }

  function rectOf(d) {
    return { x0: d.x0, y0: d.y0, x1: d.x1, y1: d.y1 };
  }

  // ── ბრედქრამბი: სად ვართ; წინაპარზე დაჭერა იქ დაგაბრუნებს ──
  function updateCrumbs() {
    const path = focus.ancestors().reverse();
    crumbs.selectAll("*").remove();
    path.forEach((d, i) => {
      const last = i === path.length - 1;
      if (i > 0) crumbs.append("span").attr("class", "crumb-sep").text(" › ");
      crumbs.append(last ? "span" : "button")
        .attr("class", last ? "crumb crumb-current" : "crumb")
        .attr("type", last ? null : "button")
        .text(d.data.n)
        .on("click", last ? null : () => zoomOut(d));
    });
  }

  // ── tooltip: სახელი · მოსახლეობა · ქალების წილი · დასახლებების რაოდენობა ──
  function showTooltip(event, d) {
    const share = womenShare(d);
    const parts = [`<strong>${d.data.n}</strong>`, `${fmt(d.value)} people`];
    if (d.data.t === 0) parts[1] = "no residents";
    else parts.push(share == null ? "sex split not disclosed" : `${pct(share)} women`);
    if (d.children) parts.push(`${fmt(d.leaves().length)} settlements`);
    tooltip.attr("hidden", null).html(parts.join(" · "));

    const [mx, my] = d3.pointer(event, plot.node());
    const pw = plot.node().clientWidth;
    const tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight;
    const left = Math.max(4, Math.min(mx - tw / 2, pw - tw - 4));
    const top = my - th - 12 >= 0 ? my - th - 12 : my + 16;
    tooltip.style("left", `${left}px`).style("top", `${top}px`);
  }

  // ── ლეგენდა ──
  const legend = wrap.append("div").attr("class", "pack-legend");
  const lo = STYLE.shareDomain[0], hi = STYLE.shareDomain.at(-1);
  legend.append("span").text(`≤${Math.round(lo * 100)}%`);
  legend.append("span").attr("class", "pack-legend-bar")
    .style("background", `linear-gradient(to right, ${STYLE.shareRange.join(", ")})`);
  legend.append("span").text(`≥${Math.round(hi * 100)}% women`);
  legend.append("span").attr("class", "pack-legend-undisclosed").style("border-radius", "0");
  legend.append("span").text("not disclosed");

  updateCrumbs();
}

// სახელის შემოკლება წარწერისთვის: „ქედის მუნიციპალიტეტი“ → „ქედის მუნ.“
function shortName(name) {
  return name
    .replace(" მუნიციპალიტეტი", " მუნ.")
    .replace(" ადმინისტრაციული ერთეული", " ა.ე.")
    .replace("ავტონომიური რესპუბლიკა", "ა.რ.");
}

// ტექსტი რომ მართკუთხედში დაეტიოს: ზედმეტს ვჭრით და „…“-ს ვამატებთ
function fit(text, maxChars) {
  if (maxChars < 3) return "";
  return text.length <= maxChars ? text : text.slice(0, maxChars - 1) + "…";
}
