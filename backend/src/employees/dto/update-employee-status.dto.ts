import { ApiProperty } from "@nestjs/swagger";
import { IsIn } from "class-validator";

export class UpdateEmployeeStatusDto {
  @ApiProperty({ enum: ["ACTIVE", "DEACTIVATED"] })
  @IsIn(["ACTIVE", "DEACTIVATED"])
  status!: "ACTIVE" | "DEACTIVATED";
}
