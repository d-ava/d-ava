// კოსმოსური რბოლა — გაშვების ადგილები მოტრიალე გლობუსზე, დროის ხაზით.
// მონაცემები: data/space-launch-sites.json (მზადდება source/prepare.py-ით).
// რუკა: world-atlas (Natural Earth, 1:110m). D3: geoOrthographic + canvas.

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import * as topojson from "https://cdn.jsdelivr.net/npm/topojson-client@3/+esm";

// ინფორმაცია კუბიკისა და ფანჯრისთვის
export const meta = {
  title: "Space Race — Launch Sites",
  date: "2026-12-01",   // ფორმატი: წწწწ-თთ-დდ → "1 Dec 2026"
  desc: "Every launch site from 1957 to 2020 on a rotating globe. Circle area shows the number of launches. Press play to watch the sites appear year by year; drag the globe to turn it, hover a site for details.",
  source: "Kaggle — All Space Missions from 1957; map: Natural Earth via world-atlas",
  link: "https://www.kaggle.com/datasets/agirlcoding/all-space-missions-from-1957",
  tools: "Python (data prep), D3.js, TopoJSON, Canvas",
};

const SITES_URL = "data/space-launch-sites.json";
const WORLD_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/land-110m.json";

// ───────── სტილი და პარამეტრები ─────────
const STYLE = {
  ocean: "#fff",
  land: "#ececec",
  coast: "rgba(0,0,0,.45)",
  graticule: "rgba(0,0,0,.07)",
  outline: "#000",
  dot: "rgba(0,0,0,.78)",
  dotStroke: "#fff",
  ring: "#000",                 // რგოლი: ამ წელს აქტიური ადგილი
  maxRadius: { full: 16, thumb: 9 },   // ყველაზე დიდი წრე (Plesetsk, 1263 გაშვება)
  spin: { full: 0.12, thumb: 0.2 },    // ავტომატური ტრიალი, გრადუსი კადრზე
  tilt: -20,                    // გლობუსის დახრა (ჩრდილოეთი ოდნავ ჩვენკენ)
  startLon: -40,                // საწყისი ხედი
};
const YEARS = [1957, 2020];
const PLAY_MS = 450;            // ერთი წლის ხანგრძლივობა დროის ხაზზე
const PARTIAL_YEAR = 2020;

