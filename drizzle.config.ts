import { defineConfig } from "drizzle-kit";

export default defineConfig({
  out: "./migrations",
  schema: "./src/worker/db/schema.ts",
  dialect: "sqlite",
});
