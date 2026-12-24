import { assignAwards } from "./assignment.js";
import express from "express";
import { passwordStorage } from "./password-storage.js";
import { join } from "node:path";
import { listProfiles, profileDirectory as defaultProfileDirectory } from "./profiles.js";
import { rateLimit } from "express-rate-limit";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { fileURLToPath } from "node:url";
import { transaction } from "./db.js";
import { hashPassword, verifyPassword } from "./password.js";
import { RANK_LIMIT, RANK_POINTS } from "../shared/voting-rules.js";
import { resultsQuery } from "./results.js";

const cookieName = "mzg_awards_session";
const sessionLifetime = 7 * 86400000;
const digest = (value) => createHash("sha256").update(value).digest("hex");
const publicFields = "id, login, name, role, active, avatar";
const publicUser = ({ id, login, name, role, active, avatar }) => ({
  id,
  login,
  name,
  role,
  active,
  avatar,
});
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function requireValue(condition, message, status = 400) {
  if (!condition) throw new HttpError(status, message);
}
function text(value, max) {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= max
  );
}
function passwordValid(value) {
  return typeof value === "string" && value.length >= 8 && value.length <= 128;
}
function id(value) {
  const parsed = Number(value);
  requireValue(
    /^[1-9]\d*$/.test(String(value)) &&
      Number.isSafeInteger(parsed) &&
      parsed <= 2147483647,
    "Некорректный идентификатор.",
  );
  return parsed;
}
export function allowedOrigin(origin, host, configured) {
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      url.origin === origin &&
      (url.host === host || origin === configured)
    );
  } catch {
    return false;
  }
}
async function editableCatalog(client) {
  const { rows: [settings] } = await client.query("SELECT catalog_locked FROM event_settings WHERE id = 1 FOR UPDATE");
  const votes = await client.query("SELECT 1 FROM votes LIMIT 1");
  requireValue(
    !settings.catalog_locked && !votes.rowCount,
    "После первого голоса состав номинаций и участников зафиксирован.",
    409,
  );
}

