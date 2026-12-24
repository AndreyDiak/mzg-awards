import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, writeFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPool, initialize } from "../../server/db.js";
import { createApp } from "../../server/app.js";

test("root назначает фото из папки, остальные только видят; выбор сохраняется", async t => {
  const schema = `test_${randomBytes(8).toString("hex")}`;
  const control = createPool(process.env.DATABASE_URL);
  await control.query(`CREATE SCHEMA ${schema}`);
  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.set("options", `-c search_path=${schema}`);
  const pool = createPool(url.toString());
  const directory = await mkdtemp(join(tmpdir(), "mzg-profiles-"));
  let server;
  t.after(async () => {
    if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    await pool.end();
    await control.query(`DROP SCHEMA ${schema} CASCADE`);
    await control.end();
    await rm(directory, { recursive: true, force: true });
  });
  const photo = "Ира portrait.png";
  const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64");
  await writeFile(join(directory, photo), image);
  await writeFile(join(directory, "ignored.svg"), "<svg/>");
  await symlink(join(directory, photo), join(directory, "link.png"));
  const config = { rootLogin: "root", rootPassword: "test-root-password-long" };
  await initialize(pool, config);
  const app = await createApp(pool, { profileDirectory: directory, passwordStorageKey: "ab".repeat(32) });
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
  const password = "test-voter-password-long";
  const voter = await (await request("/admin/users", root, "POST", { login: "voter", name: "Ира", password })).json();
  const second = await (await request("/admin/users", root, "POST", { login: "second", name: "Второй", password })).json();
  const third = await (await request("/admin/users", root, "POST", { login: "third", name: "Третий", password })).json();
  const fourth = await (await request("/admin/users", root, "POST", { login: "fourth", name: "Четвёртый", password })).json();
  const cookie = await login("voter", password);
  const photoPath = `/profiles/${encodeURIComponent(photo)}`;
  assert.equal((await request(photoPath)).status, 401);
  assert.equal((await request("/admin/profiles")).status, 401);
  assert.equal((await request("/admin/profiles", cookie)).status, 403);
  assert.deepEqual(await (await request("/admin/profiles", root)).json(), [photo]);
  const endpoint = `/admin/users/${voter.id}/avatar`;
  assert.equal((await request(endpoint, cookie, "PUT", { avatar: photo })).status, 403);
  for (const avatar of ["../outside.png", "absent.png", "ignored.svg", "link.png", 1, ""]) {
    assert.equal((await request(endpoint, root, "PUT", { avatar })).status, 400);
  }
  assert.equal((await request(endpoint, root, "PUT", {})).status, 400);
  assert.equal((await request("/admin/users/2147483647/avatar", root, "PUT", { avatar: photo })).status, 404);
  assert.equal((await request(endpoint, root, "PUT", { avatar: photo })).status, 200);
  const fetched = await request(photoPath, cookie);
  assert.equal(fetched.status, 200);
  assert.match(fetched.headers.get("content-type"), /^image\/png/);
  assert.deepEqual(Buffer.from(await fetched.arrayBuffer()), image);
  assert.equal((await request("/profiles/ignored.svg", cookie)).status, 404);
  assert.equal((await request("/profiles/link.png", cookie)).status, 404);
  let state = await (await request("/state", cookie)).json();
  assert.equal(state.user.avatar, photo);
  assert.equal(state.nominations[0].candidates.find(user => user.id === voter.id).avatar, photo);
  assert.equal((await (await request("/admin/users", root)).json()).find(user => user.id === voter.id).avatar, photo);
  assert.equal((await (await request("/admin/results", root)).json()).find(user => user.candidate_id === voter.id).avatar, photo);
  assert.equal((await request(`/admin/users/${rootUser.id}/avatar`, root, "PUT", { avatar: photo })).status, 200);
  assert.equal((await (await request("/state", root)).json()).user.avatar, photo);
  await request("/admin/voting", root, "PUT", { open: true });
  assert.equal((await request("/votes", cookie, "POST", { nominationId: state.nominations[0].id, ranking: [second.id, third.id, fourth.id] })).status, 201);
  assert.equal((await request(endpoint, root, "PUT", { avatar: null })).status, 200);
  assert.equal((await request(endpoint, root, "PUT", { avatar: photo })).status, 200);
  await initialize(pool, config);
  const freshCookie = await login("voter", password);
  state = await (await request("/state", freshCookie)).json();
  assert.equal(state.user.avatar, photo);
  assert.equal(state.votes.length, 1);
  // New files become selectable without restarting or rebuilding.
  await writeFile(join(directory, "new.webp"), image);
  assert.ok((await (await request("/admin/profiles", root)).json()).includes("new.webp"));
});
