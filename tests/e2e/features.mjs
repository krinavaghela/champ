// Everything outside the lessons: live session, practice mode, Explore, Journal, Rewards, Profile, parents, screen time.
// usage: node tests/e2e/features.mjs <url> [outDir]
import { start, wait, say } from "./lib.mjs";
const URL = process.argv[2] || "http://localhost:4180/champ/";
const { page, issue, shot, click, state, finish } = await start(process.argv[3] || "test-results/features");
const ok = (s) => console.log("ok:", s);
const seed = (s) => page.evaluate((s) => { localStorage.clear(); localStorage.setItem("champ:v1", JSON.stringify(s)); }, s);
const tab = async (name) => { await page.evaluate((name) => [...document.querySelectorAll(".tab")].find((b) => b.textContent.includes(name))?.click(), name); await wait(900); };
const closeModals = async () => { for (let b = 0; b < 4; b++) { if (!(await page.evaluate(() => { const m = document.querySelector(".modal .btn"); m?.click(); return !!m; }))) break; await wait(600); } };
const BASE = { onboarded: true, profile: { name: "Maya", teacher: "einstein", minutes: 15, feedback: "balanced", avatar: "🦊" } };

// ---- Day one: no challenge about untaught ideas; practice mode is labelled; chips match lesson 1
await page.goto(URL, { waitUntil: "networkidle2" });
await seed({ ...BASE, progress: { lessonsDone: [] } });
await page.goto(URL, { waitUntil: "networkidle2" }); await wait(1500); await shot("day-one-home");
if (await page.$(".challenge")) issue("day one: a daily challenge is shown before any lesson"); else ok("no challenge before the first lesson");
if (!/Practice mode/.test(await page.evaluate(() => document.querySelector(".hero-card")?.innerText || ""))) issue("Home does not say practice mode"); else ok("Home says practice mode");
await click("Talk with Albert"); await wait(2500); await shot("practice-session");
const top = await page.evaluate(() => document.querySelector(".tutor")?.innerText || "");
if (/LIVE\b|Live lesson/.test(top)) issue("practice session still says LIVE"); else ok("session labelled practice mode");
if (!/practice mode/i.test(await page.evaluate(() => document.querySelector(".cmsg--t")?.textContent || ""))) issue("first message does not explain practice mode"); else ok("first message explains practice mode");
const chips = await page.evaluate(() => [...document.querySelectorAll(".sugg__b")].map((b) => b.textContent));
if (chips.some((c) => /gradient/i.test(c))) issue(`chips mention an untaught lesson: ${chips.join(" | ")}`); else ok(`chips: ${chips.join(" | ")}`);
if (!(await page.$(".askbar__form input"))) issue("no visible text box in the live session"); else ok("text box is visible next to the mic");
await say(page, "what is a transformer in simple words?");
const ans = await page.evaluate(() => [...document.querySelectorAll(".cmsg--t p")].pop()?.textContent || "");
if (!/token|embedding|attention/i.test(ans)) issue(`practice answer is not about transformers: "${ans.slice(0, 120)}"`); else ok(`answers "what is a transformer": "${ans.slice(0, 80)}…"`);
await say(page, "idk");
const idk = await page.evaluate(() => [...document.querySelectorAll(".cmsg--t p")].pop()?.textContent || "");
if (/this idea/.test(idk)) issue(`placeholder shows through: "${idk}"`); else ok("no placeholder text");
await shot("practice-answers");
await click("Close", ".tutor");

// ---- After two lessons: challenge only about learned ideas, pays once
await seed({ ...BASE, progress: { lessonsDone: ["can-machines-think", "rules-or-learning"], xp: 100 } });
await page.goto(URL, { waitUntil: "networkidle2" }); await wait(1500); await closeModals();
const chText = await page.evaluate(() => document.querySelector(".challenge")?.innerText || "");
const learned = ["Artificial intelligence", "Turing test", "Imitation game", "Symbolic AI", "Expert systems", "Machine learning"];
if (!learned.some((c) => chText.includes(c))) issue(`challenge is about something not yet learned: "${chText}"`); else ok(`challenge uses a learned idea: "${chText.split("\n").pop()}"`);
const xp0 = (await state()).progress.xp;
await click("Go", ".challenge"); await wait(1500);
await say(page, "It is when a computer pretends to be a person in a chat");
await say(page, "A judge chats with a human and a machine");
const xp1 = (await state()).progress.xp;
if (xp1 - xp0 !== 20) issue(`daily challenge XP: expected +20, got +${xp1 - xp0}`); else ok("daily challenge pays +20 once");
await click("Lesson settings"); await click("Gentle");
if ((await state()).profile.feedback !== "soft") issue("feedback style not saved"); else ok("feedback style saves");
await page.keyboard.press("Escape"); await wait(600);
await click("Close", ".tutor");