export async function createApp(
  pool,
  { origin = "", secureCookies = false, profileDirectory = defaultProfileDirectory, passwordStorageKey = process.env.PASSWORD_STORAGE_KEY } = {},
) {
  const passwords = passwordStorage(passwordStorageKey);
  const app = express();
  const dummyHash = await hashPassword(randomBytes(32).toString("hex"));
  const cookieOptions = {
    httpOnly: true,
    sameSite: "strict",
    secure: secureCookies,
    path: "/",
  };
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("X-Frame-Options", "DENY");
    if (req.path.startsWith("/api/"))
      res.setHeader("Cache-Control", "no-store");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      !allowedOrigin(req.get("origin"), req.get("host"), origin)
    ) {
      return next(new HttpError(403, "Запрос с другого сайта запрещён."));
    }
    next();
  });
  app.use(express.json({ limit: "16kb" }));
  app.use((req, _res, next) => {
    req.body ??= {};
    next();
  });
  app.get("/api/health", async (_req, res) => {
    await pool.query("SELECT 1");
    res.json({ status: "ok" });
  });
  app.use("/api", async (req, _res, next) => {
    const token = req.headers.cookie
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${cookieName}=`))
      ?.slice(cookieName.length + 1);
    if (token && /^[a-f0-9]{64}$/.test(token)) {
      req.tokenHash = digest(token);
      const { rows } = await pool.query(
        `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now() AND u.active`,
        [req.tokenHash],
      );
      req.user = rows[0];
    }
    next();
  });
  app.post(
    "/api/login",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 30,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: { error: "Слишком много попыток. Попробуй через 15 минут." },
    }),
    async (req, res) => {
      const { login, password } = req.body;
      requireValue(
        text(login, 32) &&
          typeof password === "string" &&
          password.length <= 128,
        "Проверь логин и пароль.",
      );
      const {
        rows: [user],
      } = await pool.query("SELECT * FROM users WHERE login = $1", [
        login.trim().toLowerCase(),
      ]);
      const valid = await verifyPassword(
        password,
        user?.password_hash ?? dummyHash,
      );
      requireValue(valid && user?.active, "Неверный логин или пароль.", 401);
      const token = randomBytes(32).toString("hex");
      await transaction(pool, async (client) => {
        // Serializes login with password changes and account deactivation.
        const {
          rows: [current],
        } = await client.query(
          "SELECT active, password_hash FROM users WHERE id = $1 FOR UPDATE",
          [user.id],
        );
        requireValue(
          current?.active && current.password_hash === user.password_hash,
          "Неверный логин или пароль.",
          401,
        );
        await client.query("UPDATE users SET password_encrypted = $1 WHERE id = $2", [
          passwords.encrypt(password, user.login), user.id,
        ]);
        await client.query("DELETE FROM sessions WHERE expires_at <= now()");
        if (req.tokenHash)
          await client.query("DELETE FROM sessions WHERE token_hash = $1", [
            req.tokenHash,
          ]);
        await client.query(
          "INSERT INTO sessions(token_hash, user_id, expires_at) VALUES ($1, $2, $3)",
          [digest(token), user.id, new Date(Date.now() + sessionLifetime)],
        );
      });
      res
        .cookie(cookieName, token, {
          ...cookieOptions,
          maxAge: sessionLifetime,
        })
        .json(publicUser(user));
    },
  );
  app.post("/api/logout", async (req, res) => {
    if (req.tokenHash)
      await pool.query("DELETE FROM sessions WHERE token_hash = $1", [
        req.tokenHash,
      ]);
    res.clearCookie(cookieName, cookieOptions).json({ ok: true });
  });
  app.use("/api", (req, _res, next) =>
    req.user ? next() : next(new HttpError(401, "Сначала войди в аккаунт.")),
  );
  app.get("/api/state", async (req, res) => {
    const { rows: nominations } = await pool.query(
      `SELECT n.*, (SELECT COALESCE(json_agg(json_build_object('id', u.id, 'name', u.name, 'avatar', u.avatar) ORDER BY u.id), '[]') FROM users u WHERE u.role = 'voter') AS candidates FROM nominations n ORDER BY n.id`,
    );
    const { rows: votes } = await pool.query(
      "SELECT nomination_id, candidate_id, array_remove(ARRAY[candidate_id, second_candidate_id, third_candidate_id], NULL) AS ranking FROM votes WHERE user_id = $1 ORDER BY nomination_id",
      [req.user.id],
    );
    const { rows: [settings] } = await pool.query("SELECT catalog_locked FROM event_settings WHERE id = 1");
    res.json({
      user: publicUser(req.user),
      votingOpen: true,
      voteResetUsed: Boolean(req.user.vote_reset_used),
      catalogLocked: settings.catalog_locked,
      nominations,
      votes,
    });
  });
  app.post("/api/votes/reset", async (req, res) => {
    requireValue(req.user.role === "voter", "Сброс доступен только голосующим участникам.", 403);
    await transaction(pool, async client => {
      await client.query("SELECT id FROM event_settings WHERE id = 1 FOR UPDATE");
      const { rows: [user] } = await client.query("SELECT active, vote_reset_used FROM users WHERE id = $1 FOR UPDATE", [req.user.id]);
      requireValue(user?.active, "Аккаунт отключён или удалён.", 403);
      requireValue(!user.vote_reset_used, "Повторное голосование уже использовано. Сброс доступен только один раз.", 409);
      const removed = await client.query("DELETE FROM votes WHERE user_id = $1", [req.user.id]);
      requireValue(removed.rowCount > 0, "Пока нет голосов для отмены.", 409);
      await client.query("UPDATE users SET vote_reset_used = true WHERE id = $1", [req.user.id]);
      await client.query("UPDATE event_settings SET catalog_locked = true WHERE id = 1");
    });
    res.json({ ok: true });
  });
  app.post("/api/votes", async (req, res) => {
    requireValue(
      req.user.role === "voter",
      "Организатор не участвует в голосовании.",
      403,
    );
    const nominationId = id(req.body.nominationId);
    const rawRanking = req.body.ranking;
    requireValue(Array.isArray(rawRanking) && rawRanking.length === RANK_LIMIT,
      "Расставь трёх фаворитов.");
    const ranking = rawRanking.map(value => id(value));
    requireValue(new Set(ranking).size === ranking.length, "Каждый участник может занять только одно место.");
    requireValue(!ranking.includes(req.user.id), "Голосовать за себя нельзя.");
    await transaction(pool, async (client) => {
      await client.query("SELECT id FROM event_settings WHERE id = 1 FOR UPDATE");
      const {
        rows: [current],
      } = await client.query(
        "SELECT active FROM users WHERE id = $1 FOR UPDATE",
        [req.user.id],
      );
      requireValue(current?.active, "Аккаунт отключён или удалён.", 403);
      requireValue(
        (
          await client.query(
            "SELECT id FROM users WHERE id = ANY($1::int[]) AND role = 'voter' AND EXISTS (SELECT 1 FROM nominations WHERE id = $2)",
            [ranking, nominationId],
          )
        ).rowCount === ranking.length,
        "Кандидат в этой номинации не найден.",
        404,
      );
      const result = await client.query(
        "INSERT INTO votes(user_id, nomination_id, candidate_id, second_candidate_id, third_candidate_id) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (user_id, nomination_id) DO NOTHING",
        [req.user.id, nominationId, ranking[0], ranking[1] ?? null, ranking[2] ?? null],
      );
      requireValue(
        result.rowCount,
        "Голос уже принят. Изменить его нельзя.",
        409,
      );
      await client.query("UPDATE event_settings SET catalog_locked = true WHERE id = 1");
    });
    res.status(201).json({ ok: true });
  });
  app.get("/api/profiles/:filename", async (req, res) => {
    const files = await listProfiles(profileDirectory);
    requireValue(files.includes(req.params.filename), "Фотография не найдена.", 404);
    res.sendFile(join(profileDirectory, req.params.filename));
  });
  app.use("/api/admin", (req, _res, next) =>
    req.user.role === "root"
      ? next()
      : next(new HttpError(403, "Доступ только организатору.")),
  );
  app.get("/api/admin/profiles", async (_req, res) => {
    res.json(await listProfiles(profileDirectory));
  });
  app.get("/api/admin/users/:id/password", async (req, res) => {
    const { rows: [user] } = await pool.query("SELECT login, password_encrypted FROM users WHERE id = $1", [id(req.params.id)]);
    requireValue(user, "Пользователь не найден.", 404);
    requireValue(user.password_encrypted, "Для этого аккаунта задай новый пароль.", 409);
    res.json({ password: passwords.decrypt(user.password_encrypted, user.login) });
  });
  app.put("/api/admin/users/:id/password", async (req, res) => {
    const userId = id(req.params.id);
    const { password } = req.body;
    requireValue(passwordValid(password), "Пароль: 8–128 символов.");
    const hash = await hashPassword(password);
    await transaction(pool, async client => {
      const { rows: [user] } = await client.query("SELECT login FROM users WHERE id = $1 FOR UPDATE", [userId]);
      requireValue(user, "Пользователь не найден.", 404);
      await client.query("UPDATE users SET password_hash = $1, password_encrypted = $2 WHERE id = $3", [hash, passwords.encrypt(password, user.login), userId]);
      // Keep the organizer's current session when changing their own password.
      await client.query("DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2", [userId, req.tokenHash]);
    });
    res.json({ ok: true });
  });
  app.put("/api/admin/users/:id/avatar", async (req, res) => {
    const userId = id(req.params.id);
    const { avatar } = req.body;
    requireValue(avatar === null || (typeof avatar === "string" && (await listProfiles(profileDirectory)).includes(avatar)), "Выбери фотографию из списка.");
    const { rows: [user] } = await pool.query(
      `UPDATE users SET avatar = $1 WHERE id = $2 RETURNING ${publicFields}`,
      [avatar, userId],
    );
    requireValue(user, "Пользователь не найден.", 404);
    res.json(user);
  });
  app.get("/api/admin/users", async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT ${publicFields}, (password_encrypted IS NOT NULL) AS password_available, (SELECT count(*)::int FROM votes v WHERE v.user_id = users.id) AS votes_count FROM users ORDER BY id`,
    );
    res.json(rows);
  });
  app.post("/api/admin/users", async (req, res) => {
    const { login, name, password } = req.body;
    requireValue(
      typeof login === "string" && /^[a-zA-Z0-9_-]{2,32}$/.test(login),
      "Логин: 2–32 латинских символа, цифры, _ или -.",
    );
    requireValue(text(name, 80), "Имя обязательно, до 80 символов.");
    requireValue(passwordValid(password), "Пароль: 8–128 символов.");
    requireValue(
      req.body.role === undefined || req.body.role === "voter",
      "Через панель можно создавать только голосующих.",
    );
    const passwordHash = await hashPassword(password);
    const user = await transaction(pool, async (client) => {
      await editableCatalog(client);
      const { rows: [team] } = await client.query("SELECT count(*)::int AS total FROM users WHERE role = 'voter'");
      requireValue(team.total < 15, "В команде уже 15 участников.", 409);
      return (await client.query(
        `INSERT INTO users(login, name, password_hash, role, password_encrypted) VALUES ($1, $2, $3, 'voter', $4) RETURNING ${publicFields}`,
        [login.toLowerCase(), name.trim(), passwordHash, passwords.encrypt(password, login.toLowerCase())],
      )).rows[0];
    });
    res.status(201).json(user);
  });
  app.delete("/api/admin/users/:id", async (req, res) => {
    const userId = id(req.params.id);
    await transaction(pool, async client => {
      await editableCatalog(client);
      const result = await client.query("DELETE FROM users WHERE id = $1 AND role = 'voter' RETURNING id", [userId]);
      requireValue(result.rowCount, "Участник не найден. Организатора удалить нельзя.", 404);
    });
    res.json({ ok: true });
  });
  app.patch("/api/admin/users/:id", async (req, res) => {
    const userId = id(req.params.id);
    requireValue(
      typeof req.body.active === "boolean",
      "Укажи статус аккаунта.",
    );
    await transaction(pool, async (client) => {
      const result = await client.query(
        "UPDATE users SET active = $1 WHERE id = $2 AND role <> 'root' RETURNING id",
        [req.body.active, userId],
      );
      requireValue(
        result.rowCount,
        "Пользователь не найден или является root.",
        404,
      );
      await client.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
    });
    res.json({ ok: true });
  });
  app.post("/api/admin/nominations", async (req, res) => {
    const { title, description = "" } = req.body;
    requireValue(
      text(title, 120) &&
        typeof description === "string" &&
        description.length <= 1000,
      "Название обязательно, до 120 символов; описание — до 1000.",
    );
    const nomination = await transaction(pool, async (client) => {
      await editableCatalog(client);
      return (
        await client.query(
          "INSERT INTO nominations(title, description) VALUES ($1, $2) RETURNING *",
          [title.trim(), description.trim()],
        )
      ).rows[0];
    });
    res.status(201).json(nomination);
  });
  app.delete("/api/admin/nominations/:id", async (req, res) => {
    const nominationId = id(req.params.id);
    await transaction(pool, async (client) => {
      await editableCatalog(client);
      requireValue(
        (
          await client.query("DELETE FROM nominations WHERE id = $1", [
            nominationId,
          ])
        ).rowCount,
        "Номинация не найдена.",
        404,
      );
    });
    res.json({ ok: true });
  });
  async function ceremonySnapshot(rehearsal = false) {
    return transaction(pool, async client => {
      await client.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const { rows: nominations } = await client.query("SELECT id, title, description FROM nominations ORDER BY id");
      const { rows: participants } = await client.query("SELECT id, name, avatar FROM users WHERE role = 'voter' ORDER BY id");
      requireValue(nominations.length > 0 && nominations.length <= 15,
        "Для награждения нужны от 1 до 15 номинаций.", 409);
      let demoParticipants = false;
      const minimumParticipants = Math.max(nominations.length, RANK_LIMIT + 1);
      if (rehearsal && participants.length < minimumParticipants) {
        demoParticipants = true;
        const profiles = await listProfiles(profileDirectory);
        const usedPhotos = new Set(participants.map(person => person.avatar));
        const available = profiles.filter(photo => !usedPhotos.has(photo));
        let index = 0;
        while (participants.length < minimumParticipants) {
          const photo = available[index];
          participants.push({ id: -index-1, name: photo ? photo.replace(/\.[^.]+$/, "") : `Участник ${index+1}`, avatar: photo || null });
          index++;
        }
      }
      requireValue(participants.length >= nominations.length,
        "Для награждения нужно не меньше участников, чем номинаций: одна награда на человека.", 409);
      let results;
      let ballots = [];
      if (rehearsal) {
        results = nominations.flatMap(nomination => {
          const totals = participants.map(() => ({ votes: 0, points: 0, places: Array(RANK_LIMIT).fill(0) }));
          for (let i = 0; i < participants.length; i++) {
            const available = participants.map((_, index) => index).filter(index => index !== i);
            const ranking = [];
            for (const [rank, points] of RANK_POINTS.entries()) {
              const [index] = available.splice(randomInt(available.length), 1);
              ranking.push(participants[index].id);
              totals[index].votes++;
              totals[index].points += points;
              totals[index].places[rank]++;
            }
            ballots.push({ user_id: participants[i].id, nomination_id: nomination.id, ranking });
          }
          return participants.map((person, i) => ({ nomination_id: nomination.id, candidate_id: person.id, name: person.name, avatar: person.avatar, ...totals[i] }));
        });
      } else {
        ({ rows: results } = await client.query(resultsQuery));
        ({ rows: ballots } = await client.query(
          "SELECT user_id, nomination_id, array_remove(ARRAY[candidate_id, second_candidate_id, third_candidate_id], NULL) AS ranking FROM votes ORDER BY user_id, nomination_id"
        ));
      }
      const assignment = assignAwards(nominations, participants, results);
      const awards = assignment.awards.map(award => ({ ...award,
        supporters: RANK_POINTS.map((_, rank) => ballots
          .filter(ballot => ballot.nomination_id === award.nominationId && ballot.ranking[rank] === award.userId)
          .map(ballot => ballot.user_id)),
      }));
      const castVotes = ballots.length;
      return { ...assignment, awards, nominations, participants, results,
        capturedAt: new Date().toISOString(), complete: castVotes === nominations.length * participants.length,
        simulation: rehearsal, demoParticipants };
    });
  }
  app.get("/api/admin/ceremony", async (_req, res) => res.json(await ceremonySnapshot()));
  app.post("/api/admin/rehearsal", async (_req, res) => res.json(await ceremonySnapshot(true)));
  app.get("/api/admin/results", async (_req, res) => {
    const { rows } = await pool.query(
      resultsQuery,
    );
    res.json(rows);
  });
  app.use("/api", (_req, _res, next) =>
    next(new HttpError(404, "Маршрут не найден.")),
  );
  app.use(express.static(fileURLToPath(new URL("../dist/", import.meta.url))));
  app.use((error, _req, res, _next) => {
    if (error.code === "23505")
      return res
        .status(409)
        .json({ error: "Такой логин уже существует." });
    const status =
      error instanceof HttpError
        ? error.status
        : error.type === "entity.parse.failed"
          ? 400
          : error.status === 413
            ? 413
            : 500;
    if (status === 500) console.error(error);
    res
      .status(status)
      .json({
        error:
          status === 500
            ? "Ошибка сервера. Попробуй позже."
            : status === 400 && !(error instanceof HttpError)
              ? "Некорректный JSON."
              : status === 413
                ? "Слишком большой запрос."
                : error.message,
      });
  });
  return app;
}
