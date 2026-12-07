// API used by the browser tests: the real Node server (server/app.js) with
// the in-memory repository instead of MariaDB, and a test admin user.
// Playwright starts it on port 3100 and points the Vite proxy at it.
import bcrypt from "bcryptjs";
import { buildApp } from "../../server/app.js";
import { nowAt } from "../../server/posts.js";
import { createMemoryRepository } from "../helpers/memoryRepository.mjs";
import { E2E_ADMIN } from "./e2e-api-server.config.mjs";


const port = Number(process.env.E2E_API_PORT || 3100);
const repository = createMemoryRepository({ clock: () => nowAt("-03:00", new Date()) });
repository.addUser({
  username: E2E_ADMIN.username,
  displayName: "Admin E2E",
  passwordHash: bcrypt.hashSync(E2E_ADMIN.password, 4),
});

// A higher login limit, so repeated local runs against a reused server do not lock out.
const app = await buildApp({
  repository,
  logger: false,
  admin: { loginFailureDelayMs: 0, loginLimit: { limit: 1000, windowMs: 15 * 60 * 1000 } },
});
await app.listen({ port, host: "127.0.0.1" });
