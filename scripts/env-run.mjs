import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const [, , target = "local", mode = "dev", ...extraArgs] = process.argv;

if (!["local", "prod"].includes(target)) {
  console.error(`Target inválido: "${target}". Usa "local" o "prod".`);
  process.exit(1);
}

function readEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const result = {};
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    result[key] = val;
  }
  return result;
}

const rootDir = process.cwd();
const fileEnv = {
  ...readEnvFile(path.join(rootDir, ".env")),
  ...readEnvFile(path.join(rootDir, ".env.local")),
};

const env = {
  ...process.env,
  DB_TARGET: target,
  NEXT_PUBLIC_DB_TARGET: target,
};

if (target === "prod") {
  const prodUrl = env.DATABASE_URL_PROD || fileEnv.DATABASE_URL_PROD || "";
  if (!prodUrl) {
    console.error("\n❌ Falta DATABASE_URL_PROD en tu archivo .env.local\n");
    console.error("Cómo obtenerla en 10 segundos:");
    console.error("  1. Entra a Render → ecommerce-db → Connect → pestaña External");
    console.error('  2. Pégala en .env.local así: DATABASE_URL_PROD="postgresql://..."');
    console.error("  3. Vuelve a ejecutar: npm run dev:prod-db\n");
    process.exit(1);
  }

  if (/@dpg-[^./@]+[:/]/.test(prodUrl) && !prodUrl.includes(".render.com")) {
    console.error("\n❌ Pegaste la Internal Database URL de Render en DATABASE_URL_PROD.\n");
    console.error(
      "Desde tu PC debes usar la External Database URL (termina en .oregon-postgres.render.com/ecommerce_db)."
    );
    console.error("En Render → ecommerce-db → Connect → pestaña External.\n");
    process.exit(1);
  }

  env.DATABASE_URL_PROD = prodUrl;
  console.log(
    "\n🟠 MODO LOCAL + BD REAL (RENDER) → http://localhost:3000 (conectado a PostgreSQL de Render)\n"
  );
} else if (mode === "dev") {
  console.log(
    "\n🟢 MODO LOCAL → http://localhost:3000 (conectado a PostgreSQL local)\n"
  );
}

let entryScript;
let args;

if (mode === "dev") {
  entryScript = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");
  args = [entryScript, "dev", ...extraArgs];
} else if (mode === "prisma") {
  entryScript = path.join(rootDir, "node_modules", "prisma", "build", "index.js");
  args = [entryScript, ...extraArgs, "--config", "prisma7.config.ts"];
} else {
  console.error(`Modo inválido: "${mode}". Usa "dev" o "prisma".`);
  process.exit(1);
}

const child = spawn(process.execPath, args, {
  stdio: "inherit",
  env,
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
