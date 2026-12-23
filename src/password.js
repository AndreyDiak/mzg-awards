export function generatePassword() {
  // 64 characters: each random byte maps evenly to the alphabet.
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), value => alphabet[value & 63]).join("");
}
