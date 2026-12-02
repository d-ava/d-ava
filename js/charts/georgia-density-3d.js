// საქართველოს მოსახლეობის სიმჭიდროვე — 3D სვეტები (Illinois Population Density-ის სტილში).
//
// იდეა: ქვეყანა დაყოფილია 400 მეტრიან ექვსკუთხედებად (Kontur Population). ყოველი ექვსკუთხედი
//       სვეტად ამოიზრდება — სიმაღლე = იქ მცხოვრებთა რაოდენობა. ქალაქები მთებად ამოდის,
//       სოფლები დაბალ „ბალახად“. ოკუპირებულ ტერიტორიებზე მონაცემი არ ვაჩვენებთ — მხოლოდ კონტური.
//
// D3 ნამდვილ 3D-ს ვერ ხატავს, ამიტომ აქ Three.js (WebGL) გამოიყენება:
//   - InstancedMesh: ათიათასობით სვეტი ერთი „მოდელით“ — GPU-სთვის ეს ერთი დახატვაა, ამიტომ სწრაფია
//   - DirectionalLight + ჩრდილები: სვეტები გრძელ ჩრდილებს აგდებს, როგორც რეფერენსში
//   - OrbitControls: მაუსით მოტრიალება, დახრა, მიახლოება
//
// მონაცემები: data/georgia-density.json (მზადდება source/prepare_density.py-ით).

import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/+esm";
import { OrbitControls } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js/+esm";

// ინფორმაცია კუბიკისა და ფანჯრისთვის
export const meta = {
  title: "Georgia — Population Density",
  date: "2026-12-02",   // ფორმატი: წწწწ-თთ-დდ
  desc: "Where people live in Georgia, in 3D. The country is divided into 400 m hexagons and each one rises as a column as tall as the number of people living there: cities become mountains, villages a low grass. Occupied territories are outlined without data, as they are not covered. Drag to rotate, scroll to zoom, right-drag to pan.",
  source: "Kontur Population (CC BY 4.0) via HDX; boundaries: Natural Earth",
  link: "https://data.humdata.org/dataset/kontur-population-georgia",
  tools: "Python (data prep), H3, Three.js",
};

const DATA_URL = "data/georgia-density.json";
// h3-js — ექვსკუთხა ბადის ასაგებად (იტვირთება მხოლოდ მაშინ, როცა ბადეს პირველად ჩართავ)
const H3_URL = "https://cdn.jsdelivr.net/npm/h3-js@4.1.0/+esm";

// ───────── სტილი და პარამეტრები: ყველა რიცხვი ერთ ადგილას ─────────
const STYLE = {
  // სვეტის სიმაღლე (კმ) = maxHeight × (მოსახლეობა / მაქსიმუმი) ^ exponent
  //   exponent = 1 → სიმაღლე ზუსტად მოსახლეობის პროპორციულია (ქალაქები ძალიან მაღლა, სოფლები თითქმის ბრტყლად)
  //   exponent < 1 → პატარა რიცხვები „იწევა“ ზემოთ, სოფლები უკეთ ჩანს
  maxHeight: 70,
  exponent: 1,                   // 1 = ზუსტი პროპორცია: 2-ჯერ მეტი ხალხი = 2-ჯერ მაღალი სვეტი
  hexGap: 0.92,                  // ექვსკუთხედის ზომა გვერდის სიგრძესთან შედარებით (<1 = პატარა ღრიჭო)

  // ფერები: ღია კრემისფერიდან (დაბალი სვეტი) წითლის გავლით მუქ წითლამდე (ყველაზე მაღალი).
  // სამი გაჩერება — შუა წითელი ნათელს ხდის საშუალო სიმაღლეებსაც. შავ-თეთრისთვის:
  //   ramp: ["#b8b8b8", "#6e6e6e", "#1a1a1a"]
  ramp: ["#f1e3cc", "#d7301f", "#5c0011"].map(c => new THREE.Color(c)),
  base: "#fcfaf6",               // ქვეყნის „ფილა“ — თბილი თეთრი, კრემისფერს რომ მიუხდეს
  occupiedOutline: "#555",
  grid: { color: "#000", opacity: 0.18 },     // მთელი ქვეყნის ექვსკუთხა ბადე (თხელი ხაზები)
  background: "#ffffff",
  shadowOpacity: 0.14,           // ჩრდილი ქვეყნის გარეთ (თეთრ ფონზე)

  // კამერა: საიდან ვუყურებთ (მიმართულება) და რა სიგანე უნდა ეტეოდეს კადრში (კმ).
  // მანძილს კოდი თავად ითვლის, რომ მთელი ქვეყანა (~560 კმ) კადრში მოხვდეს.
  camera: { fov: 30, direction: [0, 0.68, 0.73], target: [0, 0, 10], fitWidth: { full: 640, thumb: 620 } },
  light: { position: [-320, 260, 220], intensity: 2.4 },   // დაბალი კუთხე დასავლეთიდან → გრძელი ჩრდილები
};

