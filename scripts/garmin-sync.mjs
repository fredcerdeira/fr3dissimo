#!/usr/bin/env node
// Garmin Connect Personal API → data/stats.json
//
// Pulls your own activities with the Garmin Personal API and writes a small,
// public-safe summary for the portfolio site. Only aggregated numbers and
// basic info about recent sessions are written: no GPS, no coordinates,
// no start times, no heart-rate data.
//
// Usage:
//   GARMIN_API_KEY=... node scripts/garmin-sync.mjs
//   node scripts/garmin-sync.mjs --from-file sample/activities.json   (offline test)
//
// Requires Node 18+ (built-in fetch). No dependencies.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

const BASE = process.env.GARMIN_BASE_URL || "https://personal.connectapi.garmin.com";
const TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";
const SEARCH_PATH = "/activitylist-service/activities/search/activities";
const OUT = process.env.STATS_OUT || "data/stats.json";
const PAGE = 99;           // the Personal API returns at most 99 per page
const WEEKS = 12;          // weekly chart window
const TYPICAL_WEEKS = 8;   // "typical week" = average of the last N full weeks
const RECENT = 7;          // recent sessions shown on the site
const TZ = process.env.STATS_TZ || "Europe/Lisbon";

// ---------- sport mapping ----------
// Garmin typeKeys, e.g. lap_swimming, open_water_swimming, road_biking,
// indoor_cycling, virtual_ride, running, treadmill_running, trail_running.
export function sportOf(typeKey = "") {
  const k = typeKey.toLowerCase();
  if (k.includes("swim")) return "swim";
  if (k.includes("cycl") || k.includes("bik") || k.includes("ride")) return "bike";
  if (k.includes("run")) return "run";
  if (k.includes("multi_sport") || k.includes("triathlon") || k.includes("duathlon")) return "multisport";
  if (["mobility", "flexib", "stretch", "yoga", "pilates"].some((w) => k.includes(w))) return "mobility";
  if (k.includes("strength") || k.includes("training")) return "strength";
  return "other";
}

// Indoor sessions: indoor_cycling, virtual_ride (ROUVY, Zwift), treadmill_running,
// indoor_running, virtual_run (Zwift Run). Pool swims are not counted as indoor.
export function isIndoor(typeKey = "") {
  const k = typeKey.toLowerCase();
  return !k.includes("swim") && (k.includes("indoor") || k.includes("virtual") || k.includes("treadmill"));
}

// ---------- API ----------
// Garmin's personal API sometimes answers 500/504 (Cloudflare) for a few minutes.
// Every request goes through request(): it waits and tries again on network errors,
// timeouts, 408, 429 and 5xx. Other 4xx (wrong key, wrong URL) fail straight away.
const RETRY_WAITS_S = [10, 30, 60, 120, 240];   // wait before attempts 2 to 6 (about 7.5 min in total)
const TIMEOUT_MS = 30_000;

const isRetryable = (status) => status === 408 || status === 429 || status >= 500;

async function request(url, init, label) {
  let lastErr = "";
  let retryAfterS = 0;
  for (let attempt = 0; attempt <= RETRY_WAITS_S.length; attempt++) {
    if (attempt > 0) {
      const wait = Math.max(RETRY_WAITS_S[attempt - 1], retryAfterS);
      console.warn(`${label}: ${lastErr}. Retry ${attempt}/${RETRY_WAITS_S.length} in ${wait}s…`);
      await new Promise((r) => setTimeout(r, wait * 1000));
    }
    let res;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (e) {
      // DNS, connection reset or timeout: worth another try
      lastErr = `network error (${e.name}: ${e.message})`;
      retryAfterS = 0;
      continue;
    }
    if (res.ok) return res;
    const body = (await res.text()).slice(0, 160);
    lastErr = `HTTP ${res.status} ${body}`.trim();
    if (!isRetryable(res.status)) throw new Error(`${label} failed: ${lastErr}`);
    retryAfterS = Number(res.headers.get("retry-after")) || 0;
  }
  throw new Error(`${label} failed after ${RETRY_WAITS_S.length + 1} attempts: ${lastErr}`);
}

async function getToken(apiKey) {
  const res = await request(BASE + TOKEN_PATH, {
    method: "POST",
    headers: { Authorization: `ApiKey ${apiKey}`, Accept: "*/*" },
  }, "Token request");
  const body = (await res.text()).trim();
  // Returned as text/plain; tolerate JSON just in case.
  if (body.startsWith("{")) {
    const j = JSON.parse(body);
    return j.access_token || j.accessToken || j.token;
  }
  return body;
}

async function apiGet(token, path, params) {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params || {})) url.searchParams.set(k, String(v));
  const res = await request(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  }, `GET ${path}`);
  return res.json();
}

