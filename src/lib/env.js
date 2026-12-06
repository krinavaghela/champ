// The public website (GitHub Pages) is static: there is no Champ server behind it.
// Build it with `npm run build:pages` so the app skips server calls and uses practice replies and the browser voice.
export const HAS_SERVER = import.meta.env?.VITE_STATIC !== "1";
