/* Data helpers for the history dialogs: Home Assistant websocket calls + small transforms. */
const iso = (ms) => new Date(ms).toISOString();

export async function statsMetadata(hass, ids) {
  try {
    const r = await hass.callWS({ type: "recorder/get_statistics_metadata", statistic_ids: ids });
    const out = {};
    for (const m of r || []) out[m.statistic_id] = m;
    return out;
  } catch (e) {
    return {};
  }
}

/** Long-term statistics. types: ["change"] (total counters) or ["mean"] (measurements). */
export async function statsPeriod(hass, ids, start, end, period, types) {
  try {
    return (await hass.callWS({ type: "recorder/statistics_during_period", start_time: iso(start), end_time: iso(end), statistic_ids: ids, period, types })) || {};
  } catch (e) {
    return {};
  }
}

/** State history: { id: [[timeMs, state], ...] } (state as string). */
export async function history(hass, ids, start, end) {
  const r = await hass.callWS({
    type: "history/history_during_period", start_time: iso(start), end_time: iso(end), entity_ids: ids,
    include_start_time_state: true, significant_changes_only: false, minimal_response: true, no_attributes: true,
  });
  const out = {};
  for (const id of ids) {
    out[id] = ((r && r[id]) || []).map((p) => {
      const t = p.lu !== undefined ? p.lu * 1000 : p.lc !== undefined ? p.lc * 1000 : Date.parse(p.last_updated || p.last_changed);
      return [t, p.s !== undefined ? p.s : p.state];
    });
  }
  return out;
}

export const numeric = (pts) => pts.map(([t, s]) => [t, parseFloat(s)]).filter((p) => isFinite(p[1]) && isFinite(p[0]));

/** Reduce to at most `max` points by averaging groups (keeps long ranges fast). */
export function downsample(pts, max = 300) {
  if (pts.length <= max) return pts;
  const size = pts.length / max;
  const out = [];
  for (let i = 0; i < max; i++) {
    const g = pts.slice(Math.floor(i * size), Math.floor((i + 1) * size));
    if (g.length) out.push([g.reduce((a, p) => a + p[0], 0) / g.length, g.reduce((a, p) => a + p[1], 0) / g.length]);
  }
  return out;
}

/** Change of a rising counter per bucket, taken from state history (fallback when there are no statistics). */
export function changeFromHistory(pts, buckets) {
  const at = (t) => {
    let v = pts.length ? pts[0][1] : 0;
    for (const p of pts) { if (p[0] <= t) v = p[1]; else break; }
    return v;
  };
  return buckets.map((b) => Math.max(0, at(b.end) - at(b.start)));
}

/** Local-time buckets: hour (24), day (N) or month (12), ending with the current one. */
export function makeBuckets(kind, count, now = new Date()) {
  const out = [];
  const cur = new Date(now);
  if (kind === "hour") cur.setMinutes(0, 0, 0);
  else if (kind === "day") cur.setHours(0, 0, 0, 0);
  else { cur.setDate(1); cur.setHours(0, 0, 0, 0); }
  const step = (d, k) => {
    const n = new Date(d);
    if (kind === "hour") n.setHours(n.getHours() + k);
    else if (kind === "day") n.setDate(n.getDate() + k);
    else n.setMonth(n.getMonth() + k);
    return n;
  };
  for (let i = count - 1; i >= 0; i--) {
    const s = step(cur, -i);
    out.push({ start: s.getTime(), end: step(s, 1).getTime() });
  }
  return out;
}

/** Index of the bucket that contains time t, or -1. */
export function bucketIndex(buckets, t) {
  for (let i = buckets.length - 1; i >= 0; i--) if (t >= buckets[i].start) return t < buckets[i].end ? i : -1;
  return -1;
}