async function fetchActivities(token, startDate, endDate, extra = {}) {
  const all = [];
  for (let start = 0; ; start += PAGE) {
    const page = await apiGet(token, SEARCH_PATH, { start, limit: PAGE, startDate, endDate, ...extra });
    const items = Array.isArray(page) ? page : page.activities || page.activityList || [];
    all.push(...items);
    if (items.length < PAGE) break;
  }
  return all;
}

// Every trail run ever, one year at a time (keeps each request small).
// activityType narrows the search; results are filtered again locally in case it is ignored.
const HISTORY_FROM = Number(process.env.TRAIL_HISTORY_FROM || 2010);
async function fetchTrailHistory(token, toYear) {
  const all = [];
  let useTypeFilter = true;
  for (let y = HISTORY_FROM; y <= toYear; y++) {
    let items = null;
    if (useTypeFilter) {
      try {
        items = await fetchActivities(token, `${y}-01-01`, `${y}-12-31`, { activityType: "trail_running" });
      } catch (e) {
        console.warn(`Type filter refused (${e.message.slice(0, 120)}); continuing without it.`);
        useTypeFilter = false;
      }
    }
    if (items === null) {
      try {
        items = await fetchActivities(token, `${y}-01-01`, `${y}-12-31`);
      } catch (e) {
        console.warn(`Skipping ${y}: ${e.message.slice(0, 160)}`);
        continue;
      }
    }
    const trail = items.filter((a) => (a.activityType?.typeKey || "").toLowerCase().includes("trail"));
    console.log(`${y}: ${trail.length} trail runs`);
    all.push(...trail);
  }
  return all;
}

