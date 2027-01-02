/*
 * appliance-cycles-card  -  when an appliance ran: a run starts when the power rises above a threshold and ends
 * when it has stayed below it for a while (the program finished, the power is back at 0 W).
 * Works with any power sensor in watts, typically a smart plug. Usage (YAML):
 *        type: custom:appliance-cycles-card
 *        devices:
 *          - power_entity: sensor.dishwasher_power        # required, power in W
 *            name: Dishwasher                             # default: the sensor name without "power"
 *            icon: mdi:dishwasher                         # default: icon of the sensor, else a plug icon
 *            threshold_w: 8                               # default: threshold_w of the card
 *            idle_minutes: 20                             # default: idle_minutes of the card
 *          - sensor.washer_power                          # short form: only the power sensor
 *        # optional:
 *        # show_title: true
 *        # title: Appliances                               # default: translated into the card language
 *        # threshold_w: 5                                  # running above this power (default 5 W)
 *        # idle_minutes: 10                                # finished after this long below the threshold (default 10)
 *        # history_hours: 72                               # how far back the last runs are looked up (default 72)
 *        # tap_action: history                             # history (default): tap a device to see its runs | more-info | none
 *        # language: sk                                    # card language (en, sk, hu, ...); default = Home Assistant language
 *        # size: 480                                       # max width in px (default: full width)
 *
 * Colours follow the Home Assistant theme (light / dark).
 */
import { getStrings } from "../shared/i18n.js";
import { defineEditor, selectOptions, languageSelector } from "../shared/editor.js";
import { openHistory } from "../shared/history-dialog.js";
import { lineChart } from "../shared/chart.js";
import { history, downsample } from "../shared/history-data.js";

const AC_ON = "#34c27a";
const AC_WARN = "#ffb020";
const AC_BAD = "#ff5a4d";
const AC_IDLE = "#8a8f98";
const AC_MIN_RUN_MS = 60e3; // shorter blips above the threshold are not a run
const AC_MIN_RUN_WH = 1; // nor are those that use almost nothing, like a drain pump long after the program
const AC_OVERLAP_MS = 120e3; // read again on every update: the recorder writes new states with a delay

const acNum = (v, dflt) => (v === undefined || v === null || v === "" || !isFinite(Number(v)) ? dflt : Number(v));

// list of runs in the history dialog
const AC_RUNS_CSS = `
  .rc .legend { display:none; }
  .rl { margin-top:10px; max-height:236px; overflow:auto; }
  .rl button { display:grid; grid-template-columns:1.1fr 1.5fr 1fr .9fr; gap:8px; width:100%; text-align:left; background:none; border:none;
               border-top:1px solid var(--divider-color,rgba(128,128,128,.35)); padding:9px 8px; font-size:13px; font-variant-numeric:tabular-nums; }
  .rl button:hover { background:rgba(128,128,128,.12); }
  .rl button.on { background:${AC_ON}22; }
  .rl span { white-space:nowrap; }
  .rl span:nth-child(n+3) { text-align:right; } .rl span:last-child { font-weight:600; }
  .rn { margin-top:10px; font-size:12px; color:var(--secondary-text-color,#6b7280); }
  @media (max-width:480px) { .rl button { grid-template-columns:auto 1fr auto auto; font-size:12px; padding:9px 4px; } }
`;

/** Power readings from the state history. While a plug is unavailable it counts as 0 W, not as its last reading. */
const acPoints = (rows) => rows.map(([t, s]) => [t, parseFloat(s)]).filter((p) => isFinite(p[0])).map(([t, v]) => [t, isFinite(v) ? v : 0]);

/** Stored readings + the readings loaded again since `since`; keeps nothing older than `from` except the value at `from`. */
function acMerge(stored, fresh, since, from) {
  let all = stored;
  if (fresh.length) {
    const old = stored.filter((p) => p[0] < since);
    const same = old.length && old[old.length - 1][1] === fresh[0][1]; // the value at `since` is already known
    all = old.concat(same ? fresh.slice(1) : fresh);
  }
  let i = 0;
  while (i + 1 < all.length && all[i + 1][0] <= from) i++;
  return all.length && all[i][0] < from ? [[from, all[i][1]], ...all.slice(i + 1)] : all.slice(i);
}

