import { test } from "node:test";
import assert from "node:assert/strict";
import { generatePassword } from "../src/password.js";

test("generated passwords contain exactly eight usable characters", () => {
  const passwords = Array.from({ length: 100 }, generatePassword);
  for (const password of passwords) assert.match(password, /^[A-Za-z0-9_-]{8}$/);
  assert.ok(new Set(passwords).size > 1);
});
