import pg from "pg";
import { readdir, readFile } from "node:fs/promises";
import { hashPassword } from "./password.js";

export function createPool(connectionString) {
  if (!connectionString)
    throw new Error("DATABASE_URL не задан. Выполни npm run setup.");
  return new pg.Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 5000,
  });
}
export async function transaction(pool, callback) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
export async function initialize(pool, { rootLogin, rootPassword }) {
  if (!/^[a-z0-9_-]{2,32}$/.test(rootLogin ?? ""))
    throw new Error(
      "ROOT_LOGIN: 2–32 строчных латинских символа, цифры, _ или -.",
    );
  if (
    typeof rootPassword !== "string" ||
    rootPassword.length < 12 ||
    rootPassword.length > 128
  ) {
    throw new Error(
      "ROOT_PASSWORD должен содержать 12–128 символов. Выполни npm run setup.",
    );
  }
  await transaction(pool, async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(684231)");
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    const directory = new URL("./migrations/", import.meta.url);
    const files = (await readdir(directory))
      .filter((name) => name.endsWith(".sql"))
      .sort();
    for (const name of files) {
      if (
        (
          await client.query(
            "SELECT 1 FROM schema_migrations WHERE name = $1",
            [name],
          )
        ).rowCount
      )
        continue;
      await client.query(await readFile(new URL(name, directory), "utf8"));
      await client.query("INSERT INTO schema_migrations(name) VALUES ($1)", [
        name,
      ]);
    }
    const root = await client.query("SELECT id FROM users WHERE role = 'root'");
    if (!root.rowCount) {
      await client.query(
        "INSERT INTO users(login, name, password_hash, role) VALUES ($1, 'Организатор', $2, 'root')",
        [rootLogin, await hashPassword(rootPassword)],
      );
    }
  });
}
