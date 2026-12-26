import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { StudentsController } from "./students.controller";
import { StudentsService } from "./students.service";

@Module({
  imports: [AuthModule, NotificationsModule],
  controllers: [StudentsController],
  providers: [StudentsService],
})
export class StudentsModule {}
