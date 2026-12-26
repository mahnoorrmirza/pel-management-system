import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { Prisma } from "../generated/prisma/client";
import { AccessScopeService } from "../auth/access-scope.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { PrismaService } from "../prisma/prisma.service";
import { ReportsService } from "../reports/reports.service";

export type ExportModule =
  | "students"
  | "leads"
  | "applications"
  | "tasks"
  | "reports";

export type ExportFormat = "xlsx" | "csv" | "pdf";

export interface ExportResult {
  buffer: Buffer;
  contentType: string;
  filename: string;
  rowCount: number;
}

interface ExportTable {
  title: string;
  headers: string[];
  rows: (string | number | null | undefined)[][];
}

const MAX_EXPORT_ROWS = 5000;

function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvCell(value: unknown): string {
  const safe = sanitizeSpreadsheetCell(value);
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

function formatDate(value: Date | null | undefined): string {
  if (!value) return "";
  return value.toISOString().slice(0, 10);
}

@Injectable()
export class ExportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AccessScopeService,
    private readonly reportsService: ReportsService,
  ) {}

  private normalizeModule(raw: string): ExportModule {
    const mod = raw.trim().toLowerCase();
    if (
      mod === "students" ||
      mod === "leads" ||
      mod === "applications" ||
      mod === "tasks" ||
      mod === "reports"
    ) {
      return mod;
    }
    throw new BadRequestException(
      "Export module must be one of: students, leads, applications, tasks, reports.",
    );
  }

  private normalizeFormat(raw?: string): ExportFormat {
    const fmt = (raw ?? "xlsx").trim().toLowerCase();
    if (fmt === "xlsx" || fmt === "csv" || fmt === "pdf") {
      return fmt;
    }
    throw new BadRequestException("Export format must be one of: xlsx, csv, pdf.");
  }

  private assertCanExport(actor: AuthenticatedUser) {
    const isAdmin = this.scope.isAdministrator(actor);
    const canAll = isAdmin || actor.permissions.includes("reports.view.all");
    const canTeam = actor.permissions.includes("reports.view.team");
    if (!canAll && !canTeam) {
      throw new ForbiddenException("You do not have permission to export data.");
    }
  }

  async generateExport(
    actor: AuthenticatedUser,
    rawModule: string,
    rawFormat?: string,
    dateFrom?: string,
    dateTo?: string,
  ): Promise<ExportResult> {
    this.assertCanExport(actor);
    const moduleName = this.normalizeModule(rawModule);
    const format = this.normalizeFormat(rawFormat);

    const table = await this.buildTable(actor, moduleName, dateFrom, dateTo);
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `pel-${moduleName}-${stamp}.${format}`;

    let buffer: Buffer;
    let contentType: string;

    if (format === "csv") {
      buffer = this.renderCsv(table);
      contentType = "text/csv; charset=utf-8";
    } else if (format === "pdf") {
      buffer = await this.renderPdf(table);
      contentType = "application/pdf";
    } else {
      buffer = await this.renderXlsx(table);
      contentType =
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    }

    await this.prisma.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.id,
        action: "export.generated",
        entityType: "Export",
        entityId: null,
        metadata: {
          module: moduleName,
          format,
          rowCount: table.rows.length,
          dateFrom: dateFrom ?? null,
          dateTo: dateTo ?? null,
        } satisfies Prisma.InputJsonObject,
      },
    });

    return {
      buffer,
      contentType,
      filename,
      rowCount: table.rows.length,
    };
  }

  private async buildTable(
    actor: AuthenticatedUser,
    moduleName: ExportModule,
    dateFrom?: string,
    dateTo?: string,
  ): Promise<ExportTable> {
    if (moduleName === "reports") {
      const summary = await this.reportsService.getSummary(actor, dateFrom, dateTo);
      const rows: (string | number)[][] = [
        ["Overview", "Total students", summary.overview.totalStudents],
        ["Overview", "Total enquiries", summary.overview.totalLeads],
        ["Overview", "Converted enquiries", summary.overview.convertedLeads],
        ["Overview", "Conversion rate (%)", summary.overview.conversionRate],
        ["Overview", "Total applications", summary.overview.totalApplications],
        ["Overview", "Overdue tasks", summary.overview.overdueTasks],
      ];

      for (const item of summary.studentsByStatus) {
        rows.push(["Students by status", item.label, item.count]);
      }
      for (const item of summary.leadsByStatus) {
        rows.push(["Enquiries by status", item.label, item.count]);
      }
      for (const item of summary.leadsBySource) {
        rows.push(["Enquiries by source", item.label, item.count]);
      }
      for (const item of summary.applicationsByStatus) {
        rows.push(["Applications by status", item.label, item.count]);
      }
      for (const item of summary.applicationsByCountry) {
        rows.push(["Applications by country", item.label, item.count]);
      }
      for (const item of summary.applicationsByVisaStatus) {
        rows.push(["Applications by visa status", item.label, item.count]);
      }
      for (const item of summary.documentsByStatus) {
        rows.push(["Documents by status", item.label, item.count]);
      }
      for (const item of summary.tasksByStatus) {
        rows.push(["Tasks by status", item.label, item.count]);
      }
      for (const emp of summary.employeeWorkload) {
        rows.push([
          "Team workload",
          `${emp.name} (Students / Apps / Open Tasks)`,
          `${emp.students} / ${emp.applications} / ${emp.openTasks}`,
        ]);
      }

      return {
        title: "Pak Euro Links — Analytics Report",
        headers: ["Section", "Metric", "Value"],
        rows,
      };
    }

    if (moduleName === "students") {
      const scopeWhere = await this.scope.buildRecordWhere(actor, "students", "view");
      const records = await this.prisma.student.findMany({
        where: {
          organizationId: actor.organizationId,
          archivedAt: null,
          ...(scopeWhere as Prisma.StudentWhereInput),
        },
        include: {
          assignedEmployee: { select: { firstName: true, lastName: true } },
        },
        orderBy: { createdAt: "desc" },
        take: MAX_EXPORT_ROWS,
      });

      return {
        title: "Pak Euro Links — Students Export",
        headers: [
          "Reference",
          "Full Name",
          "Email",
          "Phone",
          "City",
          "Destination",
          "Degree",
          "Status",
          "Assignee",
          "Created",
        ],
        rows: records.map((s) => [
          s.reference,
          s.fullName,
          s.email,
          s.phone,
          s.city,
          s.intendedDestination,
          s.intendedDegree,
          s.status,
          s.assignedEmployee
            ? `${s.assignedEmployee.firstName} ${s.assignedEmployee.lastName}`
            : "",
          formatDate(s.createdAt),
        ]),
      };
    }

    if (moduleName === "leads") {
      const scopeWhere = await this.scope.buildRecordWhere(actor, "leads", "view");
      const records = await this.prisma.lead.findMany({
        where: {
          organizationId: actor.organizationId,
          archivedAt: null,
          ...(scopeWhere as Prisma.LeadWhereInput),
        },
        include: {
          assignedEmployee: { select: { firstName: true, lastName: true } },
        },
        orderBy: { createdAt: "desc" },
        take: MAX_EXPORT_ROWS,
      });

      return {
        title: "Pak Euro Links — Enquiries Export",
        headers: [
          "Reference",
          "Full Name",
          "Email",
          "Phone",
          "Destination",
          "Source",
          "Status",
          "Follow-up Date",
          "Assignee",
          "Created",
        ],
        rows: records.map((l) => [
          l.reference,
          l.fullName,
          l.email,
          l.phone,
          l.intendedDestination,
          l.source,
          l.status,
          formatDate(l.followUpDate),
          l.assignedEmployee
            ? `${l.assignedEmployee.firstName} ${l.assignedEmployee.lastName}`
            : "",
          formatDate(l.createdAt),
        ]),
      };
    }

    if (moduleName === "applications") {
      const scopeWhere = await this.scope.buildRecordWhere(
        actor,
        "applications",
        "view",
      );
      const records = await this.prisma.application.findMany({
        where: {
          organizationId: actor.organizationId,
          archivedAt: null,
          ...(scopeWhere as Prisma.ApplicationWhereInput),
        },
        include: {
          student: { select: { fullName: true, reference: true } },
          assignedEmployee: { select: { firstName: true, lastName: true } },
        },
        orderBy: { createdAt: "desc" },
        take: MAX_EXPORT_ROWS,
      });

      return {
        title: "Pak Euro Links — Applications Export",
        headers: [
          "Reference",
          "Student",
          "Country",
          "University",
          "Program",
          "Intake",
          "Status",
          "Visa Status",
          "Submission Date",
          "Assignee",
        ],
        rows: records.map((a) => [
          a.reference,
          a.student ? `${a.student.fullName} (${a.student.reference})` : "",
          a.country,
          a.university,
          a.program,
          a.intake,
          a.status,
          a.visaStatus,
          formatDate(a.submissionDate),
          a.assignedEmployee
            ? `${a.assignedEmployee.firstName} ${a.assignedEmployee.lastName}`
            : "",
        ]),
      };
    }

    // tasks
    const scopeWhere = await this.scope.buildRecordWhere(actor, "tasks", "view");
    const records = await this.prisma.task.findMany({
      where: {
        organizationId: actor.organizationId,
        archivedAt: null,
        ...(scopeWhere as Prisma.TaskWhereInput),
      },
      include: {
        assignedEmployee: { select: { firstName: true, lastName: true } },
      },
      orderBy: { dueAt: "asc" },
      take: MAX_EXPORT_ROWS,
    });

    return {
      title: "Pak Euro Links — Tasks Export",
      headers: [
        "Title",
        "Category",
        "Priority",
        "Status",
        "Due Date",
        "Completed",
        "Assignee",
      ],
      rows: records.map((t) => [
        t.title,
        t.category,
        t.priority,
        t.status,
        formatDate(t.dueAt),
        formatDate(t.completedAt),
        t.assignedEmployee
          ? `${t.assignedEmployee.firstName} ${t.assignedEmployee.lastName}`
          : "",
      ]),
    };
  }

  private renderCsv(table: ExportTable): Buffer {
    const lines = [
      table.headers.map(escapeCsvCell).join(","),
      ...table.rows.map((row) => row.map(escapeCsvCell).join(",")),
    ];
    return Buffer.from(`\uFEFF${lines.join("\r\n")}`, "utf8");
  }

  private async renderXlsx(table: ExportTable): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Pak Euro Links Management System";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Export", {
      views: [{ state: "frozen", ySplit: 1 }],
    });

    sheet.addRow(table.headers.map((h) => sanitizeSpreadsheetCell(h)));
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true };

    for (const row of table.rows) {
      sheet.addRow(
        row.map((cell) =>
          typeof cell === "number" ? cell : sanitizeSpreadsheetCell(cell),
        ),
      );
    }

    sheet.columns.forEach((col, idx) => {
      const headerLength = table.headers[idx]?.length ?? 12;
      col.width = Math.min(42, Math.max(14, headerLength + 6));
    });

    const output = await workbook.xlsx.writeBuffer();
    return Buffer.from(output);
  }

  private renderPdf(table: ExportTable): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        margin: 36,
        size: "A4",
        layout: table.headers.length > 6 ? "landscape" : "portrait",
      });
      const chunks: Buffer[] = [];
      doc.on("data", (chunk: Buffer) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      doc.fontSize(15).text(table.title);
      doc
        .fontSize(9)
        .fillColor("#666666")
        .text(`Generated ${new Date().toISOString().slice(0, 19).replace("T", " ")} UTC · ${table.rows.length} rows`);
      doc.moveDown(0.8);

      const printableWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const colWidth = printableWidth / Math.max(1, table.headers.length);

      const drawRow = (cells: string[], isHeader: boolean) => {
        if (doc.y > doc.page.height - doc.page.margins.bottom - 24) {
          doc.addPage();
        }
        const y = doc.y;
        doc.font(isHeader ? "Helvetica-Bold" : "Helvetica").fontSize(isHeader ? 8 : 7.5).fillColor("#111111");
        let maxHeight = 14;
        cells.forEach((text, i) => {
          const x = doc.page.margins.left + i * colWidth;
          const height = doc.heightOfString(text || "-", { width: colWidth - 6 });
          if (height + 4 > maxHeight) maxHeight = height + 4;
          doc.text(text || "-", x, y, { width: colWidth - 6, lineBreak: true });
        });
        doc.y = y + Math.min(maxHeight, 48);
        if (isHeader) {
          doc
            .moveTo(doc.page.margins.left, doc.y)
            .lineTo(doc.page.width - doc.page.margins.right, doc.y)
            .strokeColor("#cccccc")
            .stroke();
          doc.moveDown(0.3);
        }
      };

      drawRow(table.headers, true);
      for (const row of table.rows.slice(0, 1000)) {
        drawRow(
          row.map((cell) => sanitizeSpreadsheetCell(cell)),
          false,
        );
      }

      if (table.rows.length > 1000) {
        doc.moveDown(0.5);
        doc
          .fontSize(8)
          .fillColor("#666666")
          .text(`Showing first 1000 of ${table.rows.length} rows. Use Excel or CSV for full dataset.`);
      }

      doc.end();
    });
  }
}
