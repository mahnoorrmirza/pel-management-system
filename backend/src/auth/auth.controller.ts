import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { AuthService } from "./auth.service";
import { AllowPasswordChangePending } from "./decorators/allow-password-change-pending.decorator";
import { CurrentUser } from "./decorators/current-user.decorator";
import { ActivateAccountDto } from "./dto/activate-account.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { LoginDto } from "./dto/login.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { AuthenticationGuard } from "./guards/authentication.guard";
import { AuthenticatedUser } from "./interfaces/authenticated-user.interface";

@ApiTags("authentication")
@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: "Authenticate an employee and issue an access token",
  })
  @ApiOkResponse({ description: "Employee authenticated." })
  @ApiUnauthorizedResponse({ description: "Invalid email or password." })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post("forgot-password")
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiOperation({
    summary:
      "Request password reset instructions without disclosing account existence",
  })
  @ApiOkResponse({
    description: "Generic password reset guidance returned.",
  })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Post("reset-password")
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: "Complete a password reset using a valid single-use reset token",
  })
  @ApiOkResponse({ description: "Password reset completed." })
  @ApiUnauthorizedResponse({ description: "Invalid or expired reset token." })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post("activate")
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary:
      "Activate an invited account or finalize first-time login by replacing the temporary password",
  })
  @ApiOkResponse({
    description: "Account activated and access token issued.",
  })
  @ApiBadRequestResponse({
    description: "New password does not meet requirements.",
  })
  @ApiUnauthorizedResponse({
    description: "Invalid credentials or account is not eligible.",
  })
  activateAccount(@Body() dto: ActivateAccountDto) {
    return this.authService.activateAccount(dto);
  }

  @Post("change-password")
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthenticationGuard)
  @AllowPasswordChangePending()
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Change the authenticated employee's password",
  })
  @ApiOkResponse({ description: "Password changed successfully." })
  @ApiBadRequestResponse({
    description:
      "Current password is incorrect or new password does not meet requirements.",
  })
  @ApiUnauthorizedResponse({ description: "Invalid or expired session." })
  changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user, dto);
  }

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthenticationGuard)
  @AllowPasswordChangePending()
  @ApiBearerAuth()
  @ApiOperation({ summary: "Revoke the current access-token session" })
  @ApiOkResponse({ description: "Current access token has been revoked." })
  logout(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.logout(user);
  }

  @Get("me")
  @UseGuards(AuthenticationGuard)
  @AllowPasswordChangePending()
  @ApiBearerAuth()
  @ApiOperation({ summary: "Retrieve the authenticated employee profile" })
  @ApiOkResponse({ description: "Authenticated employee profile." })
  profile(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.profile(user);
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      "Renew an access token and extend the active server-side AuthSession within inactivity and absolute limits",
  })
  @ApiOkResponse({ description: "Access token renewed and session extended." })
  @ApiUnauthorizedResponse({
    description:
      "Session was revoked, expired due to inactivity, reached the 12-hour limit, or token is invalid.",
  })
  refresh(@Headers("authorization") authorization?: string) {
    return this.authService.refreshSession(authorization);
  }

  @Post("keepalive")
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      "Validate and extend an active AuthSession and issue a renewed access token",
  })
  @ApiOkResponse({ description: "Session extended and access token renewed." })
  @ApiUnauthorizedResponse({
    description:
      "Session was revoked, expired due to inactivity, reached the 12-hour limit, or token is invalid.",
  })
  keepAlive(@Headers("authorization") authorization?: string) {
    return this.authService.refreshSession(authorization);
  }
}
