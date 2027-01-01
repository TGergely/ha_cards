/*
 * Visual editor shared by all HA Cards. Every card registers an editor element with defineEditor()
 * and returns it from its static getConfigElement(). The form is Home Assistant's own <ha-form>.
 *
 *   defineEditor("my-card-editor", "my-card", (t, lang, config) => [ ...ha-form schema... ])
 *
 * Labels come from the card's strings: "editor_<option>" (and "editor_help_<option>" for a hint).
 * A field of a list item can use another hint with help: "<key>" ("editor_help_<key>").
 * The editor speaks the Home Assistant UI language, the card option "language" is a normal field.
 *
 * A card with a list of items (for example "devices") passes a fourth argument:
 *
 *   defineEditor(tag, card, buildSchema, { key: "devices", entityKey: "battery_entity", schema: (t, lang, item) => [ ...ha-form schema... ] })
 *
 * The editor then shows one collapsible form per item with move up / down / remove buttons and an add button.
 * Strings used: "editor_<key>" (heading), "editor_item" (name of an item without a title), "editor_add_item",
 * "editor_remove_item", "editor_move_up", "editor_move_down". entityKey is the option holding the main entity of an item:
 * it names the row (friendly name) and is what a plain entity id in the list is turned into.
 */
import { getStrings, availableLanguages } from "./i18n.js";

const LIST_CSS = `
  .hc-list { margin-top:16px; }
  .hc-list h3 { font-size:14px; font-weight:500; margin:0 0 8px; color:var(--primary-text-color); }
  .hc-list details { border:1px solid var(--divider-color); border-radius:8px; margin-bottom:8px; padding:0 12px; }
  .hc-list summary { display:flex; align-items:center; gap:4px; padding:10px 0; cursor:pointer; color:var(--primary-text-color); }
  .hc-list .ttl { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:500; }
  .hc-list .b { border:none; background:none; cursor:pointer; color:var(--secondary-text-color); font:inherit; font-size:13px; padding:4px 8px; border-radius:6px; }
  .hc-list .b:hover { background:var(--secondary-background-color); color:var(--primary-text-color); }
  .hc-list details > ha-form { display:block; padding-bottom:12px; }
  .hc-list .add { width:100%; padding:10px; border:1px dashed var(--divider-color); border-radius:8px; background:none; color:var(--primary-color); cursor:pointer; font:inherit; }
  .hc-list .add:hover { background:var(--secondary-background-color); }
`;

const clean = (value) => {
  const out = {};
  for (const [k, v] of Object.entries(value || {})) if (v !== "" && v !== undefined && v !== null) out[k] = v;
  return out;
};

export function defineEditor(tag, card, buildSchema, list) {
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

    _emit(config) {
      const hasEntity = Object.keys(config).some((k) => k.endsWith("_entity"));
      const hasItems = list && Array.isArray(config[list.key]) && config[list.key].length > 0;
      if (config.demo && (hasEntity || hasItems)) delete config.demo; // sample values only while nothing is chosen
      this._config = config;
      this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
    }

    _render() {
      if (!this._config || !this._hass) return;
      const t = this._t || {};
      if (!this._form) {
        this._form = document.createElement("ha-form");
        this._form.addEventListener("value-changed", (ev) => {
          ev.stopPropagation();
          this._emit(clean(ev.detail.value));
        });
        this.appendChild(this._form);
      }
      this._form.hass = this._hass;
      this._form.data = this._config;
      this._form.schema = buildSchema(t, this._lang || "en", this._config);
      this._form.computeLabel = (s) => t["editor_" + s.name] || s.name;
      this._form.computeHelper = (s) => t["editor_help_" + s.name] || "";
      if (list) this._renderList(t);
    }

    /* ---------- list of items (one form each) ---------- */
    _items() {
      const v = this._config[list.key];
      return Array.isArray(v) ? v.map((x) => (typeof x === "string" ? { [list.entityKey]: x } : x || {})) : [];
    }

    _setItems(items) {
      this._emit({ ...this._config, [list.key]: items });
      this._rows = null; // structure changed: draw the rows again
      this._render();
    }

    _itemTitle(item, i, t) {
      const st = this._hass.states && item[list.entityKey] && this._hass.states[item[list.entityKey]];
      return item.name || (st && st.attributes && st.attributes.friendly_name) || `${t.editor_item || "Item"} ${i + 1}`;
    }

    _renderList(t) {
      const items = this._items();
      if (!this._listEl) {
        const style = document.createElement("style");
        style.textContent = LIST_CSS;
        this._listEl = document.createElement("div");
        this._listEl.className = "hc-list";
        this.appendChild(style);
        this.appendChild(this._listEl);
        this._open = [];
      }
      if (!this._rows || this._rows.length !== items.length || this._rowsT !== t) this._buildRows(items, t);
      const lang = this._lang || "en";
      this._rows.forEach((row, i) => {
        row.form.hass = this._hass;
        row.form.data = items[i];
        row.form.schema = list.schema(t, lang, items[i]);
        row.form.computeLabel = (s) => t["editor_" + s.name] || s.name;
        row.form.computeHelper = (s) => t["editor_help_" + (s.help || s.name)] || "";
        row.title.textContent = this._itemTitle(items[i], i, t);
      });
    }

    _buildRows(items, t) {
      const host = this._listEl;
      host.textContent = "";
      this._rowsT = t;
      const h = document.createElement("h3");
      h.textContent = t["editor_" + list.key] || list.key;
      host.appendChild(h);
      this._rows = items.map((item, i) => {
        const details = document.createElement("details");
        details.open = !!this._open[i];
        details.addEventListener("toggle", () => { this._open[i] = details.open; });
        const summary = document.createElement("summary");
        const title = document.createElement("span");
        title.className = "ttl";
        summary.appendChild(title);
        const button = (text, label, fn) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "b";
          b.textContent = text;
          b.title = label;
          b.setAttribute("aria-label", label);
          b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); fn(); });
          summary.appendChild(b);
        };
        button("▲", t.editor_move_up || "Move up", () => this._move(i, i - 1));
        button("▼", t.editor_move_down || "Move down", () => this._move(i, i + 1));
        button("✕", t.editor_remove_item || "Remove", () => this._remove(i));
        details.appendChild(summary);
        const form = document.createElement("ha-form");
        form.addEventListener("value-changed", (ev) => {
          ev.stopPropagation();
          const next = this._items();
          next[i] = clean(ev.detail.value);
          this._emit({ ...this._config, [list.key]: next });
        });
        details.appendChild(form);
        host.appendChild(details);
        return { form, title };
      });
      const add = document.createElement("button");
      add.type = "button";
      add.className = "add";
      add.textContent = "+ " + (t.editor_add_item || "Add");
      add.addEventListener("click", () => {
        this._open[this._items().length] = true;
        this._setItems([...this._items(), {}]);
      });
      host.appendChild(add);
    }

    _move(from, to) {
      const items = this._items();
      if (to < 0 || to >= items.length) return;
      [items[from], items[to]] = [items[to], items[from]];
      [this._open[from], this._open[to]] = [!!this._open[to], !!this._open[from]];
      this._setItems(items);
    }

    _remove(i) {
      const items = this._items();
      items.splice(i, 1);
      this._open.splice(i, 1);
      this._setItems(items);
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
