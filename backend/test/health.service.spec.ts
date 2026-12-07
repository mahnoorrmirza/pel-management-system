import assert from "node:assert/strict";
import { test } from "node:test";
import { ServiceUnavailableException } from "@nestjs/common";
import { PrismaService } from "../src/prisma/prisma.service";
import { HealthService } from "../src/health/health.service";

test("health check reports API and database availability", async () => {
  const prisma = {
    $queryRaw: async () => [{ "?column?": 1 }],
  } as unknown as PrismaService;
  const service = new HealthService(prisma);

  const result = await service.check();

  assert.equal(result.status, "ok");
  assert.equal(result.database, "connected");
  assert.ok(Number.isFinite(Date.parse(result.timestamp)));
});

test("health check returns unavailable when the database query fails", async () => {
  const prisma = {
    $queryRaw: async () => {
      throw new Error("connection refused");
    },
  } as unknown as PrismaService;
  const service = new HealthService(prisma);

  await assert.rejects(
    service.check(),
    (error: unknown) =>
      error instanceof ServiceUnavailableException && error.getStatus() === 503,
  );
});