// ───────── 1. მონაცემები ─────────
// JSON: { unitKm, hexRadiusKm, outline: [[x,y]…], occupied: [{name, ring}], cells: [x,y,pop, x,y,pop, …] }
// x, y — ერთეულებში (unitKm კმ); x აღმოსავლეთით, y ჩრდილოეთით.
let dataPromise;
function loadData() {
  dataPromise ??= fetch(DATA_URL).then(r => r.json());
  return dataPromise;
}

export async function draw(container, { mode = "full" } = {}) {
  const data = await loadData();
  if (mode === "thumb") drawThumb(container, data);
  else drawFull(container, data);
}

// ───────── 2. სცენა: ფილა, საზღვრები, სვეტები, სინათლე ─────────
// Three.js-ში Y ზემოთაა. რუკის (x, y) → სცენის (X = x, Z = −y), სიმაღლე Y-ზე.
// ფერი 0…1 მნიშვნელობისთვის სამგაჩერებიან შკალაზე: 0–0.5 პირველიდან მეორემდე, 0.5–1 მეორიდან მესამემდე
function rampColor(target, t) {
  const [a, b, c] = STYLE.ramp;
  return t < 0.5 ? target.copy(a).lerp(b, t * 2) : target.copy(b).lerp(c, (t - 0.5) * 2);
}

