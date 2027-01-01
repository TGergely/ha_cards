/*
 * Small SVG charts shared by all HA Cards (no dependencies).
 *   lineChart(host, options)  lines over time, two y axes, shaded periods, legend toggles, hover tooltip
 *   barChart(host, options)   stacked bars per hour / day / month, legend toggles, hover tooltip
 * Both return { destroy() }. Styling is done by the dialog (see history-dialog.js).
 */
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const M = { l: 46, r: 12, t: 22, b: 26 };

export function niceScale(min, max, count = 4) {
  if (!isFinite(min) || !isFinite(max)) return { lo: 0, hi: 1, ticks: [0, 1] };
  if (min === max) max = min + 1;
  const raw = (max - min) / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(10));
  return { lo, hi, ticks };
}

export function fmtNum(v, lang, dec) {
  const d = dec !== undefined ? dec : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2;
  return v.toLocaleString(lang, { maximumFractionDigits: d });
}

function timeTicks(from, to) {
  const HOUR = 3600e3;
  const steps = [1 / 6, 0.5, 1, 3, 6, 12, 24, 48, 24 * 7].map((h) => h * HOUR);
  const step = steps.find((s) => (to - from) / s <= 8) || steps[steps.length - 1];
  const out = [];
  const d = new Date(from);
  d.setMinutes(0, 0, 0);
  if (step < HOUR) { // short ranges: every 10 or 30 minutes
    for (let t = d.getTime(); t <= to; t += step) if (t >= from) out.push(t);
    return { ticks: out, daily: false };
  }
  if (step >= 24 * HOUR) d.setHours(0);
  else while (d.getHours() % (step / HOUR)) d.setHours(d.getHours() + 1);
  for (let t = d.getTime(); t <= to; ) {
    if (t >= from) out.push(t);
    const n = new Date(t);
    if (step >= 24 * HOUR) n.setDate(n.getDate() + step / (24 * HOUR));
    else n.setHours(n.getHours() + step / HOUR);
    t = n.getTime();
  }
  return { ticks: out, daily: step >= 24 * HOUR };
}

const fmtTime = (t, lang) => new Date(t).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const fmtDay = (t, lang) => new Date(t).toLocaleDateString(lang, { day: "numeric", month: "numeric" });
const fmtDateTime = (t, lang) => `${fmtDay(t, lang)} ${fmtTime(t, lang)}`;
const fmtDur = (ms) => {
  const m = Math.max(1, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
};

function legend(host, items, hidden, redraw) {
  host.innerHTML = items
    .map((s) => `<button class="chip${hidden.has(s.id) ? " off" : ""}" data-id="${esc(s.id)}" type="button"><i style="background:${s.color}"></i>${esc(s.name)}</button>`)
    .join("");
  host.querySelectorAll(".chip").forEach((b) =>
    b.addEventListener("click", () => {
      const id = b.dataset.id;
      hidden.has(id) ? hidden.delete(id) : hidden.add(id);
      redraw();
    })
  );
}

function setup(host, items, hidden, draw) {
  host.innerHTML = '<div class="legend"></div><div class="plot"></div>';
  const lg = host.querySelector(".legend");
  const plot = host.querySelector(".plot");
  const redraw = () => {
    legend(lg, items, hidden, redraw);
    draw(plot, hidden);
  };
  redraw();
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => draw(plot, hidden)) : null;
  if (ro) ro.observe(plot);
  return { destroy: () => ro && ro.disconnect() };
}

/* ---------- line chart ---------- */
/*
 * o = { lang, from, to, series:[{id,name,color,axis:"left"|"right",unit,points:[[t,v],...],dec}],
 *       left:{min?,max?,unit}, right:{min?,max?,unit}, shades:[{from,to,color,label}], hidden:[ids], height }
 */
