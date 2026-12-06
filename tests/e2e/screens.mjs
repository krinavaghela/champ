// Screenshots of every main screen, at a given size, for a visual check. Also flags text that is cut off.
// usage: node tests/e2e/screens.mjs <url> <outDir> [width] [height]
import { start, wait } from "./lib.mjs";
const [URL = "http://localhost:4180/champ/", OUT = "test-results/screens", W = "390", H = "844"] = process.argv.slice(2);
const { page, issue, shot, finish } = await start(OUT);
await page.setViewport({ width: Number(W), height: Number(H), deviceScaleFactor: 1 });
const seed = (s) => page.evaluate((s) => { localStorage.clear(); if (s) localStorage.setItem("champ:v1", JSON.stringify(s)); }, s);
const BASE = { onboarded: true, profile: { name: "Maya", teacher: "tesla", minutes: 15, feedback: "balanced", avatar: "🦊" }, progress: { lessonsDone: ["can-machines-think"], xp: 50 }, badges: { chimp: "2026-12-01T00:00:00.000Z" } };

// Text whose box is clipped by an overflow-hidden parent, or that runs past the screen.
async function clipped(where) {
  const bad = await page.evaluate(() => {
    const out = [];
    const dev = document.querySelector(".device").getBoundingClientRect();
    for (const el of document.querySelectorAll(".device b, .device small, .device h1, .device h2, .device h3, .device p, .device button, .device span")) {
      if (!el.offsetParent || !el.textContent.trim() || el.closest(".sugg, .cats, .chips-row, .recs, .carousel--snap, .tgrid, .chat, .info__body, .story__body, .home__scroll, .log__list")) continue;
      const cs = getComputedStyle(el);
      if (cs.overflow === "hidden" && cs.textOverflow !== "ellipsis" && el.scrollWidth > el.clientWidth + 2) out.push(`cut: ${el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 40)}"`);
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > dev.right + 1 || r.left < dev.left - 1)) out.push(`off-screen: ${el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 40)}"`);
    }
    return [...new Set(out)].slice(0, 6);
  });
  bad.forEach((b) => issue(`${where} (${innerWidthOf()}): ${b}`));
}
const innerWidthOf = () => `${W}x${H}`;
const go = async (name, fn) => { if (fn) await page.evaluate(fn); await wait(1300); await shot(name); await clipped(name); };
const tab = (n) => `[...document.querySelectorAll(".tab")].find((b) => b.textContent.includes(${JSON.stringify(n)}))?.click()`;

await page.goto(URL, { waitUntil: "networkidle2" });
await seed(null);
for (const step of ["welcome", "name", "teacher", "meet", "style"]) { await page.goto(`${URL}?step=${step}`, { waitUntil: "networkidle2" }); await go(`onb-${step}`); }
await seed(BASE);
await page.goto(URL, { waitUntil: "networkidle2" }); await wait(800);
await page.evaluate(() => document.querySelector(".modal .btn")?.click());
await go("home");
await go("home-scrolled", () => document.querySelector(".home__scroll")?.scrollTo(0, 2000));
await go("explore", tab("Explore"));
await go("explore-teachers", () => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("Teachers"))?.click());
await go("journal", tab("Journal"));
await go("rewards", tab("Rewards"));
await go("progress", () => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("My progress"))?.click());
await go("profile", () => document.querySelector('[aria-label="Your profile and settings"]')?.click());
await go("profile-scrolled", () => document.querySelector(".home__scroll")?.scrollTo(0, 3000));
await go("info-about", () => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("About, help and privacy"))?.click());
await go("info-help", () => [...document.querySelectorAll(".info__seg button")][1]?.click());
await go("info-privacy", () => [...document.querySelectorAll(".info__seg button")][2]?.click());
await page.goto(URL, { waitUntil: "networkidle2" }); await wait(800);
await go("live", () => document.querySelector(".hero-card__cam")?.click());
await page.goto(URL, { waitUntil: "networkidle2" }); await wait(800);
await go("lesson-intro", () => document.querySelector(".cta-main")?.click());
await finish();
