import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { Reflector } from "@nestjs/core";
import { Prisma, StudentStatus } from "../src/generated/prisma/client";
import { REQUIRED_PERMISSIONS_KEY } from "../src/auth/decorators/require-permissions.decorator";
import { PermissionsGuard } from "../src/auth/guards/permissions.guard";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import { CreateStudentDto } from "../src/students/dto/create-student.dto";
import { ListStudentsQueryDto } from "../src/students/dto/list-students-query.dto";
import { UpdateStudentDto } from "../src/students/dto/update-student.dto";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { ReferenceSequenceService } from "../src/common/reference-sequence.service";
import { StudentsController } from "../src/students/students.controller";
import { StudentsService } from "../src/students/students.service";
import { PrismaService } from "../src/prisma/prisma.service";

function createStudentsService(prisma: PrismaService): StudentsService {
  return new StudentsService(
    prisma,
    new AccessScopeService(prisma),
    new ReferenceSequenceService(),
  );
}

const organizationId = "5a941e88-9a02-430a-b257-84af84b5257f";
const actorId = "143ca303-67a4-4f4f-91e8-47d1e4d8793c";
const studentId = "ab89d8ce-66d5-4db4-b33c-50be0ddb225f";
const employeeId = "98c3f161-47af-4f42-8a7b-8dd1f1246125";

const actor: AuthenticatedUser = {
  id: actorId,
  organizationId,
  email: "admin@example.com",
  firstName: "Admin",
  lastName: "User",
  phone: null,
  roles: [{ id: "role-id", key: "admin", name: "Administrator" }],
  permissions: ["students.view", "students.manage"],
  sessionId: "c26840bd-c296-4b19-8061-d5c64c995007",
};

const studentRecord = {
  id: studentId,
  organizationId,
  reference: "PEL-2026-0003",
  fullName: "Ayesha Khan",
  email: "ayesha@example.test",
  phone: "Not provided (sample)",
  dateOfBirth: new Date("2002-04-18T00:00:00.000Z"),
  city: "Lahore",
  educationLevel: "Bachelor’s",
  previousQualification: "BBA, University of the Punjab",
  academicScore: "3.62 CGPA",
  intendedDestination: "United Kingdom",
  intendedDegree: "Master’s",
  preferredSubject: "Business Analytics",
  assignedEmployeeId: employeeId,
  assignedEmployee: {
    id: employeeId,
    firstName: "Sara",
    lastName: "Ahmed",
    email: "sara@example.test",
  },
  status: StudentStatus.NEW_ENQUIRY,
  notes: null,
  createdAt: new Date("2026-11-12T00:00:00.000Z"),
  updatedAt: new Date("2026-11-12T00:00:00.000Z"),
  academicHistory: [],
};

function createRequestContext(user: AuthenticatedUser) {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
    getHandler: () => StudentsController.prototype.create,
    getClass: () => StudentsController,
  } as never;
}

