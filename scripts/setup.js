import { randomBytes } from "node:crypto";
import { appendFileSync, writeFileSync } from "node:fs";

const databasePassword = randomBytes(24).toString("hex");
const rootPassword = randomBytes(24).toString("base64url");
try {
  writeFileSync(
    new URL("../.env", import.meta.url),
    `POSTGRES_DB=mzg_awards
POSTGRES_USER=mzg_awards
POSTGRES_PASSWORD=${databasePassword}
DB_PORT=5544
DATABASE_URL=postgresql://mzg_awards:${databasePassword}@127.0.0.1:5544/mzg_awards
ROOT_LOGIN=root
ROOT_PASSWORD=${rootPassword}
PORT=3002
APP_ORIGIN=http://localhost:5175
SECURE_COOKIES=false
PASSWORD_STORAGE_KEY=${randomBytes(32).toString("hex")}
`,
    { flag: "wx", mode: 0o600 },
  );
  console.log(
    "Создан .env со случайными паролями. Данные входа root — в .env.",
  );
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  process.loadEnvFile();
  if (!process.env.PASSWORD_STORAGE_KEY) {
    appendFileSync(new URL("../.env", import.meta.url), `
PASSWORD_STORAGE_KEY=${randomBytes(32).toString("hex")}
`);
    console.log("Добавлен ключ хранения паролей. Существующие настройки сохранены.");
  } else console.log(".env уже существует, настройки и пароли сохранены.");
}
