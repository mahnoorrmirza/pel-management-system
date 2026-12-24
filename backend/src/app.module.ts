import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { validateEnvironment } from "./config/environment";
import { HealthModule } from "./health/health.module";
import { PrismaModule } from "./prisma/prisma.module";
import { StorageModule } from "./storage/storage.module";
import { AuthModule } from "./auth/auth.module";
import { EmployeesModule } from "./employees/employees.module";
import { RolesModule } from "./roles/roles.module";
import { StudentsModule } from "./students/students.module";
import { LeadsModule } from "./leads/leads.module";
import { ApplicationsModule } from "./applications/applications.module";
import { DocumentsModule } from "./documents/documents.module";
import { TasksModule } from "./tasks/tasks.module";
import { SettingsModule } from "./settings/settings.module";
import { ActivityModule } from "./activity/activity.module";
import { ReportsModule } from "./reports/reports.module";
import { SearchModule } from "./search/search.module";
import { DashboardModule } from "./dashboard/dashboard.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { WorkspaceModule } from "./workspace/workspace.module";
import { ArchiveModule } from "./archive/archive.module";
import { ExportsModule } from "./exports/exports.module";

export { validateEnvironment };

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [`.env.${process.env.NODE_ENV ?? "development"}`, ".env"],
      validate: validateEnvironment,
    }),
    PrismaModule,
    StorageModule,
    HealthModule,
    AuthModule,
    RolesModule,
    EmployeesModule,
    StudentsModule,
    LeadsModule,
    ApplicationsModule,
    DocumentsModule,
    TasksModule,
    SettingsModule,
    ActivityModule,
    ReportsModule,
    SearchModule,
    DashboardModule,
    NotificationsModule,
    WorkspaceModule,
    ArchiveModule,
    ExportsModule,
  ],
})
export class AppModule {}