test("student creation generates a serialized organization-unique reference and audits the record", async () => {
  const calls: {
    lockQuery?: string;
    lockValues?: unknown[];
    studentData?: Record<string, unknown>;
    referenceWhere?: unknown;
    academicData?: unknown;
    auditData?: Record<string, unknown>;
    assigneeWhere?: unknown;
  } = {};
  const year = new Date().getUTCFullYear();
  const transaction = {
    $queryRaw: async (query: TemplateStringsArray, ...values: unknown[]) => {
      calls.lockQuery = query.join("$parameter");
      calls.lockValues = values;
      return [{ id: organizationId }];
    },
    user: {
      findFirst: async ({ where }: { where: unknown }) => {
        calls.assigneeWhere = where;
        return { id: employeeId };
      },
    },
    student: {
      findMany: async ({
        where,
      }: {
        where: unknown;
      }) => {
        calls.referenceWhere = where;
        return [
          { reference: `PEL-${year}-0002` },
          { reference: `PEL-${year}-0001` },
        ];
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.studentData = data;
        return { id: studentId };
      },
      findFirstOrThrow: async () => ({
        ...studentRecord,
        reference: `PEL-${year}-0003`,
        dateOfBirth: new Date("2002-04-18T00:00:00.000Z"),
        academicHistory: [
          {
            id: "academic-record-id",
            qualification: "Bachelor of Business Administration",
            institution: "University of the Punjab",
            fieldOfStudy: "Business",
            result: "3.62 CGPA",
            completedAt: new Date("2024-06-01T00:00:00.000Z"),
          },
        ],
      }),
    },
    studentAcademicRecord: {
      createMany: async ({ data }: { data: unknown }) => {
        calls.academicData = data;
        return { count: 1 };
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.auditData = data;
        return {};
      },
    },
  };
  const prisma = {
    customFieldDefinition: { findMany: async () => [] },
    $transaction: async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
  } as unknown as PrismaService;
  const service = createStudentsService(prisma);

  const response = await service.create(
    actor,
    plainToInstance(CreateStudentDto, {
      fullName: " Ayesha Khan ",
      email: " AYESHA@EXAMPLE.TEST ",
      phone: "Not provided (sample)",
      dateOfBirth: "2002-04-18",
      city: "Lahore",
      educationLevel: "Bachelor’s",
      previousQualification: "BBA, University of the Punjab",
      academicScore: "3.62 CGPA",
      intendedDestination: "United Kingdom",
      intendedDegree: "Master’s",
      preferredSubject: "Business Analytics",
      assignedEmployeeId: employeeId,
      academicHistory: [
        {
          qualification: "Bachelor of Business Administration",
          institution: "University of the Punjab",
          fieldOfStudy: "Business",
          result: "3.62 CGPA",
          completedAt: "2024-06-01",
        },
      ],
    }),
  );

  assert.match(calls.lockQuery ?? "", /FOR UPDATE/);
  assert.deepEqual(calls.lockValues, [organizationId]);
  assert.match(
    calls.studentData?.reference as string,
    new RegExp(`^PEL-${year}-0003$`),
  );
  assert.deepEqual(calls.referenceWhere, {
    organizationId,
    reference: {
      gte: `PEL-${year}-`,
      lt: `PEL-${year + 1}-`,
    },
  });
  assert.equal(calls.studentData?.organizationId, organizationId);
  assert.equal(calls.studentData?.status, StudentStatus.NEW_ENQUIRY);
  assert.equal(calls.studentData?.email, "ayesha@example.test");
  assert.deepEqual(calls.assigneeWhere, {
    id: employeeId,
    organizationId,
    status: "ACTIVE",
    deactivatedAt: null,
  });
  assert.deepEqual(calls.academicData, [
    {
      organizationId,
      studentId,
      qualification: "Bachelor of Business Administration",
      institution: "University of the Punjab",
      fieldOfStudy: "Business",
      result: "3.62 CGPA",
      completedAt: new Date("2024-06-01T00:00:00.000Z"),
    },
  ]);
  assert.equal(calls.studentData?.createdByUserId, actorId);
  assert.deepEqual(calls.auditData, {
    organizationId,
    actorUserId: actorId,
    action: "student.created",
    entityType: "Student",
    entityId: studentId,
    metadata: {
      reference: `PEL-${year}-0003`,
      academicRecordsCreated: 1,
    },
  });
  assert.equal(response.status, "New enquiry");
  assert.equal("passwordHash" in response, false);
  assert.equal("authSessions" in response, false);
});

test("student creation rejects an unavailable cross-organization assignee", async () => {
  let referenceQueryCount = 0;
  const transaction = {
    user: { findFirst: async () => null },
    student: {
      findMany: async () => {
        referenceQueryCount += 1;
        return [];
      },
    },
  };
  const prisma = {
    customFieldDefinition: { findMany: async () => [] },
    $transaction: async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
  } as unknown as PrismaService;

  await assert.rejects(
    createStudentsService(prisma).create(actor, {
      assignedEmployeeId: employeeId,
    } as CreateStudentDto),
    (error: unknown) =>
      error instanceof BadRequestException && error.getStatus() === 400,
  );
  assert.equal(referenceQueryCount, 0);
});

