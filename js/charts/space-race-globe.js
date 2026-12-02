// კოსმოსური რბოლა — გაშვების ადგილები მოტრიალე გლობუსზე, „რაკეტებად“.
// ყოველი ადგილიდან ზედაპირის მართობულად (დედამიწის ცენტრიდან გარეთ) ადის ერთნაირი სიმაღლის ხაზი —
// რაკეტა. გაშვებების რაოდენობას ხაზის სისქე აჩვენებს.
// მონაცემები: data/space-launch-sites.json (მზადდება source/prepare.py-ით).
// რუკა: world-atlas (Natural Earth, 1:110m). D3: geoOrthographic + canvas.

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import * as topojson from "https://cdn.jsdelivr.net/npm/topojson-client@3/+esm";

// ინფორმაცია კუბიკისა და ფანჯრისთვის
export const meta = {
  title: "Space Race — Launch Sites",
  date: "2026-12-01",   // ფორმატი: წწწწ-თთ-დდ → "1 Dec 2026"
  desc: "All 42 launch sites used from 1957 to 2020, on a rotating globe. Each site is a rocket rising straight up from the Earth's surface; its thickness shows how many launches it has hosted. Drag the globe to turn it, hover a rocket for details.",
  source: "Kaggle — All Space Missions from 1957; map: Natural Earth via world-atlas",
  link: "https://www.kaggle.com/datasets/agirlcoding/all-space-missions-from-1957",
  tools: "Python (data prep), D3.js, TopoJSON, Canvas",
};

const SITES_URL = "data/space-launch-sites.json";
const WORLD_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/land-110m.json";

// ───────── სტილი და პარამეტრები ─────────
const STYLE = {
  ocean: "#fff",
  land: "#f3ece1",                // ღია კრემისფერი
  coast: "rgba(0,0,0,.45)",
  graticule: "rgba(0,0,0,.07)",
  outline: "#000",
  // რაკეტა: ძირი მუქი წითელი → წვერო წითელი
  rocketBase: "#5c0011",
  rocketTip: "#e0452f",
  // რაკეტის სიმაღლე — ყველასთვის ერთნაირი, გლობუსის რადიუსის წილად
  rocketHeight: { full: 0.16, thumb: 0.14 },
  // სისქე გაშვებების მიხედვით: ხაზის „ფართობი“ (სისქე) კვადრატული ფესვით, როგორც წრეებში —
  // ასე 4-ჯერ მეტი გაშვება = 2-ჯერ სქელი ხაზი. ყველაზე სქელი = Plesetsk (1263 გაშვება).
  rocketWidth: { full: [1.2, 9], thumb: [0.8, 5] },   // [მინიმუმი, მაქსიმუმი] პიქსელებში
  spin: { full: 0.12, thumb: 0.2 },  // ავტომატური ტრიალი, გრადუსი კადრზე
  tilt: -20,                     // გლობუსის დახრა (ჩრდილოეთი ოდნავ ჩვენკენ)
  startLon: -40,                 // საწყისი ხედი
};
const THUMB_SCALE = 0.75;        // კუბიკში გლობუსი (რაკეტებთან ერთად) კუბიკის 75%-ია
const PARTIAL_YEAR = 2020;

// ───────── მონაცემები ─────────
let dataPromise;
function loadData() {
  dataPromise ??= Promise.all([d3.json(SITES_URL), d3.json(WORLD_URL)]).then(([sites, world]) => {
    for (const s of sites) s.coords = [s.lon, s.lat];
    const land = topojson.feature(world, world.objects.land);
    const maxTotal = d3.max(sites, s => s.total);
    return { sites, land, maxTotal };
  });
  return dataPromise;
}

export async function draw(container, { mode = "full" } = {}) {
  const data = await loadData();
  if (mode === "thumb") drawGlobe(container, data, { thumb: true });
  else drawFull(container, data);
}

