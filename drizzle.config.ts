import { defineConfig, type Config } from 'drizzle-kit';

export const config: Config = {
  schema: './src/+rime.generated/schema.server.ts',
  out: './storage/sqlite',
  strict: false,
  dialect: 'sqlite',
  dbCredentials: {
    url: './storage/sqlite/audience.sqlite'
  }
};

export default defineConfig(config);
