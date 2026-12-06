// Records every scripted lesson line in each teacher's ElevenLabs voice, once, as small MP3 files
// in public/voice/. The website then plays real human-sounding voices with no server and no key.
//
//   ELEVENLABS_API_KEY=... node scripts/record-voices.mjs          (shows the plan and cost, records nothing)
//   ELEVENLABS_API_KEY=... node scripts/record-voices.mjs --yes    (records; already-recorded lines are skipped)
//
// Uses about one ElevenLabs credit per character. Re-run after editing lesson text.
import fs from "node:fs";
import path from "node:path";
import { LESSONS } from "../src/lib/course.js";
import { VOICES } from "../src/lib/voices.js";
import { lineKey } from "../src/lib/recorded.js";

const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "public", "voice");
const KEY = process.env.ELEVENLABS_API_KEY;
const GO = process.argv.includes("--yes");
const MODEL = process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2";
const stripTags = (t) => t.replace(/\[[a-z][a-z ,'-]{1,30}\]\s*/gi, "").trim();

// Exactly the lines the app speaks in story lessons (src/screens/StoryLesson.jsx), by the lesson's teacher.
const lines = [];
for (const l of LESSONS) {
  if (l.special) continue;
  const say = (text) => lines.push({ teacher: l.teacher, text: stripTags(text) });
  say(`${l.title}. ${l.sub}.`);
  for (const b of l.beats || []) say(b.say);
  if (l.predict) say(`Before I tell you more, what do you think? ${l.predict.q}`);
  if (l.explain) say(l.explain.prompt);
  say(`Wonderful! Tale just got ${l.taleGets}!`);
}

fs.mkdirSync(OUT, { recursive: true });
const manifestPath = path.join(OUT, "manifest.json");
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf8")) : {};
const todo = lines.filter((x) => !manifest[lineKey(x.teacher, x.text)] && VOICES[x.teacher]);
const chars = todo.reduce((n, x) => n + x.text.length, 0);
const missing = [...new Set(lines.filter((x) => !VOICES[x.teacher]).map((x) => x.teacher))];
console.log(`${lines.length} lesson lines, ${lines.length - todo.length} already recorded, ${todo.length} to record (${chars} characters, about ${chars} ElevenLabs credits).`);
if (missing.length) console.log("No voice chosen for:", missing.join(", "), "(add them to src/lib/voices.js)");
if (!GO) { console.log("Nothing recorded. Add --yes to record."); process.exit(0); }
if (!KEY) { console.error("Set ELEVENLABS_API_KEY first."); process.exit(1); }

let done = 0;
for (const x of todo) {
  const v = VOICES[x.teacher];
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${v.id}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": KEY, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text: x.text, model_id: MODEL, voice_settings: { stability: v.s ?? 0.5, similarity_boost: 0.8, style: v.st ?? 0.2, speed: v.sp ?? 1 } }),
  });
  if (!res.ok) {
    console.error(`Failed (${res.status}) for ${x.teacher}: "${x.text.slice(0, 50)}…" ${await res.text().catch(() => "")}`);
    if (res.status === 401 || res.status === 402 || res.status === 429) break;
    continue;
  }
  const key = lineKey(x.teacher, x.text);
  const file = `${x.teacher}-${key}.mp3`;
  fs.writeFileSync(path.join(OUT, file), Buffer.from(await res.arrayBuffer()));
  manifest[key] = file;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
  console.log(`${++done}/${todo.length} ${file}`);
}
console.log(`Recorded ${done} lines into public/voice/. Build and publish to hear them on the website.`);
