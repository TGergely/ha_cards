/*
 * Visual editor shared by all HA Cards. Every card registers an editor element with defineEditor()
 * and returns it from its static getConfigElement(). The form is Home Assistant's own <ha-form>.
 *
 *   defineEditor("my-card-editor", "my-card", (t, lang, config) => [ ...ha-form schema... ])
 *
 * Labels come from the card's strings: "editor_<option>" (and "editor_help_<option>" for a hint).
 * The editor speaks the Home Assistant UI language, the card option "language" is a normal field.
 */
import { getStrings, availableLanguages } from "./i18n.js";

export function defineEditor(tag, card, buildSchema) {
  class Editor extends HTMLElement {
    setConfig(config) {
      this._config = config;
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      const lang = (hass.locale && hass.locale.language) || hass.language || "en";
      if (lang !== this._lang) {
        this._lang = lang;
        getStrings(card, lang).then((t) => {
          if (this._lang !== lang) return;
          this._t = t;
          this._render();
        });
      }
      this._render();
    }

    _render() {
      if (!this._config || !this._hass) return;
      const t = this._t || {};
      if (!this._form) {
        this._form = document.createElement("ha-form");
        this._form.addEventListener("value-changed", (ev) => {
          ev.stopPropagation();
          const config = {};
          for (const [k, v] of Object.entries(ev.detail.value)) if (v !== "" && v !== undefined && v !== null) config[k] = v;
          if (config.demo && Object.keys(config).some((k) => k.endsWith("_entity"))) delete config.demo;
          this._config = config;
          this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
        });
        this.appendChild(this._form);
      }
      this._form.hass = this._hass;
      this._form.data = this._config;
      this._form.schema = buildSchema(t, this._lang || "en", this._config);
      this._form.computeLabel = (s) => t["editor_" + s.name] || s.name;
      this._form.computeHelper = (s) => t["editor_help_" + s.name] || "";
    }
  }
  if (!customElements.get(tag)) customElements.define(tag, Editor);
}

/** Option list for a select field: [["value", "label"], ...] */
export function selectOptions(pairs) {
  return { select: { mode: "dropdown", options: pairs.map(([value, label]) => ({ value, label })) } };
}

/** Select with "Automatic" (empty) plus every bundled language, named in the user's language. */
export function languageSelector(t, lang) {
  let names = null;
  try { names = new Intl.DisplayNames([lang], { type: "language" }); } catch (e) { /* old browser */ }
  return selectOptions([["", t.editor_auto || "Automatic"], ...availableLanguages().map((c) => [c, (names && names.of(c)) || c])]);
}
