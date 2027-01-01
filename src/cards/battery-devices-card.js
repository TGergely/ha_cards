/*
 * battery-devices-card  -  list of battery powered devices: icon, battery level, link quality and last seen
 *
 * Works with any battery sensors (Zigbee2MQTT, ZHA, Z-Wave, Matter, Thread, ...). Usage (YAML):
 *        type: custom:battery-devices-card
 *        devices:
 *          - battery_entity: sensor.door_battery            # required, percent (or a binary_sensor: on = low)
 *            name: Front door                               # default: the sensor name without "battery"
 *            icon: mdi:door                                 # default: icon of the sensor, else a battery icon
 *            link_quality_entity: sensor.door_linkquality   # optional: LQI (0-255), RSSI (dBm) or percent
 *            last_seen_entity: sensor.door_last_seen        # optional: timestamp; default = last update of the battery sensor
 *          - sensor.other_battery                           # short form: only the battery sensor
 *        # optional:
 *        # show_title: true                               # false hides the title
 *        # title: Batteries                                 # default: translated into the card language
 *        # sort: config                                     # config (default) | battery (lowest first) | name | last_seen (longest unseen first)
 *        # low_threshold: 20                                # percent: red below, amber below twice this value (default 20)
 *        # stale_hours: 24                                  # last seen older than this is shown in amber, 0 = off (default 24)
 *        # show_link_quality: true
 *        # show_last_seen: true
 *        # tap_action: history                              # history (default): battery history chart | more-info | none
 *        # language: sk                                     # card language (en, sk, hu, ...); default = Home Assistant language
 *        # size: 480                                        # max width in px (default: full width)
 *
 * Colours follow the Home Assistant theme (light / dark).
 */
import { getStrings } from "../shared/i18n.js";
import { defineEditor, selectOptions, languageSelector } from "../shared/editor.js";
import { openHistory } from "../shared/history-dialog.js";
import { lineChart } from "../shared/chart.js";
import { statsPeriod, history, numeric, downsample } from "../shared/history-data.js";

const BD_OK = "#34c27a";
const BD_WARN = "#ffb020";
const BD_BAD = "#ff5a4d";
const BD_OFF = "#8a8f98";
const BD_SIGNAL = "#38a3ff";
const BD_LINES = ["#b57cff", "#ff8fb1", "#4dd0c8", "#ffd24d", "#8fd14f", "#ff9a5c"]; // other devices in the history chart

// sample devices for the card picker preview (config "demo: true") when no battery sensors exist
const BD_DEMO_DEVICES = [
  { name: "Front door", icon: "mdi:door", battery_entity: "demo_door", link_quality_entity: "demo_door_lqi" },
  { name: "Hallway motion", icon: "mdi:motion-sensor", battery_entity: "demo_motion", link_quality_entity: "demo_motion_lqi" },
  { name: "Bedroom thermostat", icon: "mdi:thermostat", battery_entity: "demo_thermo", link_quality_entity: "demo_thermo_lqi" },
  { name: "Kitchen smoke alarm", icon: "mdi:smoke-detector", battery_entity: "demo_smoke", link_quality_entity: "demo_smoke_lqi" },
  { name: "Garage window", icon: "mdi:window-open-variant", battery_entity: "demo_window", link_quality_entity: "demo_window_lqi", last_seen_entity: "demo_window_seen" },
  { name: "TV remote", icon: "mdi:remote", battery_entity: "demo_remote", link_quality_entity: "demo_remote_lqi" },
];

