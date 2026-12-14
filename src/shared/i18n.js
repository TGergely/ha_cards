/*
 * Shared translation loader for all HA Cards.
 *
 * Strings live in src/translations/<language>.json, one file per language, grouped by card name
 * (texts shared by all cards are under "shared"):  { "water-meter-duo-card": { "cold_title": "..." } }
 * The build (scripts/build.py) embeds all language files into dist/ha_cards.js, so the card needs
 * no extra requests. English is the base; a missing language or a missing key falls back to it.
 * A new language is just a new file, no code to change.
 */
const TRANSLATIONS = /*__TRANSLATIONS__*/ {};

/**
 * Strings of one card in the given language ("sk", "hu", "pt-BR", ...), English fills the gaps.
 */
export async function getStrings(card, language) {
  const code = String(language || "en").toLowerCase();
  const wanted = [...new Set([code, code.split("-")[0]])].filter((c) => c !== "en");
  const pick = (file) => ({ ...((file && file.shared) || {}), ...((file && file[card]) || {}) });
  let strings = pick(TRANSLATIONS.en);
  for (const c of wanted.reverse()) strings = { ...strings, ...pick(TRANSLATIONS[c]) };
  return strings;
}

/** Codes of all bundled languages ("en", "sk", "hu", ...), for the language picker of the card editors. */
export function availableLanguages() {
  return Object.keys(TRANSLATIONS);
}
