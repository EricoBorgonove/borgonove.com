// npm run admin:create -- --username <usuario> [--name "Nome exibido"]
//
// Creates the admin user, or changes the password of an existing one (and
// ends its open sessions). The password is read from a hidden prompt, or
// from ADMIN_PASSWORD when there is no terminal. It is never printed,
// logged or written to a file.
import { parseArgs } from "node:util";
import { checkNewPassword, hashPassword } from "../auth.js";
import { createPool, createRepository, readDbConfig } from "../db.js";

function promptHidden(question) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    let value = "";
    // Echo goes off before the prompt shows, so nothing typed is displayed.
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();
    stdout.write(question);

    function done(error) {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener("data", onData);
      stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    }

    function onData(chunk) {
      for (const char of chunk) {
        if (char === "\r" || char === "\n" || char === "\u0004") return done();
        if (char === "\u0003") return done(new Error("Cancelado."));
        if (char === "\u007f" || char === "\b") value = value.slice(0, -1);
        else value += char;
      }
    }
    stdin.on("data", onData);
  });
}

async function readPassword() {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  if (!process.stdin.isTTY) {
    throw new Error("Sem terminal interativo: rode com -it ou defina ADMIN_PASSWORD só para este comando.");
  }
  const first = await promptHidden("Senha: ");
  const second = await promptHidden("Repita a senha: ");
  if (first !== second) throw new Error("As senhas não conferem.");
  return first;
}

async function main() {
  const { values } = parseArgs({
    options: { username: { type: "string" }, name: { type: "string" } },
  });
  const username = (values.username ?? process.env.ADMIN_USERNAME ?? "").trim();
  if (!/^[A-Za-z0-9._@-]{3,80}$/.test(username)) {
    throw new Error("Informe --username (3 a 80 caracteres: letras, números, . _ @ -).");
  }
  const newName = (values.name ?? process.env.ADMIN_DISPLAY_NAME ?? "").trim().slice(0, 120);

  const config = readDbConfig();
  if (!config.configured) throw new Error("Defina DB_HOST, DB_PORT, DB_NAME, DB_USER e DB_PASSWORD.");

  const password = await readPassword();
  const problem = checkNewPassword(password);
  if (problem) throw new Error(problem);

  const pool = createPool(config);
  try {
    const repository = createRepository(pool);
    const existing = await repository.findUserByUsername(username);
    // Without --name, a password change keeps the current display name.
    const displayName = newName || existing?.display_name || username;
    const result = await repository.saveUser({
      username: existing?.username ?? username,
      displayName,
      passwordHash: await hashPassword(password),
    });
    const user = await repository.findUserByUsername(username);
    await repository.deleteUserSessions(user.id);
    console.log(result === "created" ? `Usuário ${user.username} criado.` : `Senha de ${user.username} alterada; sessões abertas encerradas.`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
