// A brand-new visitor: onboarding, then every lesson in order, opened from Home.
// usage: node tests/e2e/lessons.mjs <url> [outDir]
import { LESSONS } from "../../src/lib/course.js";
import { start, wait } from "./lib.mjs";
const URL = process.argv[2] || "http://localhost:4180/champ/";
const { page, issue, shot, click, state, finish } = await start(process.argv[3] || "test-results/lessons");

async function runLesson(label) {
  let last = -1, same = 0;
  for (let k = 0; k < 60; k++) {
    await wait(650);
    const st = await page.evaluate(() => {
      const story = document.querySelector(".story");
      if (!story) return { gone: true };
      const prog = story.querySelector(".story__progress");
      const ta = story.querySelector("textarea");
      return {
        i: Number(prog?.getAttribute("aria-valuenow") || -1), max: Number(prog?.getAttribute("aria-valuemax") || -1),
        done: !!story.querySelector(".sd"), taEmpty: !!ta && !ta.value,
        opts: story.querySelectorAll(".sc__opt").length, right: !!story.querySelector(".sc__opt--right"),
        btns: [...story.querySelectorAll(".story__foot button")].map((b) => ({ t: b.textContent.trim(), d: b.disabled })),
      };
    });
    if (st.gone) return { ok: false, why: "lesson closed unexpectedly" };
    if (st.i === last) { if (++same > 4) { await shot(`${label}-stuck`); return { ok: false, why: `stuck at step ${st.i}/${st.max}` }; } } else { same = 0; last = st.i; }
    if (st.taEmpty) await page.type(".story textarea", "Common pieces stay whole, and the model learns from its mistakes step by step.");
    if (st.opts && !st.right) {
      for (let o = 0; o < st.opts; o++) {
        await page.evaluate((o) => { const b = document.querySelectorAll(".sc__opt")[o]; if (!b.classList.contains("sc__opt--wrong")) b.click(); }, o);
        await wait(450);
        if (await page.$(".sc__opt--right")) break;
      }
    }
    if (st.done) { await shot(`${label}-done`); return { ok: true, steps: st.max }; }
    await page.evaluate(() => {
      const bs = [...document.querySelectorAll(".story__foot button")].filter((b) => !b.disabled && b.offsetParent !== null);
      (bs.find((b) => b.classList.contains("btn--primary")) || bs[bs.length - 1])?.click();
    });
  }
  return { ok: false, why: "too many steps" };
}

async function runFog() {
  for (let k = 0; k < 60; k++) {
    await wait(600);
    if (await page.evaluate(() => [...document.querySelectorAll(".lesson button")].some((b) => /Lift the fog/.test(b.textContent)))) break;
    await page.evaluate(() => [...document.querySelectorAll(".lesson button")].find((b) => /Feel/.test(b.textContent))?.click());
    let dir = null;
    for (let t = 0; t < 15 && !dir; t++) { await wait(250); dir = await page.evaluate(() => (document.querySelector(".coach__bubble")?.textContent.match(/rises to the (right|left)/) || [])[1] || null); }
    await page.evaluate((right) => [...document.querySelectorAll(".lesson button")].find((b) => (right ? /◀ Step/ : /Step ▶/).test(b.textContent))?.click(), dir === "right");
    if (k === 59) issue("fog: never reached the lake");
  }
  await shot("fog-lake");
  await page.evaluate(() => [...document.querySelectorAll(".lesson button")].find((b) => /Lift the fog/.test(b.textContent))?.click());
  await wait(2600); await shot("fog-lifted");
  if (!(await page.evaluate(() => { const b = [...document.querySelectorAll(".lesson button")].find((b) => /Finish lesson/.test(b.textContent)); b?.click(); return !!b; }))) issue("fog: no Finish button");
  await wait(1200);
}

await page.goto(URL, { waitUntil: "networkidle2" });
await page.evaluate(() => localStorage.clear());
await page.goto(URL, { waitUntil: "networkidle2" });
await wait(1500); await shot("welcome");
if (!/aged 10 to 16/.test(await page.evaluate(() => document.body.innerText))) issue("welcome does not name the audience");
await click("Get started");
await page.type(".field input", "Maya"); await wait(300); await shot("name");
await click("Continue"); await wait(800); await shot("teacher");
await click("Learn with"); await wait(1500); await shot("meet");
await click("Nice to meet you too"); await wait(900);
await click("Challenge me"); await shot("style");
await click("Start my first lesson"); await wait(1500);
if (!(await page.$(".story"))) issue("onboarding did not open lesson 1");

for (let n = 0; n < LESSONS.length; n++) {
  const L = LESSONS[n];
  if (n > 0) {
    const label = await page.evaluate(() => document.querySelector(".cta-main")?.textContent.trim());
    if (!label?.includes(L.title)) issue(`Home shows "${label}" but the next lesson is "${L.title}"`);
    await page.evaluate(() => document.querySelector(".cta-main")?.click());
    await wait(1500);
  }
  if (L.special === "fog") { await runFog(); console.log(`lesson ${n + 1} ok (fog)`); continue; }
  const r = await runLesson(`L${n + 1}`);
  if (!r.ok) { issue(`lesson ${n + 1} "${L.title}": ${r.why}`); break; }
  await page.evaluate(() => { const bs = [...document.querySelectorAll(".story__foot button")].filter((b) => !b.disabled); (bs.find((b) => /home|done|finish|back/i.test(b.textContent)) || bs[bs.length - 1])?.click(); });
  await wait(1400);
  if (await page.$(".story")) { await page.evaluate(() => document.querySelector(".story .iconbtn")?.click()); await wait(800); }
  for (let b = 0; b < 5; b++) { if (!(await page.evaluate(() => { const m = document.querySelector(".modal .btn"); m?.click(); return !!m; }))) break; await wait(700); }
  console.log(`lesson ${n + 1} ok (${r.steps + 1} steps)`);
}
const st = await state();
console.log("after all lessons:", { done: st.progress.lessonsDone.length, xp: st.progress.xp, badges: Object.keys(st.badges || {}).length });
if (st.progress.lessonsDone.length !== LESSONS.length) issue(`only ${st.progress.lessonsDone.length}/${LESSONS.length} lessons finished`);
if (!/Course complete/.test(await page.evaluate(() => document.querySelector(".cta-main")?.textContent || ""))) issue("Home does not say the course is complete");
await shot("home-after-all");
await finish();
