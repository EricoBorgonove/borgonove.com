// Runs after `vite build`: fails the build when the Turnstile site key did
// not reach the JavaScript in dist/, so the contact form never ships without
// its captcha. The key is resolved the way Vite does it for production:
// .env.production, overridden by a non-empty VITE_TURNSTILE_SITE_KEY.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assetsDir = path.join(root, "dist", "assets");

function fail(message) {
  console.error(`[turnstile] ${message}`);
  process.exit(1);
}

const key = loadEnv("production", root, "VITE_").VITE_TURNSTILE_SITE_KEY ?? "";
if (!key) {
  fail(
    "VITE_TURNSTILE_SITE_KEY vazia. Defina-a em .env.production; uma variável de ambiente vazia com esse nome anula o arquivo.",
  );
}
if (!fs.existsSync(assetsDir)) fail("dist/assets não existe: rode vite build antes.");

const found = fs
  .readdirSync(assetsDir)
  .filter((name) => name.endsWith(".js"))
  .some((name) => fs.readFileSync(path.join(assetsDir, name), "utf8").includes(key));
if (!found) fail(`a Site Key ${key} não está em nenhum JavaScript de dist/assets.`);

console.log(`[turnstile] Site Key ${key} presente em dist/assets.`);
