import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import * as Joi from "joi";
import { HealthModule } from "./health/health.module";
import { PrismaModule } from "./prisma/prisma.module";
import { AuthModule } from "./auth/auth.module";
import { EmployeesModule } from "./employees/employees.module";
import { StudentsModule } from "./students/students.module";
import { DashboardModule } from "./dashboard/dashboard.module";

const environmentSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid("development", "test", "production")
    .default("development"),
  PORT: Joi.number().port().default(3000),
  FRONTEND_ORIGIN: Joi.string()
    .uri({ scheme: ["http", "https"] })
    .required(),
  DATABASE_URL: Joi.string()
    .uri({ scheme: ["postgres", "postgresql"] })
    .required(),
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_TTL_SECONDS: Joi.number().integer().min(60).max(3600).default(900),
}).unknown(true);

function validateEnvironment(
  environment: Record<string, unknown>,
): Record<string, unknown> {
  const { error, value } = environmentSchema.validate(environment, {
    abortEarly: false,
    convert: true,
  });

  if (error) {
    throw new Error(`Invalid environment configuration: ${error.message}`);
  }

  if (value.NODE_ENV === "production") {
    const databaseUrl = new URL(value.DATABASE_URL as string);
    const sslMode = databaseUrl.searchParams.get("sslmode");
    const frontendOrigin = new URL(value.FRONTEND_ORIGIN as string);

    if (!["require", "verify-ca", "verify-full"].includes(sslMode ?? "")) {
      throw new Error(
        "Invalid environment configuration: production DATABASE_URL must set sslmode=require, verify-ca, or verify-full",
      );
    }

    if (frontendOrigin.protocol !== "https:") {
      throw new Error(
        "Invalid environment configuration: production FRONTEND_ORIGIN must use HTTPS",
      );
    }
  }

  return value;
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [`.env.${process.env.NODE_ENV ?? "development"}`, ".env"],
      validate: validateEnvironment,
    }),
    PrismaModule,
    HealthModule,
    AuthModule,
    EmployeesModule,
    StudentsModule,
    DashboardModule,
  ],
})
export class AppModule {}
