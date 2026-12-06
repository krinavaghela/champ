import { PEOPLE, FEATURED, categoriesOf } from "./people.js";

// Mix a hex colour toward white (amt > 0) or black (amt < 0).
// Mix a hex colour toward another colour (t = 0..1).
function mix(hex, to, t) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const ch = [16, 8, 0].map((k) => Math.round(((a >> k) & 255) * (1 - t) + ((b >> k) & 255) * t));
  return "#" + ch.map((c) => c.toString(16).padStart(2, "0")).join("");
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const out = ch.map((c) => Math.round(amt > 0 ? c + (255 - c) * amt : c * (1 + amt)));
  return "#" + out.map((c) => c.toString(16).padStart(2, "0")).join("");
}

function build(p) {
  const cat = categoriesOf(p.id)[0];
  return {
    ...p,
    field: p.field || `${cat ? cat.name : "Science"} · ${p.award.split(" · ")[0]}`,
    tagline: p.tagline || p.known,
    hello: p.hello || `Hello, I'm ${p.short}. ${p.known} Ask me anything, and we'll work it out together.`,
    deep: shade(p.color, -0.22),
    soft: mix(p.color, "#1A1140", 0.74),
    liquid: [shade(p.color, 0.35), p.color],
    // Browser voice settings. Pitch stays close to 1: pushing it far is what makes voices sound robotic.
    voice: {
      gender: p.gender === "f" ? "f" : "m",
      lang: "en-US",
      pitch: p.gender === "f" ? 1.02 : p.look.age >= 2 ? 0.95 : 1.0,
      rate: 0.98,
      prefer: [],
    },
  };
}

export const TEACHERS = Object.fromEntries(Object.values(PEOPLE).map((p) => [p.id, build(p)]));
// Hand-tuned voices for the featured four.
// Hand-tuned for the six main teachers: every one of them gets a voice of their own gender.
TEACHERS.einstein.voice = { gender: "m", lang: "en-GB", pitch: 0.95, rate: 0.95, prefer: ["Ryan", "Thomas", "Daniel", "Google UK English Male"] };
TEACHERS.turing.voice = { gender: "m", lang: "en-GB", pitch: 1.0, rate: 1.0, prefer: ["Oliver", "Arthur", "Ryan", "Daniel", "Google UK English Male"] };
TEACHERS.tesla.voice = { gender: "m", lang: "en-US", pitch: 0.97, rate: 0.98, prefer: ["Guy", "Christopher", "Andrew", "Eric", "Aaron", "Tom", "Alex"] };
TEACHERS.davinci.voice = { gender: "m", lang: "en-GB", pitch: 0.94, rate: 0.95, prefer: ["Thomas", "Ryan", "Arthur", "Daniel", "Google UK English Male"] };
TEACHERS.jobs.voice = { gender: "m", lang: "en-US", pitch: 1.0, rate: 1.0, prefer: ["Andrew", "Brian", "Davis", "Christopher", "Evan", "Aaron", "Alex"] };
TEACHERS.curie.voice = { gender: "f", lang: "en-GB", pitch: 1.02, rate: 0.96, prefer: ["Sonia", "Libby", "Serena", "Kate", "Google UK English Female", "Moira"] };

export const TEACHER_LIST = FEATURED.map((id) => TEACHERS[id]);
export const getTeacher = (id) => TEACHERS[id] || TEACHERS.einstein;
