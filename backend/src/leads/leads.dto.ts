import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";

export const LEAD_PIPELINE_FILTERS = [
  "uncontacted",
  "contacted",
  "followUpNeeded",
  "followUpDue",
  "interested",
  "qualified",
  "closed",
] as const;

export type LeadPipelineFilter = (typeof LEAD_PIPELINE_FILTERS)[number];

export class ListLeadsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 20;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  source?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  intendedDestination?: string;

  @IsOptional()
  @IsUUID()
  assignedEmployeeId?: string;

  @IsOptional()
  @IsIn(LEAD_PIPELINE_FILTERS)
  pipeline?: LeadPipelineFilter;

  @IsOptional()
  @IsIn(["createdAt", "fullName", "followUpDate"])
  sortBy?: "createdAt" | "fullName" | "followUpDate" = "createdAt";

  @IsOptional()
  @IsIn(["asc", "desc"])
  sortOrder?: "asc" | "desc" = "desc";
}

export class CreateLeadDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  fullName!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(40)
  phone!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  city!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  intendedDestination!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  intendedDegree!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  preferredSubject!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  currentEducation!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  academicScore!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  englishProficiency?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  source!: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  status?: string;

  @IsOptional()
  @IsUUID()
  assignedEmployeeId?: string;

  @IsOptional()
  @IsDateString()
  followUpDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string;
}

export class UpdateLeadDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  city?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  intendedDestination?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  intendedDegree?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  preferredSubject?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  currentEducation?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  academicScore?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  englishProficiency?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  source?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  status?: string;

  @IsOptional()
  @IsUUID()
  assignedEmployeeId?: string | null;

  @IsOptional()
  @IsDateString()
  followUpDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string | null;
}

export class CreateLeadFollowUpDto {
  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  note!: string;

  @IsOptional()
  @IsDateString()
  followUpDate?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  status?: string;
}

export class ConvertLeadDto {
  @IsDateString()
  dateOfBirth!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  educationLevel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  previousQualification?: string;
}

export class FindLeadDuplicatesQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsUUID("all")
  excludeId?: string;
}

export class BulkUpdateLeadsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID("all", { each: true })
  leadIds!: string[];

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  status?: string;

  @IsOptional()
  @IsUUID("all")
  assignedEmployeeId?: string | null;
}
