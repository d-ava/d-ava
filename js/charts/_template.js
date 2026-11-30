// გრაფიკის შაბლონი.
// 1. დააკოპირეთ და გადაარქვით სახელი (მაგ. population-pyramid.js)
// 2. შეავსეთ meta და ჩაწერეთ კოდი draw ფუნქციაში
// 3. ჩაამატეთ ფაილის სახელი js/main.js-ის CHARTS სიაში

// ინფორმაცია კუბიკისა და ფანჯრისთვის (title სავალდებულოა, დანარჩენი — არა)
export const meta = {
  title: "სათაური",
  date: "2026-01-01",   // ფორმატი: წწწწ-თთ-დდ → "1 იან. 2026"
  desc: "მოკლე აღწერა: რას აჩვენებს გრაფიკი.",
  source: "მონაცემთა წყარო",
  link: "",             // წყაროს ბმული (არასავალდებულო)
  tools: "D3.js",
};

// draw ორჯერ გამოიძახება:
//   container – ელემენტი (div), რომელშიც გრაფიკი უნდა დაიხატოს
//   mode      – "thumb": პატარა ვერსია კუბიკში (გამარტივებული, წარწერების გარეშე)
//               "full":  დიდი ვერსია ფანჯარაში (ღერძები, წარწერები, tooltip)
export function draw(container, { mode = "full" } = {}) {
  const full = mode === "full";
  container.textContent = full ? "სრული გრაფიკი აქ იქნება" : "გრაფიკი";

  // მაგალითი D3-ით:
  // import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";   ← ფაილის თავში
  // const { width, height } = container.getBoundingClientRect();
  // const svg = d3.select(container).append("svg")
  //   .attr("viewBox", `0 0 ${width} ${height}`);
}
