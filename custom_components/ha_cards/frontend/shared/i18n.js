/*
 * Shared translation loader for all HA Cards.
 *
 * Strings live in frontend/translations/<language>.json, one file per language,
 * grouped by card name:  { "water-meter-duo-card": { "cold_title": "..." } }
 * English (en.json) is the base; a missing language or a missing key falls back to it.
 * A new language is just a new file, no code to change.
 */
const BASE = new URL("../translations/", import.meta.url);
const files = {};

function loadFile(code) {
  if (!files[code]) {
    files[code] = fetch(new URL(`${code}.json`, BASE))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return files[code];
}

/**
 * Strings of one card in the given language ("sk", "hu", "pt-BR", ...), English fills the gaps.
 * Texts used by several cards (history dialog) live under "shared" and are merged underneath.
 */
export async function getStrings(card, language) {
  const code = String(language || "en").toLowerCase();
  const wanted = [...new Set([code, code.split("-")[0]])].filter((c) => c !== "en");
  const [en, ...others] = await Promise.all([loadFile("en"), ...wanted.map(loadFile)]);
  const pick = (file) => ({ ...((file && file.shared) || {}), ...((file && file[card]) || {}) });
  let strings = pick(en);
  for (const file of others.reverse()) strings = { ...strings, ...pick(file) };
  return strings;
}
