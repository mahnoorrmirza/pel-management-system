import { IsIn, IsOptional, IsString } from "class-validator";

export class EmptyTrashDto {
  @IsOptional()
  @IsIn(["student", "lead", "application", "task", "document"])
  entityType?: "student" | "lead" | "application" | "task" | "document";

  @IsString()
  @IsIn(["EMPTY_TRASH"], {
    message: 'Confirmation must be exactly "EMPTY_TRASH".',
  })
  confirm!: "EMPTY_TRASH";
}
