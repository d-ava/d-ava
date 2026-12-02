// ბადის პარამეტრები: 4 სვეტი × 10 რიგი = 40 კუბიკი
const ROWS = 10, COLS = 4;

// გრაფიკების რიგი. თითო ფაილი = ერთი კუბიკი; ნომერი (#001, #002 …) რიგით ენიჭება.
// ახალი გრაფიკის დასამატებლად: დააკოპირეთ js/charts/_template.js,
// გადაარქვით სახელი და ჩაამატეთ აქ ფაილის სახელი.
// სათაური, აღწერა, თარიღი და ა.შ. თავად გრაფიკის ფაილშია (export const meta).
const CHARTS = [
  "space-race.js",
  "space-race-ridges.js",
  "space-race-globe.js",
  "georgia-density-3d.js",
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const grid = document.getElementById("grid");
grid.style.setProperty("--cols", COLS);

const modal = document.getElementById("modal");
const modalTitle = document.getElementById("modal-title");
const modalChart = document.getElementById("modal-chart");
const modalDesc = document.getElementById("modal-desc");
const modalMeta = document.getElementById("modal-meta");

for (let i = 0; i < ROWS * COLS; i++) {
  const cell = document.createElement("div");
  cell.className = "cell";
  grid.appendChild(cell);

  const file = CHARTS[i];
  if (!file) continue;
  setupCell(cell, file, `#${String(i + 1).padStart(3, "0")}`);
}

async function setupCell(cell, file, num) {
  cell.classList.add("has-chart");
  cell.tabIndex = 0;
  cell.setAttribute("role", "button");

  const area = document.createElement("div");
  area.className = "cell-chart";
  const label = document.createElement("div");
  label.className = "cell-label";
  label.innerHTML = `<div class="cell-meta"></div><div class="cell-title"></div>`;
  cell.append(area, label);

  let chart;
  try {
    chart = await loadChart(file);
  } catch (err) {
    // ფაილში შეცდომაა: კუბიკზე ვაჩვენებთ ფაილის სახელს
    label.querySelector(".cell-meta").textContent = num;
    label.querySelector(".cell-title").textContent = `${file} failed to load`;
    label.style.opacity = 1;
    cell.classList.remove("has-chart");
    cell.removeAttribute("role");
    cell.removeAttribute("tabindex");
    console.error(`Chart "${file}" failed to load:`, err);
    return;
  }

  const meta = chart.meta ?? {};
  const title = meta.title || file;
  cell.setAttribute("aria-label", title);
  label.querySelector(".cell-meta").textContent = [num, formatDate(meta.date)].filter(Boolean).join(" · ");
  label.querySelector(".cell-title").textContent = title;

  try {
    await chart.draw(area, { mode: "thumb" });
  } catch (err) {
    console.error(`Chart "${title}" failed to draw:`, err);
  }

  cell.addEventListener("click", () => openModal(chart, title));
  cell.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openModal(chart, title); }
  });
}

// "2025-10-21" → "21 Oct 2025"; სხვა ფორმატი უცვლელად რჩება
function formatDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  if (!m) return value || "";
  return `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}`;
}

function loadChart(file) {
  return import(`./charts/${file}`);
}

async function openModal(chart, title) {
  const meta = chart.meta ?? {};
  modalTitle.textContent = title;
  modalDesc.textContent = meta.desc || "";
  modalMeta.innerHTML = "";
  addMeta("Source", meta.source, meta.link);
  addMeta("Tools", meta.tools);
  addMeta("Date", formatDate(meta.date));

  modalChart.innerHTML = "";
  modal.showModal();

  try {
    await chart.draw(modalChart, { mode: "full" });
  } catch (err) {
    modalChart.textContent = "Chart failed to load.";
    console.error(err);
  }
}

function addMeta(label, value, link) {
  if (!value) return;
  const dt = document.createElement("dt");
  dt.textContent = label;
  const dd = document.createElement("dd");
  if (link) {
    const a = document.createElement("a");
    a.href = link;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = value;
    dd.append(a);
  } else {
    dd.textContent = value;
  }
  modalMeta.append(dt, dd);
}

// დახურვა: ღილაკით, Esc-ით (ბრაუზერი თავად) ან ფანჯრის გარეთ დაჭერით
document.getElementById("modal-close").addEventListener("click", () => modal.close());
modal.addEventListener("click", e => { if (e.target === modal) modal.close(); });
modal.addEventListener("close", () => { modalChart.innerHTML = ""; });
