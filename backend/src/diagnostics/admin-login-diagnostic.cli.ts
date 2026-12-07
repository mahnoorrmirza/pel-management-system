import { isEmail } from "class-validator";
import { createInterface } from "node:readline/promises";
import type { PrismaClient } from "../generated/prisma/client";
import { promptForHiddenPassword } from "../bootstrap/password-prompt";
import { createPrismaClient } from "../prisma/prisma.service";
import { AdminLoginDiagnosticService } from "./admin-login-diagnostic.service";

const OUTPUT_KEYS = [
  ["organizationExists", "ORGANIZATION_EXISTS"],
  ["organizationActive", "ORGANIZATION_ACTIVE"],
  ["userExistsInOrganization", "USER_EXISTS_IN_ORGANIZATION"],
  ["userActive", "USER_ACTIVE"],
  ["userDeactivatedAtIsNull", "USER_DEACTIVATED_AT_NULL"],
  ["hasOrganizationScopedAdminRole", "ORGANIZATION_SCOPED_ADMIN_ROLE"],
] as const;

async function main(): Promise<void> {
  let prisma: PrismaClient | undefined;

  try {
    const args = process.argv.slice(2);
    const findAdmin = args.includes("--find-admin");
    if (
      args.some(
        (argument) =>
          argument !== "--check-password" && argument !== "--find-admin",
      ) ||
      args.length > 1
    ) {
      console.error(
        "Usage: npm run diagnose:admin-login [-- --check-password | --find-admin]",
      );
      process.exitCode = 1;
      return;
    }
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
      console.error(
        "The administrator diagnostic requires an interactive terminal.",
      );
      process.exitCode = 1;
      return;
    }

    prisma = createPrismaClient([]);
    const diagnostic = new AdminLoginDiagnosticService(prisma);
    if (findAdmin) {
      const admins = await diagnostic.findOrganizationAdmins("pak-euro-links");
      if (admins.length === 0) {
        console.info("No administrator account was found.");
      } else {
        admins.forEach(({ email, status }, index) => {
          console.info(
            `ADMINISTRATOR ${index + 1}: email=${email} status=${status}`,
          );
        });
      }
      return;
    }

    const terminal = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    let email: string;
    let organizationSlug: string;
    try {
      email = (await terminal.question("Administrator email: "))
        .trim()
        .toLowerCase();
      organizationSlug = (await terminal.question("Organization slug: "))
        .trim()
        .toLowerCase();
    } finally {
      terminal.close();
    }

    if (
      !isEmail(email) ||
      email.length > 254 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(organizationSlug)
    ) {
      console.error("Enter a valid administrator email and organization slug.");
      process.exitCode = 1;
      return;
    }

    const checkPassword = args.includes("--check-password");
    const password = checkPassword
      ? await promptForHiddenPassword(
          "Password to verify (input hidden): ",
          "Password verification requires an interactive terminal.",
        )
      : undefined;

    const result = await diagnostic.diagnose({
      email,
      organizationSlug,
      ...(password === undefined ? {} : { password }),
    });

    for (const [key, outputKey] of OUTPUT_KEYS) {
      console.info(`${outputKey}=${result[key]}`);
    }
    if (checkPassword) {
      console.info(`PASSWORD_MATCH=${result.passwordMatch === true}`);
    }
  } catch {
    console.error(
      "Administrator diagnostic failed. Check local configuration and database connectivity.",
    );
    process.exitCode = 1;
  } finally {
    if (prisma) {
      try {
        await prisma.$disconnect();
      } catch {
        console.error("Could not close the diagnostic database connection.");
        process.exitCode = 1;
      }
    }
  }
}

void main();
