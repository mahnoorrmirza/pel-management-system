import dotenv from 'dotenv';
dotenv.config({ path: '.env.development', override: true });
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations-mysql',
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
