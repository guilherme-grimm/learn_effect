import { PgClient } from "@effect/sql-pg";
import { Config } from "effect";

export const DbLive = PgClient.layerConfig({
  url: Config.Redacted("DATABASE_URL"),
});
