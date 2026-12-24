import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from "class-validator";

export const WORKSPACE_ENTITY_TYPES = [
  "Student",
  "Lead",
  "Application",
  "Document",
  "Task",
] as const;

export type WorkspaceEntityType = (typeof WORKSPACE_ENTITY_TYPES)[number];

export const WORKSPACE_FILTER_MODULES = [
  "students",
  "leads",
  "applications",
  "documents",
  "tasks",
] as const;

export type WorkspaceFilterModule = (typeof WORKSPACE_FILTER_MODULES)[number];

export class ToggleFavoriteDto {
  @IsIn(WORKSPACE_ENTITY_TYPES)
  entityType!: WorkspaceEntityType;

  @IsUUID()
  entityId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  label?: string;
}

export class CreateSavedFilterDto {
  @IsIn(WORKSPACE_FILTER_MODULES)
  module!: WorkspaceFilterModule;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsObject()
  filters!: Record<string, unknown>;
}

export class RecordRecentViewDto {
  @IsIn(WORKSPACE_ENTITY_TYPES)
  entityType!: WorkspaceEntityType;

  @IsUUID()
  entityId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  label?: string;
}