function bdDemoStates() {
  const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
  const pct = (v, min) => ({ state: String(v), attributes: { unit_of_measurement: "%" }, last_updated: ago(min) });
  const lqi = (v) => ({ state: String(v), attributes: { unit_of_measurement: "lqi" } });
  return {
    demo_door: pct(92, 2), demo_door_lqi: lqi(214),
    demo_motion: pct(64, 7), demo_motion_lqi: lqi(150),
    demo_thermo: pct(38, 1), demo_thermo_lqi: lqi(96),
    demo_smoke: pct(17, 12), demo_smoke_lqi: lqi(180),
    demo_window: pct(9, 60), demo_window_lqi: lqi(20), demo_window_seen: { state: ago(3 * 24 * 60), attributes: {} },
    demo_remote: pct(100, 180), demo_remote_lqi: lqi(255),
  };
}

const bdClamp = (v) => Math.min(100, Math.max(0, v));

/** Link quality as 0-100 %: LQI (0-255), RSSI in dBm (-100 .. -50) or already percent. */
function bdSignal(id, st) {
  const v = st ? parseFloat(st.state) : NaN;
  if (isNaN(v)) return null;
  const unit = String((st.attributes && st.attributes.unit_of_measurement) || "").toLowerCase();
  if (unit === "dbm" || v < 0) return bdClamp((v + 100) * 2);
  if (unit === "lqi" || /lqi|linkquality|link_quality/i.test(id) || v > 100) return bdClamp((v / 255) * 100);
  return bdClamp(v);
}

class BatteryDevicesCard extends HTMLElement {
  setConfig(config) {
    if (!config) throw new Error("battery-devices-card: invalid configuration");
    if (config.demo && !(Array.isArray(config.devices) && config.devices.length)) config = { tap_action: "none", ...config, devices: BD_DEMO_DEVICES };
    // a device may be written as a plain entity id; devices without a battery sensor (new, empty editor rows) are skipped
    const devices = (Array.isArray(config.devices) ? config.devices : [])
      .map((d) => (typeof d === "string" ? { battery_entity: d } : d))
      .filter((d) => d && d.battery_entity);
    this._config = { ...config, devices };
    this._t = {};
    this._langLoaded = null; // reload strings (the language option may have changed)
    this._built = false;
    this._html = null;
  }

  static getConfigElement() {
    return document.createElement("battery-devices-card-editor");
  }

  // used by the card picker: real battery sensors (with matching link quality sensors) or sample values
  static getStubConfig(hass, entities) {
    const states = (hass && hass.states) || {};
    const ids = entities && entities.length ? entities : Object.keys(states);
    const batteries = ids.filter((id) => {
      const st = states[id];
      return id.startsWith("sensor.") && st && st.attributes && st.attributes.device_class === "battery" && !isNaN(parseFloat(st.state));
    }).slice(0, 5);
    if (!batteries.length) return { demo: true };
    return {
      devices: batteries.map((id) => {
        const base = id.replace(/_battery(_level)?$/, "");
        const lq = ["_linkquality", "_lqi", "_link_quality", "_rssi", "_signal_strength"].map((s) => base + s).find((x) => states[x]);
        return lq ? { battery_entity: id, link_quality_entity: lq } : { battery_entity: id };
      }),
    };
  }

  getCardSize() {
    return 1 + (this._config ? this._config.devices.length : 3);
  }

  connectedCallback() {
    this._timer = setInterval(() => this._update(), 30000); // keep "5 minutes ago" fresh
  }

  disconnectedCallback() {
    clearInterval(this._timer);
  }

