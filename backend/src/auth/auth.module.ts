import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { ThrottlerModule } from "@nestjs/throttler";
import { ReferenceSequenceService } from "../common/reference-sequence.service";
import { AccessScopeService } from "./access-scope.service";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { AuthenticationGuard } from "./guards/authentication.guard";
import { PermissionsGuard } from "./guards/permissions.guard";
import { MailService } from "./mail.service";

@Module({
  imports: [
    ConfigModule,
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>("JWT_ACCESS_SECRET"),
        signOptions: {
          expiresIn: config.getOrThrow<number>("JWT_ACCESS_TTL_SECONDS"),
          issuer: "pak-euro-links-api",
          audience: "pak-euro-links-client",
          algorithm: "HS256",
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    MailService,
    AccessScopeService,
    ReferenceSequenceService,
    AuthenticationGuard,
    PermissionsGuard,
  ],
  exports: [
    AccessScopeService,
    ReferenceSequenceService,
    AuthenticationGuard,
    PermissionsGuard,
    JwtModule,
  ],
})
export class AuthModule {}
