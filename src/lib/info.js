// Open the About / Help / Privacy page from anywhere.
export const openInfo = (section = "about") => window.dispatchEvent(new CustomEvent("champ:info", { detail: section }));