test("student creation maps database reference conflicts to a conflict response", async () => {
  const uniqueConstraintError = new Prisma.PrismaClientKnownRequestError(
    "Unique constraint failed",
    {
      code: "P2002",
      clientVersion: "test",
      meta: { target: ["organizationId", "reference"] },
    },
  );
  const transaction = {
    $queryRaw: async () => [{ id: organizationId }],
    student: {
      findMany: async () => [],
      create: async () => {
        throw uniqueConstraintError;
      },
    },
  };
  const prisma = {
    customFieldDefinition: { findMany: async () => [] },
    $transaction: async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
  } as unknown as PrismaService;

  await assert.rejects(
    createStudentsService(prisma).create(actor, {
      fullName: "Ayesha Khan",
      email: "ayesha@example.test",
      phone: "Not provided (sample)",
      dateOfBirth: "2002-04-18",
      city: "Lahore",
      educationLevel: "Bachelor",
      previousQualification: "BBA",
      academicScore: "3.6",
      intendedDestination: "United Kingdom",
      intendedDegree: "Master’s",
      preferredSubject: "Business",
    } as CreateStudentDto),
    (error: unknown) =>
      error instanceof ConflictException && error.getStatus() === 409,
  );
});

test("student listing applies organization scope, filters, search, pagination, and status labels", async () => {
  let countQuery: unknown;
  let listQuery: Record<string, unknown> | undefined;
  const prisma = {
    student: {
      count: async ({ where }: { where: unknown }) => {
        countQuery = where;
        return 21;
      },
      findMany: async (args: Record<string, unknown>) => {
        listQuery = args;
        return [studentRecord];
      },
    },
  } as unknown as PrismaService;
  const query = plainToInstance(ListStudentsQueryDto, {
    page: "2",
    pageSize: "5",
    search: "BBA",
    status: "In progress",
    intendedDestination: "United Kingdom",
    assignedEmployeeId: employeeId,
    sortBy: "fullName",
    sortOrder: "asc",
  });

  const result = await createStudentsService(prisma).list(
    organizationId,
    query,
  );

  const andConditions = (countQuery as { AND: Record<string, unknown>[] }).AND;
  assert.ok(Array.isArray(andConditions));
  assert.deepEqual(andConditions[0], { organizationId, archivedAt: null });
  assert.deepEqual(andConditions[2], { status: StudentStatus.IN_PROGRESS });
  assert.deepEqual(andConditions[3], { intendedDestination: "United Kingdom" });
  assert.deepEqual(andConditions[4], { assignedEmployeeId: employeeId });
  const searchClause = andConditions[5] as {
    OR: { previousQualification?: { contains?: string } }[];
  };
  assert.ok(
    searchClause.OR.some(
      ({ previousQualification }) => previousQualification?.contains === "BBA",
    ),
  );
  assert.equal(listQuery?.skip, 5);
  assert.equal(listQuery?.take, 5);
  assert.deepEqual(listQuery?.orderBy, [{ fullName: "asc" }, { id: "asc" }]);
  assert.equal(result.data[0].status, "New enquiry");
  assert.deepEqual(result.pagination, {
    page: 2,
    pageSize: 5,
    total: 21,
    totalPages: 5,
  });
});

test("student list query validation enforces pagination bounds and known statuses", async () => {
  const invalidDto = plainToInstance(ListStudentsQueryDto, {
    page: "0",
    pageSize: "101",
    status: "Visa denied",
    sortBy: "passwordHash",
  });
  const errors = await validate(invalidDto);

  assert.ok(errors.some(({ property }) => property === "page"));
  assert.ok(errors.some(({ property }) => property === "pageSize"));
  assert.ok(errors.some(({ property }) => property === "status"));
  assert.ok(errors.some(({ property }) => property === "sortBy"));
});

test("student detail lookup is organization scoped", async () => {
  let query: unknown;
  const service = createStudentsService({
    student: {
      findFirst: async (args: unknown) => {
        query = args;
        return null;
      },
    },
    auditLog: { findMany: async () => [] },
  } as unknown as PrismaService);

  await assert.rejects(
    service.findOne(organizationId, studentId),
    (error: unknown) =>
      error instanceof NotFoundException && error.getStatus() === 404,
  );
  assert.deepEqual((query as { where: unknown }).where, {
    id: studentId,
    organizationId,
    archivedAt: null,
  });
});

