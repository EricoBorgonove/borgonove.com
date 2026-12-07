import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

// .env.production is versioned and baked into the public JavaScript.
const entries = fs
  .readFileSync(new URL("../.env.production", import.meta.url), "utf8")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("#"))
  .map((line) => line.split("=", 2));

test(".env.production traz a Site Key do Turnstile", () => {
  const key = Object.fromEntries(entries).VITE_TURNSTILE_SITE_KEY;
  assert.match(key ?? "", /^0x[0-9A-Za-z_-]{10,}$/);
});

test(".env.production só tem variáveis públicas VITE_ (nada de segredo)", () => {
  for (const [name, value] of entries) {
    assert.match(name, /^VITE_/, name);
    assert.doesNotMatch(name, /SECRET|PASS|TOKEN|KEY_PRIVATE/i, name);
    // Turnstile secret keys start with 0x and are much longer than site keys.
    assert.ok((value ?? "").length < 40, name);
  }
});
