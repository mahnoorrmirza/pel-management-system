import * as Joi from "joi";

export const environmentSchema = Joi.object({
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
  UPLOAD_DIR: Joi.string().allow("").optional(),
  MAX_UPLOAD_SIZE_BYTES: Joi.number()
    .integer()
    .min(1024)
    .max(50 * 1024 * 1024)
    .optional(),
  SMTP_HOST: Joi.string().allow("").optional(),
  SMTP_PORT: Joi.number().port().default(587),
  SMTP_SECURE: Joi.string().valid("true", "false", "1", "0", "").optional(),
  SMTP_USER: Joi.string().allow("").optional(),
  SMTP_PASS: Joi.string().allow("").optional(),
  SMTP_FROM: Joi.string().allow("").optional(),
  PASSWORD_RESET_URL_BASE: Joi.string()
    .uri({ scheme: ["http", "https"] })
    .allow("")
    .optional(),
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
    const uploadDir = typeof value.UPLOAD_DIR === "string" ? value.UPLOAD_DIR.trim() : "";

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

    const smtpHost = typeof value.SMTP_HOST === "string" ? value.SMTP_HOST.trim() : "";
    if (smtpHost) {
      const missingSmtp = ["SMTP_USER", "SMTP_PASS", "SMTP_FROM"].filter(
        (key) => typeof value[key] !== "string" || !(value[key] as string).trim(),
      );
      if (missingSmtp.length > 0) {
        throw new Error(
          `Invalid environment configuration: SMTP_HOST is set but missing ${missingSmtp.join(", ")}`,
        );
      }
    }

    const resetBase =
      typeof value.PASSWORD_RESET_URL_BASE === "string"
        ? value.PASSWORD_RESET_URL_BASE.trim()
        : "";
    if (resetBase && new URL(resetBase).protocol !== "https:") {
      throw new Error(
        "Invalid environment configuration: production PASSWORD_RESET_URL_BASE must use HTTPS",
      );
    }

    if (uploadDir) {
      const normalized = uploadDir.replaceAll("\\", "/");
      const isAbsolute = normalized.startsWith("/") || /^[a-zA-Z]:\//.test(normalized);
      if (!isAbsolute) {
        throw new Error(
          "Invalid environment configuration: production UPLOAD_DIR must be an absolute path outside the public web root",
        );
      }
      if (/(^|\/)(public_html|www|htdocs)(\/|$)/i.test(normalized)) {
        throw new Error(
          "Invalid environment configuration: production UPLOAD_DIR must not be inside a public web root",
        );
      }
    }
  }

  return value;
}