test("student update scopes records, replaces academic history, and audits changed fields", async () => {
  const calls: {
    studentWhere?: unknown;
    updateWhere?: unknown;
    updateData?: unknown;
    academicDeleteWhere?: unknown;
    academicCreate?: unknown;
    auditData?: Record<string, unknown>;
  } = {};
  const transaction = {
    student: {
      findFirst: async ({ where }: { where: unknown }) => {
        calls.studentWhere = where;
        return { id: studentId };
      },
      update: async ({ where, data }: { where: unknown; data: unknown }) => {
        calls.updateWhere = where;
        calls.updateData = data;
        return { id: studentId };
      },
      findFirstOrThrow: async () => ({
        ...studentRecord,
        fullName: "Ayesha Rahman",
        status: StudentStatus.IN_PROGRESS,
      }),
    },
    studentAcademicRecord: {
      deleteMany: async ({ where }: { where: unknown }) => {
        calls.academicDeleteWhere = where;
        return { count: 1 };
      },
      createMany: async ({ data }: { data: unknown }) => {
        calls.academicCreate = data;
        return { count: 1 };
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.auditData = data;
        return {};
      },
    },
  };
  const prisma = {
    customFieldDefinition: { findMany: async () => [] },
    $transaction: async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
  } as unknown as PrismaService;

  const result = await createStudentsService(prisma).update(
    actor,
    studentId,
    plainToInstance(UpdateStudentDto, {
      fullName: " Ayesha Rahman ",
      status: "In progress",
      academicHistory: [
        {
          qualification: "Master of Business Administration",
          result: "3.8 CGPA",
        },
      ],
    }),
  );

  assert.deepEqual(calls.studentWhere, {
    id: studentId,
    organizationId,
    archivedAt: null,
  });
  assert.deepEqual(calls.updateWhere, {
    id_organizationId: { id: studentId, organizationId },
  });
  assert.deepEqual(calls.updateData, {
    fullName: "Ayesha Rahman",
    status: StudentStatus.IN_PROGRESS,
  });
  assert.deepEqual(calls.academicDeleteWhere, {
    studentId,
    organizationId,
  });
  assert.deepEqual(calls.academicCreate, [
    {
      studentId,
      organizationId,
      qualification: "Master of Business Administration",
      institution: null,
      fieldOfStudy: null,
      result: "3.8 CGPA",
      completedAt: null,
    },
  ]);
  assert.deepEqual(calls.auditData?.metadata, {
    updatedFields: ["fullName", "status", "academicHistory"],
    academicRecordsReplaced: 1,
  });
  assert.equal(result.fullName, "Ayesha Rahman");
  assert.equal(result.status, "In progress");
});

test("student update rejects empty payloads and does not update cross-organization records", async () => {
  let updateCalls = 0;
  const service = createStudentsService({
    customFieldDefinition: { findMany: async () => [] },
    student: {
      findFirst: async () => null,
      update: async () => {
        updateCalls += 1;
        return {};
      },
    },
    $transaction: async (callback: (tx: unknown) => unknown) =>
      callback({
        student: {
          findFirst: async () => null,
          update: async () => {
            updateCalls += 1;
            return {};
          },
        },
      }),
  } as unknown as PrismaService);

  await assert.rejects(
    service.update(actor, studentId, {}),
    (error: unknown) =>
      error instanceof BadRequestException && error.getStatus() === 400,
  );
  await assert.rejects(
    service.update(actor, studentId, { fullName: "Changed" }),
    (error: unknown) =>
      error instanceof NotFoundException && error.getStatus() === 404,
  );
  assert.equal(updateCalls, 0);
});

test("student DTO validation rejects invalid fields and unknown sensitive properties", async () => {
  const dto = plainToInstance(CreateStudentDto, {
    fullName: "X",
    email: "invalid",
    phone: " ",
    dateOfBirth: "2026-02-31",
    city: " ",
    educationLevel: "Bachelor",
    previousQualification: "BSc",
    academicScore: "80%",
    intendedDestination: "UK",
    intendedDegree: "Masters",
    preferredSubject: "Science",
    passwordHash: "unexpected",
  });
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });

  assert.ok(errors.some(({ property }) => property === "fullName"));
  assert.ok(errors.some(({ property }) => property === "email"));
  assert.ok(errors.some(({ property }) => property === "dateOfBirth"));
  assert.ok(errors.some(({ property }) => property === "passwordHash"));
});