// ───────── გლობუსი (canvas) ─────────
function drawGlobe(container, { sites, land, maxTotal }, { thumb = false, size } = {}) {
  const rect = container.getBoundingClientRect();
  const W = size?.width ?? rect.width, H = size?.height ?? rect.height;
  const dpr = window.devicePixelRatio || 1;

  const canvas = d3.select(container).append("canvas")
    .attr("width", W * dpr).attr("height", H * dpr)
    .style("display", "block").style("width", `${W}px`).style("height", `${H}px`);
  const ctx = canvas.node().getContext("2d");
  ctx.scale(dpr, dpr);

  // ზომა: რაკეტები ყველა მხარეს გლობუსის გარეთ გადის, ამიტომ რადიუსი × (1 + სიმაღლე) უნდა ეტეოდეს
  const height = thumb ? STYLE.rocketHeight.thumb : STYLE.rocketHeight.full;
  const fit = (Math.min(W, H) / 2) * (thumb ? THUMB_SCALE : 1) - (thumb ? 0 : 6);
  const radius = fit / (1 + height);
  const projection = d3.geoOrthographic()
    .scale(radius).translate([W / 2, H / 2]).clipAngle(90)
    .rotate([STYLE.startLon, STYLE.tilt]);
  const path = d3.geoPath(projection, ctx);
  const graticule = d3.geoGraticule10();
  const [minW, maxW] = thumb ? STYLE.rocketWidth.thumb : STYLE.rocketWidth.full;
  const widthOf = d3.scaleSqrt([0, maxTotal], [minW, maxW]);

  const state = { spinning: true, hover: null };

  // რაკეტის ძირი და წვერო ეკრანზე.
  // ორთოგრაფიულ პროექციაში წერტილი, რომელიც ცენტრიდან (1 + h)-ჯერ შორსაა, ეკრანზეც ზუსტად
  // (1 + h)-ჯერ შორსაა ცენტრიდან — ამიტომ ზედაპირის მართობული ხაზის წვერო მარტივად ითვლება.
  // z > 0 — ადგილი ჩვენკენაა (ხილულ ნახევარსფეროზე); z = ცენტრიდან „ჩვენკენ“ მიმართული კომპონენტი.
  function rocketOf(s) {
    const [lambda, phi] = d3.geoRotation(projection.rotate())(s.coords).map(d => (d * Math.PI) / 180);
    const z = Math.cos(phi) * Math.cos(lambda);
    const [x, y] = projection(s.coords) ?? [NaN, NaN];
    const [cx, cy] = projection.translate();
    return { s, z, x, y, tx: cx + (x - cx) * (1 + height), ty: cy + (y - cy) * (1 + height), w: widthOf(s.total) };
  }
  function visibleRockets() {
    return sites.map(rocketOf).filter(r => r.z > 0).sort((a, b) => a.z - b.z);   // შორს მყოფები ჯერ
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    ctx.beginPath(); path({ type: "Sphere" }); ctx.fillStyle = STYLE.ocean; ctx.fill();
    if (!thumb) { ctx.beginPath(); path(graticule); ctx.strokeStyle = STYLE.graticule; ctx.lineWidth = 0.5; ctx.stroke(); }
    ctx.beginPath(); path(land); ctx.fillStyle = STYLE.land; ctx.fill();
    ctx.strokeStyle = STYLE.coast; ctx.lineWidth = 0.5; ctx.stroke();
    ctx.beginPath(); path({ type: "Sphere" });
    ctx.strokeStyle = STYLE.outline; ctx.lineWidth = 1; ctx.stroke();

    // რაკეტები (გლობუსის კონტურის შემდეგ, რომ მის გარეთ გასული ნაწილიც ჩანდეს)
    ctx.lineCap = "round";
    for (const r of visibleRockets()) {
      const grad = ctx.createLinearGradient(r.x, r.y, r.tx, r.ty);   // ძირიდან წვერომდე
      grad.addColorStop(0, STYLE.rocketBase);
      grad.addColorStop(1, STYLE.rocketTip);
      ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.tx, r.ty);
      ctx.lineWidth = r.s === state.hover ? r.w + 2 : r.w;
      ctx.strokeStyle = grad; ctx.stroke();
    }
  }

  // ავტომატური ტრიალი; ჩერდება, როცა canvas გვერდიდან ქრება (ფანჯრის დახურვა)
  const spin = thumb ? STYLE.spin.thumb : STYLE.spin.full;
  function frame() {
    if (!canvas.node().isConnected) return;
    if (state.spinning) {
      const [lambda, phi] = projection.rotate();
      projection.rotate([lambda + spin, phi]);
    }
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return { canvas, projection, state, visibleRockets, W, H };
}

