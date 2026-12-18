import "dotenv/config";
import { defineConfig } from "prisma/config";

// Migrations use the DIRECT connection (port 5432). The running app uses DATABASE_URL (pooled) via the driver adapter.
// `prisma generate` (run by `npm install`) does not need a database, so a missing DIRECT_URL must not break
// a fresh install or a build server. Commands that do connect (migrate, seed) fail with Prisma's own message.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DIRECT_URL,
  },
});
