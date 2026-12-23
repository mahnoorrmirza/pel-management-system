import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";

export class SetTemporaryPasswordDto {
  @ApiProperty({ minLength: 12, maxLength: 128, format: "password" })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  temporaryPassword!: string;
}
