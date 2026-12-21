import { readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export const profileDirectory = fileURLToPath(new URL("../assets/profiles/", import.meta.url));

export async function listProfiles(directory = profileDirectory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  return entries.filter(entry => entry.isFile() && /\.(jpe?g|png|webp|avif|gif)$/i.test(entry.name))
    .map(entry => entry.name).sort((a, b) => a.localeCompare(b, "ru", { numeric: true }));
}
