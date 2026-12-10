// npm run db:migrate: creates the blog/admin tables that are missing and
// applies pending changes (MIGRATIONS in server/db.js). Idempotent; it never
// inserts or deletes rows.
import { createPool, migrate, readDbConfig } from "../db.js";

const config = readDbConfig();
if (!config.configured) {
  console.error("Defina DB_HOST, DB_PORT, DB_NAME, DB_USER e DB_PASSWORD.");
  process.exit(1);
}

const pool = createPool(config);
try {
  const { statements, applied } = await migrate(pool);
  const [tables] = await pool.query("SHOW TABLES");
  console.log(`Schema aplicado (${statements} comandos). Tabelas: ${tables.map((row) => Object.values(row)[0]).join(", ")}`);
  console.log(applied.length ? `Migrações aplicadas: ${applied.join("; ")}` : "Nenhuma migração pendente.");
} catch (error) {
  console.error(`Falha na migração: ${error.code ?? ""} ${error.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
