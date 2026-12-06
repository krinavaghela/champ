// Pre-recorded human voices for the lesson narration (made once with scripts/record-voices.mjs).
// When a line has a recording, the teacher plays it instead of the browser's synthetic voice.
export const lineKey = (teacher, text) => {
  let h = 0x811c9dc5;
  for (const ch of `${teacher}|${text}`) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
};

let manifest = null;
export const recordingsReady =
  typeof window === "undefined"
    ? Promise.resolve()
    : fetch(`${import.meta.env?.BASE_URL || "./"}voice/manifest.json`)
        .then((r) => (r.ok ? r.json() : {}))
        .then((m) => (manifest = m || {}))
        .catch(() => (manifest = {}));

export function recordedUrl(teacher, text) {
  const file = manifest?.[lineKey(teacher, text)];
  return file ? `${import.meta.env?.BASE_URL || "./"}voice/${file}` : null;
}
