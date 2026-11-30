// ბადის პარამეტრები: 4 სვეტი × 10 რიგი = 40 კუბიკი
const ROWS = 10, COLS = 4;

// გრაფიკების სია. თითო ჩანაწერი = ერთი კუბიკი (თანმიმდევრობით).
// ახალი გრაფიკის დასამატებლად: შექმენით ფაილი js/charts/-ში
// და დაამატეთ აქ ხაზი, მაგ.:
//   { title: "მოსახლეობის პირამიდა", file: "population-pyramid.js" },
const CHARTS = [
  // { title: "მოსახლეობის პირამიდა", file: "population-pyramid.js" },
];

const grid = document.getElementById("grid");
grid.style.setProperty("--cols", COLS);

for (let i = 0; i < ROWS * COLS; i++) {
  const cell = document.createElement("div");
  cell.className = "cell";
  grid.appendChild(cell);

  const chart = CHARTS[i];
  if (!chart) continue;

  cell.dataset.title = chart.title;
  import(`./charts/${chart.file}`)
    .then(module => module.draw(cell))
    .catch(err => console.error(`გრაფიკი "${chart.title}" ვერ ჩაიტვირთა:`, err));
}
