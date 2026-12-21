import { createPool, initialize } from "./db.js";
import { createApp } from "./app.js";

const pool = createPool(process.env.DATABASE_URL);
pool.on("error", (error) =>
  console.error("Ошибка соединения с PostgreSQL:", error.message),
);
try {
  await initialize(pool, {
    rootLogin: process.env.ROOT_LOGIN ?? "root",
    rootPassword: process.env.ROOT_PASSWORD,
  });
  const app = await createApp(pool, {
    origin: process.env.APP_ORIGIN,
    secureCookies: process.env.SECURE_COOKIES === "true",
  });
  const port = Number(process.env.PORT ?? 3002);
  const server = app.listen(port, "0.0.0.0", () =>
    console.log(`МЗГ Премия: http://localhost:${port}`),
  );
  function shutdown() {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  }
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
} catch (error) {
  console.error("Не удалось запустить приложение:", error.message);
  await pool.end();
  process.exitCode = 1;
}
