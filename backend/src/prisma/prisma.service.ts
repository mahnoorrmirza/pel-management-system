import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../generated/prisma/client";

export function createPrismaClientOptions(log?: Prisma.LogLevel[]) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL must be configured before connecting to PostgreSQL",
    );
  }

  return {
    adapter: new PrismaPg({ connectionString: databaseUrl }),
    log:
      log ??
      (process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"]),
  };
}

export function createPrismaClient(log: Prisma.LogLevel[] = []): PrismaClient {
  return new PrismaClient(createPrismaClientOptions(log));
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super(createPrismaClientOptions());
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
