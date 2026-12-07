import { ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { IsEnum, IsOptional } from "class-validator";
import { StudentStatus } from "../../generated/prisma/client";
import { CreateStudentDto } from "./create-student.dto";
import { StudentStatusTransform } from "../student-status";
import { STUDENT_STATUS_LABELS } from "../student-status";

export class UpdateStudentDto extends PartialType(CreateStudentDto) {
  @ApiPropertyOptional({ enum: Object.values(STUDENT_STATUS_LABELS) })
  @IsOptional()
  @StudentStatusTransform()
  @IsEnum(StudentStatus)
  status?: StudentStatus;
}