/** Power curve between from and to, drawn as steps: a reading stays valid until the next one. */
function acCurve(pts, from, to) {
  const before = pts.filter((p) => p[0] <= from).pop();
  const inside = downsample(pts.filter((p) => p[0] > from && p[0] < to), 3000);
  const out = before ? [[from, before[1]]] : [];
  for (const p of inside) {
    if (out.length) out.push([p[0], out[out.length - 1][1]]);
    out.push(p);
  }
  if (out.length) out.push([to, out[out.length - 1][1]]);
  return out;
}

/** Energy in watt-hours used between from and to: every reading counts until the next one. */
function acEnergy(pts, from, to) {
  let wh = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = Math.max(pts[i][0], from);
    const b = Math.min(i + 1 < pts.length ? pts[i + 1][0] : to, to);
    if (b > a) wh += (pts[i][1] * (b - a)) / 3600e3;
  }
  return wh;
}

/**
 * Runs from the power history [[timeMs, watts], ...]. A run starts when the power rises above thr and ends when
 * it has stayed below thr for idleMs; shorter pauses stay in the same run. Returns [{ start, end, ongoing, wh }],
 * end is null while the power is still above thr. A run is ongoing until idleMs after its end; wh is its energy.
 */
function acRuns(pts, thr, idleMs, now) {
  const segs = [];
  for (const [t, v] of pts) {
    const open = segs.length && segs[segs.length - 1].end === null;
    if (v > thr && !open) segs.push({ start: t, end: null });
    else if (v <= thr && open) segs[segs.length - 1].end = t;
  }
  const runs = [];
  for (const s of segs) {
    const prev = runs[runs.length - 1];
    if (prev && prev.end !== null && s.start - prev.end < idleMs) prev.end = s.end; // short pause: same run
    else runs.push({ ...s });
  }
  return runs
    .map((r) => ({ ...r, ongoing: r.end === null || now - r.end < idleMs, wh: acEnergy(pts, r.start, r.end === null ? now : r.end) }))
    .filter((r) => r.end === null || (r.end - r.start >= AC_MIN_RUN_MS && r.wh >= AC_MIN_RUN_WH));
}

// "850 Wh" below 1 kWh, otherwise "1.25 kWh"
function acWh(wh, lang) {
  return wh < 1000
    ? `${Math.round(wh).toLocaleString(lang)} Wh`
    : `${(wh / 1000).toLocaleString(lang, { maximumFractionDigits: 2 })} kWh`;
}

function acDur(ms, t) {
  const m = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(m / 60);
  const text = h
    ? (t.dur_hm || "{h} h {m} min").replace("{h}", h).replace("{m}", String(m % 60).padStart(2, "0"))
    : (t.dur_m || "{m} min").replace("{m}", m);
  return text.replace(/ /g, "\u00a0"); // keep "1 h 52 min" together when the line wraps
}

function acTime(ms, lang) {
  return new Date(ms).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });
}

// "Today", "Yesterday" or "12/31"
function acDay(ms, lang, t) {
  const d = new Date(ms);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === new Date().toDateString()) return t.today || "Today";
  if (d.toDateString() === yesterday.toDateString()) return t.yesterday || "Yesterday";
  return d.toLocaleDateString(lang, { day: "numeric", month: "numeric" });
}

// "14:20" today, "Yesterday 21:05" or "12/31 21:05" for older times
function acWhen(ms, lang, t) {
  const today = new Date(ms).toDateString() === new Date().toDateString();
  return today ? acTime(ms, lang) : `${acDay(ms, lang, t)} ${acTime(ms, lang)}`;
}

class ApplianceCyclesCard extends HTMLElement {
  setConfig(config) {
    if (!config) throw new Error("appliance-cycles-card: invalid configuration");
    const hours = this._config && this._hours();
    // a device may be written as a plain entity id; devices without a power sensor (new, empty editor rows) are skipped
    const devices = (Array.isArray(config.devices) ? config.devices : [])
      .map((d) => (typeof d === "string" ? { power_entity: d } : d))
      .filter((d) => d && d.power_entity);
    this._config = { ...config, devices };
    this._t = {};
    this._langLoaded = null; // reload strings (the language option may have changed)
    this._built = false;
    this._html = null;
    this._error = false;
    // power entity -> { pts: readings, to: loaded until }; kept when only other options change (visual editor)
    if (!this._loaded || hours !== this._hours()) this._loaded = {};
    this._findRuns();
  }