function buildScene(data, { shadows }) {
  const k = data.unitKm;                          // ერთეული → კმ
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(STYLE.background);

  // ── ქვეყნის ზედაპირი: ერთი ბრტყელი სიბრტყე (სისქისა და კონტურის გარეშე), Y = 0-ზე ──
  // ოკუპირებული ტერიტორიებიც იმავე სიბრტყის ნაწილია — მათ მხოლოდ წყვეტილი ხაზი გამოყოფს.
  const shape = new THREE.Shape(data.outline.map(([x, y]) => new THREE.Vector2(x * k, y * k)));
  const surfaceGeom = new THREE.ShapeGeometry(shape);
  surfaceGeom.rotateX(-Math.PI / 2);               // Shape XY სიბრტყეშია → ვაბრუნებთ ჰორიზონტალურად
  const surface = new THREE.Mesh(surfaceGeom, new THREE.MeshStandardMaterial({ color: STYLE.base, roughness: 1 }));
  surface.receiveShadow = shadows;
  scene.add(surface);
  // ფენები სიმაღლით (კმ), რომ ერთმანეთში „არ აირიოს“ (z-fighting — ზოლებად ციმციმი):
  //   0.00 ზედაპირი → 0.20 ექვსკუთხა ბადე → 0.25 ოკუპირებული ტერიტორიების წყვეტილი ხაზი

  // ── ოკუპირებული ტერიტორიები: ნაცრისფერი წყვეტილი ხაზი (ქვეყნის კონტური არ ჩანს) ──
  const line = (ring, material) => {
    const pts = ring.map(([x, y]) => new THREE.Vector3(x * k, 0.25, -y * k));
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), material);
    l.computeLineDistances();                     // წყვეტილი ხაზისთვის საჭიროა
    return l;
  };
  for (const o of data.occupied) {
    scene.add(line(o.ring, new THREE.LineDashedMaterial({ color: STYLE.occupiedOutline, dashSize: 4, gapSize: 3 })));
  }

  // ── სვეტები: ერთი ექვსკუთხა პრიზმა, გამრავლებული InstancedMesh-ით ──
  const cells = data.cells;
  const n = cells.length / 3;
  let maxPop = 0;
  for (let i = 2; i < cells.length; i += 3) maxPop = Math.max(maxPop, cells[i]);

  // CylinderGeometry 6 გვერდით = ექვსკუთხა პრიზმა. სიმაღლე 1 და ფუძე Y = 0-ზე —
  // შემდეგ თითოეულს Y-ით „ვჭიმავთ“ მისი მოსახლეობის მიხედვით.
  const r = data.hexRadiusKm * STYLE.hexGap;
  const prism = new THREE.CylinderGeometry(r, r, 1, 6, 1);
  prism.translate(0, 0.5, 0);
  // მობრუნება: Three.js-ის პრიზმის პირველი კუთხე +Z-ზეა; ვაბრუნებთ ისე, რომ ნამდვილი H3
  // ექვსკუთხედის კუთხეს დაემთხვეს (hexVertexKm = ვექტორი ცენტრიდან კუთხემდე, რუკის x/y-ში;
  // სცენაში ეს არის (x, −y), ამიტომ კუთხე = atan2(x, −y))
  const [vx, vy] = data.hexVertexKm;
  prism.rotateY(Math.atan2(vx, -vy));
  const material = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  const columns = new THREE.InstancedMesh(prism, material, n);
  columns.castShadow = shadows;
  columns.receiveShadow = shadows;

  const matrix = new THREE.Matrix4();
  const colorTmp = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = cells[i * 3] * k, y = cells[i * 3 + 1] * k, pop = cells[i * 3 + 2];
    const t = Math.pow(pop / maxPop, STYLE.exponent);        // 0…1
    const h = Math.max(0.05, t * STYLE.maxHeight);
    matrix.makeScale(1, h, 1).setPosition(x, 0, -y);
    columns.setMatrixAt(i, matrix);
    // ფერი სიმაღლით: ღია → მუქი (sqrt — რომ საშუალო სიმაღლეებიც გამოირჩეოდეს)
    columns.setColorAt(i, rampColor(colorTmp, Math.sqrt(t)));
  }
  columns.instanceMatrix.needsUpdate = true;
  columns.instanceColor.needsUpdate = true;
  scene.add(columns);

  // ── ჩრდილი ქვეყნის გარეთ: უხილავი იატაკი, რომელიც მხოლოდ ჩრდილს აჩვენებს ──
  if (shadows) {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({ opacity: STYLE.shadowOpacity }),
    );
    floor.position.y = -0.05;                     // ზედაპირის ოდნავ ქვემოთ
    floor.receiveShadow = true;
    scene.add(floor);
  }

  // ── სინათლე: რბილი საერთო + ერთი „მზე“ დაბალი კუთხით ──
  scene.add(new THREE.HemisphereLight("#ffffff", "#bbbbbb", 1.1));
  const sun = new THREE.DirectionalLight("#ffffff", STYLE.light.intensity);
  sun.position.set(...STYLE.light.position);
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);          // ჩრდილის „რეზოლუცია“
    const s = sun.shadow.camera;                 // რა არეზე ითვლება ჩრდილი (კმ)
    s.left = -380; s.right = 380; s.top = 260; s.bottom = -260; s.near = 1; s.far = 1200;
    sun.shadow.bias = -0.0005;
  }
  scene.add(sun);

  return { scene, maxPop };
}

