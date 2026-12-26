import { ApiProperty } from "@nestjs/swagger";
import { ArrayUnique, IsArray, IsUUID } from "class-validator";

export class UpdateEmployeeRolesDto {
  @ApiProperty({
    type: [String],
    format: "uuid",
    description:
      "Complete list of role IDs belonging to the employee's organization.",
  })
  @IsArray()
  @ArrayUnique()
  @IsUUID("all", { each: true })
  roleIds!: string[];
}
