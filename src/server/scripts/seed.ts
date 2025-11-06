import { db } from "../db/client";

async function main() {
  console.log("Seed script placeholder — add demo data here as needed.");
  console.log("Current user count:", await db.query.users.findMany().then((rows) => rows.length));
}

void main().then(() => {
  console.log("✅ seed script complete");
});
