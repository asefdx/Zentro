import "dotenv/config";
import { defineConfig, env } from "prisma/config";

// Migrations use the DIRECT connection (port 5432). The running app uses DATABASE_URL (pooled) via the driver adapter.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DIRECT_URL"),
  },
});
