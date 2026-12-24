import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createPool, initialize } from "../../server/db.js";
import { createApp } from "../../server/app.js";
import { hashPassword } from "../../server/password.js";
import { resultsQuery } from "../../server/results.js";

async function database(t) {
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
  return pool;
}

test("ranked ballots require exactly three favorites and tally 5/2/1 everywhere", async t => {
  const pool = await database(t);
  await initialize(pool, { rootLogin: "root", rootPassword: "root1234" });
  const app = await createApp(pool, { passwordStorageKey: "ab".repeat(32) });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const request = async (path, cookie = "", method = "GET", body) => {
    const response = await fetch(base + path, { method, headers: { Cookie: cookie, "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, headers: response.headers, body: await response.json() };
  };
  const login = async login => {
    const response = await request("/login", "", "POST", { login, password: "root1234" });
    assert.equal(response.status, 200);
    return response.headers.get("set-cookie").split(";")[0];
  };
  const root = await login("root");
  const rootId = (await request("/state", root)).body.user.id;
  const users = [];
  for (const loginName of ["aa", "bb", "cc", "dd"]) {
    const created = await request("/admin/users", root, "POST", { login: loginName, name: loginName, password: "root1234" });
    assert.equal(created.status, 201);
    users.push({ ...created.body, cookie: await login(loginName) });
  }
  const nominations = (await request("/state", root)).body.nominations;
  for (const nomination of nominations.slice(3)) assert.equal((await request(`/admin/nominations/${nomination.id}`, root, "DELETE", {})).status, 200);
  const [a, b, c, d] = users;
  const [n1, n2, n3] = nominations;
  const cast = (cookie, ranking, nominationId = n1.id) => request("/votes", cookie, "POST", { nominationId, ranking });
  assert.equal((await cast("", [a.id])).status, 401);
  assert.equal((await cast(root, [a.id])).status, 403);
  for (const ranking of [[], null, {}, [a.id], [a.id, b.id], [a.id, a.id, b.id], [a.id, b.id, c.id, d.id], [a.id, b.id, null], [a.id, b.id, 0], [a.id, b.id, 1.5], [a.id, b.id, "abc"]]) {
    assert.equal((await cast(a.cookie, ranking)).status, 400, JSON.stringify(ranking));
  }
  for (const ranking of [[a.id, b.id, c.id], [b.id, a.id, c.id], [b.id, c.id, a.id], [b.id, c.id, String(a.id)]]) {
    const response = await cast(a.cookie, ranking);
    assert.equal(response.status, 400);
    assert.match(response.body.error, /за себя/);
  }
  assert.equal((await cast(a.cookie, [b.id, c.id, rootId])).status, 404);
  assert.equal((await cast(a.cookie, [b.id, c.id, 2147483647])).status, 404);
  assert.equal((await cast(a.cookie, [b.id, c.id, d.id], 2147483647)).status, 404);
  assert.equal((await request("/votes", a.cookie, "POST", { nominationId: n1.id, candidateId: a.id })).status, 400);
  assert.equal((await pool.query("SELECT count(*)::int AS total FROM votes")).rows[0].total, 0);

  assert.equal((await cast(a.cookie, [b.id, c.id, d.id])).status, 201);
  const saved = (await request("/state", a.cookie)).body.votes[0];
  assert.deepEqual(saved.ranking, [b.id, c.id, d.id]);
  let results = (await request("/admin/results", root)).body.filter(row => row.nomination_id === n1.id);
  assert.deepEqual(users.map(user => results.find(row => row.candidate_id === user.id).points), [0, 5, 2, 1]);
  assert.deepEqual(users.map(user => results.find(row => row.candidate_id === user.id).places), [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]]);
  assert.equal((await cast(a.cookie, [d.id, c.id, b.id])).status, 409);
  assert.deepEqual((await request("/state", a.cookie)).body.votes[0], saved);
  assert.equal((await cast(b.cookie, [c.id, a.id, d.id])).status, 201);
  assert.equal((await cast(c.cookie, [d.id, b.id, a.id])).status, 201);
  assert.equal((await cast(d.cookie, [a.id, b.id, c.id])).status, 201);
  results = (await request("/admin/results", root)).body.filter(row => row.nomination_id === n1.id);
  assert.deepEqual(users.map(user => results.find(row => row.candidate_id === user.id).points), [8, 9, 8, 7]);
  assert.deepEqual(users.map(user => results.find(row => row.candidate_id === user.id).places), [[1, 1, 1], [1, 2, 0], [1, 1, 1], [1, 0, 2]]);
  assert.equal(results[0].candidate_id, b.id);
  assert.equal(results.find(row => row.candidate_id === b.id).votes, 3);
  assert.equal((await request("/admin/ceremony", root)).body.complete, false);

  const race = await Promise.all([cast(a.cookie, [b.id, c.id, d.id], n2.id), cast(a.cookie, [b.id, c.id, d.id], n2.id)]);
  assert.deepEqual(race.map(response => response.status).sort(), [201, 409]);
  for (const user of users) {
    const ranking = users.filter(candidate => candidate.id !== user.id).map(candidate => candidate.id);
    if (user !== a) assert.equal((await cast(user.cookie, ranking, n2.id)).status, 201);
    assert.equal((await cast(user.cookie, ranking, n3.id)).status, 201);
  }
  const snapshot = (await request("/admin/ceremony", root)).body;
  assert.equal(snapshot.complete, true); // Completion counts submitted ballots, not points or choices.
  assert.equal(snapshot.totalScore, 32);
  const award = snapshot.awards.find(row => row.nominationId === n1.id);
  assert.equal(award.userId, c.id); // The assigned winner can differ from the local points leader.
  assert.deepEqual(snapshot.results.find(row => row.nomination_id === n1.id && row.candidate_id === award.userId).places, [1, 1, 1]);
  assert.deepEqual(award.supporters, [[b.id], [a.id], [d.id]]);
  for (const item of snapshot.awards) {
    const row = snapshot.results.find(row => row.nomination_id === item.nominationId && row.candidate_id === item.userId);
    assert.deepEqual(item.supporters.map(people => people.length), row.places);
    assert.equal(new Set(item.supporters.flat()).size, item.supporters.flat().length);
    assert.ok(!item.supporters.flat().includes(item.userId));
  }
  const ownState = (await request("/state", a.cookie)).body;
  assert.equal(ownState.awards, undefined);
  assert.equal(ownState.nominations[0].supporters, undefined);
  assert.deepEqual(snapshot.results, (await request("/admin/results", root)).body);
  assert.equal(snapshot.results.reduce((sum, row) => sum + row.points, 0), 96);
  assert.equal((await pool.query("SELECT count(*)::int AS total FROM votes")).rows[0].total, 12);
  await initialize(pool, { rootLogin: "root", rootPassword: "root1234" });
  assert.deepEqual((await request("/state", a.cookie)).body.votes[0], saved);
});

test("upgrade keeps old single votes as first-place choices", async t => {
  const pool = await database(t);
  await pool.query("CREATE TABLE schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
  for (const name of ["001_initial.sql", "002_nomination_catalog.sql", "003_shared_participants.sql", "004_user_avatars.sql", "005_saved_passwords.sql"]) {
    await pool.query(await readFile(new URL(`../../server/migrations/${name}`, import.meta.url), "utf8"));
    await pool.query("INSERT INTO schema_migrations(name) VALUES ($1)", [name]);
  }
  const { rows: [user] } = await pool.query("INSERT INTO users(login, name, password_hash, role) VALUES ('old', 'Старый участник', $1, 'voter') RETURNING id", [await hashPassword("old12345")]);
  const { rows: [nomination] } = await pool.query("SELECT id FROM nominations ORDER BY id LIMIT 1");
  await pool.query("INSERT INTO votes(user_id, nomination_id, candidate_id) VALUES ($1, $2, $1)", [user.id, nomination.id]);
  for (let i = 0; i < 2; i++) await initialize(pool, { rootLogin: "root", rootPassword: "root1234" });
  const { rows: [vote] } = await pool.query("SELECT * FROM votes");
  assert.equal(vote.candidate_id, user.id);
  assert.equal(vote.second_candidate_id, null);
  assert.equal(vote.third_candidate_id, null);
  const { rows: results } = await pool.query(resultsQuery);
  const result = results.find(row => row.nomination_id === nomination.id);
  assert.equal(result.points, 5);
  assert.deepEqual(result.places, [1, 0, 0]);
});
