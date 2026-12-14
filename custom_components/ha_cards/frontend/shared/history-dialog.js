/*
 * History dialog shared by all HA Cards. Opened when a value on a card is tapped.
 *
 *   openHistory({ hass, t, title, periods:[{key,label}], period, moreInfo,
 *                 load: async (periodKey) => ({ summary:[{label,value,color?}], draw(host) => {destroy}|false }) })
 *
 * t = translated strings (needs: close, loading, no_data, error_loading, open_in_ha).
 */
const CSS = `
  :host { position:fixed; inset:0; z-index:1000; font-family:var(--paper-font-body1_-_font-family,"Segoe UI",Roboto,Arial,sans-serif); }
  .back { position:absolute; inset:0; background:rgba(0,0,0,.55); display:flex; align-items:center; justify-content:center; padding:12px; box-sizing:border-box; }
  .panel { background:var(--card-background-color,#fff); color:var(--primary-text-color,#1f2328); border-radius:16px; width:100%; max-width:720px;
           max-height:100%; overflow:auto; padding:16px 18px 18px; box-sizing:border-box; box-shadow:0 12px 40px rgba(0,0,0,.4); }
  header { display:flex; align-items:center; gap:8px; }
  h2 { flex:1; margin:0; font-size:18px; font-weight:600; }
  button { font:inherit; color:inherit; cursor:pointer; }
  .x { background:none; border:none; font-size:24px; line-height:1; padding:4px 8px; border-radius:8px; }
  .x:hover, .more:hover { background:rgba(128,128,128,.18); }
  .periods { display:flex; gap:6px; margin:12px 0 8px; flex-wrap:wrap; }
  .periods button { background:none; border:1px solid var(--divider-color,rgba(128,128,128,.4)); border-radius:999px; padding:5px 14px; font-size:13px; }
  .periods button.on { background:var(--primary-color,#03a9f4); border-color:var(--primary-color,#03a9f4); color:#fff; }
  .sum { display:flex; flex-wrap:wrap; gap:8px 22px; margin:6px 0 4px; }
  .sum div { font-size:12px; color:var(--secondary-text-color,#6b7280); }
  .sum b { display:block; font-size:17px; color:var(--primary-text-color,#1f2328); font-weight:600; }
  .legend { display:flex; gap:8px; flex-wrap:wrap; margin:8px 0 2px; }
  .chip { display:inline-flex; align-items:center; gap:6px; background:none; border:1px solid var(--divider-color,rgba(128,128,128,.4)); border-radius:999px; padding:3px 11px; font-size:12px; }
  .chip i, .tip i { display:inline-block; width:9px; height:9px; border-radius:50%; }
  .chip.off { opacity:.45; text-decoration:line-through; }
  .plot { position:relative; width:100%; }
  svg { display:block; touch-action:pan-y; }
  .grid { stroke:var(--divider-color,rgba(128,128,128,.35)); stroke-width:1; } .grid.v { opacity:.4; }
  .ax { fill:var(--secondary-text-color,#6b7280); font-size:11px; }
  .cross { stroke:var(--secondary-text-color,#6b7280); stroke-width:1; stroke-dasharray:3 3; }
  .tip { position:absolute; top:6px; pointer-events:none; background:var(--card-background-color,#fff); border:1px solid var(--divider-color,rgba(128,128,128,.4));
         border-radius:8px; padding:6px 9px; font-size:12px; line-height:1.55; box-shadow:0 4px 14px rgba(0,0,0,.3); white-space:nowrap; }
  .tip div { display:flex; align-items:center; gap:6px; } .tip b { font-weight:600; }
  .tip .out { margin-top:4px; padding-top:4px; border-top:1px solid var(--divider-color,rgba(128,128,128,.4)); }
  .msg { padding:60px 0; text-align:center; color:var(--secondary-text-color,#6b7280); }
  footer { margin-top:12px; }
  .more { background:none; border:none; font-size:13px; padding:6px 8px; border-radius:8px; color:var(--primary-color,#03a9f4); }
`;

export function openHistory(o) {
  const t = o.t || {};
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  root.innerHTML = `<style>${CSS}</style>
    <div class="back"><div class="panel" role="dialog" aria-modal="true" aria-label="${esc(o.title)}">
      <header><h2>${esc(o.title)}</h2><button class="x" type="button" aria-label="${esc(t.close || "Close")}">×</button></header>
      <div class="periods"></div><div class="sum"></div><div class="chart"></div>
      <footer>${o.moreInfo ? `<button class="more" type="button">${esc(t.open_in_ha || "Open in Home Assistant")}</button>` : ""}</footer>
    </div></div>`;
  const $ = (s) => root.querySelector(s);
  let chart = null;
  let seq = 0;
  const prevFocus = document.activeElement;

  const close = () => {
    if (chart && chart.destroy) chart.destroy();
    document.removeEventListener("keydown", onKey, true);
    host.remove();
    if (prevFocus && prevFocus.focus) prevFocus.focus();
  };
  const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onKey, true);
  $(".x").addEventListener("click", close);
  $(".back").addEventListener("click", (e) => { if (e.target === $(".back")) close(); });
  const more = $(".more");
  if (more)
    more.addEventListener("click", () => {
      close();
      const ev = new Event("hass-more-info", { bubbles: true, composed: true });
      ev.detail = { entityId: o.moreInfo };
      (o.origin || document.body).dispatchEvent(ev);
    });

  const periods = $(".periods");
  periods.innerHTML = o.periods.map((p) => `<button type="button" data-k="${esc(p.key)}">${esc(p.label)}</button>`).join("");
  periods.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => show(b.dataset.k)));

  async function show(key) {
    const my = ++seq;
    periods.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.k === key));
    if (chart && chart.destroy) chart.destroy();
    chart = null;
    $(".sum").innerHTML = "";
    $(".chart").innerHTML = `<div class="msg">${esc(t.loading || "Loading…")}</div>`;
    try {
      const r = await o.load(key);
      if (my !== seq) return;
      $(".sum").innerHTML = (r.summary || []).map((s) => `<div>${esc(s.label)}<b${s.color ? ` style="color:${s.color}"` : ""}>${esc(s.value)}</b></div>`).join("");
      const box = $(".chart");
      box.innerHTML = "";
      const res = r.draw(box);
      if (res === false) box.innerHTML = `<div class="msg">${esc(t.no_data || "No data")}</div>`;
      else chart = res;
    } catch (e) {
      if (my !== seq) return;
      $(".chart").innerHTML = `<div class="msg">${esc(t.error_loading || "Could not load the history")}</div>`;
    }
  }

  document.body.appendChild(host);
  $(".x").focus();
  show(o.period || o.periods[0].key);
  return { close };
}
