import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "../server/password.js";
import { allowedOrigin } from "../server/app.js";

test("пароли проверяются по хешу с отдельной случайной солью", async () => {
  const first = await hashPassword("a long test password");
  const second = await hashPassword("a long test password");
  assert.notEqual(first, second);
  assert.equal(await verifyPassword("a long test password", first), true);
  assert.equal(await verifyPassword("another password", first), false);
});

test("запросы разрешены только со своего сайта и заданного origin", () => {
  assert.equal(allowedOrigin(undefined, "localhost:3002", ""), true);
  assert.equal(
    allowedOrigin("http://localhost:3002", "localhost:3002", ""),
    true,
  );
  assert.equal(
    allowedOrigin(
      "http://localhost:5175",
      "localhost:3002",
      "http://localhost:5175",
    ),
    true,
  );
  for (const origin of [
    "null",
    "https://evil.example",
    "http://localhost:3002.evil.example",
    "file://localhost:3002",
    "http://localhost:3002/path",
  ]) {
    assert.equal(allowedOrigin(origin, "localhost:3002", ""), false);
  }
});
