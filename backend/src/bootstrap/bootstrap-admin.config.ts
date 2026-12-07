import { isEmail } from "class-validator";

export interface BootstrapAdminDetails {
  organizationName: string;
  organizationSlug: string;
  adminEmail: string;
  adminFirstName: string;
  adminLastName: string;
}

export interface BootstrapAdminInput extends BootstrapAdminDetails {
  password: string;
}

export class BootstrapConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BootstrapConfigurationError";
  }
}

const REQUIRED_FIELDS = [
  {
    key: "BOOTSTRAP_ORGANIZATION_NAME",
    prompt: "Organization name: ",
  },
  {
    key: "BOOTSTRAP_ORGANIZATION_SLUG",
    prompt: "Organization slug: ",
  },
  {
    key: "BOOTSTRAP_ADMIN_EMAIL",
    prompt: "Administrator email: ",
  },
  {
    key: "BOOTSTRAP_ADMIN_FIRST_NAME",
    prompt: "Administrator first name: ",
  },
  {
    key: "BOOTSTRAP_ADMIN_LAST_NAME",
    prompt: "Administrator last name: ",
  },
] as const;

export function getMissingBootstrapFields(
  environment: NodeJS.ProcessEnv,
): (typeof REQUIRED_FIELDS)[number][] {
  return REQUIRED_FIELDS.filter(({ key }) => {
    const value = environment[key];
    return typeof value !== "string" || value.trim().length === 0;
  });
}

export function readBootstrapAdminDetails(
  environment: NodeJS.ProcessEnv,
): BootstrapAdminDetails {
  const missing = getMissingBootstrapFields(environment).map(({ key }) => key);

  if (missing.length > 0) {
    throw new BootstrapConfigurationError(
      `Missing required bootstrap configuration: ${missing.join(", ")}`,
    );
  }

  const organizationName = environment.BOOTSTRAP_ORGANIZATION_NAME!.trim();
  const organizationSlug = environment
    .BOOTSTRAP_ORGANIZATION_SLUG!.trim()
    .toLowerCase();
  const adminEmail = environment.BOOTSTRAP_ADMIN_EMAIL!.trim().toLowerCase();
  const adminFirstName = environment.BOOTSTRAP_ADMIN_FIRST_NAME!.trim();
  const adminLastName = environment.BOOTSTRAP_ADMIN_LAST_NAME!.trim();

  if (organizationName.length > 200) {
    throw new BootstrapConfigurationError(
      "BOOTSTRAP_ORGANIZATION_NAME must be at most 200 characters.",
    );
  }

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(organizationSlug)) {
    throw new BootstrapConfigurationError(
      "BOOTSTRAP_ORGANIZATION_SLUG must contain lowercase letters, numbers, and single hyphens only.",
    );
  }

  if (adminEmail.length > 254 || !isEmail(adminEmail)) {
    throw new BootstrapConfigurationError(
      "BOOTSTRAP_ADMIN_EMAIL must be a valid email address.",
    );
  }

  if (adminFirstName.length > 100 || adminLastName.length > 100) {
    throw new BootstrapConfigurationError(
      "Administrator first and last names must be at most 100 characters.",
    );
  }

  return {
    organizationName,
    organizationSlug,
    adminEmail,
    adminFirstName,
    adminLastName,
  };
}

export async function collectBootstrapAdminDetails(
  environment: NodeJS.ProcessEnv,
  prompt: (message: string) => Promise<string>,
): Promise<BootstrapAdminDetails> {
  const promptEnvironment: NodeJS.ProcessEnv = { ...environment };
  for (const field of getMissingBootstrapFields(environment)) {
    promptEnvironment[field.key] = await prompt(field.prompt);
  }
  return readBootstrapAdminDetails(promptEnvironment);
}

export function validateBootstrapPassword(password: string): void {
  if (password.length < 12 || password.length > 128) {
    throw new BootstrapConfigurationError(
      "The administrator password must be between 12 and 128 characters.",
    );
  }
}