test("student routes require the appropriate student permissions", () => {
  assert.deepEqual(
    Reflect.getMetadata(
      REQUIRED_PERMISSIONS_KEY,
      StudentsController.prototype.list,
    ),
    ["students.view"],
  );
  assert.deepEqual(
    Reflect.getMetadata(
      REQUIRED_PERMISSIONS_KEY,
      StudentsController.prototype.findOne,
    ),
    ["students.view"],
  );
  assert.deepEqual(
    Reflect.getMetadata(
      REQUIRED_PERMISSIONS_KEY,
      StudentsController.prototype.create,
    ),
    ["students.manage"],
  );
  assert.deepEqual(
    Reflect.getMetadata(
      REQUIRED_PERMISSIONS_KEY,
      StudentsController.prototype.update,
    ),
    ["students.manage"],
  );

  const guard = new PermissionsGuard({
    getAllAndOverride: (key: string) =>
      key === REQUIRED_PERMISSIONS_KEY ? ["students.manage"] : undefined,
  } as unknown as Reflector);
  const managerWithoutPermission = {
    ...actor,
    permissions: ["students.view"],
  };
  assert.throws(
    () => guard.canActivate(createRequestContext(managerWithoutPermission)),
    (error: unknown) =>
      error instanceof ForbiddenException && error.getStatus() === 403,
  );
});

test("student creation auto-assigns to an assigned-scoped employee so detail and list queries return the record", async () => {
  const employeeActor: AuthenticatedUser = {
    id: employeeId,
    organizationId,
    email: "employee@example.test",
    firstName: "Sara",
    lastName: "Ahmed",
    phone: null,
    roles: [{ id: "emp-role-id", key: "employee", name: "Employee" }],
    permissions: [
      "students.view",
      "students.view.assigned",
      "students.create",
      "students.manage",
      "students.update.assigned",
    ],
    sessionId: "c26840bd-c296-4b19-8061-d5c64c995008",
  };
  const createdData: { value?: Record<string, unknown> } = {};
  let findOneWhere: Record<string, unknown> | undefined;
  let listCountWhere: unknown;
  let notificationCount = 0;
  const year = new Date().getUTCFullYear();
  const persisted = {
    ...studentRecord,
    reference: `PEL-${year}-0002`,
    assignedEmployeeId: employeeId,
    createdByUserId: employeeId,
    applications: [],
    documents: [],
    tasks: [],
  };
  const transaction = {
    $queryRaw: async () => [{ id: organizationId }],
    student: {
      findMany: async () => [{ reference: `PEL-${year}-0001` }],
      create: async ({ data }: { data: Record<string, unknown> }) => {
        createdData.value = data;
        return { id: studentId };
      },
      findFirstOrThrow: async () => persisted,
    },
    auditLog: { create: async () => ({}) },
  };
  const prisma = {
    customFieldDefinition: { findMany: async () => [] },
    student: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        findOneWhere = where;
        return where.assignedEmployeeId === persisted.assignedEmployeeId
          ? persisted
          : null;
      },
      count: async ({ where }: { where: unknown }) => {
        listCountWhere = where;
        return 1;
      },
      findMany: async () => [persisted],
    },
    application: { findMany: async () => [] },
    document: { findMany: async () => [] },
    task: { findMany: async () => [] },
    followUp: { findMany: async () => [] },
    auditLog: { findMany: async () => [] },
    $transaction: async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
  } as unknown as PrismaService;
  const service = new StudentsService(
    prisma,
    new AccessScopeService(prisma),
    new ReferenceSequenceService(),
    {
      notifySafe: async () => {
        notificationCount += 1;
      },
    } as never,
  );

  const created = await service.create(
    employeeActor,
    plainToInstance(CreateStudentDto, {
      fullName: "Ayesha Khan",
      email: "ayesha@example.test",
      phone: "+92 300 0000000",
      dateOfBirth: "2002-04-18",
      city: "Lahore",
      educationLevel: "Bachelor",
      previousQualification: "BBA",
      academicScore: "3.6 CGPA",
      intendedDestination: "United Kingdom",
      intendedDegree: "Master",
      preferredSubject: "Business Analytics",
    }),
  );

  assert.equal(createdData.value?.assignedEmployeeId, employeeId);
  assert.equal(createdData.value?.createdByUserId, employeeId);
  assert.equal(created.assignedEmployeeId, employeeId);
  assert.equal(notificationCount, 0);

  const detail = await service.findOne(employeeActor, created.id);
  assert.equal(detail.id, created.id);
  assert.equal(findOneWhere?.assignedEmployeeId, employeeId);

  const listing = await service.list(
    employeeActor,
    plainToInstance(ListStudentsQueryDto, {}),
  );
  const andConditions = (listCountWhere as { AND: Record<string, unknown>[] })
    .AND;
  assert.deepEqual(andConditions[1], { assignedEmployeeId: employeeId });
  assert.equal(listing.pagination.total, 1);
  assert.equal(listing.data[0].id, created.id);
});

