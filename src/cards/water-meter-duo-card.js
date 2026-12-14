/*
 * water-meter-duo-card  -  one round card with cold + hot water meter, rolling drum digits only
 *
 * Loaded by the HA Cards integration (frontend/index.js); no dashboard resource needed.
 * Usage (YAML):
 *        type: custom:water-meter-duo-card
 *        cold_entity: sensor.cold_water_total
 *        hot_entity: sensor.hot_water_total
 *        # optional:
 *        # cold_last_seen_entity: sensor.cold_water_last_seen   # timestamp sensor -> "14:32 (5 min ago)", HA language
 *        # hot_last_seen_entity: sensor.hot_water_last_seen
 *        # cold_title: Cold water         # default: translated into the card language
 *        # hot_title: Hot water
 *        # cold_unit / hot_unit: L        # only if the sensor has no unit (m3 or L)
 *        # language: sk                   # card language (en, sk, hu, ...); default = Home Assistant language, fallback English
 *        # show: both                     # both (default) | cold | hot  - which meter(s) the card shows
 *        # tap_action: history            # history (default): tap a meter to open its usage chart | none
 *        # tap_to_switch: true            # tap the card (outside the meters) to cycle both -> cold -> hot
 *        # size: 320                    # max width in px (default 320)
 *
 * Colours follow the Home Assistant theme (light / dark).
 */
import { getStrings } from "../shared/i18n.js";
import { defineEditor, selectOptions, languageSelector } from "../shared/editor.js";
import { openHistory } from "../shared/history-dialog.js";
import { barChart } from "../shared/chart.js";
import { statsMetadata, statsPeriod, history, numeric, changeFromHistory, makeBuckets, bucketIndex } from "../shared/history-data.js";

const WMD_COLD = "#38a3ff";
const WMD_HOT = "#ff6a4d";

// sample values for the card picker preview (config "demo: true") when no real water sensors exist
function demoStates() {
  const ago = (m) => ({ state: new Date(Date.now() - m * 60000).toISOString(), attributes: {} });
  return {
    demo_cold: { state: "45.123", attributes: { unit_of_measurement: "m³" } },
    demo_hot: { state: "21.870", attributes: { unit_of_measurement: "m³" } },
    demo_cold_seen: ago(5),
    demo_hot_seen: ago(12),
  };
}

class WaterMeterDuoCard extends HTMLElement {
  setConfig(config) {
    if (config && config.demo)
      config = { cold_entity: "demo_cold", hot_entity: "demo_hot", cold_last_seen_entity: "demo_cold_seen", hot_last_seen_entity: "demo_hot_seen", tap_action: "none", ...config };
    const show = config && ["both", "cold", "hot"].includes(config.show) ? config.show : "both";
    if (!config || (show !== "hot" && !config.cold_entity) || (show !== "cold" && !config.hot_entity))
      throw new Error(
        show === "cold" ? "water-meter-duo-card: 'cold_entity' is required"
        : show === "hot" ? "water-meter-duo-card: 'hot_entity' is required"
        : "water-meter-duo-card: 'cold_entity' and 'hot_entity' are required"
      );
    this._config = Object.assign(
      { size: 320 },
      config
    );
    this._t = {};
    this._langLoaded = null; // reload strings (the language option may have changed)
    this._mode = show; // both | cold | hot (tap_to_switch changes it at runtime)
    this._strips = null; // the card is drawn once the strings are loaded (see set hass)
    const historyOn = config.tap_action !== "none";
    // tap a meter -> history chart of that meter; tap elsewhere -> cycle (tap_to_switch)
    this.onclick = (ev) => {
      const sect = historyOn && ev.target.closest && ev.target.closest(".sect");
      if (sect) return this._openHistory(sect.classList.contains("cold") ? "c" : "h");
      if (config.tap_to_switch) this._cycle();
    };
    this.style.cursor = historyOn || config.tap_to_switch ? "pointer" : "";
  }

