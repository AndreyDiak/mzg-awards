import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createPool, initialize } from "../../server/db.js";
import { createApp } from "../../server/app.js";

test("полный цикл премии с реальным PostgreSQL", async (t) => {
  assert.ok(process.env.DATABASE_URL, "Нужен DATABASE_URL");
  const schema = `test_${randomBytes(8).toString("hex")}`;
  const control = createPool(process.env.DATABASE_URL);
  await control.query(`CREATE SCHEMA ${schema}`);
  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.set("options", `-c search_path=${schema}`);
  const pool = createPool(url.toString());
  const config = { rootLogin: "root", rootPassword: "test-root-password-long" };
  const servers = [];
  t.after(async () => {
    await Promise.all(
      servers.map(
        (server) =>
          new Promise((resolve) => {
            server.close(resolve);
            server.closeAllConnections();
          }),
      ),
    );
    await pool.end();
    await control.query(`DROP SCHEMA ${schema} CASCADE`);
    await control.end();
  });
  await Promise.all([initialize(pool, config), initialize(pool, config)]);
  const app = await createApp(pool, { passwordStorageKey: "ab".repeat(32) });
  const server = app.listen(0, "127.0.0.1");
  servers.push(server);
  await once(server, "listening");
  let base = `http://127.0.0.1:${server.address().port}/api`;
  async function request(
    path,
    { method = "GET", body, cookie = "", origin } = {},
  ) {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(origin ? { Origin: origin } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return {
      status: response.status,
      headers: response.headers,
      body: await response.json(),
    };
  }
  async function login(login, password = "test-voter-password-long") {
    const response = await request("/login", {
      method: "POST",
      body: { login, password },
    });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    return response.headers.get("set-cookie").split(";")[0];
  }
  assert.equal((await request("/state")).status, 401);
  assert.equal(
    (
      await request("/login", {
        method: "POST",
        body: { login: "root", password: "wrong" },
      })
    ).status,
    401,
  );
  const rootCookie = await login("ROOT", config.rootPassword);
  const initialState = (await request("/state", { cookie: rootCookie })).body;
  assert.equal((await request("/admin/ceremony")).status, 401);
  assert.equal((await request("/admin/ceremony", { cookie: rootCookie })).status, 409);
  const demo = await request("/admin/rehearsal", { cookie: rootCookie, method: "POST", body: {} });
  assert.equal(demo.status, 200);
  assert.equal(demo.body.simulation, true);
  assert.equal(demo.body.demoParticipants, true);
  assert.equal(demo.body.awards.length, 15);
  assert.equal(new Set(demo.body.awards.map(award => award.userId)).size, 15);
  assert.equal(demo.body.results.reduce((sum, row) => sum + row.points, 0), 1800);
  for (const row of demo.body.results) {
    assert.equal(row.places.length, 3);
    assert.equal(row.places.reduce((sum, count) => sum + count, 0), row.votes);
    assert.equal(row.places[0] * 5 + row.places[1] * 2 + row.places[2], row.points);
  }
  for (const award of demo.body.awards) {
    const row = demo.body.results.find(row => row.nomination_id === award.nominationId && row.candidate_id === award.userId);
    assert.deepEqual(award.supporters.map(people => people.length), row.places);
    assert.equal(new Set(award.supporters.flat()).size, award.supporters.flat().length);
    assert.ok(award.supporters.flat().every(id => demo.body.participants.some(person => person.id === id)));
    assert.ok(!award.supporters.flat().includes(award.userId));
  }
  assert.equal((await pool.query("SELECT count(*)::int AS total FROM users")).rows[0].total, 1);
  assert.equal((await pool.query("SELECT count(*)::int AS total FROM votes")).rows[0].total, 0);

  const rootUser = initialState.user;
  assert.equal((await request("/admin/voting", {
    cookie: rootCookie, method: "PUT", body: { open: false },
  })).status, 404);
  assert.equal(initialState.votingOpen, true);
  assert.deepEqual(
    initialState.nominations.map((nomination) => nomination.title),
    [
      "Помогатор",
      "Участник голодных игр",
      "Открытие года",
      "Человек-атмосфера",
      "Форсаж: Бланковый дрифт",
      "Адвокат игрового народа",
      "МозгоМаньяк",
      "Справедливус МозгоМанский",
      "Мастер дзен-пофигизма",
      "Заботушка",
      "Повелитель времени",
      "Геракл на минималках",
      "Позитивчик 220V",
      "Эстетическое достояние команды",
      "Мистер «Хотя, подождите…»",
    ],
  );
  assert.ok(
    initialState.nominations.every(
      (nomination) =>
        nomination.description.length > 0 && nomination.candidates.length === 0,
    ),
  );
  assert.equal(
    initialState.nominations[0].description,
    "За уникальную способность прийти на помощь в любой ситуации. Человек, которому даже не нужно объяснять, что случилось, — он уже рядом и помогает.",
  );
  assert.equal(
    initialState.nominations[14].description,
    "За гибкость мышления, многогранность взглядов и способность рассмотреть один ответ со всех возможных сторон. Зачитываем! Хотя нет… Хотя, если подумать… Давайте всё-таки зачитаем!",
  );
  await initialize(pool, config);
  assert.equal(
    (await request("/state", { cookie: rootCookie })).body.nominations.length,
    15,
  );
  // The rest of the scenario configures its own nominations in this isolated schema.
  for (const nomination of initialState.nominations) {
    assert.equal(
      (
        await request(`/admin/nominations/${nomination.id}`, {
          cookie: rootCookie,
          method: "DELETE",
          body: {},
        })
      ).status,
      200,
    );
  }
  assert.equal(rootUser.password_hash, undefined);
  assert.equal(
    (await request("/admin/users", { cookie: rootCookie })).body.length,
    1,
  );

  assert.equal(
    (
      await request("/admin/users", {
        method: "POST",
        cookie: rootCookie,
        origin: "https://evil.example",
        body: {},
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("/admin/users", {
        method: "POST",
        cookie: rootCookie,
        body: {
          login: "evil",
          name: "Root",
          password: "test-voter-password-long",
          role: "root",
        },
      })
    ).status,
    400,
  );
  const createVoter = async (login, name) => {
    const response = await request("/admin/users", {
      method: "POST",
      cookie: rootCookie,
      body: { login, name, password: "test-voter-password-long" },
    });
    assert.equal(response.status, 201);
    assert.equal(response.body.password_hash, undefined);
    return response.body;
  };
  const voter = await createVoter("voter", "Участник");
  const second = await createVoter("second", "Второй участник");
  assert.equal(
    (
      await request("/admin/users", {
        method: "POST",
        cookie: rootCookie,
        body: {
          login: "VOTER",
          name: "Дубль",
          password: "test-voter-password-long",
        },
      })
    ).status,
    409,
  );
  const voterCookie = await login("voter");
  const secondCookie = await login("second");
  const removable = await createVoter("removable", "Удаляемый участник");
  const removableCookie = await login("removable");
  const deleteParticipant = (userId, cookie = rootCookie) => request(`/admin/users/${userId}`, { method: "DELETE", cookie });
  assert.equal((await deleteParticipant(removable.id, "")).status, 401);
  assert.equal((await deleteParticipant(removable.id, voterCookie)).status, 403);
  assert.equal((await deleteParticipant(rootUser.id)).status, 404);
  assert.equal((await deleteParticipant(removable.id)).status, 200);
  assert.equal((await request("/state", { cookie: removableCookie })).status, 401);
  assert.equal((await deleteParticipant(removable.id)).status, 404);
  assert.equal((await pool.query("SELECT 1 FROM sessions WHERE user_id = $1", [removable.id])).rowCount, 0);
  assert.equal((await request("/admin/users", { cookie: rootCookie })).body.some(user => user.id === removable.id), false);
  assert.equal(
    (await request("/admin/users", { cookie: voterCookie })).status,
    403,
  );
  assert.equal(
    (await request("/admin/results", { cookie: voterCookie })).status,
    403,
  );
  const nominationResponse = await request("/admin/nominations", {
    method: "POST",
    cookie: rootCookie,
    body: { title: "Команда года", description: "Пробная номинация" },
  });
  assert.equal(nominationResponse.status, 201);
  const nomination = nominationResponse.body;
  const otherNomination = (
    await request("/admin/nominations", {
      method: "POST",
      cookie: rootCookie,
      body: { title: "Другая номинация" },
    })
  ).body;
  const firstCandidate = voter;
  const secondCandidate = second;
  const catalog = (await request("/state", { cookie: rootCookie })).body.nominations;
  for (const item of catalog) {
    assert.deepEqual(item.candidates, [
      { id: voter.id, name: voter.name, avatar: null },
      { id: second.id, name: second.name, avatar: null },
    ]);
  }
  assert.equal((await request(`/admin/nominations/${nomination.id}/candidates`, {
    method: "POST", cookie: rootCookie, body: { name: "Отдельный кандидат" },
  })).status, 404);
  const smallRehearsal = await request("/admin/rehearsal", { cookie: rootCookie, method: "POST", body: {} });
  assert.equal(smallRehearsal.status, 200);
  assert.equal(smallRehearsal.body.demoParticipants, true);
  assert.equal(smallRehearsal.body.participants.length, 4);
  assert.equal(smallRehearsal.body.results.reduce((sum, row) => sum + row.points, 0), 64);
  assert.ok(smallRehearsal.body.awards.every(award => !award.supporters.flat().includes(award.userId)));
  assert.equal((await pool.query("SELECT count(*)::int AS total FROM users WHERE role = 'voter'")).rows[0].total, 2);
  const third = await createVoter("third", "Третий участник");
  const fourth = await createVoter("fourth", "Четвёртый участник");
  const refreshed = (await request("/state", { cookie: rootCookie })).body;
  assert.ok(refreshed.nominations.every(item => item.candidates.some(person => person.id === third.id)));
  const vote = { nominationId: nomination.id, ranking: [firstCandidate.id, third.id, fourth.id] };


  assert.equal(
    (
      await request("/votes", {
        cookie: rootCookie,
        method: "POST",
        body: vote,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("/votes", {
        cookie: voterCookie,
        method: "POST",
        body: { ...vote, ranking: [rootUser.id, secondCandidate.id, third.id] },
      })
    ).status,
    404,
  );
  const race = await Promise.all(
    [second.id, third.id].map((candidateId) =>
      request("/votes", {
        cookie: voterCookie,
        method: "POST",
        body: { ...vote, ranking: [candidateId, candidateId === second.id ? third.id : second.id, fourth.id] },
      }),
    ),
  );
  assert.deepEqual(race.map((response) => response.status).sort(), [201, 409]);
  assert.equal((await deleteParticipant(third.id)).status, 409);
  assert.equal((await deleteParticipant(voter.id)).status, 409);
  assert.equal((await pool.query("SELECT 1 FROM users WHERE id = $1", [third.id])).rowCount, 1);
  const selected =
    race[0].status === 201 ? second.id : third.id;
  assert.equal(
    (await pool.query("SELECT count(*)::int AS count FROM votes")).rows[0]
      .count,
    1,
  );
  assert.deepEqual(
    (await request("/state", { cookie: voterCookie })).body.votes,
    [{ nomination_id: nomination.id, candidate_id: selected, ranking: [selected, selected === second.id ? third.id : second.id, fourth.id] }],
  );
  assert.deepEqual(
    (await request("/state", { cookie: secondCookie })).body.votes,
    [],
  );
  const results = (await request("/admin/results", { cookie: rootCookie }))
    .body;
  assert.equal(results.find((row) => row.nomination_id === nomination.id && row.candidate_id === selected).votes, 1);
  assert.equal(results.find((row) => row.nomination_id === nomination.id && row.candidate_id === selected).points, 5);
  assert.ok(results.filter(row => row.nomination_id === otherNomination.id).every(row => row.votes === 0));
  assert.equal((await request("/admin/ceremony", { cookie: voterCookie })).status, 403);
  const snapshot = (await request("/admin/ceremony", { cookie: rootCookie })).body;
  assert.equal(snapshot.awards.length, 2);
  assert.equal(new Set(snapshot.awards.map(a => a.userId)).size, 2);
  assert.equal(snapshot.totalScore, 5);
  assert.equal(snapshot.complete, false);
  assert.ok(Number.isFinite(Date.parse(snapshot.capturedAt)));
  assert.ok(snapshot.participants.every(person => person.password_hash === undefined));
  assert.deepEqual(snapshot.results, results);
  assert.equal((await request("/admin/rehearsal", { cookie: voterCookie, method: "POST", body: {} })).status, 403);
  const rehearsal = (await request("/admin/rehearsal", { cookie: rootCookie, method: "POST", body: {} })).body;
  assert.equal(rehearsal.simulation, true);
  assert.equal(rehearsal.demoParticipants, false);
  assert.equal(rehearsal.results.reduce((sum, row) => sum + row.points, 0), 64);
  assert.deepEqual((await request("/admin/results", { cookie: rootCookie })).body, results);


  assert.equal((await request("/admin/users", {
    method: "POST", cookie: rootCookie,
    body: { login: "late", name: "Поздний", password: "test-voter-password-long" },
  })).status, 409);


  assert.equal(
    (
      await request(`/admin/nominations/${nomination.id}`, {
        cookie: rootCookie,
        method: "DELETE",
        body: {},
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await request("/admin/nominations", {
        cookie: rootCookie,
        method: "POST",
        body: { title: "Поздняя" },
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await request(`/admin/users/${rootUser.id}`, {
        cookie: rootCookie,
        method: "PATCH",
        body: { active: false },
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await request(`/admin/users/${voter.id}`, {
        cookie: rootCookie,
        method: "PATCH",
        body: { active: false },
      })
    ).status,
    200,
  );
  assert.equal((await request("/state", { cookie: voterCookie })).status, 401);
  assert.equal(
    (
      await request("/login", {
        method: "POST",
        body: { login: "voter", password: "test-voter-password-long" },
      })
    ).status,
    401,
  );
  assert.equal(
    (await request("/admin/results", { cookie: rootCookie })).body.find(
      (row) => row.candidate_id === selected,
    ).votes,
    1,
  );

  assert.equal(
    (
      await request("/votes", {
        cookie: secondCookie,
        method: "POST",
        body: vote,
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await request("/logout", {
        cookie: secondCookie,
        method: "POST",
        body: {},
      })
    ).status,
    200,
  );
  assert.equal((await request("/state", { cookie: secondCookie })).status, 401);
  await initialize(pool, {
    ...config,
    rootPassword: "different-root-password",
  });
  assert.equal(
    (
      await request("/login", {
        method: "POST",
        body: { login: "root", password: "different-root-password" },
      })
    ).status,
    401,
  );
  await login("root", config.rootPassword);
  assert.equal(
    (await pool.query("SELECT count(*)::int AS count FROM votes")).rows[0]
      .count,
    2,
  );
  const restarted = (await createApp(pool, { passwordStorageKey: "ab".repeat(32) })).listen(0, "127.0.0.1");
  servers.push(restarted);
  await once(restarted, "listening");
  base = `http://127.0.0.1:${restarted.address().port}/api`;
  assert.equal((await request("/state", { cookie: rootCookie })).status, 200);
  assert.equal(
    (await request("/admin/users", { cookie: rootCookie })).body.find(
      (user) => user.id === second.id,
    ).votes_count,
    1,
  );
  assert.equal(
    (await pool.query("SELECT count(*)::int AS count FROM schema_migrations"))
      .rows[0].count,
    6,
  );
});
