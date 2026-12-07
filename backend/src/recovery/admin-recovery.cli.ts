import { createInterface } from "node:readline/promises";
import {
  BootstrapConfigurationError,
  validateBootstrapPassword,
} from "../bootstrap/bootstrap-admin.config";
import type { PrismaClient } from "../generated/prisma/client";
import { promptForHiddenPassword } from "../bootstrap/password-prompt";
import { createPrismaClient } from "../prisma/prisma.service";
import {
  AdminRecoveryError,
  AdminRecoveryService,
  normalizeRecoveryEmail,
} from "./admin-recovery.service";

const ORGANIZATION_SLUG = "pak-euro-links";
const CONFIRMATION_PHRASE = "RECOVER ADMIN";

async function ask(question: string): Promise<string> {
  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    return await terminal.question(question);
  } finally {
    terminal.close();
  }
}

async function main(): Promise<void> {
  let prisma: PrismaClient | undefined;

  try {
    if (process.argv.length > 2) {
      console.error("Usage: npm run recover:admin");
      process.exitCode = 1;
      return;
    }
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
      console.error("Administrator recovery requires an interactive terminal.");
      process.exitCode = 1;
      return;
    }

    prisma = createPrismaClient([]);
    const recovery = new AdminRecoveryService(prisma);
    const administrators =
      await recovery.listOrganizationAdmins(ORGANIZATION_SLUG);

    if (administrators.length === 0) {
      console.info("No administrator account was found; no changes were made.");
      return;
    }

    administrators.forEach(({ email, status }, index) => {
      console.info(`${index + 1}. ${email} (${status})`);
    });

    let selectedIndex = 0;
    if (administrators.length > 1) {
      const selection = Number(
        (await ask("Select the administrator number to recover: ")).trim(),
      );
      if (
        !Number.isInteger(selection) ||
        selection < 1 ||
        selection > administrators.length
      ) {
        throw new AdminRecoveryError(
          "Invalid administrator selection; no changes were made.",
        );
      }
      selectedIndex = selection - 1;
    }
    const selectedAdministrator = administrators[selectedIndex];

    const newEmail = normalizeRecoveryEmail(
      await ask("New administrator email: "),
    );
    await recovery.assertEmailAvailable(
      ORGANIZATION_SLUG,
      selectedAdministrator.id,
      newEmail,
    );

    const password = await promptForHiddenPassword(
      "New administrator password (input hidden): ",
      "Password entry requires an interactive terminal.",
    );
    const passwordConfirmation = await promptForHiddenPassword(
      "Confirm new administrator password (input hidden): ",
      "Password confirmation requires an interactive terminal.",
    );
    if (password !== passwordConfirmation) {
      throw new AdminRecoveryError(
        "Password entries do not match; no changes were made.",
      );
    }
    validateBootstrapPassword(password);

    const confirmation = await ask(
      `Type ${CONFIRMATION_PHRASE} to commit the recovery: `,
    );
    if (confirmation.trim() !== CONFIRMATION_PHRASE) {
      throw new AdminRecoveryError(
        "Recovery cancelled; no account changes were made.",
      );
    }

    const result = await recovery.recover({
      organizationSlug: ORGANIZATION_SLUG,
      userId: selectedAdministrator.id,
      email: newEmail,
      password,
      confirmationPhrase: CONFIRMATION_PHRASE,
    });
    console.info(
      `Administrator recovery completed. Active sessions revoked: ${result.sessionsRevoked}.`,
    );
  } catch (error) {
    if (
      error instanceof AdminRecoveryError ||
      error instanceof BootstrapConfigurationError
    ) {
      console.error(error.message);
    } else {
      console.error(
        "Administrator recovery failed. Check database connectivity; no credentials were displayed.",
      );
    }
    process.exitCode = 1;
  } finally {
    if (prisma) {
      try {
        await prisma.$disconnect();
      } catch {
        console.error("Could not close the recovery database connection.");
        process.exitCode = 1;
      }
    }
  }
}

void main();
