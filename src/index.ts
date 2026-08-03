import "dotenv/config";
import express from "express";
import { pool } from "./db/pool.js";

const app = express();
app.use(express.json());

app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok" });
  } catch (err) {
    res.status(503).json({ status: "down", error: (err as Error).message });
  }
});

app.get("/patients/count", async (_req, res) => {
  try {
    const { rows } = await pool.query("SELECT count(*)::int AS count FROM patients");
    res.json({ count: rows[0].count });
  } catch (err) {
    res.status(503).json({ error: (err as Error).message });
  }
});

app.get("/patients/:mrn", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT mrn, full_name AS "fullName", date_of_birth AS "dateOfBirth",
              last_visit AS "lastVisit", provider
       FROM patients WHERE mrn = $1`,
      [req.params.mrn],
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json(rows[0]);
  } catch (err) {
    res.status(503).json({ error: (err as Error).message });
  }
});

const port = Number(process.env.PORT) || 3002;
app.listen(port, () => {
  console.log(`ChaosGuard API listening on :${port}`);
});
