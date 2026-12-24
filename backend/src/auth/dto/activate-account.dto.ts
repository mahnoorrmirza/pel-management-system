import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";

export class ActivateAccountDto {
  @ApiPropertyOptional({ example: "pak-euro-links" })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === "string" ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  @Matches(/^[a-z0-9-]+$/)
  organizationSlug?: string;

  @ApiProperty({ example: "staff@example.com" })
  @Transform(({ value }) =>
    typeof value === "string" ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ minLength: 1, maxLength: 128, format: "password" })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  temporaryPassword!: string;

  @ApiProperty({ minLength: 12, maxLength: 128, format: "password" })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  newPassword!: string;
}
