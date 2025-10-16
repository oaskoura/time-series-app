import React, { useEffect, useRef, useState } from "react";
import styles from "./App.module.css";

const API = import.meta.env.VITE_API_BASE;

export default function App() {
  const [uploading, setUploading] = useState(false);
  const [uploadSummary, setUploadSummary] = useState(null);
  const [datasets, setDatasets] = useState([]);
  const fileInputRef = useRef(null);

  useEffect(() => {
    refreshDatasets();
  }, []);

  async function refreshDatasets() {
    try {
      const list = await fetch(`${API}/datasets?t=${Date.now()}`, {
        cache: "no-store",
      }).then((r) => r.json());
      setDatasets(list);
    } catch {
      setDatasets([]);
    }
  }

  async function handleFilesSelected(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    setUploading(true);
    try {
      const form = new FormData();
      for (const f of files) form.append("files", f);

      const res = await fetch(`${API}/upload?t=${Date.now()}`, {
        method: "POST",
        body: form,
        cache: "no-store",
      });

      let data = null;
      try {
        data = await res.json();
      } catch { }
      if (!res.ok) {
        const msg = data?.details || data?.error || `HTTP ${res.status}`;
        throw new Error(msg);
      }

      // Refresh sidebar
      await refreshDatasets();

      // Build summary using live COUNT(*) from the backend
      if (data?.results?.length) {
        const perFileCounts = data.results.map((r) => ({
          filename: r.filename,
          datasetId: r.datasetId,
        }));

        const grandTotal = typeof data.totalRows === "number" ? data.totalRows : 0

        setUploadSummary({
          totalFiles: perFileCounts.length,
          grandTotal,
          items: perFileCounts,
        });
      } else {
        setUploadSummary({
          totalFiles: files.length,
          grandTotal: 0,
          items: [],
          error: data?.error || "Unexpected response from server.",
        });
      }
    } catch (err) {
      setUploadSummary({
        totalFiles: 0,
        grandTotal: 0,
        items: [],
        error: err.message || "Upload failed",
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
      setUploading(false);
    }
  }

  return (
    <div className={styles.page}>
      {/* Sidebar (names only) */}
      <aside className={styles.sidebar}>
        <div className={styles.sidebarHeader}>Timeseries App</div>
        <div className={styles.sidebarSectionLabel}>Files</div>
        <div className={styles.sidebarList}>
          {datasets.length === 0 && (
            <div className={styles.emptyState}>No files yet</div>
          )}
          {datasets.map((d) => (
            <div key={d.id} className={styles.datasetItem}>
              <div className={styles.datasetName}>{d.filename}</div>
            </div>
          ))}
        </div>
      </aside>

      {/* Main */}
      <main className={styles.main}>
        <div className={styles.topbar}>
          <div />
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              multiple
              onChange={handleFilesSelected}
              style={{ display: "none" }}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className={styles.uploadBtn}
              disabled={uploading}
            >
              {uploading ? "Uploading…" : "Upload"}
            </button>
          </div>
        </div>

        {!uploadSummary && (
          <div className={styles.hero}>
            <h1>Upload CSV files</h1>
            <p>Click “Upload” to select one or more CSVs to ingest.</p>
          </div>
        )}

        {uploadSummary && (
          <div className={styles.summaryCard}>
            <div className={styles.summaryHeader}>
              <div>
                <strong>{uploadSummary.totalFiles}</strong> file
                {uploadSummary.totalFiles !== 1 ? "s" : ""} processed •{" "}
                <strong>{uploadSummary.grandTotal.toLocaleString()}</strong>{" "}
                rows in database
              </div>
              <button
                onClick={() => setUploadSummary(null)}
                className={styles.summaryClose}
                aria-label="Dismiss summary"
              >
                ×
              </button>
            </div>

            {uploadSummary.error ? (
              <div className={styles.summaryError}>{uploadSummary.error}</div>
            ) : (
              <div className={styles.summaryList}>
                {uploadSummary.items.map((it) => (
                  <div key={it.datasetId} className={styles.summaryRow}>
                    <div className={styles.summaryFilename}>{it.filename}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