  set hass(hass) {
    this._hass = hass;
    const lang = this._language();
    if (lang === this._langLoaded) return this._update();
    this._langLoaded = lang;
    getStrings("battery-devices-card", lang).then((t) => {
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
    const font = 'var(--paper-font-body1_-_font-family, "Segoe UI", Roboto, Arial, sans-serif)';
    const tap = c.tap_action !== "none"; // history (default) or more-info
    this.innerHTML = `
      <ha-card>
        <style>
          battery-devices-card {
          .bd { max-width:${Number(c.size) ? Number(c.size) + "px" : "none"}; margin:0 auto; padding:6px 0 8px; font-family:${font}; color:var(--primary-text-color); }
          .hd { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:10px 16px 6px; }
          .hd .tt { font-size:16px; font-weight:600; }
          .hd .low { font-size:12px; font-weight:600; color:${BD_BAD}; background:${BD_BAD}22; border-radius:10px; padding:3px 9px; }
          .dev { display:flex; align-items:center; gap:12px; padding:8px 16px; ${tap ? "cursor:pointer;" : ""} outline:none; }
          ${tap ? ".dev:hover, .dev:focus-visible { background:var(--secondary-background-color, rgba(128,128,128,.12)); }" : ""}
          .ic { flex:none; width:40px; height:40px; border-radius:50%; display:flex; align-items:center; justify-content:center; --mdc-icon-size:22px; }
          .nm { flex:1; min-width:0; }
          .n { font-weight:600; font-size:14.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
          .s { margin-top:2px; font-size:12px; color:var(--secondary-text-color); display:flex; align-items:center; gap:4px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
          .s ha-icon { --mdc-icon-size:13px; flex:none; }
          .s.warn { color:${BD_WARN}; } .s.err { color:${BD_BAD}; }
          .sig { flex:none; display:flex; align-items:flex-end; gap:2px; height:16px; }
          .sig i { display:block; width:4px; border-radius:1px; background:var(--divider-color, rgba(128,128,128,.4)); }
          .bat { flex:none; width:58px; text-align:right; }
          .pct { font-weight:700; font-size:15px; line-height:1; }
          .trk { margin-top:5px; height:4px; border-radius:2px; background:var(--divider-color, rgba(128,128,128,.35)); overflow:hidden; }
          .fil { height:100%; border-radius:2px; transition:width .6s cubic-bezier(.3,.7,.2,1); }
          .msg { padding:12px 16px; color:var(--secondary-text-color); font-size:14px; }
        }
        </style>
        <div class="bd" id="bd"></div>
      </ha-card>`;
    this._el = this.querySelector("#bd");
    this.onclick = tap ? (ev) => this._tap(ev) : null;
    this.onkeydown = tap ? (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); this._tap(ev); } } : null;
    this._built = true;
  }

