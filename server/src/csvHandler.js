import csv from "csv-parser";
import MeasurementDAO from "./dao/MeasurementDAO.js";

/** ---------------- Timestamp detection ---------------- */

const ENV_TS_KEY =
  (process.env.TS_COLUMN_NAME || "").trim().toLowerCase() || null;

/**
 * Reserved timestamp-like headers that should never be ingested as measures.
 * (case-insensitive comparisons)
 */
const RESERVED_TS_KEYS = new Set(["ts"]);

/**
 * Choose the timestamp column:
 * 1) Honor TS_COLUMN_NAME env (exact match, case-insensitive)
 * 2) Otherwise, pick any header whose lowercase equals OR contains a reserved token
 * Returns the original-case key if found; otherwise null (skip row).
 */
function chooseTimestampKey(row) {
  const keys = Object.keys(row);
  if (!keys.length) return null;

  if (ENV_TS_KEY) {
    const match = keys.find((k) => k.toLowerCase() === ENV_TS_KEY);
    if (match) return match;
  }

  for (const k of keys) {
    const kl = k.toLowerCase();
    if (RESERVED_TS_KEYS.has(kl)) return k;
    for (const token of RESERVED_TS_KEYS) {
      if (kl.includes(token)) return k;
    }
  }

  return null;
}

/**
 * Parse a timestamp value (ISO, common formats, or epoch seconds/millis) → ISO or null.
 */
function parseTimestamp(raw) {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;

  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

/** ---------------- Explode & Insert ---------------- */

/**
 * From one CSV row, produce many measurement rows:
 * - tsIso: parsed timestamp
 * - source: upload filename
 * - measure: column name (excluding timestamp-like headers)
 * - floatValue: parsed numeric value (NULL if not numeric)
 */
function explodeRowToMeasurements(row, tsIso, source, chosenTsKeyOriginal) {
  const out = [];

  for (const [key, valRaw] of Object.entries(row)) {
    if (!key) continue;

    // Skip the chosen timestamp column
    if (chosenTsKeyOriginal && key === chosenTsKeyOriginal) continue;

    // Skip any header that looks like a timestamp (e.g., 'ts', 'Timestamp (UTC)')
    const kl = key.toLowerCase();
    if (RESERVED_TS_KEYS.has(kl)) continue;
    for (const token of RESERVED_TS_KEYS) {
      if (kl.includes(token)) {
        // Prevent things like "Timestamp (UTC)" from being a measure
        continue;
      }
    }

    // Normalize value
    const v =
      typeof valRaw === "string" ? valRaw.trim() : valRaw === undefined ? "" : valRaw;

    // Skip empty cells
    if (v === "" || v === null) continue;

    // Parse float; allow NULL if not numeric
    const num = Number.parseFloat(v);
    const floatVal = Number.isFinite(num) ? num : null;

    out.push({
      tsIso,
      source,
      measure: String(key).trim(),
      floatValue: floatVal,
    });
  }

  return out;
}

/**
 * Stream a CSV file -> explode to long format -> batch insert.
 * Returns the number of inserted measurement rows.
 */
export async function ingestCsvStream(clientOrPool, readableStream, datasetId, filename) {
  const BATCH_SIZE = 1000;
  let batch = [];
  let total = 0;
  let chosenTsKeyOriginal = null;

  try {
    for await (const row of readableStream.pipe(csv())) {
            
      // Choose ts column once
      if (chosenTsKeyOriginal === null) {
        chosenTsKeyOriginal = chooseTimestampKey(row);
      }
      if (!chosenTsKeyOriginal) continue;

      const tsIso = parseTimestamp(row[chosenTsKeyOriginal]);
      if (!tsIso) continue;

      const exploded = explodeRowToMeasurements(
        row,
        tsIso,
        filename,
        chosenTsKeyOriginal
      );
      
      if (exploded.length) {
        batch.push(...exploded);
        if (batch.length >= BATCH_SIZE) {
          const count = await MeasurementDAO.insertBatch(clientOrPool, datasetId, batch);
          total += count;
          batch = [];
        }
      }
    }

    // Insert final remainder
    if (batch.length) {
      const count = await MeasurementDAO.insertBatch(clientOrPool, datasetId, batch);
      total += count;
      batch = [];
    }

    return total; // return how many rows were inserted
  } catch (err) {
    throw err;
  }
}
