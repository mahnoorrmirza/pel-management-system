import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import * as Joi from "joi";
import { HealthModule } from "./health/health.module";
import { PrismaModule } from "./prisma/prisma.module";
import { AuthModule } from "./auth/auth.module";
import { EmployeesModule } from "./employees/employees.module";
import { RolesModule } from "./roles/roles.module";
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
    .required()
    .custom((value, helpers) => {
      try {
        const databaseUrl = new URL(value);
        if (
          databaseUrl.protocol !== "mysql:" ||
          !databaseUrl.hostname ||
          !databaseUrl.pathname.slice(1)
        ) {
          return helpers.error("string.mysqlUrl");
        }
      } catch {
        return helpers.error("string.mysqlUrl");
      }
      return value;
    })
    .messages({
      "string.mysqlUrl":
        '"{{#label}}" must be a valid mysql:// URL with a host and database name',
    }),
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_TTL_SECONDS: Joi.number().integer().min(60).max(3600).default(900),
}).unknown(true);

export function validateEnvironment(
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
    const sslAccept = databaseUrl.searchParams.get("sslaccept");
    const frontendOrigin = new URL(value.FRONTEND_ORIGIN as string);

    if (sslAccept !== "strict") {
      throw new Error(
        "Invalid environment configuration: production DATABASE_URL must set sslaccept=strict",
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
    RolesModule,
    EmployeesModule,
    StudentsModule,
    DashboardModule,
  ],
})
export class AppModule {}
