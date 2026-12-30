import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  pgPool: Pool | undefined;
};

const useProdDb = process.env.DB_TARGET === "prod";
const connectionString = useProdDb
  ? process.env.DATABASE_URL_PROD || ""
  : process.env.DATABASE_URL || "";

if (useProdDb && !connectionString) {
  throw new Error(
    "DB_TARGET=prod requiere configurar DATABASE_URL_PROD en .env.local (External Database URL de Render)."
  );
}

const requiresSsl =
  useProdDb ||
  process.env.DATABASE_SSL === "true" ||
  connectionString.includes("sslmode=require") ||
  connectionString.includes(".render.com");

const pool =
  globalForPrisma.pgPool ??
  new Pool({
    connectionString,
    ...(requiresSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.pgPool = pool;

const adapter = new PrismaPg(pool);

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