// ---- Explore
await tab("Explore"); await shot("explore");
if ((await page.$$(".node")).length < 18) issue("Explore lists fewer than 18 lessons"); else ok("Explore lists 18 lessons");
await click("Teachers"); await wait(800);
if ((await page.$$(".tgrid__card")).length !== 6) issue("teacher grid is not 6 cards"); else ok("teacher grid has 6 cards");
await page.evaluate(() => document.querySelectorAll(".tgrid__card")[1].click()); await wait(1500); await shot("teacher-sheet");
await click("Make Marie my teacher");
if ((await state()).profile.teacher !== "curie") issue("could not switch teacher"); else ok("switched to Marie");
await click("Undo");
if ((await state()).profile.teacher !== "einstein") issue("undo failed"); else ok("undo works");

// ---- Journal
await tab("Journal");
const j0 = (await state()).journal.length;
await click("Write"); await wait(700);
await page.type(".jr-input", "My note"); await page.type("textarea", "Tokens are small pieces of words.");
await click("Save"); await wait(700);
await click("Draw"); await wait(900);
const cv = await page.$("canvas.board");
if (cv) { const b = await cv.boundingBox(); await page.mouse.move(b.x + 40, b.y + 40); await page.mouse.down(); for (let k = 0; k < 15; k++) await page.mouse.move(b.x + 40 + k * 12, b.y + 50 + Math.sin(k) * 25); await page.mouse.up(); await click("Save"); await wait(900); }
if ((await state()).journal.length - j0 < 2) issue("journal did not save a note and a drawing"); else ok("journal saves notes and drawings");
await closeModals();

// ---- Rewards and Profile
await tab("Rewards"); await page.evaluate(() => document.querySelector(".badge-tile")?.click()); await wait(900);
if (!(await page.$(".modal"))) issue("badge detail did not open"); else ok("badge detail opens");
await closeModals();
await page.evaluate(() => document.querySelector('[aria-label="Your profile and settings"]')?.click()); await wait(1000);
const ages = await page.evaluate(() => document.body.innerText);
if (/6–8|18\+/.test(ages)) issue("profile still offers ages outside 10–16"); else ok("profile ages match the 10–16 audience");
await click("For parents"); await wait(900);
const q = (await page.evaluate(() => document.querySelector(".gate p")?.textContent || "")).match(/(\d+)\s*×\s*(\d+)/);
if (!q) issue("parent gate question missing");
else { await page.type(".gate input", String(q[1] * q[2])); await page.keyboard.press("Enter"); await wait(900); if (!/Screen time|Daily learning limit/i.test(await page.evaluate(() => document.body.innerText))) issue("parent dashboard did not open"); else ok("parent dashboard opens"); }

// ---- Screen-time break
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("champ:v1")); s.parent.limitMin = 5; s.progress.minutesToday = 6; localStorage.setItem("champ:v1", JSON.stringify(s)); });
await page.goto(URL, { waitUntil: "networkidle2" }); await wait(1500);
if (!(await page.$(".break"))) issue("break screen missing at the limit"); else ok("break screen appears at the limit");
await click("Grown-up: add 15 minutes");
const bq = (await page.evaluate(() => document.querySelector(".break .gate p")?.textContent || "")).match(/(\d+)\s*×\s*(\d+)/);
if (bq) { await page.type(".break .gate input", String(bq[1] * bq[2])); await page.keyboard.press("Enter"); await wait(1200); }
await page.goto(URL, { waitUntil: "networkidle2" }); await wait(1200);
if (await page.$(".break")) issue("unlocked time lost after reload"); else ok("unlocked time survives reload");

