const MeasurementDAO = {
  // batch: array of { tsIso, source, measure, floatValue }
  async insertBatch(client, datasetId, batch) {
    if (!batch.length) return 0;

    const params = [];
    const values = [];
    let i = 1;

    for (const m of batch) {
      params.push(datasetId, m.tsIso, m.source, m.measure, m.floatValue);
      values.push(`($${i++}, $${i++}, $${i++}, $${i++}, $${i++})`);
    }

    const sql = `
      INSERT INTO measurements (dataset_id, ts, source, measure, float_value)
      VALUES ${values.join(",")}
      ON CONFLICT (ts, measure, float_value, source) DO NOTHING
    `;

    const { rowCount } = await client.query(sql, params);
    return rowCount || 0;
  },

  async countAll(client) {
    const { rows } = await client.query(
      `SELECT COUNT(*)::bigint AS count FROM measurements`
    );
    return Number(rows[0].count);
  },

  async countByDatasetId(client, datasetId) {
    const { rows } = await client.query(
      `SELECT COUNT(*)::bigint AS count FROM measurements WHERE dataset_id = $1`,
      [datasetId]
    );
    return Number(rows[0].count);
  }
};

export default MeasurementDAO;
