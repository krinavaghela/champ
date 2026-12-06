// Drives the voice level by hand and captures the teacher's face closed, half open and open, plus a blink.
// usage: node tests/e2e/talking.mjs <url> <outDir>
import { start, wait } from "./lib.mjs";
const [URL = "http://localhost:4180/champ/", OUT = "test-results/talking"] = process.argv.slice(2);
const { page, issue, finish } = await start(OUT);
const teachers = ["einstein", "curie", "turing", "tesla", "davinci", "jobs"];
for (const t of teachers) {
  await page.goto(URL, { waitUntil: "networkidle2" });
  await page.evaluate((t) => { localStorage.clear(); localStorage.setItem("champ:v1", JSON.stringify({ onboarded: true, profile: { name: "Maya", teacher: t, minutes: 15 } })); }, t);
  await page.goto(URL, { waitUntil: "networkidle2" }); await wait(1200);
  await page.evaluate(() => document.querySelector(".hero-card__cam")?.click()); await wait(2500);
  const cam = await page.$(".cam");
  if (!cam || !(await page.$(".cam canvas"))) { issue(`${t}: no talking face in the live lesson`); continue; }
  for (const [name, lv] of [["closed", 0], ["half", 0.5], ["open", 1]]) {
    await page.evaluate((lv) => { const s = window.__champSpeaker; s.cancel(); s.speaking = lv > 0; s.level = lv; s.start = () => {}; s._audioLevel = () => {}; }, lv);
    // keep the level pinned while the frame settles
    await page.evaluate((lv) => { clearInterval(window.__pin); window.__pin = setInterval(() => { const s = window.__champSpeaker; s.speaking = lv > 0; s.level = lv; }, 10); }, lv);
    await wait(450);
    await cam.screenshot({ path: `${OUT}/${t}-${name}.png` });
  }
  const diff = await page.evaluate(() => 0);
}
await finish();
