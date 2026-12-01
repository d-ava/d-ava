// ჰედერის გამონათქვამი: ყოველ შესვლაზე შემთხვევითი ციტატა data/quotes.json-იდან.
// ახალი ციტატის დასამატებლად მხოლოდ JSON ფაილი შეცვალე.

const QUOTES_URL = "data/quotes.json";
const LAST_KEY = "quote:last";     // ბოლოს ნაჩვენები, რომ ზედიზედ არ განმეორდეს

const lang = document.documentElement.lang || "en";
const box = document.getElementById("quote");
const textEl = document.getElementById("quote-text");
const authorEl = document.getElementById("quote-author");

// ენის ველი; თუ ამ ენაზე არ არის, ინგლისური
const pick = field => (typeof field === "string" ? field : field?.[lang] || field?.en || "");

async function showQuote() {
  try {
    const res = await fetch(QUOTES_URL, { cache: "no-cache" });
    const quotes = (await res.json()).filter(q => pick(q.text));
    if (!quotes.length) return;

    let last = -1;
    try { last = Number(localStorage.getItem(LAST_KEY) ?? -1); } catch {}
    let i = Math.floor(Math.random() * quotes.length);
    if (quotes.length > 1 && i === last) i = (i + 1 + Math.floor(Math.random() * (quotes.length - 1))) % quotes.length;
    try { localStorage.setItem(LAST_KEY, i); } catch {}

    textEl.textContent = pick(quotes[i].text);
    authorEl.textContent = pick(quotes[i].author);
    box.title = `${textEl.textContent} — ${authorEl.textContent}`;   // სრული ტექსტი, თუ ორ ხაზზე არ დაეტია
  } catch (err) {
    console.error("Quotes failed to load:", err);   // ნაგულისხმევი ტექსტი რჩება
  } finally {
    box.classList.add("ready");
  }
}

showQuote();
