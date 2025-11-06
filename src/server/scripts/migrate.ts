import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import Database from "better-sqlite3";

const db = new Database("limitless.db");
const migrationsDir = join(process.cwd(), "db", "migrations");

const files = readdirSync(migrationsDir).filter((file) => file.endsWith(".sql")).sort();

for (const file of files) {
  const sql = readFileSync(join(migrationsDir, file), "utf-8");
  console.log(`→ running migration ${file}`);
  db.exec(sql);
}

console.log("✅ migrations complete");