// ───────── მონაცემები ─────────
let dataPromise;
function loadData() {
  dataPromise ??= Promise.all([d3.json(SITES_URL), d3.json(WORLD_URL)]).then(([sites, world]) => {
    for (const s of sites) {
      // დაგროვილი რაოდენობა წლების მიხედვით: cumulative[year] = გაშვებები ამ წლის ჩათვლით
      let sum = 0;
      s.cumulative = {};
      for (let y = YEARS[0]; y <= YEARS[1]; y++) {
        sum += s.byYear[y] || 0;
        s.cumulative[y] = sum;
      }
      s.coords = [s.lon, s.lat];
    }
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
// აბრუნებს { setYear, ... } — დროის ხაზი და hover ამით მართავს
function drawGlobe(container, { sites, land, maxTotal }, { thumb = false, size } = {}) {
  const rect = container.getBoundingClientRect();
  const W = size?.width ?? rect.width, H = size?.height ?? rect.height;
  const dpr = window.devicePixelRatio || 1;

  const canvas = d3.select(container).append("canvas")
    .attr("width", W * dpr).attr("height", H * dpr)
    .style("display", "block").style("width", `${W}px`).style("height", `${H}px`)
    .style("cursor", thumb ? null : "grab");
  const ctx = canvas.node().getContext("2d");
  ctx.scale(dpr, dpr);

  const radius = Math.min(W, H) / 2 - (thumb ? 1 : 4);
  const projection = d3.geoOrthographic()
    .scale(radius).translate([W / 2, H / 2]).clipAngle(90)
    .rotate([STYLE.startLon, STYLE.tilt]);
  const path = d3.geoPath(projection, ctx);
  const graticule = d3.geoGraticule10();
  const r = d3.scaleSqrt([0, maxTotal], [0, thumb ? STYLE.maxRadius.thumb : STYLE.maxRadius.full]);

  const state = { year: YEARS[1], spinning: true, hover: null };

  function visible(s) {
    const [lambda, phi] = projection.rotate();
    return d3.geoDistance(s.coords, [-lambda, -phi]) < Math.PI / 2;
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    ctx.beginPath(); path({ type: "Sphere" }); ctx.fillStyle = STYLE.ocean; ctx.fill();
    if (!thumb) { ctx.beginPath(); path(graticule); ctx.strokeStyle = STYLE.graticule; ctx.lineWidth = 0.5; ctx.stroke(); }
    ctx.beginPath(); path(land); ctx.fillStyle = STYLE.land; ctx.fill();
    ctx.strokeStyle = STYLE.coast; ctx.lineWidth = 0.5; ctx.stroke();

    // წერტილები: წრეები დედამიწის ზედაპირზე (geoCircle) — კიდესთან ელიფსად ბრტყელდება
    // და ჰორიზონტზე იჭრება. რადიუსი პიქსელებიდან გრადუსებში: px / scale (რადიანი).
    const toDeg = px => (px / projection.scale()) * 180 / Math.PI;
    const geoDisc = (center, px) => {
      const deg = toDeg(px);
      return d3.geoCircle().center(center).radius(deg).precision(Math.max(deg / 12, 0.1))();
    };
    for (const s of sites) {
      const n = s.cumulative[state.year];
      if (!n) continue;
      const rad = Math.max(r(n), thumb ? 1.2 : 2);
      ctx.beginPath(); path(geoDisc(s.coords, rad));
      ctx.fillStyle = STYLE.dot; ctx.fill();
      ctx.lineWidth = thumb ? 0.5 : 0.8; ctx.strokeStyle = STYLE.dotStroke; ctx.stroke();
      // ამ წელს აქტიური ადგილი (დროის ხაზის დაკვრისას): თხელი რგოლი
      if (!thumb && state.ringYear && s.byYear[state.year]) {
        ctx.beginPath(); path(geoDisc(s.coords, rad + 3));
        ctx.lineWidth = 0.8; ctx.strokeStyle = STYLE.ring; ctx.stroke();
      }
      if (s === state.hover) {
        ctx.beginPath(); path(geoDisc(s.coords, rad + 2));
        ctx.lineWidth = 1.5; ctx.strokeStyle = STYLE.ring; ctx.stroke();
      }
    }

    ctx.beginPath(); path({ type: "Sphere" });
    ctx.strokeStyle = STYLE.outline; ctx.lineWidth = 1; ctx.stroke();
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

  return { canvas, projection, state, render, visible, r, W, H };
}

// ───────── სრული ვერსია: გლობუსი + hover + გადატრიალება + დროის ხაზი ─────────
function drawFull(container, data) {
  const wrap = d3.select(container).append("div").attr("class", "chart-wrap");
  const plot = wrap.append("div").attr("class", "chart-plot");
  const tooltip = plot.append("div").attr("class", "chart-tooltip").attr("hidden", true);

  const W = Math.max(container.clientWidth - 32, 300);
  const H = Math.round(Math.min(Math.max(W * 0.72, 300), 470));
  const globe = drawGlobe(plot.node(), data, { size: { width: W, height: H } });
  plot.node().append(tooltip.node());   // tooltip canvas-ის ზემოთ
  const { canvas, projection, state, visible, r } = globe;

  // ── გადატრიალება მაუსით ──
  let dragging = false;
  canvas.call(d3.drag()
    .on("start", () => { dragging = true; state.spinning = false; canvas.style("cursor", "grabbing"); hide(); })
    .on("drag", (event) => {
      const k = 75 / projection.scale();
      const [lambda, phi] = projection.rotate();
      projection.rotate([lambda + event.dx * k, Math.max(-80, Math.min(80, phi - event.dy * k))]);
    })
    .on("end", () => { dragging = false; canvas.style("cursor", "grab"); }));

  // ── hover ──
  canvas.on("pointermove", (event) => {
    if (dragging) return;
    const [mx, my] = d3.pointer(event);
    let best = null, bestD = Infinity;
    for (const s of data.sites) {
      const n = s.cumulative[state.year];
      if (!n || !visible(s)) continue;
      const [x, y] = projection(s.coords);
      const d = Math.hypot(x - mx, y - my);
      if (d < Math.max(r(n), 2) + 4 && d < bestD) { best = s; bestD = d; }
    }
    state.spinning = !best && !playing;   // წერტილზე მიტანისას ტრიალი ჩერდება, რომ წაიკითხო
    if (!best) return hide();
    state.hover = best;

    const n = best.cumulative[state.year];
    const span = `${best.first}–${Math.min(state.year, best.last)}`;
    tooltip.attr("hidden", null).html(
      `<strong>${best.name}</strong> · ${best.country} · ${n} ${n === 1 ? "launch" : "launches"}, ${span}${state.year >= PARTIAL_YEAR && best.last === PARTIAL_YEAR ? "*" : ""}`);
    const [x, y] = projection(best.coords);
    const tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight;
    const left = Math.max(4, Math.min(x - tw / 2, W - tw - 4));
    const rad = Math.max(r(n), 2);
    const top = y - rad - th - 6 >= 0 ? y - rad - th - 6 : y + rad + 6;
    tooltip.style("left", `${left}px`).style("top", `${top}px`);
  });
  canvas.on("pointerleave", () => { hide(); if (!playing) state.spinning = true; });

  function hide() {
    state.hover = null;
    tooltip.attr("hidden", true);
  }

  // ── დროის ხაზი ──
  const bar = wrap.append("div").attr("class", "timeline");
  const playBtn = bar.append("button").attr("class", "timeline-play").attr("type", "button").attr("aria-label", "Play");
  const slider = bar.append("input").attr("type", "range").attr("class", "timeline-range")
    .attr("min", YEARS[0]).attr("max", YEARS[1]).attr("step", 1).attr("aria-label", "Year");
  const yearLabel = bar.append("span").attr("class", "timeline-year");
  const stats = wrap.append("p").attr("class", "chart-note");

  let playing = false, timer = null;
  const ICON_PLAY = `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5 L13 8 L4 13.5 Z"/></svg>`;
  const ICON_PAUSE = `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5 H6.5 V13.5 H4 Z M9.5 2.5 H12 V13.5 H9.5 Z"/></svg>`;

  function setYear(y) {
    state.year = y;
    slider.property("value", y);
    yearLabel.text(y === PARTIAL_YEAR ? `${y}*` : y);
    const active = data.sites.filter(s => s.cumulative[y]);
    const total = d3.sum(active, s => s.cumulative[y]);
    stats.text(`${total.toLocaleString("en")} launches from ${active.length} ${active.length === 1 ? "site" : "sites"} by ${y}.` +
      (y === PARTIAL_YEAR ? " * 2020 data covers January–August only." : ""));
  }

  function play() {
    if (state.year >= YEARS[1]) setYear(YEARS[0]);   // ბოლოდან — თავიდან
    playing = true; state.ringYear = true; state.spinning = true;
    playBtn.html(ICON_PAUSE).attr("aria-label", "Pause");
    timer = d3.interval(() => {
      if (!canvas.node().isConnected) return stop();
      if (state.year >= YEARS[1]) return stop();
      setYear(state.year + 1);
    }, PLAY_MS);
  }
  function stop() {
    playing = false; state.ringYear = false;
    timer?.stop(); timer = null;
    playBtn.html(ICON_PLAY).attr("aria-label", "Play");
  }

  playBtn.html(ICON_PLAY).on("click", () => (playing ? stop() : play()));
  slider.on("input", function () { stop(); setYear(+this.value); });

  setYear(YEARS[1]);   // თავიდან ყველა ადგილი ჩანს; ▶ დაკვრა 1957-დან იწყება
}
