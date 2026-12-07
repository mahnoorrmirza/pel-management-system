import {
  BootstrapAdminService,
  BootstrapConflictError,
} from "./bootstrap-admin.service";
import {
  BootstrapConfigurationError,
  collectBootstrapAdminDetails,
  validateBootstrapPassword,
} from "./bootstrap-admin.config";
import { promptForHiddenPassword } from "./password-prompt";
import { PrismaService } from "../prisma/prisma.service";
import { createInterface } from "node:readline/promises";

async function main(): Promise<void> {
  let prisma: PrismaService | undefined;

  try {
    const details =
      process.stdin.isTTY && process.stdout.isTTY
        ? await collectBootstrapAdminDetails(process.env, async (message) => {
            const terminal = createInterface({
              input: process.stdin,
              output: process.stdout,
            });
            try {
              return await terminal.question(message);
            } finally {
              terminal.close();
            }
          })
        : await collectBootstrapAdminDetails(process.env, async () => {
            throw new BootstrapConfigurationError(
              "Bootstrap details must be set in the environment when running without an interactive terminal.",
            );
          });
    const suppliedPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    const password =
      suppliedPassword && suppliedPassword.length > 0
        ? suppliedPassword
        : await promptForHiddenPassword();
    validateBootstrapPassword(password);

    prisma = new PrismaService();
    const result = await new BootstrapAdminService(prisma).provision({
      ...details,
      password,
    });

    console.info(
      result.changed
        ? "Initial administrator provisioning completed."
        : "Initial administrator is already provisioned; no changes were made.",
    );
  } catch (error) {
    if (
      error instanceof BootstrapConfigurationError ||
      error instanceof BootstrapConflictError
    ) {
      console.error(error.message);
    } else {
      console.error(
        "Administrator provisioning failed. Check database connectivity, migration state, and database permissions.",
      );
    }
    process.exitCode = 1;
  } finally {
    if (prisma) {
      try {
        await prisma.$disconnect();
      } catch {
        console.error("Could not close the bootstrap database connection.");
        process.exitCode = 1;
      }
    }
  }
}

void main();
