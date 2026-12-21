import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// A separate server key keeps the recoverable copy out of the database backup.
export function passwordStorage(hexKey) {
  if (!/^[a-f0-9]{64}$/i.test(hexKey ?? ""))
    throw new Error("PASSWORD_STORAGE_KEY: нужен ключ из 64 hex-символов. Выполни npm run setup.");
  const key = Buffer.from(hexKey, "hex");
  return {
    encrypt(password, login) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from(login));
      const ciphertext = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
      return JSON.stringify({ v: 1, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: ciphertext.toString("base64") });
    },
    decrypt(value, login) {
      const record = JSON.parse(value);
      if (record.v !== 1) throw new Error("Неизвестный формат сохранённого пароля.");
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(record.iv, "base64"));
      decipher.setAAD(Buffer.from(login));
      decipher.setAuthTag(Buffer.from(record.tag, "base64"));
      return Buffer.concat([decipher.update(Buffer.from(record.data, "base64")), decipher.final()]).toString("utf8");
    },
  };
}