  // tap: both -> cold -> hot -> both (only the meters that have an entity)
  _cycle() {
    const c = this._config;
    const order = ["both", "cold", "hot"].filter(
      (m) => (m === "both" ? c.cold_entity && c.hot_entity : c[m + "_entity"])
    );
    this._mode = order[(order.indexOf(this._mode) + 1) % order.length];
    this._build();
    this._update();
  }

  static getConfigElement() {
    return document.createElement("water-meter-duo-card-editor");
  }

  // used by the card picker: real water sensors if there are any, otherwise sample values
  static getStubConfig(hass, entities) {
    const ids = (entities && entities.length ? entities : Object.keys((hass && hass.states) || {})).filter((id) => id.startsWith("sensor."));
    const water = ids.filter((id) => {
      const a = (hass && hass.states[id] && hass.states[id].attributes) || {};
      return a.device_class === "water" || ["m³", "l"].includes(String(a.unit_of_measurement || "").toLowerCase()) && a.state_class === "total_increasing";
    });
    const pick = (re) => water.find((id) => re.test(id));
    const cold = pick(/cold|studen|hideg|kalt/i) || water[0];
    const hot = pick(/hot|tepl|meleg|warm/i) || water.find((id) => id !== cold);
    return cold && hot ? { cold_entity: cold, hot_entity: hot } : { demo: true };
  }

  getCardSize() {
    return 5;
  }

