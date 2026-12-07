-- CreateEnum
CREATE TYPE "StudentStatus" AS ENUM (
    'New enquiry',
    'In progress',
    'Offer received',
    'Visa approved',
    'On hold'
);

-- CreateTable
CREATE TABLE "Student" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "reference" VARCHAR(32) NOT NULL,
    "fullName" VARCHAR(200) NOT NULL,
    "email" CITEXT NOT NULL,
    "phone" VARCHAR(40) NOT NULL,
    "dateOfBirth" DATE NOT NULL,
    "city" VARCHAR(120) NOT NULL,
    "educationLevel" VARCHAR(120) NOT NULL,
    "previousQualification" VARCHAR(300) NOT NULL,
    "academicScore" VARCHAR(100) NOT NULL,
    "intendedDestination" VARCHAR(120) NOT NULL,
    "intendedDegree" VARCHAR(120) NOT NULL,
    "preferredSubject" VARCHAR(200) NOT NULL,
    "assignedEmployeeId" UUID,
    "status" "StudentStatus" NOT NULL DEFAULT 'New enquiry',
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Student_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentAcademicRecord" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "qualification" VARCHAR(250) NOT NULL,
    "institution" VARCHAR(250),
    "fieldOfStudy" VARCHAR(200),
    "result" VARCHAR(100) NOT NULL,
    "completedAt" DATE,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "StudentAcademicRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Student_organizationId_reference_key"
    ON "Student"("organizationId", "reference");
CREATE UNIQUE INDEX "Student_id_organizationId_key"
    ON "Student"("id", "organizationId");
CREATE INDEX "Student_organizationId_status_createdAt_idx"
    ON "Student"("organizationId", "status", "createdAt");
CREATE INDEX "Student_organizationId_intendedDestination_idx"
    ON "Student"("organizationId", "intendedDestination");
CREATE INDEX "Student_organizationId_educationLevel_idx"
    ON "Student"("organizationId", "educationLevel");
CREATE INDEX "Student_organizationId_assignedEmployeeId_idx"
    ON "Student"("organizationId", "assignedEmployeeId");
CREATE INDEX "Student_organizationId_fullName_idx"
    ON "Student"("organizationId", "fullName");
CREATE INDEX "StudentAcademicRecord_organizationId_studentId_idx"
    ON "StudentAcademicRecord"("organizationId", "studentId");

-- AddForeignKey
ALTER TABLE "Student"
    ADD CONSTRAINT "Student_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Student"
    ADD CONSTRAINT "Student_assignedEmployeeId_organizationId_fkey"
    FOREIGN KEY ("assignedEmployeeId", "organizationId")
    REFERENCES "User"("id", "organizationId")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StudentAcademicRecord"
    ADD CONSTRAINT "StudentAcademicRecord_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StudentAcademicRecord"
    ADD CONSTRAINT "StudentAcademicRecord_studentId_organizationId_fkey"
    FOREIGN KEY ("studentId", "organizationId")
    REFERENCES "Student"("id", "organizationId")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- Add student permissions, then grant them to existing organization admin roles.
INSERT INTO "Permission" (
    "id", "key", "name", "description", "createdAt", "updatedAt"
) VALUES
    (
        'f50c3cb6-2a7f-4ec5-89d4-b78f974fe920',
        'students.view',
        'View students',
        'View student records in the organization.',
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        '6a8a8947-1411-49f7-8ddd-1837609e054b',
        'students.manage',
        'Manage students',
        'Create and update student records in the organization.',
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    )
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("id", "roleId", "permissionId", "createdAt")
SELECT
    md5("Role"."id"::text || "Permission"."id"::text)::uuid,
    "Role"."id",
    "Permission"."id",
    CURRENT_TIMESTAMP
FROM "Role"
JOIN "Permission"
    ON "Permission"."key" IN ('students.view', 'students.manage')
WHERE "Role"."key" = 'admin'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
