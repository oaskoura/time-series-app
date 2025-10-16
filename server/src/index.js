import "dotenv/config";
import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import pool from "./db.js";
import { ingestCsvStream } from "./csvHandler.js";
import DatasetDAO from "./dao/DatasetDAO.js";
import MeasurementDAO from "./dao/MeasurementDAO.js";

const app = express();

/* ---------- No-cache headers ---------- */
app.set("etag", false);  // no ETag headers, no conditional caching.
app.use((req, res, next) => {
  res.setHeader(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, proxy-revalidate"
  );
  res.setHeader("Pragma", "no-cache"); // ensure backward compatability with old browsers
  res.setHeader("Expires", "0"); // tells browser the content is stale immediatlely - no cache reuse.
  next(); // move on to the next middleware or route handler in the chain.
});

/* ---------- CORS ---------- */
const allowedOrigin = process.env.CORS_ORIGIN;
app.use(cors({ origin: allowedOrigin }));
app.options("*", cors({ origin: allowedOrigin }));
app.use(express.json());

/* ---------- Upload dir & multer ---------- */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_DIR = path.join(__dirname, "..", "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
  }),
  limits: { fileSize: 200 * 1024 * 1024 } // 200MB
});

/* ---------- Health ---------- */
app.get("/health", (_req, res) => res.json({ ok: true, service: "ts-api" }));

/* ---------- Upload CSV(s) ---------- */
app.post("/upload", upload.array("files", 12), async (req, res) => {
  if (!req.files?.length) {
    return res.status(400).json({ error: "No files uploaded" });
  }

  let client; 
  try {
    const results = [];

    client = await pool.connect();

    for (const file of req.files) {
      const originalName = file.originalname;
      const baseName = originalName.replace(/\.[^.]+$/, "");

      // create dataset record
      const ds = await DatasetDAO.create(client, { name: baseName, filename: originalName });
      const datasetId = ds.id;

      // stream ingest
      const inserted = await ingestCsvStream(
        client,
        fs.createReadStream(file.path),
        datasetId,
        originalName
      );

      const totalForDataset = await MeasurementDAO.countByDatasetId(client, datasetId);

      await DatasetDAO.updateRowsIngested(client, datasetId, totalForDataset);

      results.push({
        datasetId,
        filename: originalName,
        rowsIngested: inserted
      });

      fs.unlink(file.path, err => {
        if (err) console.error("unlink failed:", file.path, err);
      });
    }

    const rowsInDatabase = await MeasurementDAO.countAll(client);

    res.json({
      ok: true,
      results,
      totalRows: rowsInDatabase
    });
  } catch (err) {
    console.error("Upload error:", err);
    res.status(500).json({ error: "Failed to process CSVs", details: err.message });
  } finally {
    if (client) client.release();
  }
});

/* ---------- Minimal dataset list (for sidebar names) ---------- */
app.get("/datasets", async (_req, res) => {
  let client;
  try {
    client = await pool.connect();
    const rows = await DatasetDAO.list(client, 200);
    res.json(rows);
  } catch (err) {
    console.error("Error querying datasets:", err);
    res.status(500).json({ error: "Database error" });
  } finally {
    if (client) client.release();
  }
});

/* ---------- Start ---------- */
const port = process.env.SERVER_PORT;
app.listen(port, () => {
  console.log(`API listening on :${port}`);
});
