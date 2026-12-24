import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createPool, initialize } from "../../server/db.js";
import { createApp } from "../../server/app.js";

async function fixture(t) {
  const schema = `test_${randomBytes(8).toString("hex")}`;
  const control = createPool(process.env.DATABASE_URL);
  await control.query(`CREATE SCHEMA ${schema}`);
  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.set("options", `-c search_path=${schema}`);
  const pool = createPool(url.toString());
  const servers = [];
  t.after(async () => {
    for (const server of servers) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    await pool.end();
    await control.query(`DROP SCHEMA ${schema} CASCADE`);
    await control.end();
  });
  const config = { rootLogin: "root", rootPassword: "root1234" };
  await initialize(pool, config);
  let base;
  async function restart() {
    const app = await createApp(pool, { passwordStorageKey: "ab".repeat(32) });
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    servers.push(server);
    base = `http://127.0.0.1:${server.address().port}/api`;
  }
  await restart();
  const request = async (path, cookie = "", method = "GET", body) => {
    const response = await fetch(base + path, { method, headers: { Cookie: cookie, "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, headers: response.headers, body: await response.json() };
  };
  async function login(login) {
    const response = await request("/login", "", "POST", { login, password: "root1234" });
    assert.equal(response.status, 200);
    return response.headers.get("set-cookie").split(";")[0];
  }
  const root = await login("root");
  const users = [];
  for (const name of ["aa", "bb", "cc", "dd"]) {
    const response = await request("/admin/users", root, "POST", { login: name, name, password: "root1234" });
    assert.equal(response.status, 201);
    users.push({ ...response.body, cookie: await login(name) });
  }
  const nominations = (await request("/state", root)).body.nominations;
  const state = async cookie => (await request("/state", cookie)).body;
  const cast = (user, nomination, ranking) => request("/votes", user.cookie, "POST", { nominationId: nomination.id, ranking });
  const reset = (user, body = {}) => request("/votes/reset", user.cookie, "POST", body);
  return { pool, config, restart, request, login, root, users, nominations, state, cast, reset };
}

test("one-time reset removes only own ballots and survives re-login/restart", async t => {
  const { pool, config, restart, request, login, root, users: [a, b, c, d], nominations: [n1, n2], state, cast, reset } = await fixture(t);
  assert.equal((await request("/votes/reset", "", "POST", {})).status, 401);
  assert.equal((await request("/votes/reset", root, "POST", {})).status, 403);
  assert.equal((await reset(a)).status, 409);
  assert.equal((await state(a.cookie)).voteResetUsed, false);
  assert.equal((await cast(a, n1, [b.id, c.id, d.id])).status, 201);
  assert.equal((await cast(a, n2, [d.id, c.id, b.id])).status, 201);
  assert.equal((await cast(b, n1, [a.id, c.id, d.id])).status, 201);
  const bBallots = (await state(b.cookie)).votes;

  // A supplied target ID cannot make the endpoint cancel somebody else's votes.
  assert.equal((await reset(a, { userId: b.id })).status, 200);
  assert.deepEqual((await state(a.cookie)).votes, []);
  assert.equal((await state(a.cookie)).voteResetUsed, true);
  assert.deepEqual((await state(b.cookie)).votes, bBallots);
  assert.equal((await state(b.cookie)).voteResetUsed, false);
  const results = (await request("/admin/results", root)).body;
  assert.equal(results.find(row => row.nomination_id === n1.id && row.candidate_id === b.id).points, 0);
  assert.equal(results.find(row => row.nomination_id === n1.id && row.candidate_id === a.id).points, 5);
  assert.ok(results.filter(row => row.nomination_id === n2.id).every(row => row.points === 0));
  assert.equal((await reset(a)).status, 409);

  assert.equal((await cast(a, n1, [d.id, b.id, c.id])).status, 201);
  assert.equal((await reset(a)).status, 409);
  await initialize(pool, config);
  await restart();
  const fresh = await login(a.login);
  assert.equal((await state(fresh)).voteResetUsed, true);
  assert.deepEqual((await state(fresh)).votes[0].ranking, [d.id, b.id, c.id]);
  assert.equal((await reset({ cookie: fresh })).status, 409);
  assert.equal((await reset(b)).status, 200);
  assert.equal((await state(fresh)).votes.length, 1);
});

test("resetting the last votes keeps the catalog locked", async t => {
  const { pool, config, request, root, users: [a, b, c, d], nominations: [n], state, cast, reset } = await fixture(t);
  assert.equal((await cast(a, n, [b.id, c.id, d.id])).status, 201);
  assert.equal((await reset(a)).status, 200);
  assert.equal((await pool.query("SELECT count(*)::int AS total FROM votes")).rows[0].total, 0);
  await initialize(pool, config);
  assert.equal((await state(root)).catalogLocked, true);
  assert.equal((await request(`/admin/users/${d.id}`, root, "DELETE", {})).status, 409);
  assert.equal((await request("/admin/users", root, "POST", { login: "late", name: "Late", password: "root1234" })).status, 409);
  assert.equal((await request("/admin/nominations", root, "POST", { title: "Late" })).status, 409);
  assert.equal((await request(`/admin/nominations/${n.id}`, root, "DELETE", {})).status, 409);
});

test("concurrent reset requests consume the allowance exactly once", async t => {
  const { users: [a, b, c, d], nominations: [n], state, cast, reset } = await fixture(t);
  assert.equal((await cast(a, n, [b.id, c.id, d.id])).status, 201);
  const responses = await Promise.all([reset(a), reset(a)]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
  const current = await state(a.cookie);
  assert.equal(current.voteResetUsed, true);
  assert.deepEqual(current.votes, []);
  assert.equal((await cast(a, n, [d.id, c.id, b.id])).status, 201);
  assert.equal((await reset(a)).status, 409);
});