// ───────── მთელი ქვეყნის ექვსკუთხა ბადე (თხელი ხაზები) ─────────
// 1. ქვეყნის კონტურს ვაბრუნებთ გრძედ/განედში (პროექციის შებრუნებით)
// 2. h3.polygonToCells → ყველა H3 ექვსკუთხედი ქვეყნის შიგნით (~94 ათასი)
// 3. თითოეულის 6 გვერდი → ხაზის მონაკვეთები ერთ LineSegments ობიექტში (GPU-სთვის ერთი დახატვა)
function buildHexGrid(data, h3) {
  const { lon0, lat0, kmPerDegLon, kmPerDegLat } = data.projection;
  const k = data.unitKm;
  const ring = data.outline.map(([x, y]) => [lat0 + (y * k) / kmPerDegLat, lon0 + (x * k) / kmPerDegLon]);
  const cells = h3.polygonToCells([ring], data.h3Resolution);

  const positions = new Float32Array(cells.length * 6 * 2 * 3);   // 6 გვერდი × 2 წერტილი × (x, y, z)
  let p = 0;
  const Y = 0.2;                                                   // ფილებზე ოდნავ მაღლა (იხ. ფენები ზემოთ)
  for (const cell of cells) {
    const b = h3.cellToBoundary(cell);                             // [[lat, lng] × 6]
    for (let i = 0; i < b.length; i++) {
      const [lat1, lng1] = b[i], [lat2, lng2] = b[(i + 1) % b.length];
      positions[p++] = (lng1 - lon0) * kmPerDegLon; positions[p++] = Y; positions[p++] = -(lat1 - lat0) * kmPerDegLat;
      positions[p++] = (lng2 - lon0) * kmPerDegLon; positions[p++] = Y; positions[p++] = -(lat2 - lat0) * kmPerDegLat;
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions.subarray(0, p), 3));
  const mat = new THREE.LineBasicMaterial({ color: STYLE.grid.color, transparent: true, opacity: STYLE.grid.opacity });
  const lines = new THREE.LineSegments(geom, mat);
  lines.userData.count = cells.length;
  return lines;
}

function makeRenderer(width, height, { shadows }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return renderer;
}

// კამერის მანძილი ისე, რომ `fitWidth` კილომეტრი ჰორიზონტალურად ზუსტად ეტეოდეს:
//   ჰორიზონტალური ხედვის კუთხე = 2·atan(tan(fov/2)·aspect),  მანძილი = (სიგანე/2) / tan(ამ კუთხის ნახევარი)
function makeCamera(aspect, fitWidth) {
  const c = STYLE.camera;
  // near = 10 კმ: რაც უფრო დიდია, მით ზუსტია სიღრმის გარჩევა (ახლოს მყოფი ფენები არ „ირევა“);
  // ამაზე ახლოს კამერა მაინც ვერ მივა (controls.minDistance = 40)
  const camera = new THREE.PerspectiveCamera(c.fov, aspect, 10, 5000);
  const halfH = Math.atan(Math.tan(THREE.MathUtils.degToRad(c.fov / 2)) * aspect);
  const distance = (fitWidth / 2) / Math.tan(halfH);
  const dir = new THREE.Vector3(...c.direction).normalize();
  camera.position.copy(new THREE.Vector3(...c.target)).addScaledVector(dir, distance);
  camera.lookAt(...c.target);
  return camera;
}

// ───────── 3. კუბიკის ვერსია: ერთხელ დახატული სურათი ─────────
// (კუბიკში ანიმაცია არ გვჭირდება — ერთხელ ვხატავთ და WebGL-ის რესურსს ვათავისუფლებთ)
function drawThumb(container, data) {
  const { width, height } = container.getBoundingClientRect();
  const { scene } = buildScene(data, { shadows: true });
  const renderer = makeRenderer(width, height, { shadows: true });
  const camera = makeCamera(width / height, STYLE.camera.fitWidth.thumb);
  renderer.render(scene, camera);

  // სურათს canvas-იდან <img>-ად ვაქცევთ და WebGL კონტექსტს ვხურავთ (ბრაუზერი მათ რაოდენობას ზღუდავს)
  const img = new Image();
  img.src = renderer.domElement.toDataURL("image/png");
  img.style.cssText = "display:block;width:100%;height:100%;object-fit:cover";
  img.alt = "";
  container.append(img);
  renderer.dispose();
  renderer.forceContextLoss();
}

