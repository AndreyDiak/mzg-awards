import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createPool, initialize } from "../../server/db.js";
import { createApp } from "../../server/app.js";
import { hashPassword } from "../../server/password.js";

test("root показывает и меняет пароли, сессии отзываются без потери голосов", async t => {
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
  const config = { rootLogin: "root", rootPassword: "root1234" };
  await initialize(pool, config);
  const app = await createApp(pool, { passwordStorageKey: "ab".repeat(32) });
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const request = (path, cookie = "", method = "GET", body) => fetch(base + path, {
    method, headers: { Cookie: cookie, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  async function login(login, password) {
    const response = await request("/login", "", "POST", { login, password });
    assert.equal(response.status, 200);
    return response.headers.get("set-cookie").split(";")[0];
  }
  const root = await login("root", config.rootPassword);
  const rootUser = (await (await request("/state", root)).json()).user;
  const password = "voter123";
  const voter = await (await request("/admin/users", root, "POST", { login: "voter", name: "Участник", password })).json();
  const { rows: [legacy] } = await pool.query("INSERT INTO users(login, name, password_hash, role) VALUES ('legacy', 'Старый аккаунт', $1, 'voter') RETURNING id", [await hashPassword(password)]);
  const third = await (await request("/admin/users", root, "POST", { login: "third", name: "Третий", password })).json();
  const fourth = await (await request("/admin/users", root, "POST", { login: "fourth", name: "Четвёртый", password })).json();
  const endpoint = `/admin/users/${voter.id}/password`;
  assert.equal((await request(endpoint)).status, 401);
  assert.equal((await request(`/admin/users/${legacy.id}/password`, root)).status, 409);
  const legacySession = await login("legacy", password);
  assert.equal((await (await request(`/admin/users/${legacy.id}/password`, root)).json()).password, password);
  const cookie = await login("voter", password);
  assert.equal((await request(endpoint, cookie)).status, 403);
  assert.equal((await request(endpoint, cookie, "PUT", { password })).status, 403);
  const shown = await request(endpoint, root);
  assert.match(shown.headers.get("cache-control"), /no-store/);
  assert.equal((await shown.json()).password, password);
  const users = await (await request("/admin/users", root)).json();
  assert.equal(users.find(user => user.id === voter.id).password_available, true);
  for (const user of users) {
    assert.equal(user.password, undefined);
    assert.equal(user.password_hash, undefined);
    assert.equal(user.password_encrypted, undefined);
  }
  const state = await (await request("/state", cookie)).json();
  assert.equal(state.user.password_encrypted, undefined);
  assert.equal(state.user.password_available, undefined);
  assert.equal(state.nominations[0].candidates[0].password, undefined);
  const encrypted = (await pool.query("SELECT password_encrypted FROM users WHERE id = $1", [voter.id])).rows[0].password_encrypted;
  assert.ok(encrypted && !encrypted.includes(password));
  assert.equal((await request("/admin/users/2147483647/password", root)).status, 404);
  for (const value of ["short", "x".repeat(7), "x".repeat(129), null, 123]) {
    assert.equal((await request(endpoint, root, "PUT", { password: value })).status, 400);
    assert.equal((await request("/admin/users", root, "POST", { login: "invalid", name: "Invalid", password: value })).status, 400);
  }
  await request("/admin/voting", root, "PUT", { open: true });
  assert.equal((await request("/votes", cookie, "POST", { nominationId: state.nominations[0].id, ranking: [legacy.id, third.id, fourth.id] })).status, 201);
  const changed = "changed8";
  assert.equal((await request(endpoint, root, "PUT", { password: changed })).status, 200);
  assert.equal((await request("/state", cookie)).status, 401);
  assert.equal((await request("/state", legacySession)).status, 200);
  assert.equal((await request("/login", "", "POST", { login: "voter", password })).status, 401);
  const fresh = await login("voter", changed);
  assert.equal((await (await request("/state", fresh)).json()).votes.length, 1);
  await initialize(pool, config);
  assert.equal((await (await request(endpoint, root)).json()).password, changed);
  const otherRoot = await login("root", config.rootPassword);
  assert.equal((await request(`/admin/users/${rootUser.id}/password`, root, "PUT", { password: "new-root-password-long" })).status, 200);
  assert.equal((await request("/state", root)).status, 200);
  assert.equal((await request("/state", otherRoot)).status, 401);
  assert.equal((await (await request(`/admin/users/${rootUser.id}/password`, root)).json()).password, "new-root-password-long");
});
