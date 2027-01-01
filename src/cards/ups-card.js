/*
 * ups-card  -  one round card for a UPS: battery charge on a gauge ring, status, runtime and load
 *
 * Loaded by the HA Cards integration (frontend/index.js); no dashboard resource needed.
 * Works with any UPS sensors (NUT, apcupsd, ...). Usage (YAML):
 *        type: custom:ups-card
 *        battery_entity: sensor.ups_battery_charge      # percent
 *        # optional:
 *        # status_entity: sensor.ups_status             # text: OL, OB, LB, CHRG, "Online", "On Battery", ...
 *        # runtime_entity: sensor.ups_battery_runtime   # remaining runtime (s / min / h)
 *        # load_entity: sensor.ups_load                 # percent, shown as a blue inner ring
 *        # input_voltage_entity: sensor.ups_input_voltage
 *        # tap_action: history                          # history (default): tap the card to open the history chart | none
 *        # runtime_unit: s                              # s | min | h, only if the runtime sensor has no unit (default min)
 *        # show_title: true                              # false hides the label above the number
 *        # title: UPS                                   # default: translated into the card language
 *        # language: sk                                 # card language (en, sk, hu, ...); default = Home Assistant language
 *        # size: 320                                    # max width in px (default 320)
 *
 * Colours follow the Home Assistant theme (light / dark).
 */
import { getStrings } from "../shared/i18n.js";
import { defineEditor, selectOptions, languageSelector } from "../shared/editor.js";
import { openHistory } from "../shared/history-dialog.js";
import { lineChart } from "../shared/chart.js";
import { statsMetadata, statsPeriod, history, numeric, downsample } from "../shared/history-data.js";

const UPS_OK = "#34c27a";
const UPS_WARN = "#ffb020";
const UPS_BAD = "#ff5a4d";
const UPS_LOAD = "#38a3ff";
const R_OUT = 138;
const R_IN = 120;
const SECONDS = { s: 1, sec: 1, min: 60, h: 3600 };

// sample values for the card picker preview (config "demo: true") when no UPS sensors exist
const DEMO_STATES = {
  demo_batt: { state: "100", attributes: { unit_of_measurement: "%" } },
  demo_status: { state: "OL", attributes: {} },
  demo_runtime: { state: "42", attributes: { unit_of_measurement: "min" } },
  demo_load: { state: "23", attributes: { unit_of_measurement: "%" } },
  demo_vin: { state: "231", attributes: { unit_of_measurement: "V" } },
};