  static getConfigElement() {
    return document.createElement("appliance-cycles-card-editor");
  }

  // used by the card picker: the first power sensors of the Home Assistant instance
  static getStubConfig(hass, entities) {
    const states = (hass && hass.states) || {};
    const ids = entities && entities.length ? entities : Object.keys(states);
    const powers = ids.filter((id) => {
      const st = states[id];
      return id.startsWith("sensor.") && st && st.attributes && st.attributes.device_class === "power";
    }).slice(0, 3);
    return { devices: powers.map((id) => ({ power_entity: id })) };
  }

  getCardSize() {
    return 1 + (this._config ? this._config.devices.length * 2 : 2);
  }

  connectedCallback() {
    this._timer = setInterval(() => this._update(), 30000); // keep "running for 1 h 05 min" fresh
    this._historyTimer = setInterval(() => this._refresh(), 60000); // load the new power readings
    this._refresh(); // back on the screen: catch up now
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    clearInterval(this._historyTimer);
  }

  set hass(hass) {
    const prev = this._hass;
    this._hass = hass;
    const lang = this._language();
    if (lang !== this._langLoaded) {
      this._langLoaded = lang;
      getStrings("appliance-cycles-card", lang).then((t) => {
        if (this._langLoaded !== lang) return;
        this._t = t;
        this._build();
        this._update();
        this._refresh();
      });
      return;
    }
    // a device crossed the threshold (started or finished): read the history again now, not after the next minute
    if (prev && this._config && this._config.devices.some((d) => this._running(prev.states, d) !== this._running(hass.states, d))) this._refresh();
    this._update();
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
          appliance-cycles-card {
          .ac { max-width:${Number(c.size) ? Number(c.size) + "px" : "none"}; margin:0 auto; padding:6px 0 8px; font-family:${font}; color:var(--primary-text-color); }
          .hd { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:10px 16px 6px; }
          .hd .tt { font-size:16px; font-weight:600; }
          .hd .run { font-size:12px; font-weight:600; color:${AC_ON}; background:${AC_ON}22; border-radius:10px; padding:3px 9px; }
          .dev { display:flex; align-items:center; gap:12px; padding:8px 16px; ${tap ? "cursor:pointer;" : ""} outline:none; }
          ${tap ? ".dev:hover, .dev:focus-visible { background:var(--secondary-background-color, rgba(128,128,128,.12)); }" : ""}
          .ic { flex:none; width:40px; height:40px; border-radius:50%; display:flex; align-items:center; justify-content:center; --mdc-icon-size:22px; }
          .nm { flex:1; min-width:0; }
          .n { font-weight:600; font-size:14.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
          .s { margin-top:2px; font-size:12px; color:var(--secondary-text-color); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
          .s.on { color:${AC_ON}; } .s.warn { color:${AC_WARN}; } .s.err { color:${AC_BAD}; }
          .p { margin-top:2px; font-size:11.5px; color:var(--secondary-text-color); }
          .pw { flex:none; text-align:right; }
          .v { font-weight:700; font-size:15px; line-height:1; white-space:nowrap; }
          .msg { padding:12px 16px; color:var(--secondary-text-color); font-size:14px; }
        }
        </style>
        <div class="ac" id="ac"></div>
      </ha-card>`;
    this._el = this.querySelector("#ac");
    this._html = null;
    this.onclick = tap ? (ev) => this._tap(ev) : null;
    this.onkeydown = tap ? (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); this._tap(ev); } } : null;
    this._built = true;
  }

  _tap(ev) {
    const row = ev.target && ev.target.closest && ev.target.closest(".dev");
    const d = row && this._config.devices[Number(row.dataset.k)];
    if (!d || !this._hass.states[d.power_entity]) return;
    if (this._config.tap_action !== "more-info") return this._openHistory(d);
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: d.power_entity }, bubbles: true, composed: true }));
  }

  /* ---------- history dialog: list of runs, power curve of the selected one ---------- */
  _openHistory(d) {
    const t = this._t;
    const hass = this._hass;
    const lang = this._language();
    const id = d.power_entity;
    openHistory({
      hass, t, origin: this, title: `${this._row(d, hass.states, Date.now()).name} · ${t.history_title || ""}`, moreInfo: id, period: "7d",
      periods: [["24h", t.period_24h], ["7d", t.period_7d], ["30d", t.period_30d]].map(([key, label]) => ({ key, label })),
      load: async (key) => {
        const now = Date.now();
        const from = now - { "24h": 24, "7d": 168, "30d": 720 }[key] * 3600e3;
        const pts = acPoints((await history(hass, [id], from, now))[id]);
        // a finished run that was already on at the first reading is cut off: its length and energy are unknown
        const runs = acRuns(pts, this._threshold(d), this._idleMs(d), now).filter((r) => r.ongoing || r.start > pts[0][0]).reverse();
        const done = runs.filter((r) => !r.ongoing);
        const sum = (list, f) => list.reduce((a, r) => a + f(r), 0);
        const summary = runs.length ? [
          { label: t.runs, value: String(runs.length) },
          { label: t.total_energy, value: acWh(sum(runs, (r) => r.wh), lang) },
        ] : [];
        if (done.length) {
          summary.push({ label: t.avg_energy, value: acWh(sum(done, (r) => r.wh) / done.length, lang) });
          summary.push({ label: t.avg_length, value: acDur(sum(done, (r) => r.end - r.start) / done.length, t) });
        }
        // the recorder keeps less than the chosen period (10 days by default)
        const note = pts.length && pts[0][0] > from + 3600e3
          ? `<div class="rn">${this._esc((t.history_from || "").replace("{date}", acWhen(pts[0][0], lang, t)))}</div>` : "";
        return {
          summary,
          draw: (host) => {
            if (!pts.length) return false;
            return this._drawRuns(host, runs, pts, note, now);
          },
        };
      },
    });
  }

  _drawRuns(host, runs, pts, note, now) {
    const t = this._t;
    const lang = this._language();
    if (!runs.length) {
      host.innerHTML = `<style>${AC_RUNS_CSS}</style><div class="msg">${this._esc(t.no_runs || "")}</div>${note}`;
      return { destroy() {} };
    }
    host.innerHTML = `<style>${AC_RUNS_CSS}</style><div class="rc"></div><div class="rl">${runs.map((r, i) => `
      <button type="button" data-i="${i}"><span>${this._esc(acDay(r.start, lang, t))}</span>
        <span>${this._esc(`${acTime(r.start, lang)} – ${r.end === null ? t.now || "now" : acTime(r.end, lang)}`)}</span>
        <span>${this._esc(acDur((r.end === null ? now : r.end) - r.start, t))}</span><span>${this._esc(acWh(r.wh, lang))}</span></button>`).join("")}</div>${note}`;
    const buttons = [...host.querySelectorAll(".rl button")];
    let chart = null;
    const select = (i) => {
      const r = runs[i];
      const end = r.end === null ? now : r.end;
      const pad = Math.max(60e3, (end - r.start) * 0.04); // a little room before and after the run
      const from = r.start - pad;
      const to = Math.min(now, end + pad);
      buttons.forEach((b, k) => { b.classList.toggle("on", k === i); b.setAttribute("aria-pressed", String(k === i)); });
      if (chart) chart.destroy();
      chart = lineChart(host.querySelector(".rc"), {
        lang, from, to, height: 220, left: { min: 0, unit: "W" },
        series: [{ id: "p", name: t.power || "", color: AC_ON, unit: "W", dec: 0, axis: "left", points: acCurve(pts, from, to) }],
      });
    };
    buttons.forEach((b, i) => b.addEventListener("click", () => select(i)));
    select(0);
    return { destroy: () => chart && chart.destroy() };
  }

  /* ---------- helpers ---------- */
  _esc(s) {
    return String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  }

  // limits of a device: its own, otherwise those of the card
  _threshold(d) {
    return Math.max(0, acNum(d.threshold_w, acNum(this._config.threshold_w, 5)));
  }

  _idleMs(d) {
    return Math.max(1, acNum(d.idle_minutes, acNum(this._config.idle_minutes, 10))) * 60e3;
  }

  _hours() {
    return Math.min(720, Math.max(1, acNum(this._config.history_hours, 72)));
  }

  _powerValue(states, id) {
    const st = states[id];
    if (!st || ["unavailable", "unknown", ""].includes(st.state)) return NaN;
    return parseFloat(st.state);
  }

  _running(states, d) {
    const v = this._powerValue(states, d.power_entity);
    return isFinite(v) && v > this._threshold(d);
  }

  // loads the power history: everything once per device, after that only the new readings
  async _refresh() {
    if (!this._hass || !this._config || !this._built) return;
    if (this._busy) { this._again = true; return; }
    this._busy = true;
    this._again = false;
    const loaded = this._loaded;
    const ids = [...new Set(this._config.devices.map((d) => d.power_entity))];
    const known = ids.filter((id) => loaded[id]);
    const added = ids.filter((id) => !loaded[id]);
    const end = Date.now();
    const start = end - this._hours() * 3600e3;
    const since = Math.max(start, Math.min(...known.map((id) => loaded[id].to)) - AC_OVERLAP_MS);
    try {
      const [all, fresh] = await Promise.all([
        added.length ? history(this._hass, added, start, end) : {},
        known.length ? history(this._hass, known, since, end) : {},
      ]);
      for (const id of added) loaded[id] = { pts: acPoints(all[id]), to: end };
      for (const id of known) loaded[id] = { pts: acMerge(loaded[id].pts, acPoints(fresh[id]), since, start), to: end };
      this._error = false;
    } catch (e) {
      this._error = added.length > 0; // with readings on the screen, just try again with the next update
      this._again = false;
    }
    this._busy = false;
    this._findRuns();
    this._update();
    if (this._again) this._refresh(); // the devices or their state changed while loading
  }

  _findRuns() {
    this._cycles = new Map(); // device -> runs
    const now = Date.now();
    for (const d of this._config.devices) {
      const l = this._loaded[d.power_entity];
      if (l) this._cycles.set(d, acRuns(l.pts, this._threshold(d), this._idleMs(d), now));
    }
  }

  // everything one row needs, from the sensor state and the runs
  _row(d, states, now) {
    const st = states[d.power_entity];
    const fname = (st && st.attributes && st.attributes.friendly_name) || d.power_entity;
    const name = d.name || String(fname).replace(/\s*(power|výkon|vykon|teljesítmény)\s*$/i, "") || fname;
    const v = this._powerValue(states, d.power_entity);
    const running = this._running(states, d);
    const runs = this._cycles.get(d) || [];
    const last = runs.length ? runs[runs.length - 1] : null;
    const done = runs.filter((r) => !r.ongoing);
    const kind = !st ? "missing" : running ? "run" : last && last.ongoing ? "pause" : "off";
    return {
      d, name, kind, last, running,
      lastDone: done.length ? done[done.length - 1] : null,
      since: running ? (last && last.ongoing ? last.start : now) : null,
      value: isFinite(v) ? v : null,
      icon: d.icon || (st && st.attributes && st.attributes.icon) || "mdi:power-plug",
      color: { missing: AC_BAD, run: AC_ON, pause: AC_WARN, off: AC_IDLE }[kind],
    };
  }

  _rowHtml(r, k, t, lang, now) {
    let main;
    let cls = "";
    // energy of the current run (the last run while it is still ongoing in the history)
    const cur = r.last && r.last.ongoing ? r.last : null;
    const energy = (run) => (run && run.wh ? ` · ${acWh(run.wh, lang)}` : "");
    if (r.kind === "missing") { main = `${t.entity_not_found || ""}: ${r.d.power_entity}`; cls = " err"; }
    else if (r.kind === "run") { main = `${t.running_since || ""} ${acWhen(r.since, lang, t)} · ${acDur(now - r.since, t)}${energy(cur)}`; cls = " on"; }
    else if (r.kind === "pause") { main = `${t.paused_since || ""} ${acTime(r.last.end === null ? now : r.last.end, lang)}${energy(cur)}`; cls = " warn"; }
    else if (r.lastDone) { main = `${t.finished_at || ""} ${acWhen(r.lastDone.end, lang, t)} · ${acDur(r.lastDone.end - r.lastDone.start, t)}${energy(r.lastDone)}`; }
    else main = (t.no_run || "").replace("{h}", this._hours());
    // while a device runs or pauses, also show the run before
    const prev = (r.kind === "run" || r.kind === "pause") && r.lastDone
      ? `<div class="p">${this._esc(`${t.last_run || ""}: ${acWhen(r.lastDone.start, lang, t)} – ${acTime(r.lastDone.end, lang)} · ${acDur(r.lastDone.end - r.lastDone.start, t)}${energy(r.lastDone)}`)}</div>`
      : "";
    const val = r.value === null ? "–" : `${Math.round(r.value).toLocaleString(lang)} W`;
    return `
      <div class="dev" data-k="${k}"${this._config.tap_action !== "none" ? ' tabindex="0" role="button"' : ""}>
        <div class="ic" style="color:${r.color};background:${r.color}26"><ha-icon icon="${this._esc(r.icon)}"></ha-icon></div>
        <div class="nm"><div class="n">${this._esc(r.name)}</div><div class="s${cls}">${this._esc(main)}</div>${prev}</div>
        <div class="pw"><div class="v" style="color:${r.running ? AC_ON : "var(--primary-text-color)"}">${this._esc(val)}</div></div>
      </div>`;
  }

  /* ---------- update ---------- */
  _update() {
    if (!this._hass || !this._config || !this._built) return;
    const c = this._config;
    const t = this._t;
    const lang = this._language();
    const now = Date.now();
    const rows = c.devices.map((d) => this._row(d, this._hass.states, now));
    const running = rows.filter((r) => r.running).length;
    const title = c.show_title === false ? "" : c.title === undefined ? t.title || "" : c.title;
    const head = title || running
      ? `<div class="hd"><span class="tt">${this._esc(title)}</span>${running ? `<span class="run">${this._esc((t.running_count || "{n} running").replace("{n}", running))}</span>` : ""}</div>`
      : "";
    let content;
    if (this._error) content = `<div class="msg">${this._esc(t.error_loading || "")}</div>`;
    else if (!rows.length) content = `<div class="msg">${this._esc(t.no_devices || "")}</div>`;
    else content = rows.map((r, k) => this._rowHtml(r, k, t, lang, now)).join("");
    const html = head + content;
    if (html !== this._html) { // only touch the DOM when something changed (keeps hover and focus)
      this._html = html;
      this._el.innerHTML = html;
    }
  }
}

defineEditor(
  "appliance-cycles-card-editor",
  "appliance-cycles-card",
  (t, lang) => [
    { type: "grid", name: "", schema: [
      { name: "title", selector: { text: {} } },
      { name: "show_title", default: true, selector: { boolean: {} } },
    ] },
    { type: "grid", name: "", schema: [
      { name: "threshold_w", default: 5, selector: { number: { min: 0, max: 5000, mode: "box", unit_of_measurement: "W" } } },
      { name: "idle_minutes", default: 10, selector: { number: { min: 1, max: 240, mode: "box", unit_of_measurement: "min" } } },
    ] },
    { type: "grid", name: "", schema: [
      { name: "history_hours", default: 72, selector: { number: { min: 1, max: 720, mode: "box", unit_of_measurement: "h" } } },
      { name: "size", selector: { number: { min: 240, max: 900, mode: "box", unit_of_measurement: "px" } } },
    ] },
    { type: "grid", name: "", schema: [
      { name: "tap_action", default: "history", selector: selectOptions([["history", t.editor_tap_runs || "Run history"], ["more-info", t.editor_tap_more_info || "More info"], ["none", t.editor_tap_none || "None"]]) },
      { name: "language", selector: languageSelector(t, lang) },
    ] },
  ],
  {
    key: "devices",
    entityKey: "power_entity",
    schema: () => [
      { name: "power_entity", required: true, selector: { entity: { domain: "sensor" } } },
      { type: "grid", name: "", schema: [{ name: "name", selector: { text: {} } }, { name: "icon", selector: { icon: {} } }] },
      { type: "grid", name: "", schema: [
        { name: "threshold_w", help: "device_limit", selector: { number: { min: 0, max: 5000, mode: "box", unit_of_measurement: "W" } } },
        { name: "idle_minutes", help: "device_limit", selector: { number: { min: 1, max: 240, mode: "box", unit_of_measurement: "min" } } },
      ] },
    ],
  },
);

if (!customElements.get("appliance-cycles-card")) customElements.define("appliance-cycles-card", ApplianceCyclesCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "appliance-cycles-card",
  name: "Appliance cycles",
  description: "When each appliance ran: start, finish and length of the last run, from the power of a smart plug",
  preview: true,
  documentationURL: "https://github.com/TGergely/ha_cards/blob/main/docs/cards/appliance-cycles-card.md",
});
