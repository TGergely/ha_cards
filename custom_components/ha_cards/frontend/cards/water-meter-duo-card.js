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
 *        # tap_to_switch: true            # tap the card to cycle both -> cold -> hot
 *        # size: 320                    # max width in px (default 320)
 *
 * Colours follow the Home Assistant theme (light / dark).
 */
import { getStrings } from "../shared/i18n.js";

const WMD_COLD = "#38a3ff";
const WMD_HOT = "#ff6a4d";

class WaterMeterDuoCard extends HTMLElement {
  setConfig(config) {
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
    this.onclick = config.tap_to_switch ? () => this._cycle() : null;
    this.style.cursor = config.tap_to_switch ? "pointer" : "";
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

  static getStubConfig() {
    return { cold_entity: "sensor.cold_water_total", hot_entity: "sensor.hot_water_total" };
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
    const st = this._hass.states[entity];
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
    const st = this._hass.states[id];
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

customElements.define("water-meter-duo-card", WaterMeterDuoCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "water-meter-duo-card",
  name: "Water meter duo (cold + hot)",
  description: "Cold and hot water meter in one round card with rolling drum digits",
});