// ---- Back button, locked lessons, journal notice, About pages
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("champ:v1")); s.parent.limitMin = 0; s.progress.lessonsDone = ["can-machines-think"]; localStorage.setItem("champ:v1", JSON.stringify(s)); });
await page.goto(URL, { waitUntil: "networkidle2" }); await wait(1200); await closeModals();
await tab("Explore");
await page.goBack(); await wait(900);
if (!(await page.$(".hero-card"))) issue("Back from Explore did not return to Home"); else ok("Back from a tab returns to Home");
await page.evaluate(() => document.querySelector(".cta-main")?.click()); await wait(1500);
await page.goBack(); await wait(1200);
if (await page.$(".story")) issue("Back did not close the lesson"); else ok("Back closes a lesson");
if (!(await page.$(".hero-card"))) issue("Back from a lesson left the app"); else ok("Back from a lesson stays in Champ");
await tab("Explore");
await page.evaluate(() => document.querySelector(".node--locked")?.click()); await wait(700);
if (!/Locked for now/.test(await page.evaluate(() => document.querySelector(".toast")?.textContent || ""))) issue("tapping a locked lesson says nothing"); else ok("locked lesson explains itself");
await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("More subjects"))?.click()); await wait(600);
await page.evaluate(() => document.querySelector(".soon__item")?.click()); await wait(600);
if (!/isn't ready yet/.test(await page.evaluate(() => document.querySelector(".toast")?.textContent || ""))) issue("tapping a coming-soon card says nothing"); else ok("coming-soon card explains itself");
await tab("Home");
await click("Talk with Albert"); await wait(2500);
await say(page, "why is the sky blue?");
if (!/Saved to your Journal/.test(await page.evaluate(() => document.querySelector(".toast")?.textContent || ""))) issue("no notice when a question is saved to the Journal"); else ok("Journal save notice shows, with Undo");
await click("Close", ".tutor");
await page.evaluate(() => document.querySelector('[aria-label="Your profile and settings"]')?.click()); await wait(900);
await click("About, help and privacy"); await wait(900);
const info = await page.evaluate(() => document.querySelector(".info")?.innerText || "");
if (!/About Champ/.test(info)) issue("About page did not open"); else ok("About page opens");
await click("Privacy"); await wait(500);
if (!/no accounts, no ads/i.test(await page.evaluate(() => document.querySelector(".info")?.innerText || ""))) issue("Privacy tab missing"); else ok("Privacy page opens");
await page.goBack(); await wait(800);
if (await page.$(".info")) issue("Back did not close the About page"); else ok("Back closes the About page");

// ---- Onboarding: carousel keeps the chosen teacher centred; Back goes to the previous step
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("champ:v1")); s.onboarded = false; localStorage.setItem("champ:v1", JSON.stringify(s)); });
await page.goto(URL + "?step=teacher", { waitUntil: "networkidle2" }); await wait(1200);
for (let k = 0; k < 3; k++) { await page.evaluate(() => document.querySelector('[aria-label="Next teacher"]')?.click()); await wait(700); }
const off = await page.evaluate(() => { const c = document.querySelector(".tcard--on").getBoundingClientRect(); const d = document.querySelector(".device").getBoundingClientRect(); return Math.round(c.left + c.width / 2 - (d.left + d.width / 2)); });
if (Math.abs(off) > 8) issue(`chosen teacher card is ${off}px off centre`); else ok("chosen teacher card stays centred");
if ((await state()).profile.teacher !== "tesla") issue(`arrows chose ${(await state()).profile.teacher}, expected tesla`); else ok("arrows choose teachers");

// ---- Teacher pictures: no visible box (edges fully transparent)
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("champ:v1")); s.onboarded = false; localStorage.setItem("champ:v1", JSON.stringify(s)); });
await page.goto(URL + "?step=name", { waitUntil: "networkidle2" }); await wait(1500); await shot("name-screen");
const mask = await page.evaluate(() => { const el = document.querySelector(".r3d--full"); return el ? getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage : "none"; });
if (!/radial-gradient\(closest-side/.test(mask)) issue(`teacher picture edges not faded: ${mask}`); else ok("teacher picture edges fade into the page");
await finish();
