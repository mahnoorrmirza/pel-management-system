import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from "class-validator";
import { StudentAcademicRecordDto } from "./student-academic-record.dto";

export class CreateStudentDto {
  @ApiPropertyOptional({
    maxLength: 32,
    description:
      "Optional manual student serial/reference number (e.g. PEL-2026-0005). Leave blank to auto-generate.",
  })
  @IsOptional()
  @TransformString()
  @IsString()
  @Matches(/^$|^[A-Za-z0-9][A-Za-z0-9._/-]{1,31}$/, {
    message:
      "Student ID must be 2-32 characters using letters, numbers, dots, underscores, slashes, or hyphens.",
  })
  reference?: string;

  @ApiProperty({ maxLength: 200 })
  @TransformString()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  fullName!: string;

  @ApiProperty({ maxLength: 254 })
  @TransformEmail()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ maxLength: 40 })
  @TransformString()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  phone!: string;

  @ApiProperty({ type: String, format: "date" })
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dateOfBirth!: string;

  @ApiProperty({ maxLength: 120 })
  @TransformString()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  city!: string;

  @ApiProperty({ maxLength: 120 })
  @TransformString()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  educationLevel!: string;

  @ApiProperty({ maxLength: 300 })
  @TransformString()
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  previousQualification!: string;

  @ApiProperty({ maxLength: 100 })
  @TransformString()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  academicScore!: string;

  @ApiProperty({ maxLength: 120 })
  @TransformString()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  intendedDestination!: string;

  @ApiProperty({ maxLength: 120 })
  @TransformString()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  intendedDegree!: string;

  @ApiProperty({ maxLength: 200 })
  @TransformString()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  preferredSubject!: string;

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID("all")
  assignedEmployeeId?: string | null;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true })
  @IsOptional()
  @TransformString()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;

  @ApiPropertyOptional({ type: "object", additionalProperties: true, nullable: true })
  @IsOptional()
  @IsObject()
  customFields?: Record<string, unknown> | null;

  @ApiPropertyOptional({ type: [StudentAcademicRecordDto], maxItems: 20 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => StudentAcademicRecordDto)
  academicHistory?: StudentAcademicRecordDto[];
}

function TransformString(): PropertyDecorator {
  return Transform(({ value }) =>
    typeof value === "string" ? value.trim() : value,
  );
}

function TransformEmail(): PropertyDecorator {
  return Transform(({ value }) =>
    typeof value === "string" ? value.trim().toLowerCase() : value,
  );
}
