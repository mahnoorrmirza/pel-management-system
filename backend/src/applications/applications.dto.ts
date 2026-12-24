import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
import { VisaStatus } from "../generated/prisma/client";

const trim = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;

export class ApplicationDeadlineInputDto {
  @ApiProperty({ example: "Early Round Submission" })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  label!: string;

  @ApiProperty({ example: "2027-01-15" })
  @IsDateString()
  dueDate!: string;
}

export class CreateApplicationDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  studentId!: string;

  @ApiProperty({ example: "United Kingdom" })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  country!: string;

  @ApiProperty({ example: "University of Leeds" })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(250)
  university!: string;

  @ApiProperty({ example: "MSc Data Science" })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(250)
  program!: string;

  @ApiProperty({ example: "September 2027" })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  intake!: string;

  @ApiPropertyOptional({ example: "Draft" })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  status?: string;

  @ApiPropertyOptional({ enum: VisaStatus, default: VisaStatus.NOT_STARTED })
  @IsOptional()
  @IsEnum(VisaStatus)
  visaStatus?: VisaStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  offerDetails?: string | null;

  @ApiPropertyOptional({ example: "2027-01-10" })
  @IsOptional()
  @IsDateString()
  submissionDate?: string | null;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  assignedEmployeeId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  notes?: string | null;

  @ApiPropertyOptional({ type: [ApplicationDeadlineInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApplicationDeadlineInputDto)
  deadlines?: ApplicationDeadlineInputDto[];
}

export class UpdateApplicationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  country?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(250)
  university?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(250)
  program?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  intake?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  statusNote?: string;

  @ApiPropertyOptional({ enum: VisaStatus })
  @IsOptional()
  @IsEnum(VisaStatus)
  visaStatus?: VisaStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  offerDetails?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  submissionDate?: string | null;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  assignedEmployeeId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  notes?: string | null;

  @ApiPropertyOptional({ type: [ApplicationDeadlineInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApplicationDeadlineInputDto)
  deadlines?: ApplicationDeadlineInputDto[];
}

export class CreateApplicationUpdateDto {
  @ApiProperty({ example: "Submitted CAS request documents to admissions." })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  text!: string;
}

export class ListApplicationsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(150)
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  status?: string;

  @ApiPropertyOptional({ enum: VisaStatus })
  @IsOptional()
  @IsEnum(VisaStatus)
  visaStatus?: VisaStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  country?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  intake?: string;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  studentId?: string;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  assignedEmployeeId?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 20;

  @ApiPropertyOptional({
    enum: ["createdAt", "updatedAt", "country", "university", "status", "submissionDate"],
    default: "createdAt",
  })
  @IsOptional()
  @IsIn(["createdAt", "updatedAt", "country", "university", "status", "submissionDate"])
  sortBy?: "createdAt" | "updatedAt" | "country" | "university" | "status" | "submissionDate" =
    "createdAt";

  @ApiPropertyOptional({ enum: ["asc", "desc"], default: "desc" })
  @IsOptional()
  @IsIn(["asc", "desc"])
  sortOrder?: "asc" | "desc" = "desc";
}
