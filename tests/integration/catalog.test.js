import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createPool, initialize } from "../../server/db.js";
import { hashPassword } from "../../server/password.js";

test("каталог обновляет старую базу без дублей и сохраняет существующие данные", async (t) => {
  assert.ok(process.env.DATABASE_URL, "Нужен DATABASE_URL");
  const schema = `test_${randomBytes(8).toString("hex")}`;
  const control = createPool(process.env.DATABASE_URL);
  await control.query(`CREATE SCHEMA ${schema}`);
  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.set("options", `-c search_path=${schema}`);
  const pool = createPool(url.toString());
  t.after(async () => {
    await pool.end();
    await control.query(`DROP SCHEMA ${schema} CASCADE`);
    await control.end();
  });

  // Recreate a database from the release before the catalogue existed.
  await pool.query(
    await readFile(
      new URL("../../server/migrations/001_initial.sql", import.meta.url),
      "utf8",
    ),
  );
  await pool.query(
    "CREATE TABLE schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  await pool.query(
    "INSERT INTO schema_migrations(name) VALUES ('001_initial.sql')",
  );
  const rootHash = await hashPassword("existing-root-password");
  const {
    rows: [root],
  } = await pool.query(
    "INSERT INTO users(login, name, password_hash, role) VALUES ('root', 'Организатор', $1, 'root') RETURNING id",
    [rootHash],
  );
  const {
    rows: [voter],
  } = await pool.query(
    "INSERT INTO users(login, name, password_hash, role) VALUES ('voter', 'Участник', $1, 'voter') RETURNING id",
    [await hashPassword("existing-voter-password")],
  );
  const {
    rows: [existing],
  } = await pool.query(
    "INSERT INTO nominations(title, description) VALUES ('Помогатор', 'Описание организатора') RETURNING id",
  );
  await pool.query("INSERT INTO nominations(title) VALUES ('Своя номинация')");
  const {
    rows: [candidate],
  } = await pool.query(
    "INSERT INTO candidates(nomination_id, name) VALUES ($1, 'Уже добавленный кандидат') RETURNING id",
    [existing.id],
  );
  const config = {
    rootLogin: "root",
    rootPassword: "unused-new-root-password",
  };

  await pool.query("UPDATE event_settings SET voting_open = true WHERE id = 1");
  await assert.rejects(
    initialize(pool, config),
    /до первого голоса при закрытом голосовании/,
  );
  assert.equal(
    (await pool.query("SELECT count(*)::int AS total FROM nominations")).rows[0]
      .total,
    2,
  );
  await pool.query(
    "UPDATE event_settings SET voting_open = false WHERE id = 1",
  );
  await pool.query(
    "INSERT INTO votes(user_id, nomination_id, candidate_id) VALUES ($1, $2, $3)",
    [voter.id, existing.id, candidate.id],
  );
  await assert.rejects(
    initialize(pool, config),
    /до первого голоса при закрытом голосовании/,
  );
  assert.equal(
    (await pool.query("SELECT count(*)::int AS total FROM votes")).rows[0]
      .total,
    1,
  );
  assert.equal(
    (await pool.query("SELECT count(*)::int AS total FROM schema_migrations"))
      .rows[0].total,
    1,
  );

  // Reset only this test vote, then verify the supported pre-voting upgrade.
  await pool.query("DELETE FROM votes");
  await initialize(pool, config);
  await initialize(pool, config);
  assert.equal(
    (await pool.query("SELECT count(*)::int AS total FROM nominations")).rows[0]
      .total,
    16,
  );
  assert.equal(
    (
      await pool.query(
        "SELECT count(*)::int AS total FROM nominations WHERE title = 'Помогатор'",
      )
    ).rows[0].total,
    1,
  );
  assert.deepEqual(
    (
      await pool.query(
        "SELECT title, description FROM nominations WHERE id = $1",
        [existing.id],
      )
    ).rows[0],
    { title: "Помогатор", description: "Описание организатора" },
  );
  assert.equal((await pool.query("SELECT to_regclass('candidates') AS table_name")).rows[0].table_name, null);
  assert.equal(
    (
      await pool.query("SELECT password_hash FROM users WHERE id = $1", [
        root.id,
      ])
    ).rows[0].password_hash,
    rootHash,
  );
  assert.equal(
    (await pool.query("SELECT count(*)::int AS total FROM users")).rows[0]
      .total,
    2,
  );
  assert.equal(
    (await pool.query("SELECT count(*)::int AS total FROM schema_migrations"))
      .rows[0].total,
    7,
  );
});