class UpsCard extends HTMLElement {
  setConfig(config) {
    if (config && config.demo)
      config = { battery_entity: "demo_batt", status_entity: "demo_status", runtime_entity: "demo_runtime", load_entity: "demo_load", input_voltage_entity: "demo_vin", tap_action: "none", ...config };
    if (!config || !config.battery_entity) throw new Error("ups-card: 'battery_entity' is required");
    this._config = Object.assign({ size: 320 }, config);
    const historyOn = config.tap_action !== "none";
    this.onclick = historyOn ? () => this._openHistory() : null;
    this.onkeydown = historyOn ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this._openHistory(); } } : null;
    this.style.cursor = historyOn ? "pointer" : "";
    if (historyOn) { this.tabIndex = 0; this.setAttribute("role", "button"); } else { this.removeAttribute("tabindex"); this.removeAttribute("role"); }
    this._t = {};
    this._langLoaded = null; // reload strings (the language option may have changed)
    this._built = false;
  }

  static getConfigElement() {
    return document.createElement("ups-card-editor");
  }

  // used by the card picker: real UPS sensors if there are any, otherwise sample values
  static getStubConfig(hass, entities) {
    const ids = (entities && entities.length ? entities : Object.keys((hass && hass.states) || {})).filter((id) => id.startsWith("sensor."));
    const battery = ids.find((id) => /ups/i.test(id) && /batt|charge/i.test(id));
    if (!battery) return { demo: true };
    const status = ids.find((id) => /ups/i.test(id) && /status/i.test(id));
    return status ? { battery_entity: battery, status_entity: status } : { battery_entity: battery };
  }

  getCardSize() {
    return 5;
  }

  set hass(hass) {
    this._hass = hass;
    const lang = this._language();
    if (lang === this._langLoaded) return this._update();
    this._langLoaded = lang;
    getStrings("ups-card", lang).then((t) => {
      if (this._langLoaded !== lang) return;
      this._t = t;
      this._build();
      this._update();
    });
  }

  // card option "language" wins, otherwise the Home Assistant user language, otherwise English
  _language() {
    const h = this._hass;
    return (this._config && this._config.language) || (h && ((h.locale && h.locale.language) || h.language)) || "en";
  }

  /* ---------- DOM ---------- */
  _build() {
    const c = this._config;
    const C = (r) => 2 * Math.PI * r;
    const ring = (r, id, col, w) => `
      <circle cx="145" cy="145" r="${r}" fill="none" stroke="var(--divider-color, rgba(128,128,128,.35))" stroke-width="${w}"
              stroke-linecap="round" stroke-dasharray="${0.75 * C(r)} ${C(r)}" transform="rotate(135 145 145)" opacity=".6"/>
      <circle id="${id}" cx="145" cy="145" r="${r}" fill="none" stroke="${col}" stroke-width="${w}"
              stroke-linecap="round" stroke-dasharray="0 ${C(r)}" transform="rotate(135 145 145)"
              style="transition:stroke-dasharray .9s cubic-bezier(.3,.7,.2,1), stroke .4s"/>`;
    const font = 'var(--paper-font-body1_-_font-family, "Segoe UI", Roboto, Arial, sans-serif)';
    this.innerHTML = `
      <ha-card>
        <style>
          ups-card {
          .ups-wrap { position:relative; width:100%; max-width:${Number(c.size) || 320}px; margin:12px auto; aspect-ratio:1/1; container-type:inline-size; font-family:${font}; }
          .ups-wrap svg { position:absolute; inset:0; width:100%; height:100%; }
          .mid { position:absolute; left:0; right:0; top:47%; transform:translateY(-50%); text-align:center; color:var(--primary-text-color); }
          .lbl { font-weight:600; font-size:4.6cqw; line-height:1; color:var(--secondary-text-color); }
          .val { margin-top:2.4cqw; font-weight:700; font-size:13cqw; line-height:1; }
          .val small { font-size:5.4cqw; font-weight:600; margin-left:1cqw; }
          .st { margin-top:3.2cqw; font-weight:600; font-size:4.4cqw; line-height:1; }
          .row { margin-top:2.4cqw; font-size:3.8cqw; line-height:1; color:var(--secondary-text-color); }
          .row b { color:var(--primary-text-color); font-weight:600; }
          .row.load b { color:${UPS_LOAD}; }
          .err { color:#d12a14 !important; }
        }
        </style>
        <div class="ups-wrap">
          <svg viewBox="0 0 290 290" xmlns="http://www.w3.org/2000/svg">
            ${ring(R_OUT, "g1", UPS_OK, 7)}
            ${c.load_entity ? ring(R_IN, "g2", UPS_LOAD, 5) : ""}
          </svg>
          <div class="mid">
            <div class="lbl" id="lbl"></div>
            <div class="val"><span id="v"></span><small>%</small></div>
            <div class="st" id="st"></div>
            ${c.runtime_entity ? '<div class="row" id="rt"></div>' : ""}
            ${c.load_entity || c.input_voltage_entity ? '<div class="row load" id="ld"></div>' : ""}
          </div>
        </div>
      </ha-card>`;
    this._el = {};
    for (const id of ["g1", "g2", "lbl", "v", "st", "rt", "ld"]) this._el[id] = this.querySelector("#" + id);
    this._built = true;
  }

  /* ---------- helpers ---------- */
  _num(id) {
    const st = id && this._states()[id];
    const v = st ? parseFloat(st.state) : NaN;
    return { st, v: isNaN(v) ? null : v };
  }

  _arc(id, frac, r, color) {
    const el = this._el[id];
    if (!el) return;
    const f = Math.min(1, Math.max(0, frac || 0));
    el.setAttribute("stroke-dasharray", `${f * 0.75 * 2 * Math.PI * r} ${2 * Math.PI * r}`);
    if (color) el.setAttribute("stroke", color);
  }

  // UPS status text from NUT ("OL CHRG", "OB DISCHRG"), apcupsd ("ONLINE", "ONBATT") or the HA display names
  _status(raw) {
    const s = String(raw || "").toLowerCase();
    const tok = new Set(s.split(/[^a-z]+/).filter(Boolean));
    const has = (...k) => k.some((x) => tok.has(x));
    if (has("lb", "lowbatt") || /low battery/.test(s)) return { key: "status_low_battery", color: UPS_BAD };
    if (has("ob", "onbatt", "dischrg", "discharging") || /on battery/.test(s)) return { key: "status_on_battery", color: UPS_WARN };
    if (has("rb") || /replace/.test(s)) return { key: "status_replace_battery", color: UPS_BAD };
    if (has("over", "overload", "ovl")) return { key: "status_overload", color: UPS_BAD };
    if (has("bypass", "byp")) return { key: "status_bypass", color: UPS_WARN };
    if (has("chrg", "charging")) return { key: "status_charging", color: UPS_OK };
    if (has("ol", "online")) return { key: "status_online", color: UPS_OK };
    return null;
  }

  _runtimeText(id) {
    const { st, v } = this._num(id);
    if (v === null) return "–";
    const unit = String((st.attributes && st.attributes.unit_of_measurement) || this._config.runtime_unit || "min").toLowerCase();
    const mins = Math.round((v * (SECONDS[unit] || 60)) / 60);
    return mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`;
  }

  /* ---------- update ---------- */
  _update() {
    if (!this._hass || !this._config || !this._built) return;
    const c = this._config;
    const e = this._el;
    const t = this._t;
    const states = this._states();

    const missing = [c.battery_entity, c.status_entity, c.runtime_entity, c.load_entity, c.input_voltage_entity]
      .filter((id) => id && !states[id]);

    const { v: batt } = this._num(c.battery_entity);
    const stRaw = c.status_entity && states[c.status_entity] ? states[c.status_entity].state : "";
    const status = this._status(stRaw);
    const level = batt === null ? UPS_OK : batt < 20 ? UPS_BAD : batt < 50 ? UPS_WARN : UPS_OK;
    const color = status && (status.color === UPS_BAD || status.color === UPS_WARN) ? status.color : level;

    e.lbl.textContent = c.show_title === false ? "" : c.title || t.battery || "";
    e.v.textContent = batt === null ? "–" : String(Math.round(batt));
    this._arc("g1", batt === null ? 0 : batt / 100, R_OUT, color);

    e.st.classList.toggle("err", missing.length > 0);
    if (missing.length) {
      e.st.style.color = "";
      e.st.textContent = `${t.entity_not_found || ""}: ${missing[0]}`;
    } else if (c.status_entity) {
      e.st.style.color = status ? status.color : "var(--secondary-text-color)";
      e.st.textContent = status ? t[status.key] || "" : stRaw && !["unknown", "unavailable"].includes(stRaw) ? stRaw : t.status_unknown || "";
    } else {
      e.st.textContent = "";
    }

    if (e.rt) e.rt.innerHTML = `${this._esc(t.runtime || "")} <b>${this._runtimeText(c.runtime_entity)}</b>`;

    const parts = [];
    if (c.load_entity) {
      const { v } = this._num(c.load_entity);
      parts.push(`${this._esc(t.load || "")} <b>${v === null ? "–" : Math.round(v) + " %"}</b>`);
      this._arc("g2", v === null ? 0 : v / 100, R_IN);
    }
    if (c.input_voltage_entity) {
      const { v } = this._num(c.input_voltage_entity);
      parts.push(`${this._esc(t.input || "")} <b>${v === null ? "–" : Math.round(v) + " V"}</b>`);
    }
    if (e.ld) e.ld.innerHTML = parts.join(" · ");
  }

  /* ---------- history dialog: battery, load and runtime over time ---------- */
  _openHistory() {
    const c = this._config;
    const t = this._t;
    const hass = this._hass;
    if (!hass) return;
    const lang = this._language();
    const dur = (ms) => { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
    openHistory({
      hass, t, origin: this, title: t.history_title || "", moreInfo: c.battery_entity, period: "24h",
      periods: [["24h", t.period_24h], ["7d", t.period_7d], ["30d", t.period_30d]].map(([key, label]) => ({ key, label })),
      load: async (key) => {
        const end = Date.now();
        const start = end - { "24h": 24, "7d": 168, "30d": 720 }[key] * 3600e3;
        const defs = [
          { id: "b", entity: c.battery_entity, name: t.battery, color: UPS_OK, axis: "left", unit: "%", dec: 0 },
          c.load_entity && { id: "l", entity: c.load_entity, name: t.load, color: UPS_LOAD, axis: "left", unit: "%", dec: 0 },
          c.runtime_entity && { id: "r", entity: c.runtime_entity, name: t.runtime, color: UPS_WARN, axis: "right", unit: "min", dec: 0, runtime: true },
        ].filter(Boolean);
        const ids = defs.map((d) => d.entity);
        const meta = key === "24h" ? {} : await statsMetadata(hass, ids);
        const series = [];
        for (const d of defs) {
          let pts = [];
          if (key !== "24h") {
            const rows = (await statsPeriod(hass, [d.entity], start, end, "hour", ["mean"]))[d.entity] || [];
            pts = rows.filter((r) => r.mean !== null && r.mean !== undefined).map((r) => [r.start + 1800e3, r.mean]);
          }
          if (!pts.length) pts = downsample(numeric((await history(hass, [d.entity], start, end))[d.entity]), 300);
          if (d.runtime) {
            const st = hass.states[d.entity];
            const unit = String((meta[d.entity] && meta[d.entity].statistics_unit_of_measurement) || (st && st.attributes.unit_of_measurement) || c.runtime_unit || "min").toLowerCase();
            const f = (SECONDS[unit] || 60) / 60;
            pts = pts.map(([tm, v]) => [tm, v * f]);
          }
          series.push({ ...d, points: pts });
        }
        // periods on battery (from the status sensor): shaded in the chart, counted in the summary
        const shades = [];
        if (c.status_entity) {
          const h = (await history(hass, [c.status_entity], start, end))[c.status_entity];
          h.forEach(([tm, s], i) => {
            const k = this._status(s);
            if (k && (k.key === "status_on_battery" || k.key === "status_low_battery")) {
              const to = i + 1 < h.length ? h[i + 1][0] : end;
              const last = shades[shades.length - 1];
              if (last && last.to >= tm) last.to = to; else shades.push({ from: tm, to, color: UPS_WARN, label: t.on_battery_period });
            }
          });
        }
        const vals = (id) => (series.find((s) => s.id === id) || { points: [] }).points.map((p) => p[1]);
        const summary = [];
        if (vals("b").length) summary.push({ label: t.min_battery, value: `${Math.round(Math.min(...vals("b")))} %`, color: UPS_OK });
        if (vals("l").length) summary.push({ label: t.max_load, value: `${Math.round(Math.max(...vals("l")))} %`, color: UPS_LOAD });
        if (c.status_entity) {
          summary.push({ label: t.outages, value: String(shades.length) });
          if (shades.length) summary.push({ label: t.longest, value: dur(Math.max(...shades.map((s) => s.to - s.from))) });
        }
        return {
          summary,
          draw: (host) => (series.some((s) => s.points.length)
            ? lineChart(host, { lang, from: start, to: end, series, shades, left: { min: 0, max: 100, unit: "%" }, right: { min: 0, unit: "min" } })
            : false),
        };
      },
    });
  }

  _states() {
    return this._config.demo ? DEMO_STATES : this._hass.states;
  }

  _esc(s) {
    return String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  }
}

const entity = (name, extra = {}) => ({ name, required: name === "battery_entity", selector: { entity: { domain: "sensor", ...extra } } });
defineEditor("ups-card-editor", "ups-card", (t, lang) => [
  entity("battery_entity"),
  entity("status_entity"),
  { type: "grid", name: "", schema: [entity("runtime_entity"), entity("load_entity")] },
  entity("input_voltage_entity"),
  { type: "grid", name: "", schema: [
    { name: "title", selector: { text: {} } },
    { name: "show_title", default: true, selector: { boolean: {} } },
    { name: "runtime_unit", selector: selectOptions([["", t.editor_auto || "Automatic"], ["s", "s"], ["min", "min"], ["h", "h"]]) },
  ] },
  { name: "language", selector: languageSelector(t, lang) },
  { name: "tap_action", default: "history", selector: selectOptions([["history", t.editor_tap_history || "History chart"], ["none", t.editor_tap_none || "None"]]) },
  { name: "size", default: 320, selector: { number: { min: 200, max: 600, mode: "box", unit_of_measurement: "px" } } },
]);

if (!customElements.get("ups-card")) customElements.define("ups-card", UpsCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "ups-card",
  name: "UPS",
  description: "UPS battery charge on a gauge ring with status, runtime and load",
  preview: true,
  documentationURL: "https://github.com/TGergely/ha_cards/blob/main/docs/cards/ups-card.md",
});
