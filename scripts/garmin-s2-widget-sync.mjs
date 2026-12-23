#!/usr/bin/env node
// Garmin Index S2 scale → index.s2/data.json
//
// Reads your own weigh-ins with the Garmin Personal API and writes one reading
// per day (the latest) for the iPhone widget: weight, body fat, muscle, water.
// Only the date is kept, never the time of the weigh-in. The values are not
// printed either, because the logs of a public repository are public.
//
// Usage:
//   GARMIN_API_KEY=... node scripts/garmin-s2-widget-sync.mjs
//   S2_OUT=/tmp/s2.json node scripts/garmin-s2-widget-sync.mjs --from-file sample/weigh-ins.json   (offline test)
//
// Requires Node 18+ (built-in fetch). No dependencies.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

const BASE = process.env.GARMIN_BASE_URL || "https://personal.connectapi.garmin.com";
const TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";
const OUT = process.env.S2_OUT || "index.s2/data.json";
const TZ = process.env.STATS_TZ || "Europe/Lisbon";
const DAYS = 90;                                // history kept in the file
const RETRY_WAITS_S = [10, 30, 60, 120, 240];   // Garmin sometimes answers 5xx for a few minutes

async function request(url, init, label) {
  let lastErr = "";
  for (let attempt = 0; attempt <= RETRY_WAITS_S.length; attempt++) {
    if (attempt > 0) {
      console.warn(`${label}: ${lastErr}. Retry in ${RETRY_WAITS_S[attempt - 1]}s…`);
      await new Promise((r) => setTimeout(r, RETRY_WAITS_S[attempt - 1] * 1000));
    }
    let res;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
    } catch (e) {
      lastErr = `network error (${e.name})`;
      continue;
    }
    if (res.ok) return res;
    lastErr = `HTTP ${res.status}`;
    if (res.status !== 408 && res.status !== 429 && res.status < 500) break;
  }
  throw new Error(`${label} failed: ${lastErr}`);
}

async function fetchWeighIns(apiKey, start, end) {
  const tokenRes = await request(BASE + TOKEN_PATH, {
    method: "POST",
    headers: { Authorization: `ApiKey ${apiKey}`, Accept: "*/*" },
  }, "Token request");
  const token = (await tokenRes.text()).trim();
  const res = await request(`${BASE}/weight-service/weight/all/${start}/${end}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  }, "Weigh-ins request");
  if (res.status === 204) return [];
  return res.json();
}

const round1 = (n) => Math.round(n * 10) / 10;
const positive = (v) => (typeof v === "number" && v > 0 ? v : null);
// Garmin sends masses in grams, although its reference says kilograms
const kg = (v) => (positive(v) === null ? null : round1(v > 1000 ? v / 1000 : v));
const pct = (v) => (positive(v) === null ? null : round1(v));

export function buildReadings(entries) {
  const byDay = new Map();
  for (const e of entries) {
    const date = String(e?.calendarDate || "").slice(0, 10);
    const weightKg = kg(e?.weight);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || weightKg === null) continue;
    const at = typeof e.timestampGMT === "number" ? e.timestampGMT : Date.parse(e.timestampGMT) || 0;
    const prev = byDay.get(date);
    if (prev && prev.at > at) continue;
    byDay.set(date, {
      at,
      reading: { date, weightKg, fatPct: pct(e.bodyFat), muscleKg: kg(e.muscleMass), waterPct: pct(e.bodyWater) },
    });
  }
  return [...byDay.values()].map((d) => d.reading).sort((a, b) => (a.date < b.date ? -1 : 1));
}

async function main() {
  const fileIdx = process.argv.indexOf("--from-file");
  const now = new Date();
  let entries;
  if (fileIdx !== -1) {
    entries = JSON.parse(await readFile(process.argv[fileIdx + 1], "utf8"));
  } else {
    const apiKey = process.env.GARMIN_API_KEY;
    if (!apiKey) throw new Error("Set GARMIN_API_KEY (your Garmin Personal API key).");
    const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
    entries = await fetchWeighIns(apiKey, ymd(new Date(now.getTime() - DAYS * 864e5)), ymd(now));
  }
  if (!Array.isArray(entries)) throw new Error("Unexpected answer: not a list of weigh-ins.");
  const readings = buildReadings(entries);
  if (entries.length && !readings.length) throw new Error("Unexpected answer: no usable weigh-ins.");
  // Same weigh-ins as last time: leave the file alone, so there is no commit
  const before = await readFile(OUT, "utf8").then(JSON.parse).catch(() => null);
  if (before && JSON.stringify(before.readings) === JSON.stringify(readings)) {
    console.log("No new weigh-ins.");
    return;
  }
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify({ updatedAt: now.toISOString(), readings }, null, 1) + "\n");
  const has = (k) => readings.filter((r) => r[k] !== null).length;
  console.log(`Wrote ${OUT}: ${readings.length} days (fat ${has("fatPct")}, muscle ${has("muscleKg")}, water ${has("waterPct")}).`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
