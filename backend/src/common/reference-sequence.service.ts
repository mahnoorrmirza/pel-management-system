import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client";

export type SequenceEntity = "student" | "lead" | "application";

const PREFIX_BY_ENTITY: Record<SequenceEntity, string> = {
  student: "PEL",
  lead: "ENQ",
  application: "APP",
};

@Injectable()
export class ReferenceSequenceService {
  async next(
    transaction: Prisma.TransactionClient,
    organizationId: string,
    entity: SequenceEntity,
  ): Promise<string> {
    const organizations = await transaction.$queryRaw<{ id: string }[]>`
      SELECT id
      FROM Organization
      WHERE id = ${organizationId}
      FOR UPDATE
    `;
    if (organizations.length === 0) {
      throw new NotFoundException("Organization not found");
    }

    const year = new Date().getUTCFullYear();
    const label = PREFIX_BY_ENTITY[entity];
    const prefix = `${label}-${year}-`;
    const nextYearPrefix = `${label}-${year + 1}-`;

    let existing: { reference: string }[] = [];
    if (entity === "student") {
      existing = await transaction.student.findMany({
        where: { organizationId, reference: { gte: prefix, lt: nextYearPrefix } },
        select: { reference: true },
      });
    } else if (entity === "lead") {
      existing = await transaction.lead.findMany({
        where: { organizationId, reference: { gte: prefix, lt: nextYearPrefix } },
        select: { reference: true },
      });
    } else {
      existing = await transaction.application.findMany({
        where: { organizationId, reference: { gte: prefix, lt: nextYearPrefix } },
        select: { reference: true },
      });
    }

    const pattern = new RegExp(`^${label}-${year}-(\\d+)$`);
    const maxSequence = existing.reduce((highest, { reference }) => {
      const match = pattern.exec(reference);
      return match ? Math.max(highest, Number(match[1])) : highest;
    }, 0);

    return `${prefix}${String(maxSequence + 1).padStart(4, "0")}`;
  }
}
