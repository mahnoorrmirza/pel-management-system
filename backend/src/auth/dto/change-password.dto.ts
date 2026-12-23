import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";

export class ChangePasswordDto {
  @ApiProperty({ minLength: 1, maxLength: 128, format: "password" })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  currentPassword!: string;

  @ApiProperty({ minLength: 12, maxLength: 128, format: "password" })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  newPassword!: string;
}