  _tap(ev) {
    const row = ev.target && ev.target.closest && ev.target.closest(".dev");
    const id = row && this._ids && this._ids[Number(row.dataset.k)];
    if (!id) return;
    if (this._config.tap_action !== "more-info") return this._openHistory(id);
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: id }, bubbles: true, composed: true }));
  }

  /* ---------- history dialog: battery and link quality over time ---------- */
  _openHistory(entityId) {
    const c = this._config;
    const t = this._t;
    const hass = this._hass;
    const lang = this._language();
    const dev = c.devices.find((d) => d.battery_entity === entityId);
    if (!hass || !dev) return;
    const name = this._model(dev, this._states(), 20).name;
    openHistory({
      hass, t, origin: this, title: `${name} · ${t.history_title || ""}`, moreInfo: entityId, period: "7d",
      periods: [["7d", t.period_7d], ["30d", t.period_30d], ["90d", t.period_90d]].map(([key, label]) => ({ key, label })),
      load: async (key) => {
        const end = Date.now();
        const hours = { "7d": 168, "30d": 720, "90d": 2160 }[key];
        const start = end - hours * 3600e3;
        const period = key === "90d" ? "day" : "hour";
        const half = key === "90d" ? 12 * 3600e3 : 1800e3;
        const fetchPts = async (id) => {
          const rows = (await statsPeriod(hass, [id], start, end, period, ["mean"]))[id] || [];
          const pts = rows.filter((r) => r.mean !== null && r.mean !== undefined).map((r) => [r.start + half, r.mean]);
          return pts.length ? pts : downsample(numeric((await history(hass, [id], start, end))[id]), 300);
        };
        const defs = [{ id: "b", entity: entityId, name: t.battery, color: BD_OK, unit: "%", dec: 0 }];
        if (dev.link_quality_entity) defs.push({ id: "q", entity: dev.link_quality_entity, name: t.link_quality, color: BD_SIGNAL, unit: "%", dec: 0, signal: true });
        // the other devices: available through the legend chips, hidden at first
        const others = c.devices.filter((d) => d.battery_entity !== entityId);
        others.forEach((d, i) => defs.push({ id: "o" + i, entity: d.battery_entity, name: this._model(d, this._states(), 20).name, color: BD_LINES[i % BD_LINES.length], unit: "%", dec: 0 }));
        const series = [];
        for (const d of defs) {
          let pts = await fetchPts(d.entity);
          if (d.signal) pts = pts.map(([tm, v]) => [tm, bdSignal(d.entity, { state: String(v), attributes: hass.states[d.entity] ? hass.states[d.entity].attributes : {} })]).filter((p) => p[1] !== null);
          series.push({ ...d, axis: "left", points: pts });
        }
        const bat = series[0].points.map((p) => p[1]);
        const summary = [];
        if (bat.length) {
          summary.push({ label: t.now, value: `${Math.round(bat[bat.length - 1])} %`, color: BD_OK });
          summary.push({ label: t.min_battery, value: `${Math.round(Math.min(...bat))} %`, color: BD_OK });
        }
        const q = (series.find((s) => s.id === "q") || { points: [] }).points.map((p) => p[1]);
        if (q.length) summary.push({ label: t.avg_signal, value: `${Math.round(q.reduce((a, b) => a + b, 0) / q.length)} %`, color: BD_SIGNAL });
        return {
          summary,
          draw: (host) => (series.some((s) => s.points.length)
            ? lineChart(host, { lang, from: start, to: end, series, hidden: others.map((d, i) => "o" + i), left: { min: 0, max: 100, unit: "%" } })
            : false),
        };
      },
    });
  }

  /* ---------- helpers ---------- */
  _states() {
    if (!this._config.demo) return this._hass.states;
    if (!this._demo || Date.now() - this._demo.at > 20000) this._demo = { at: Date.now(), s: bdDemoStates() }; // "minutes ago" stay realistic
    return this._demo.s;
  }

  _esc(s) {
    return String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  }

  _ago(ms, lang) {
    const diff = (ms - Date.now()) / 1000;
    const a = Math.abs(diff);
    let rtf;
    try { rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" }); } catch (e) { rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" }); }
    if (a < 45) return rtf.format(0, "second");
    if (a < 3600) return rtf.format(Math.round(diff / 60), "minute");
    if (a < 86400) return rtf.format(Math.round(diff / 3600), "hour");
    if (a < 86400 * 60) return rtf.format(Math.round(diff / 86400), "day");
    return rtf.format(Math.round(diff / (86400 * 30)), "month");
  }

  _time(raw) {
    raw = String(raw || "");
    const ms = /^\d{10,13}$/.test(raw) ? (raw.length <= 10 ? Number(raw) * 1000 : Number(raw)) : Date.parse(raw);
    return isNaN(ms) ? null : ms;
  }

  _batteryIcon(pct) {
    if (pct === null) return "mdi:battery-unknown";
    if (pct < 10) return "mdi:battery-alert";
    return pct >= 95 ? "mdi:battery" : `mdi:battery-${Math.round(pct / 10) * 10}`;
  }

  // everything one row needs, from the sensor states
  _model(d, states, low) {
    const t = this._t;
    const st = states[d.battery_entity];
    const m = { d, missing: !st, pct: null, kind: "off", label: "–", sig: null, sigText: "", seen: null };
    const fname = (st && st.attributes && st.attributes.friendly_name) || d.battery_entity;
    m.name = d.name || String(fname).replace(/\s*(battery( level)?|batéria|akkumulátor)\s*$/i, "") || fname;
    if (st && !["unavailable", "unknown", ""].includes(st.state)) {
      if (d.battery_entity.startsWith("binary_sensor.")) {
        const isLow = st.state === "on"; // binary battery sensors: on = low
        m.pct = isLow ? 10 : 100;
        m.kind = isLow ? "low" : "ok";
        m.label = isLow ? t.battery_low || "Low" : t.battery_ok || "OK";
      } else {
        const v = parseFloat(st.state);
        if (!isNaN(v)) {
          m.pct = bdClamp(v);
          m.kind = m.pct < low ? "low" : m.pct < low * 2 ? "warn" : "ok";
          m.label = Math.round(m.pct) + " %";
        }
      }
    }
    m.color = { low: BD_BAD, warn: BD_WARN, ok: BD_OK, off: BD_OFF }[m.kind];
    m.icon = d.icon || (st && st.attributes && st.attributes.icon) || this._batteryIcon(m.pct);
    if (d.link_quality_entity) {
      const ls = states[d.link_quality_entity];
      m.sig = bdSignal(d.link_quality_entity, ls);
      if (ls && m.sig !== null) m.sigText = `${t.signal || "Signal"}: ${ls.state}${ls.attributes && ls.attributes.unit_of_measurement ? " " + ls.attributes.unit_of_measurement : ""}`;
    }
    m.seen = d.last_seen_entity
      ? this._time(states[d.last_seen_entity] && states[d.last_seen_entity].state)
      : this._time(st && (st.last_reported || st.last_updated));
    return m;
  }

  /* ---------- update ---------- */
  _update() {
    if (!this._hass || !this._config || !this._built) return;
    const c = this._config;
    const t = this._t;
    const states = this._states();
    const lang = this._language();
    const low = Number(c.low_threshold) || 20;
    const staleMs = (c.stale_hours === undefined || c.stale_hours === null ? 24 : Number(c.stale_hours)) * 3600e3;
    const showSig = c.show_link_quality !== false;
    const showSeen = c.show_last_seen !== false;

    const rows = c.devices.map((d) => this._model(d, states, low));
    const by = {
      battery: (a, b) => (a.pct === null) - (b.pct === null) || a.pct - b.pct,
      name: (a, b) => a.name.localeCompare(b.name, lang),
      last_seen: (a, b) => (a.seen === null) - (b.seen === null) || a.seen - b.seen,
    }[c.sort];
    if (by) rows.sort(by);
    this._ids = rows.map((r) => r.d.battery_entity);

    const lowCount = rows.filter((r) => r.kind === "low").length;
    const title = c.show_title === false ? "" : c.title === undefined ? t.title || "" : c.title;
    const head = title || lowCount
      ? `<div class="hd"><span class="tt">${this._esc(title)}</span>${lowCount ? `<span class="low">${this._esc((t.low_count || "{n} low").replace("{n}", lowCount))}</span>` : ""}</div>`
      : "";

    const body = rows.map((r, k) => {
      const stale = showSeen && r.seen !== null && staleMs > 0 && Date.now() - r.seen > staleMs;
      let sub = "";
      if (r.missing) sub = `<div class="s err">${this._esc(t.entity_not_found || "")}: ${this._esc(r.d.battery_entity)}</div>`;
      else if (r.kind === "off") sub = `<div class="s">${this._esc(t.unavailable || "")}</div>`;
      else if (showSeen) {
        const text = r.seen === null ? "–" : this._ago(r.seen, lang);
        const full = r.seen === null ? "" : new Date(r.seen).toLocaleString(lang);
        sub = `<div class="s${stale ? " warn" : ""}" title="${this._esc((t.last_seen || "") + (full ? ": " + full : ""))}"><ha-icon icon="mdi:clock-outline"></ha-icon>${this._esc(text)}</div>`;
      }
      let sig = "";
      if (showSig && r.d.link_quality_entity) {
        const bars = r.sig === null ? 0 : r.sig >= 75 ? 4 : r.sig >= 50 ? 3 : r.sig >= 25 ? 2 : r.sig > 0 ? 1 : 0;
        const col = bars <= 1 ? BD_BAD : bars === 2 ? BD_WARN : BD_OK;
        sig = `<div class="sig" title="${this._esc(r.sigText || t.signal || "")}">${[5, 8, 11, 14].map((h, n) => `<i style="height:${h}px${n < bars ? `;background:${col}` : ""}"></i>`).join("")}</div>`;
      }
      return `
        <div class="dev" data-k="${k}"${c.tap_action !== "none" ? ' tabindex="0" role="button"' : ""}>
          <div class="ic" style="color:${r.color};background:${r.color}26"><ha-icon icon="${this._esc(r.icon)}"></ha-icon></div>
          <div class="nm"><div class="n">${this._esc(r.name)}</div>${sub}</div>
          ${sig}
          <div class="bat"><div class="pct" style="color:${r.color}">${this._esc(r.label)}</div>
            <div class="trk"><div class="fil" style="width:${r.pct === null ? 0 : r.pct}%;background:${r.color}"></div></div></div>
        </div>`;
    }).join("");

    const html = head + (rows.length ? body : `<div class="msg">${this._esc(t.no_devices || "")}</div>`);
    if (html !== this._html) { // only touch the DOM when something changed (keeps hover and focus)
      this._html = html;
      this._el.innerHTML = html;
    }
  }
}