test("student creation preserves null assignee for admin and team-scoped creators", async () => {
  const managerActor: AuthenticatedUser = {
    id: employeeId,
    organizationId,
    email: "manager@example.test",
    firstName: "Tariq",
    lastName: "Malik",
    phone: null,
    roles: [{ id: "mgr-role-id", key: "manager", name: "Manager" }],
    permissions: [
      "students.view",
      "students.view.team",
      "students.create",
      "students.manage",
      "students.assign",
    ],
    sessionId: "c26840bd-c296-4b19-8061-d5c64c995009",
  };
  const captured: Array<unknown> = [];
  const transaction = {
    $queryRaw: async () => [{ id: organizationId }],
    student: {
      findMany: async () => [],
      create: async ({ data }: { data: Record<string, unknown> }) => {
        captured.push(data.assignedEmployeeId);
        return { id: studentId };
      },
      findFirstOrThrow: async () => ({
        ...studentRecord,
        assignedEmployeeId: null,
        assignedEmployee: null,
      }),
    },
    auditLog: { create: async () => ({}) },
  };
  const prisma = {
    customFieldDefinition: { findMany: async () => [] },
    $transaction: async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
  } as unknown as PrismaService;
  const service = createStudentsService(prisma);
  const payload = plainToInstance(CreateStudentDto, {
    fullName: "Ayesha Khan",
    email: "ayesha@example.test",
    phone: "+92 300 0000000",
    dateOfBirth: "2002-04-18",
    city: "Lahore",
    educationLevel: "Bachelor",
    previousQualification: "BBA",
    academicScore: "3.6 CGPA",
    intendedDestination: "United Kingdom",
    intendedDegree: "Master",
    preferredSubject: "Business Analytics",
  });

  await service.create(actor, payload);
  await service.create(managerActor, payload);

  assert.deepEqual(captured, [null, null]);
});

test("student DTOs accept UUIDv1 assignedEmployeeId values", async () => {
  const uuidV1 = "f47ac10b-58cc-11e1-b86c-0800200c9a66";
  const createDto = plainToInstance(CreateStudentDto, {
    fullName: "Ayesha Khan",
    email: "ayesha@example.test",
    phone: "+92 300 0000000",
    dateOfBirth: "2002-04-18",
    city: "Lahore",
    educationLevel: "Bachelor",
    previousQualification: "BBA",
    academicScore: "3.6 CGPA",
    intendedDestination: "United Kingdom",
    intendedDegree: "Master",
    preferredSubject: "Business Analytics",
    assignedEmployeeId: uuidV1,
  });
  const listDto = plainToInstance(ListStudentsQueryDto, {
    assignedEmployeeId: uuidV1,
  });

  const [createErrors, listErrors] = await Promise.all([
    validate(createDto),
    validate(listDto),
  ]);
  assert.equal(createErrors.length, 0);
  assert.equal(listErrors.length, 0);
});
