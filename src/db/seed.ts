import "dotenv/config";
import { pool } from "./pool.js";

// All names/data below are synthetic, generated from a deterministic PRNG.
// Nothing here is a real patient record.
const PATIENT_COUNT = Number(process.env.SEED_PATIENT_COUNT) || 2000;

const FIRST_NAMES = ["James", "Mary", "Robert", "Patricia", "John", "Jennifer", "Michael", "Linda", "David", "Elizabeth"];
const LAST_NAMES = ["Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller", "Davis", "Rodriguez", "Martinez"];
const PROVIDERS = ["Dr. Chen", "Dr. Okafor", "Dr. Patel", "Dr. Nguyen", "Dr. Reyes"];

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(42);
const pick = <T,>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];

function randomDate(startYear: number, endYear: number): string {
  const year = startYear + Math.floor(rand() * (endYear - startYear));
  const month = 1 + Math.floor(rand() * 12);
  const day = 1 + Math.floor(rand() * 28);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

async function seed() {
  console.log(`Seeding ${PATIENT_COUNT} synthetic patient records...`);
  await pool.query("TRUNCATE patients RESTART IDENTITY");

  const BATCH_SIZE = 500;
  for (let batchStart = 0; batchStart < PATIENT_COUNT; batchStart += BATCH_SIZE) {
    const batchSize = Math.min(BATCH_SIZE, PATIENT_COUNT - batchStart);
    const values: unknown[] = [];
    const rows: string[] = [];

    for (let i = 0; i < batchSize; i++) {
      const idx = batchStart + i;
      const name = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
      values.push(`MRN-${100000 + idx}`, name, randomDate(1940, 2010), randomDate(2024, 2026), pick(PROVIDERS));
      const o = i * 5;
      rows.push(`($${o + 1}, $${o + 2}, $${o + 3}, $${o + 4}, $${o + 5})`);
    }

    await pool.query(
      `INSERT INTO patients (mrn, full_name, date_of_birth, last_visit, provider) VALUES ${rows.join(",")}`,
      values,
    );
  }

  console.log("Seed complete.");
  await pool.end();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
