import { randomUUID } from "node:crypto";

import { db, schema } from "@/server/db/client";
import { eq } from "drizzle-orm";

export async function findOrCreateUser(phantomAddress: string) {
  const normalized = phantomAddress.toLowerCase();
  const existing = await db.query.users.findFirst({
    where: (users, { eq }) => eq(users.phantomAddress, normalized)
  });

  if (existing) {
    return existing;
  }

  const id = randomUUID();
  await db.insert(schema.users).values({
    id,
    phantomAddress: normalized
  });

  return { id, phantomAddress: normalized, createdAt: new Date() };
}

export async function getUserById(userId: string) {
  return db.query.users.findFirst({
    where: (usersTable, { eq }) => eq(usersTable.id, userId)
  });
}
