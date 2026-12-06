// Shared helpers for Champ's end-to-end checks (real Chrome, phone-sized screen).
import puppeteer from "puppeteer-core";
import fs from "node:fs";

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

export async function start(outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const issues = [];
  const issue = (s) => { issues.push(s); console.log("ISSUE:", s); };
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) issue(`console.${m.type()}: ${m.text().slice(0, 200)}`); });
  page.on("pageerror", (e) => issue(`pageerror: ${e.message.slice(0, 300)}`));
  page.on("response", (r) => { if (r.status() >= 400) issue(`http ${r.status()}: ${r.url()}`); });
  await page.evaluateOnNewDocument(() => { window.speechSynthesis && (window.speechSynthesis.speak = () => {}); });
  let n = 0;
  const shot = (name) => page.screenshot({ path: `${outDir}/${String(++n).padStart(2, "0")}-${name}.png` });
  const click = async (txt, root = "") => {
    const r = await page.evaluate((txt, root) => {
      const els = [...document.querySelectorAll(`${root} button, ${root} a, ${root} [role=tab]`)].filter((x) => x.offsetParent !== null && !x.disabled);
      const b = els.find((x) => (x.getAttribute("aria-label") || "") === txt) || els.find((x) => (x.getAttribute("aria-label") || "").includes(txt)) || els.find((x) => x.textContent.trim().includes(txt));
      if (b) { b.click(); return true; } return false;
    }, txt, root);
    if (!r) issue(`could not click "${txt}"`);
    await wait(800);
    return r;
  };
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("champ:v1")));
  const finish = async () => {
    fs.writeFileSync(`${outDir}/issues.txt`, issues.join("\n"));
    console.log(`\n${issues.length} issues`);
    await browser.close();
    process.exitCode = issues.length ? 1 : 0;
  };
  return { browser, page, issue, shot, click, state, finish };
}

// Type into the always-visible box in a live session and send.
export async function say(page, text) {
  await page.click(".askbar__form input");
  await page.type(".askbar__form input", text);
  await page.keyboard.press("Enter");
  await wait(4500);
}
