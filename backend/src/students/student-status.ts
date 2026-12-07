import { Transform } from "class-transformer";
import { StudentStatus } from "../generated/prisma/client";

export const STUDENT_STATUS_LABELS: Record<StudentStatus, string> = {
  [StudentStatus.NEW_ENQUIRY]: "New enquiry",
  [StudentStatus.IN_PROGRESS]: "In progress",
  [StudentStatus.OFFER_RECEIVED]: "Offer received",
  [StudentStatus.VISA_APPROVED]: "Visa approved",
  [StudentStatus.ON_HOLD]: "On hold",
};

const STUDENT_STATUS_BY_LABEL = new Map(
  Object.entries(STUDENT_STATUS_LABELS).map(([value, label]) => [label, value]),
);

export function normalizeStudentStatus(value: unknown): unknown {
  return typeof value === "string"
    ? (STUDENT_STATUS_BY_LABEL.get(value) ?? value)
    : value;
}

export function StudentStatusTransform(): PropertyDecorator {
  return Transform(({ value }) => normalizeStudentStatus(value));
}