export function lineChart(host, o) {
  const items = o.series.filter((s) => s.points.length);
  const hidden = new Set(o.hidden || []);
  return setup(host, items, hidden, (plot, hid) => {
    const W = Math.max(280, plot.clientWidth || 600);
    const H = o.height || 260;
    const vis = items.filter((s) => !hid.has(s.id));
    const hasR = vis.some((s) => s.axis === "right");
    const m = { ...M, r: hasR ? 46 : M.r };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const scaleFor = (axis) => {
      const cfg = (axis === "right" ? o.right : o.left) || {};
      const vals = vis.filter((s) => (s.axis || "left") === axis).flatMap((s) => s.points.map((p) => p[1]));
      if (!vals.length) return null;
      const lo = cfg.min !== undefined ? cfg.min : Math.min(...vals);
      const hi = cfg.max !== undefined ? cfg.max : Math.max(...vals);
      return niceScale(cfg.min !== undefined ? cfg.min : lo, cfg.max !== undefined ? cfg.max : hi);
    };
    const sc = { left: scaleFor("left"), right: scaleFor("right") };
    const x = (t) => m.l + ((t - o.from) / (o.to - o.from)) * iw;
    const y = (v, a) => m.t + ih - ((v - a.lo) / (a.hi - a.lo || 1)) * ih;
    let g = "";
    const main = sc.left || sc.right;
    if (main)
      main.ticks.forEach((tv) => {
        const yy = y(tv, main);
        g += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${yy}" y2="${yy}"/>`;
      });
    if (sc.left)
      sc.left.ticks.forEach((tv) => (g += `<text class="ax" x="${m.l - 6}" y="${y(tv, sc.left) + 4}" text-anchor="end">${fmtNum(tv, o.lang)}</text>`));
    if (sc.right)
      sc.right.ticks.forEach((tv) => (g += `<text class="ax" x="${W - m.r + 6}" y="${y(tv, sc.right) + 4}">${fmtNum(tv, o.lang)}</text>`));
    const tt = timeTicks(o.from, o.to);
    tt.ticks.forEach((t) => {
      g += `<line class="grid v" x1="${x(t)}" x2="${x(t)}" y1="${m.t}" y2="${m.t + ih}"/>`;
      g += `<text class="ax" x="${x(t)}" y="${H - 8}" text-anchor="middle">${tt.daily ? fmtDay(t, o.lang) : fmtTime(t, o.lang)}</text>`;
    });
    (o.shades || []).forEach((s) => {
      const a = Math.max(o.from, s.from);
      const b = Math.min(o.to, s.to);
      if (b > a) g += `<rect x="${x(a)}" y="${m.t}" width="${Math.max(2, x(b) - x(a))}" height="${ih}" fill="${s.color}" opacity=".18"/>`;
    });
    vis.forEach((s) => {
      const a = sc[s.axis || "left"];
      const pts = s.points.filter((p) => p[0] >= o.from && p[0] <= o.to);
      if (!pts.length || !a) return;
      g += `<path d="${pts.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)} ${y(p[1], a).toFixed(1)}`).join("")}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    });
    plot.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${g}<line class="cross" y1="${m.t}" y2="${m.t + ih}" style="display:none"/><rect class="hit" x="${m.l}" y="${m.t}" width="${iw}" height="${ih}" fill="transparent"/></svg><div class="tip" style="display:none"></div>`;
    const svg = plot.querySelector("svg");
    const cross = svg.querySelector(".cross");
    const tip = plot.querySelector(".tip");
    const near = (pts, t) => {
      let lo = 0, hi = pts.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; pts[mid][0] < t ? (lo = mid + 1) : (hi = mid); }
      return lo > 0 && Math.abs(pts[lo - 1][0] - t) < Math.abs(pts[lo][0] - t) ? pts[lo - 1] : pts[lo];
    };
    const move = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = ((ev.clientX - r.left) / r.width) * W;
      const t = o.from + ((px - m.l) / iw) * (o.to - o.from);
      const rows = vis.map((s) => ({ s, p: s.points.length ? near(s.points, t) : null })).filter((q) => q.p);
      if (!rows.length) return;
      // shaded periods (outages) under the cursor, with a few pixels of tolerance for thin ones
      const tol = (4 / iw) * (o.to - o.from);
      const hits = (o.shades || []).filter((s) => t >= s.from - tol && t <= s.to + tol);
      const cx = x(rows[0].p[0]);
      cross.setAttribute("x1", cx); cross.setAttribute("x2", cx); cross.style.display = "";
      tip.style.display = "";
      tip.innerHTML = `<b>${fmtDateTime(rows[0].p[0], o.lang)}</b>` + rows.map(({ s, p }) =>
        `<div><i style="background:${s.color}"></i>${esc(s.name)} <b>${fmtNum(p[1], o.lang, s.dec)} ${esc(s.unit || "")}</b></div>`).join("") +
        hits.map((s) => `<div class="out"><i style="background:${s.color}"></i>${esc(s.label || "")} <b>${fmtDateTime(s.from, o.lang)}–${fmtTime(s.to, o.lang)} (${fmtDur(s.to - s.from)})</b></div>`).join("");
      const tw = tip.offsetWidth;
      tip.style.left = `${Math.min(Math.max(0, (cx / W) * plot.clientWidth - tw / 2), Math.max(0, plot.clientWidth - tw))}px`;
    };
    const hide = () => { cross.style.display = "none"; tip.style.display = "none"; };
    const hit = svg.querySelector(".hit");
    hit.addEventListener("pointermove", move);
    hit.addEventListener("pointerdown", move);
    hit.addEventListener("pointerleave", hide);
  });
}

/* ---------- bar chart ---------- */
/*
 * o = { lang, kind:"hour"|"day"|"month", buckets:[{start,end}], series:[{id,name,color,values:[]}],
 *       units:[{name,div,dec,upTo?}], hidden:[ids], height }   values are in the base unit
 */
export function barChart(host, o) {
  const hidden = new Set(o.hidden || []);
  return setup(host, o.series, hidden, (plot, hid) => {
    const W = Math.max(280, plot.clientWidth || 600);
    const H = o.height || 260;
    const iw = W - M.l - M.r;
    const ih = H - M.t - M.b;
    const vis = o.series.filter((s) => !hid.has(s.id));
    const n = o.buckets.length;
    const totals = o.buckets.map((_, i) => vis.reduce((a, s) => a + (s.values[i] || 0), 0));
    const maxBase = Math.max(0, ...totals);
    const unit = o.units.find((u) => u.upTo === undefined || maxBase < u.upTo) || o.units[o.units.length - 1];
    const sc = niceScale(0, maxBase / unit.div || 1);
    const bw = iw / n;
    const yy = (v) => M.t + ih - (v / (sc.hi || 1)) * ih;
    let g = "";
    sc.ticks.forEach((tv) => {
      g += `<line class="grid" x1="${M.l}" x2="${W - M.r}" y1="${yy(tv)}" y2="${yy(tv)}"/>`;
      g += `<text class="ax" x="${M.l - 6}" y="${yy(tv) + 4}" text-anchor="end">${fmtNum(tv, o.lang)}</text>`;
    });
    g += `<text class="ax" x="${M.l - 6}" y="9" text-anchor="end">${esc(unit.name)}</text>`;
    const label = (b) => {
      const d = new Date(b.start);
      if (o.kind === "hour") return String(d.getHours());
      if (o.kind === "month") return d.toLocaleDateString(o.lang, { month: "short" });
      return n <= 8 ? d.toLocaleDateString(o.lang, { weekday: "short" }) : String(d.getDate());
    };
    const every = Math.max(1, Math.ceil(n / Math.floor(iw / (o.kind === "month" ? 44 : 26))));
    o.buckets.forEach((b, i) => {
      let top = 0;
      vis.forEach((s) => {
        const v = (s.values[i] || 0) / unit.div;
        if (v <= 0) return;
        const h = (v / (sc.hi || 1)) * ih;
        g += `<rect x="${(M.l + i * bw + bw * 0.14).toFixed(1)}" y="${(M.t + ih - top - h).toFixed(1)}" width="${(bw * 0.72).toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" fill="${s.color}" rx="2"/>`;
        top += h;
      });
      if (i % every === 0) g += `<text class="ax" x="${M.l + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${label(b)}</text>`;
    });
    plot.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${g}<rect class="hit" x="${M.l}" y="${M.t}" width="${iw}" height="${ih}" fill="transparent"/></svg><div class="tip" style="display:none"></div>`;
    const svg = plot.querySelector("svg");
    const tip = plot.querySelector(".tip");
    const title = (b) => {
      const d = new Date(b.start);
      if (o.kind === "hour") return `${fmtDay(b.start, o.lang)} ${fmtTime(b.start, o.lang)}–${fmtTime(b.end, o.lang)}`;
      if (o.kind === "month") return d.toLocaleDateString(o.lang, { month: "long", year: "numeric" });
      return d.toLocaleDateString(o.lang, { weekday: "short", day: "numeric", month: "numeric" });
    };
    const move = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = ((ev.clientX - r.left) / r.width) * W;
      const i = Math.min(n - 1, Math.max(0, Math.floor((px - M.l) / bw)));
      tip.style.display = "";
      tip.innerHTML = `<b>${esc(title(o.buckets[i]))}</b>` + vis.map((s) =>
        `<div><i style="background:${s.color}"></i>${esc(s.name)} <b>${fmtNum((s.values[i] || 0) / unit.div, o.lang, unit.dec)} ${esc(unit.name)}</b></div>`).join("") +
        (vis.length > 1 ? `<div>Σ <b>${fmtNum(totals[i] / unit.div, o.lang, unit.dec)} ${esc(unit.name)}</b></div>` : "");
      const cx = ((M.l + i * bw + bw / 2) / W) * plot.clientWidth;
      const tw = tip.offsetWidth;
      tip.style.left = `${Math.min(Math.max(0, cx - tw / 2), Math.max(0, plot.clientWidth - tw))}px`;
    };
    const hit = svg.querySelector(".hit");
    hit.addEventListener("pointermove", move);
    hit.addEventListener("pointerdown", move);
    hit.addEventListener("pointerleave", () => (tip.style.display = "none"));
  });
}
