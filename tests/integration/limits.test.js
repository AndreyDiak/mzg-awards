import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createPool, initialize } from "../../server/db.js";
import { createApp } from "../../server/app.js";

test("лимит 15 участников учитывает отключённых и выдерживает одновременное создание", async t => {
  const schema = `test_${randomBytes(8).toString("hex")}`;
  const control = createPool(process.env.DATABASE_URL);
  await control.query(`CREATE SCHEMA ${schema}`);
  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.set("options", `-c search_path=${schema}`);
  const pool = createPool(url.toString());
  let server;
  t.after(async () => {
    if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    await pool.end();
    await control.query(`DROP SCHEMA ${schema} CASCADE`);
    await control.end();
  });
  const config = { rootLogin: "root", rootPassword: "test-root-password-long" };
  await initialize(pool, config);
  const rootHash = (await pool.query("SELECT password_hash FROM users WHERE role = 'root'")).rows[0].password_hash;
  await pool.query("INSERT INTO users(login, name, password_hash, role, active) SELECT 'voter' || n, 'Участник ' || n, $1, 'voter', n <> 1 FROM generate_series(1, 14) n", [rootHash]);
  const app = await createApp(pool, { passwordStorageKey: "ab".repeat(32) });
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const loggedIn = await fetch(`${base}/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ login: "root", password: config.rootPassword }) });
  assert.equal(loggedIn.status, 200);
  const cookie = loggedIn.headers.get("set-cookie").split(";")[0];
  const create = login => fetch(`${base}/admin/users`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify({ login, name: login, password: "test-new-password-long" }) });
  const responses = await Promise.all([create("fifteenth"), create("sixteenth")]);
  assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
  const rejected = await responses.find(response => response.status === 409).json();
  assert.match(rejected.error, /15 участников/);
  const created = await responses.find(response => response.status === 201).json();
  const shown = await fetch(`${base}/admin/users/${created.id}/password`, { headers: { Cookie: cookie } });
  assert.equal((await shown.json()).password, "test-new-password-long");
  assert.equal((await create("seventeenth")).status, 409);
  const counts = (await pool.query("SELECT count(*)::int AS all_users, count(*) FILTER (WHERE role = 'voter')::int AS voters FROM users")).rows[0];
  assert.deepEqual(counts, { all_users: 16, voters: 15 });
});