// ───────── სრული ვერსია: გლობუსი + მოტრიალება + hover ─────────
function drawFull(container, data) {
  const wrap = d3.select(container).append("div").attr("class", "chart-wrap");
  const plot = wrap.append("div").attr("class", "chart-plot");
  const tooltip = plot.append("div").attr("class", "chart-tooltip").attr("hidden", true);

  const W = Math.max(container.clientWidth - 32, 300);
  const H = Math.round(Math.min(Math.max(W * 0.72, 300), 470));
  const globe = drawGlobe(plot.node(), data, { size: { width: W, height: H } });
  plot.node().append(tooltip.node());   // tooltip canvas-ის ზემოთ
  const { canvas, projection, state, visibleRockets } = globe;

  // ── მოტრიალება მაუსით ──
  let dragging = false;
  canvas.call(d3.drag()
    .on("start", () => { dragging = true; state.spinning = false; hide(); })
    .on("drag", (event) => {
      const k = 75 / projection.scale();
      const [lambda, phi] = projection.rotate();
      projection.rotate([lambda + event.dx * k, Math.max(-80, Math.min(80, phi - event.dy * k))]);
    })
    .on("end", () => { dragging = false; }));

  // ── hover: უახლოესი რაკეტა (მანძილი ხაზის მონაკვეთამდე) ──
  canvas.on("pointermove", (event) => {
    if (dragging) return;
    const [mx, my] = d3.pointer(event);
    let best = null, bestD = Infinity;
    for (const r of visibleRockets()) {
      const d = segmentDistance(mx, my, r.x, r.y, r.tx, r.ty);
      if (d < r.w / 2 + 4 && d < bestD) { best = r; bestD = d; }
    }
    state.spinning = !best;               // რაკეტაზე მიტანისას ტრიალი ჩერდება, რომ წაიკითხო
    if (!best) return hide();
    state.hover = best.s;

    const s = best.s;
    tooltip.attr("hidden", null).html(
      `<strong>${s.name}</strong> · ${s.country} · ${s.total.toLocaleString("en")} ${s.total === 1 ? "launch" : "launches"}, ${s.first}–${s.last}${s.last === PARTIAL_YEAR ? "*" : ""}`);
    const tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight;
    const tipTop = Math.min(best.y, best.ty);
    const left = Math.max(4, Math.min(best.tx - tw / 2, W - tw - 4));
    const top = tipTop - th - 6 >= 0 ? tipTop - th - 6 : Math.max(best.y, best.ty) + 8;
    tooltip.style("left", `${left}px`).style("top", `${top}px`);
  });
  canvas.on("pointerleave", () => { hide(); state.spinning = true; });

  function hide() {
    state.hover = null;
    tooltip.attr("hidden", true);
  }

  // ── ჯამი ქვემოთ ──
  const total = d3.sum(data.sites, s => s.total);
  wrap.append("p").attr("class", "chart-note").text(
    `${total.toLocaleString("en")} launches from ${data.sites.length} sites, 1957–2020. ` +
    "Thicker rocket = more launches. * 2020 data covers January–August only.");
}

// მანძილი წერტილიდან (px, py) მონაკვეთამდე (ax, ay)–(bx, by)
function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
  let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
