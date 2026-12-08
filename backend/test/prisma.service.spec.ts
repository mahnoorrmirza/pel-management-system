import assert from "node:assert/strict";
import { test } from "node:test";
import { NestFactory } from "@nestjs/core";
import {
  createPrismaClientOptions,
  PrismaService,
} from "../src/prisma/prisma.service";
import { PrismaModule } from "../src/prisma/prisma.module";

const TEST_DATABASE_URL = "mysql://test:test@localhost:3306/test";

async function withEnvironment<T>(
  values: Record<string, string | undefined>,
  callback: () => T | Promise<T>,
): Promise<T> {
  const previous = new Map(
    Object.keys(values).map((key) => [key, process.env[key]]),
  );
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  try {
    return await callback();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

test("PrismaService constructor has no injectable arguments", () => {
  assert.equal(PrismaService.length, 0);
});

test("Nest can resolve PrismaService from PrismaModule without extra providers", async () => {
  await withEnvironment(
    { DATABASE_URL: TEST_DATABASE_URL, NODE_ENV: "production" },
    async () => {
      const application = await NestFactory.createApplicationContext(
        PrismaModule,
        { logger: false },
      );
      try {
        const prisma = application.get(PrismaService);
        assert.equal(typeof prisma.$disconnect, "function");
      } finally {
        await application.close();
      }
    },
  );
});

test("default Prisma logging follows the runtime environment", async () => {
  await withEnvironment(
    { DATABASE_URL: TEST_DATABASE_URL, NODE_ENV: "development" },
    () => {
      assert.deepEqual(createPrismaClientOptions().log, ["warn", "error"]);
    },
  );
  await withEnvironment(
    { DATABASE_URL: TEST_DATABASE_URL, NODE_ENV: "production" },
    () => {
      assert.deepEqual(createPrismaClientOptions().log, ["error"]);
    },
  );
});

test("CLI clients can explicitly disable Prisma logging", () => {
  return withEnvironment(
    { DATABASE_URL: TEST_DATABASE_URL, NODE_ENV: "development" },
    () => {
      assert.deepEqual(createPrismaClientOptions([]).log, []);
    },
  );
});

test("Prisma client configuration requires DATABASE_URL", () => {
  return withEnvironment({ DATABASE_URL: undefined }, () => {
    assert.throws(
      () => createPrismaClientOptions(),
      /DATABASE_URL must be configured/,
    );
  });
});

test("Prisma client configuration rejects PostgreSQL URLs", () => {
  return withEnvironment(
    { DATABASE_URL: "postgresql://test:test@localhost:5432/test" },
    () => {
      assert.throws(
        () => createPrismaClientOptions(),
        /DATABASE_URL must use the mysql:\/\/ scheme/,
      );
    },
  );
});