export function buildTrailAllTime(activities) {
  const t = { count: 0, km: 0, hours: 0, elevationM: 0, longestKm: 0, since: null };
  const seen = new Set();
  for (const a of activities) {
    if (!(a.activityType?.typeKey || "").toLowerCase().includes("trail")) continue;
    const id = a.activityId ?? `${a.startTimeLocal}-${a.distance}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const km = (Number(a.distance) || 0) / 1000;
    t.count += 1;
    t.km += km;
    t.hours += (Number(a.movingDuration) || Number(a.duration) || 0) / 3600;
    t.elevationM += Number(a.elevationGain) || 0;
    t.longestKm = Math.max(t.longestKm, km);
    const year = Number((a.startTimeLocal || a.startTimeGMT || "").slice(0, 4));
    if (year && (!t.since || year < t.since)) t.since = year;
  }
  return { count: t.count, km: Math.round(t.km * 10) / 10, hours: Math.round(t.hours * 10) / 10,
           elevationM: Math.round(t.elevationM), longestKm: Math.round(t.longestKm * 10) / 10, since: t.since };
}

// ---------- dates ----------
const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d); // YYYY-MM-DD
function localDate(a) {
  // startTimeLocal looks like "2026-11-18 07:02:11"
  if (a.startTimeLocal) return a.startTimeLocal.slice(0, 10);
  if (a.startTimeGMT) return ymd(new Date(a.startTimeGMT.replace(" ", "T") + "Z"));
  return null;
}
function mondayOf(dateStr) {
  const d = new Date(dateStr + "T12:00:00Z");
  const dow = (d.getUTCDay() + 6) % 7; // 0 = Monday
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}
function addDays(dateStr, n) {
  const d = new Date(dateStr + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ---------- aggregation ----------
const round = (n, p = 1) => Math.round(n * 10 ** p) / 10 ** p;
const emptyTotals = () => ({ count: 0, km: 0, hours: 0 });

export function buildStats(activities, now = new Date()) {
  const today = ymd(now);
  const year = today.slice(0, 4);
  const thisMonday = mondayOf(today);

  const norm = activities
    .map((a) => ({
      date: localDate(a),
      // full start time, used only for ordering (never written to stats.json)
      start: a.startTimeLocal || a.startTimeGMT || localDate(a) || "",
      sport: sportOf(a.activityType?.typeKey),
      trail: (a.activityType?.typeKey || "").toLowerCase().includes("trail"),
      indoor: isIndoor(a.activityType?.typeKey),
      name: a.activityName || "",
      km: (Number(a.distance) || 0) / 1000,
      hours: (Number(a.movingDuration) || Number(a.duration) || 0) / 3600,
      elevation: Number(a.elevationGain) || 0,
    }))
    .filter((a) => a.date);

  // Year to date
  const ytd = { swim: emptyTotals(), bike: emptyTotals(), run: emptyTotals(), total: emptyTotals() };
  let elevationYtd = 0;
  const trail = { count: 0, km: 0, hours: 0, elevation: 0, longestKm: 0 };
  for (const a of norm) {
    if (!a.date.startsWith(year)) continue;
    for (const key of [a.sport, "total"]) {
      if (!ytd[key]) continue;
      ytd[key].count += 1;
      ytd[key].km += a.km;
      ytd[key].hours += a.hours;
    }
    elevationYtd += a.elevation;
    if (a.trail) {
      trail.count += 1; trail.km += a.km; trail.hours += a.hours; trail.elevation += a.elevation;
      trail.longestKm = Math.max(trail.longestKm, a.km);
    }
  }

  // Weekly series: last WEEKS weeks, current (partial) week last
  const weeks = [];
  for (let i = WEEKS - 1; i >= 0; i--) {
    const monday = addDays(thisMonday, -7 * i);
    weeks.push({ week: monday, swim: 0, bike: 0, run: 0, other: 0, hours: 0 });
  }
  const byMonday = Object.fromEntries(weeks.map((w) => [w.week, w]));
  for (const a of norm) {
    const w = byMonday[mondayOf(a.date)];
    if (!w) continue;
    const bucket = ["swim", "bike", "run"].includes(a.sport) ? a.sport : "other";
    w[bucket] += a.hours;
    w.hours += a.hours;
  }

  // Typical week: average of the last TYPICAL_WEEKS *complete* weeks
  const complete = weeks.slice(0, -1).slice(-TYPICAL_WEEKS);
  const typical = { hours: 0, swimKm: 0, bikeKm: 0, runKm: 0 };
  const firstTypical = complete[0]?.week;
  for (const a of norm) {
    if (!firstTypical || a.date < firstTypical || a.date >= thisMonday) continue;
    typical.hours += a.hours;
    if (a.sport === "swim") typical.swimKm += a.km;
    if (a.sport === "bike") typical.bikeKm += a.km;
    if (a.sport === "run") typical.runKm += a.km;
  }
  const n = complete.length || 1;

  // Recent sessions (no names by default: they often contain place names)
  const recent = [...norm]
    // newest first; two sessions on the same day are ordered by their start time
    .sort((x, y) => (x.start < y.start ? 1 : x.start > y.start ? -1 : 0))
    .filter((a) => ["swim", "bike", "run", "multisport", "strength", "mobility"].includes(a.sport))
    .filter((a) => a.hours >= 10 / 60) // skip warm-ups, transitions and other short bits
    .slice(0, RECENT)
    .map((a) => ({
      date: a.date, sport: a.sport, ...(a.indoor && { indoor: true }),
      km: round(a.km, a.sport === "swim" ? 2 : 1), hours: round(a.hours, 2),
    }));

  const fix = (t) => ({ count: t.count, km: round(t.km), hours: round(t.hours) });
  return {
    updatedAt: now.toISOString(),
    year: Number(year),
    ytd: { swim: fix(ytd.swim), bike: fix(ytd.bike), run: fix(ytd.run), total: fix(ytd.total), elevationM: Math.round(elevationYtd),
      trail: { ...fix(trail), elevationM: Math.round(trail.elevation), longestKm: round(trail.longestKm) } },
    typicalWeek: {
      weeks: complete.length,
      hours: round(typical.hours / n),
      swimKm: round(typical.swimKm / n),
      bikeKm: round(typical.bikeKm / n),
      runKm: round(typical.runKm / n),
    },
    weekly: weeks.map((w) => ({ week: w.week, swim: round(w.swim, 2), bike: round(w.bike, 2), run: round(w.run, 2), other: round(w.other, 2), hours: round(w.hours, 2) })),
    recent,
  };
}

// ---------- main ----------
async function main() {
  const args = process.argv.slice(2);
  const fileIdx = args.indexOf("--from-file");
  const now = new Date();
  let activities;
  let trailHistory;

  if (fileIdx !== -1) {
    activities = JSON.parse(await readFile(args[fileIdx + 1], "utf8"));
    trailHistory = activities;
  } else {
    const apiKey = process.env.GARMIN_API_KEY;
    if (!apiKey) throw new Error("Set GARMIN_API_KEY (your Garmin Personal API key).");
    const today = ymd(now);
    const jan1 = today.slice(0, 4) + "-01-01";
    const weeksBack = addDays(mondayOf(today), -7 * (WEEKS - 1));
    const startDate = weeksBack < jan1 ? weeksBack : jan1;
    const token = await getToken(apiKey);
    activities = await fetchActivities(token, startDate, today);
    console.log(`Fetched ${activities.length} activities since ${startDate}.`);
    try {
      trailHistory = await fetchTrailHistory(token, Number(today.slice(0, 4)));
    } catch (e) {
      console.warn(`Trail history failed: ${e.message}`);
      trailHistory = activities;
    }
    console.log(`Fetched ${trailHistory.length} trail runs since ${HISTORY_FROM}.`);
  }

  const stats = buildStats(activities, now);
  stats.trailAllTime = buildTrailAllTime(trailHistory);
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(stats, null, 2) + "\n");
  console.log(`Wrote ${OUT}: ${stats.ytd.total.count} sessions, ${stats.ytd.total.hours} h this year.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