// ───────── 4. სრული ვერსია: მოტრიალება / მიახლოება ─────────
function drawFull(container, data) {
  const W = Math.max(container.clientWidth - 32, 300);
  const H = Math.round(Math.min(Math.max(W * 0.52, 280), 440));

  const wrap = document.createElement("div");
  wrap.className = "chart-wrap";
  container.append(wrap);

  const { scene, maxPop } = buildScene(data, { shadows: true });
  const renderer = makeRenderer(W, H, { shadows: true });
  renderer.domElement.style.cssText = "display:block;width:100%;height:auto;touch-action:none";
  wrap.append(renderer.domElement);

  const camera = makeCamera(W / H, STYLE.camera.fitWidth.full);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...STYLE.camera.target);
  controls.enableDamping = true;                 // რბილი, „ინერციული“ მოძრაობა
  controls.maxPolarAngle = Math.PI * 0.47;       // ქვეყნის ქვემოდან ყურება არ შეიძლება
  controls.minDistance = 40;
  controls.maxDistance = 1400;
  controls.update();

  // ── ჩამრთველი: მთელი ქვეყნის ექვსკუთხა ბადე ──
  // ბადე პირველად ჩართვისას იგება (h3-js-ის ჩატვირთვა + ~94 ათასი ექვსკუთხედი, ~1 წამი),
  // შემდეგ უბრალოდ ჩანს / იმალება.
  const toggles = document.createElement("div");
  toggles.className = "chips";
  toggles.style.margin = "10px 0 0";
  const gridBtn = document.createElement("button");
  gridBtn.type = "button";
  gridBtn.className = "chip";
  gridBtn.innerHTML = `<span class="swatch" style="border-color:#000"></span><span class="chip-label">Hexagon grid</span>`;
  toggles.append(gridBtn);
  wrap.append(toggles);

  let grid = null, gridOn = false, building = false;
  const setGridUI = () => {
    gridBtn.setAttribute("aria-pressed", gridOn);
    gridBtn.querySelector(".swatch").style.background = gridOn ? "#000" : "transparent";
  };
  setGridUI();
  gridBtn.addEventListener("click", async () => {
    if (building) return;
    if (!grid) {
      building = true;
      gridBtn.querySelector(".chip-label").textContent = "Hexagon grid (building…)";
      await new Promise(r => setTimeout(r, 30));          // ტექსტი რომ გამოჩნდეს, სანამ აგება „გაჭედავს“
      const h3 = await import(H3_URL);
      grid = buildHexGrid(data, h3);
      scene.add(grid);
      gridBtn.querySelector(".chip-label").textContent =
        `Hexagon grid (${grid.userData.count.toLocaleString("en")} hexagons)`;
      building = false;
    }
    gridOn = !gridOn;
    grid.visible = gridOn;
    setGridUI();
  });

  // ახსნა გრაფიკის ქვემოთ
  const note = document.createElement("p");
  note.className = "chart-note";
  note.textContent = `Tallest column: ${maxPop.toLocaleString("en")} people in one 400 m hexagon (≈0.7 km²). ` +
    "Dashed line: occupied territories, no data. Drag to rotate · scroll to zoom · right-drag to pan.";
  wrap.append(note);

  // ხატვის ციკლი; ჩერდება და რესურსს ათავისუფლებს, როცა ფანჯარა იხურება
  function frame() {
    if (!renderer.domElement.isConnected) {
      controls.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      return;
    }
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