  set hass(hass) {
    this._hass = hass;
    const lang = this._language();
    if (lang === this._langLoaded) return this._update();
    this._langLoaded = lang;
    getStrings("water-meter-duo-card", lang).then((t) => {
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
  _drums(id) {
    let html = "";
    for (let k = 7; k >= 0; k--) {
      let cells = "";
      for (let n = 0; n <= 10; n++) cells += `<div>${n % 10}</div>`;
      html += `<div class="drum ${k <= 2 ? "lit" : ""}"><div class="strip" id="${id}${k}">${cells}</div></div>`;
    }
    return html;
  }

  _build() {
    const c = this._config;
    // ring: top half cold (blue), bottom half hot (red), small gaps at the sides
    const R = 138;
    const pt = (deg) => {
      const a = ((deg - 90) * Math.PI) / 180;
      return `${(145 + R * Math.cos(a)).toFixed(2)} ${(145 + R * Math.sin(a)).toFixed(2)}`;
    };
    const arc = (a, b, col) =>
      `<path d="M ${pt(a)} A ${R} ${R} 0 0 1 ${pt(b)}" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round"/>`;
    // both: blue top half + red bottom half; only one meter: a full ring in its own colour
    const mode = this._mode;
    const showCold = mode !== "hot";
    const showHot = mode !== "cold";
    const full = (col) => `<circle cx="145" cy="145" r="${R}" fill="none" stroke="${col}" stroke-width="7"/>`;
    const ringSvg = mode === "both" ? arc(-84, 84, WMD_COLD) + arc(96, 264, WMD_HOT) : full(mode === "cold" ? WMD_COLD : WMD_HOT);

    this.innerHTML = `
      <ha-card>
        <style>
          water-meter-duo-card {
          .wmd-wrap { position:relative; width:100%; max-width:${Number(c.size) || 320}px; margin:12px auto; aspect-ratio:1/1; container-type:inline-size; }
          .wmd-wrap svg { position:absolute; inset:0; width:100%; height:100%; }
          .ring-in { fill:none; stroke:var(--divider-color, rgba(128,128,128,.35)); stroke-width:1; }
          .sect { position:absolute; left:0; right:0; text-align:center; color:var(--primary-text-color); }
          .sect .t { font:600 4.6cqw/1 var(--paper-font-body1_-_font-family, "Segoe UI", Roboto, Arial, sans-serif); }
          .sect .s { font:400 3.5cqw/1 var(--paper-font-body1_-_font-family, "Segoe UI", Roboto, Arial, sans-serif); color:var(--secondary-text-color); height:3.6cqw; }
          .cold .t { color:${WMD_COLD}; } .hot .t { color:${WMD_HOT}; }
          .dw { position:relative; margin:2.4cqw auto 2.2cqw; width:max-content; }
          .dw .u { position:absolute; left:100%; bottom:0.6cqw; margin-left:1.4cqw; font:700 5cqw/1 var(--paper-font-body1_-_font-family, "Segoe UI", Roboto, Arial, sans-serif); color:var(--primary-text-color); }
          .drums { display:flex; justify-content:center; width:max-content; border-radius:1.8cqw; overflow:hidden;
                   box-shadow:0 0 0 0.5cqw rgba(128,128,128,.35); }
          .drum { position:relative; width:7.4cqw; height:11cqw; overflow:hidden; background:#0b0d11; color:#fff; border-left:0.3cqw solid #2a2f3a; }
          .drum:first-child { border-left:none; }
          .cold .drum.lit { background:#0b5fd1; } .hot .drum.lit { background:#d12a14; }
          .drum::after { content:""; position:absolute; inset:0; pointer-events:none;
                         background:linear-gradient(180deg, rgba(0,0,0,.45), rgba(0,0,0,0) 30%, rgba(0,0,0,0) 70%, rgba(0,0,0,.45)); }
          .strip { width:100%; height:1100%; transition:transform .9s cubic-bezier(.3,.7,.2,1); will-change:transform; }
          .strip > div { height:calc(100% / 11); display:flex; align-items:center; justify-content:center;
                         font:600 6.6cqw/1 var(--paper-font-body1_-_font-family, "Segoe UI", Roboto, Arial, sans-serif); }
          .err { color:#d12a14 !important; }
        }
        </style>
        <div class="wmd-wrap">
          <svg viewBox="0 0 290 290" xmlns="http://www.w3.org/2000/svg">
            ${ringSvg}
            <circle class="ring-in" cx="145" cy="145" r="129"/>
            ${mode === "both" ? '<line x1="62" y1="145" x2="228" y2="145" stroke="var(--divider-color, rgba(128,128,128,.35))" stroke-width="1"/>' : ""}
          </svg>
          ${showCold ? `<div class="sect cold" style="top:${mode === "both" ? 19 : 38}%">
            <div class="t">${this._esc(c.cold_title || this._t.cold_title || "")}</div>
            <div class="dw"><div class="drums">${this._drums("c")}</div><span class="u">m³</span></div>
            <div class="s" id="cs"></div>
          </div>` : ""}
          ${showHot ? `<div class="sect hot" style="top:${mode === "both" ? 56 : 38}%">
            <div class="t">${this._esc(c.hot_title || this._t.hot_title || "")}</div>
            <div class="dw"><div class="drums">${this._drums("h")}</div><span class="u">m³</span></div>
            <div class="s" id="hs"></div>
          </div>` : ""}
        </div>
      </ha-card>`;

    this._strips = { c: [], h: [] };
    for (let k = 0; k < 8; k++) {
      this._strips.c[k] = this.querySelector("#c" + k);
      this._strips.h[k] = this.querySelector("#h" + k);
    }
    this._sub = { c: this.querySelector("#cs"), h: this.querySelector("#hs") };
  }

  /* ---------- history dialog: usage per hour / day / month ---------- */
  _openHistory(side) {
    const c = this._config;
    const t = this._t;
    const hass = this._hass;
    if (!hass) return;
    const defs = [["c", "cold", WMD_COLD], ["h", "hot", WMD_HOT]]
      .filter(([, n]) => c[n + "_entity"])
      .map(([id, n, color]) => ({ id, entity: c[n + "_entity"], color, name: c[n + "_title"] || t[n + "_title"] || n }));
    const spec = {
      day: { kind: "hour", count: 24, per: t.per_hour },
      week: { kind: "day", count: 7, per: t.per_day },
      month: { kind: "day", count: 30, per: t.per_day },
      year: { kind: "month", count: 12, per: t.per_month },
    };
    const lang = this._language();
    const fmtVol = (l) => (l >= 1000 ? `${(l / 1000).toLocaleString(lang, { maximumFractionDigits: 2 })} m³` : `${Math.round(l).toLocaleString(lang)} L`);
    const tapped = defs.find((d) => d.id === side) || defs[0];
    openHistory({
      hass, t, origin: this, title: t.history_title || "", moreInfo: tapped.entity, period: "week",
      periods: [["day", t.period_day], ["week", t.period_week], ["month", t.period_month], ["year", t.period_year]].map(([key, label]) => ({ key, label })),
      load: async (key) => {
        const sp = spec[key];
        const buckets = makeBuckets(sp.kind, sp.count);
        const start = buckets[0].start;
        const end = buckets[buckets.length - 1].end;
        const ids = defs.map((d) => d.entity);
        const [meta, stats] = await Promise.all([statsMetadata(hass, ids), statsPeriod(hass, ids, start, end, sp.kind, ["change"])]);
        const values = {};
        for (const d of defs) {
          const st = hass.states[d.entity];
          const unit = String((meta[d.entity] && meta[d.entity].statistics_unit_of_measurement) || (st && st.attributes.unit_of_measurement) || "m³").toLowerCase();
          const f = unit === "l" || unit === "liter" || unit === "litre" ? 1 : 1000; // -> litres
          const rows = stats[d.entity];
          if (rows && rows.length) {
            values[d.id] = new Array(buckets.length).fill(0);
            rows.forEach((r) => { const i = bucketIndex(buckets, r.start); if (i >= 0) values[d.id][i] += (r.change || 0) * f; });
          } else {
            // no long-term statistics for this sensor: derive the usage from the state history
            const h = await history(hass, [d.entity], start, end);
            values[d.id] = changeFromHistory(numeric(h[d.entity]).map(([tm, v]) => [tm, v * f]), buckets);
          }
        }
        const sum = (a) => a.reduce((x, y) => x + y, 0);
        const all = buckets.map((_, i) => defs.reduce((a, d) => a + values[d.id][i], 0));
        const summary = defs.map((d) => ({ label: `${t.total} · ${d.name}`, value: fmtVol(sum(values[d.id])), color: d.color }));
        summary.push({ label: `${t.average} (${sp.per})`, value: fmtVol(sum(all) / buckets.length) });
        summary.push({ label: `${t.highest} (${sp.per})`, value: fmtVol(Math.max(...all)) });
        return {
          summary,
          draw: (host) => (all.some((v) => v > 0)
            ? barChart(host, {
                lang, kind: sp.kind, buckets,
                series: defs.map((d) => ({ id: d.id, name: d.name, color: d.color, values: values[d.id] })),
                units: [{ name: "L", div: 1, dec: 0, upTo: 1000 }, { name: "m³", div: 1000, dec: 2 }],
                hidden: defs.length > 1 ? defs.filter((d) => d !== tapped).map((d) => d.id) : [],
              })
            : false),
        };
      },
    });
  }

  _states() {
    return this._config.demo ? demoStates() : this._hass.states;
  }

  _esc(s) {
    return String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  }

  /* ---------- update ---------- */
  _update() {
    if (!this._hass || !this._config || !this._strips) return;
    const c = this._config;
    const m = this._mode;
    if (m !== "hot") this._setSide("c", c.cold_entity, c.cold_unit, c.cold_last_seen_entity);
    if (m !== "cold") this._setSide("h", c.hot_entity, c.hot_unit, c.hot_last_seen_entity);
    clearTimeout(this._timer);
    if ((m !== "hot" && c.cold_last_seen_entity) || (m !== "cold" && c.hot_last_seen_entity))
      this._timer = setTimeout(() => this._update(), 30000);
  }

  _setSide(side, entity, unitCfg, seenEntity) {
    const st = this._states()[entity];
    const sub = this._sub[side];
    if (!st || isNaN(parseFloat(st.state))) {
      sub.classList.add("err");
      sub.textContent = st ? st.state : this._t.entity_not_found || "";
      return;
    }
    sub.classList.remove("err");
    const unit = String(unitCfg || (st.attributes && st.attributes.unit_of_measurement) || "m³").toLowerCase();
    const value = parseFloat(st.state);
    const litres = Math.round(unit === "l" || unit === "liter" || unit === "litre" ? value : value * 1000);
    const L = ((litres % 1e8) + 1e8) % 1e8;

    // odometer: drum k has weight 10^k litres; it creeps forward while the drum below passes 9
    let prev = 0;
    for (let k = 0; k < 8; k++) {
      const digit = Math.floor(L / Math.pow(10, k)) % 10;
      const carry = k === 0 ? 0 : Math.max(0, prev - 9);
      const p = digit + carry;
      this._strips[side][k].style.transform = `translateY(${(-p / 11) * 100}%)`;
      prev = p;
    }
    sub.textContent = this._lastSeenText(seenEntity);
  }

  // "14:32 (5 min ago)" in the language of the Home Assistant user
  _lastSeenText(id) {
    if (!id) return "";
    const st = this._states()[id];
    if (!st || st.state === "unavailable" || st.state === "unknown") return "";
    const d = new Date(st.state);
    if (isNaN(d.getTime())) return st.state;
    const lang = this._language();
    const mins = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
    const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto", style: "short" });
    let ago;
    if (mins < 60) ago = rtf.format(-mins, "minute");
    else if (mins < 2880) ago = rtf.format(-Math.floor(mins / 60), "hour");
    else ago = rtf.format(-Math.floor(mins / 1440), "day");
    const sameDay = d.toDateString() === new Date().toDateString();
    const when = sameDay
      ? d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      : d.toLocaleString(lang, { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    return `${when} (${ago})`;
  }
}

const entity = (name, extra = {}) => ({ name, selector: { entity: { domain: "sensor", ...extra } } });
defineEditor("water-meter-duo-card-editor", "water-meter-duo-card", (t, lang) => [
  { type: "grid", name: "", schema: [entity("cold_entity"), entity("hot_entity")] },
  { type: "grid", name: "", schema: [entity("cold_last_seen_entity", { device_class: "timestamp" }), entity("hot_last_seen_entity", { device_class: "timestamp" })] },
  { name: "show", default: "both", selector: selectOptions([["both", t.editor_show_both || "Both"], ["cold", t.editor_show_cold || "Cold"], ["hot", t.editor_show_hot || "Hot"]]) },
  { type: "grid", name: "", schema: [{ name: "cold_title", selector: { text: {} } }, { name: "hot_title", selector: { text: {} } }] },
  { type: "grid", name: "", schema: [
    { name: "cold_unit", selector: selectOptions([["", t.editor_auto || "Automatic"], ["m³", "m³"], ["L", "L"]]) },
    { name: "hot_unit", selector: selectOptions([["", t.editor_auto || "Automatic"], ["m³", "m³"], ["L", "L"]]) },
  ] },
  { name: "language", selector: languageSelector(t, lang) },
  { name: "tap_action", default: "history", selector: selectOptions([["history", t.editor_tap_history || "History chart"], ["none", t.editor_tap_none || "None"]]) },
  { name: "tap_to_switch", selector: { boolean: {} } },
  { name: "size", default: 320, selector: { number: { min: 200, max: 600, mode: "box", unit_of_measurement: "px" } } },
]);

if (!customElements.get("water-meter-duo-card")) customElements.define("water-meter-duo-card", WaterMeterDuoCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "water-meter-duo-card",
  name: "Water meter duo (cold + hot)",
  description: "Cold and hot water meter in one round card with rolling drum digits",
  preview: true,
  documentationURL: "https://github.com/TGergely/ha_cards/blob/main/docs/cards/water-meter-duo-card.md",
});
