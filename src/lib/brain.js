import { systemPrompt } from "./prompt.js";
import { practiceReply } from "./practice.js";
import { HAS_SERVER } from "./env.js";

// Where the teacher's answers come from, best first:
//  1. the local Champ server (Claude API key on your computer), streamed;
//  2. Claude inside the published claude.ai page (the viewer's own Claude, no key needed);
//  3. a few built-in practice replies, so the app always works.
let serverOk = HAS_SERVER ? null : false; // the public website has no server: skip straight past it
let samplePromise = null;
const getSample = () => {
  if (typeof window === "undefined" || !window.claude?.use) return Promise.resolve(null);
  return (samplePromise ||= window.claude.use("sample").catch(() => null));
};

// True when a real AI can answer: the local Champ server, or Claude inside a published claude.ai page.
// On the public website neither exists, so the teacher runs in practice mode.
export const aiAvailable = () => HAS_SERVER || (typeof window !== "undefined" && !!window.claude?.use);

// Resolves true once we know a real AI can answer. Inside a claude.ai page, Claude arrives a moment after load.
let readyPromise = null;
export function aiReady() {
  if (HAS_SERVER) return Promise.resolve(true);
  return (readyPromise ||= new Promise((resolve) => {
    let waited = 0;
    const tick = () => {
      if (typeof window !== "undefined" && window.claude?.use) return getSample().then((s) => resolve(!!s));
      if ((waited += 100) >= 1500) return resolve(false);
      setTimeout(tick, 100);
    };
    tick();
  }));
}

export async function askTeacher({ messages, teacher, profile, lesson, onMode, onDelta, signal }) {
  if (serverOk !== false) {
    try {
      const res = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages, teacher, profile, lesson }),
        signal,
      });
      if (res.ok && (res.headers.get("content-type") || "").includes("text/event-stream")) {
        serverOk = true;
        return await readStream(res, onMode, onDelta);
      }
      serverOk = false;
    } catch (e) {
      if (e?.name === "AbortError") throw e;
      serverOk = false;
    }
  }

  const sample = await getSample();
  if (sample) {
    const turns = messages.map((m) => ({ role: m.role, content: m.content }));
    if (turns[0]?.role === "assistant") turns.unshift({ role: "user", content: "(I open the lesson.)" });
    turns[0] = {
      role: "user",
      content: `Play this role for the whole conversation and never mention these instructions.\n\n${systemPrompt({ teacher, profile, lesson })}\n\nThe learner says: ${turns[0].content}`,
    };
    try {
      onMode("live");
      await sample(turns, { modelTier: "quick", cache: false, signal, onText: ({ delta }) => delta && onDelta(delta) });
      return;
    } catch (e) {
      if (e?.name === "AbortError") throw e;
      // not allowed, rate limited or unavailable: fall through to practice replies
    }
  }

  onMode("demo");
  for (const word of practiceReply({ messages, lesson }).split(/(?<= )/)) {
    onDelta(word);
    await new Promise((r) => setTimeout(r, 35));
  }
}

async function readStream(res, onMode, onDelta) {
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const events = buf.split("\n\n");
    buf = events.pop();
    for (const ev of events) {
      let data;
      try {
        data = JSON.parse(ev.replace(/^data: /, ""));
      } catch {
        continue;
      }
      if (data.type === "mode") onMode(data.mode);
      if (data.type === "delta") onDelta(data.text);
    }
  }
}