const entity = (name, extra = {}) => ({ name, required: name === "battery_entity", selector: { entity: { domain: ["sensor", "binary_sensor"], ...extra } } });
defineEditor(
  "battery-devices-card-editor",
  "battery-devices-card",
  (t, lang) => [
    { type: "grid", name: "", schema: [
      { name: "title", selector: { text: {} } },
      { name: "show_title", default: true, selector: { boolean: {} } },
      { name: "sort", default: "config", selector: selectOptions([
        ["config", t.editor_sort_config || "As configured"], ["battery", t.editor_sort_battery || "Lowest battery first"],
        ["name", t.editor_sort_name || "Name"], ["last_seen", t.editor_sort_last_seen || "Longest unseen first"]]) },
    ] },
    { type: "grid", name: "", schema: [
      { name: "low_threshold", default: 20, selector: { number: { min: 1, max: 99, mode: "box", unit_of_measurement: "%" } } },
      { name: "stale_hours", default: 24, selector: { number: { min: 0, max: 720, mode: "box", unit_of_measurement: "h" } } },
    ] },
    { type: "grid", name: "", schema: [
      { name: "show_link_quality", default: true, selector: { boolean: {} } },
      { name: "show_last_seen", default: true, selector: { boolean: {} } },
    ] },
    { name: "language", selector: languageSelector(t, lang) },
    { type: "grid", name: "", schema: [
      { name: "tap_action", default: "history", selector: selectOptions([["history", t.editor_tap_history || "History chart"], ["more-info", t.editor_tap_more_info || "More info"], ["none", t.editor_tap_none || "None"]]) },
      { name: "size", selector: { number: { min: 240, max: 900, mode: "box", unit_of_measurement: "px" } } },
    ] },
  ],
  {
    key: "devices",
    entityKey: "battery_entity",
    schema: () => [
      entity("battery_entity"),
      { type: "grid", name: "", schema: [{ name: "name", selector: { text: {} } }, { name: "icon", selector: { icon: {} } }] },
      entity("link_quality_entity", { domain: "sensor" }),
      entity("last_seen_entity", { domain: "sensor" }),
    ],
  },
);

if (!customElements.get("battery-devices-card")) customElements.define("battery-devices-card", BatteryDevicesCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "battery-devices-card",
  name: "Battery devices",
  description: "Battery powered devices in one list: custom icon, battery level, link quality and last seen",
  preview: true,
  documentationURL: "https://github.com/TGergely/ha_cards/blob/main/docs/cards/battery-devices-card.md",
});
