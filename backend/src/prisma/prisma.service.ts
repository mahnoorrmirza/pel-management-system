import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { Prisma, PrismaClient } from "../generated/prisma/client";

export function createPrismaClientOptions(log?: Prisma.LogLevel[]) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL must be configured before connecting to MySQL or MariaDB",
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(databaseUrl);
  } catch {
    throw new Error("DATABASE_URL must be a valid MySQL connection URL");
  }
  if (parsedUrl.protocol !== "mysql:") {
    throw new Error("DATABASE_URL must use the mysql:// scheme");
  }
  parsedUrl.searchParams.set("timezone", "Z");

  return {
    adapter: new PrismaMariaDb(parsedUrl.toString()),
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
