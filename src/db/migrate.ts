import "dotenv/config";
import { pool } from "./pool.js";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS patients (
  id SERIAL PRIMARY KEY,
  mrn TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  date_of_birth DATE NOT NULL,
  last_visit DATE NOT NULL,
  provider TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS patients_mrn_idx ON patients (mrn);
`;

async function migrate() {
  await pool.query(SCHEMA_SQL);
  console.log("Migration complete.");
  await pool.end();
}

migrate().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
