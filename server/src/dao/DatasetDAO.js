const DatasetDAO = {
  // Create one dataset row and return its id
  async create(client, { name, filename }) {
    const sql = `
      INSERT INTO datasets (name, filename)
      VALUES ($1, $2)
      RETURNING id, name, filename, created_at, rows_ingested
    `;
    const { rows } = await client.query(sql, [name, filename]);
    return rows[0];
  },

  async updateRowsIngested(client, datasetId, count) {
    const sql = `UPDATE datasets SET rows_ingested = $1 WHERE id = $2`;
    await client.query(sql, [count, datasetId]);
  },

  async list(client, limit = 200) {
    const sql = `
      SELECT id, filename, name, created_at, rows_ingested
      FROM datasets
      ORDER BY created_at DESC
      LIMIT $1
    `;
    const { rows } = await client.query(sql, [limit]);
    return rows;
  }
};

export default DatasetDAO;
