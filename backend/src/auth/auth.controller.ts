import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { AuthService } from "./auth.service";
import { CurrentUser } from "./decorators/current-user.decorator";
import { LoginDto } from "./dto/login.dto";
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

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthenticationGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Revoke the current access-token session" })
  @ApiOkResponse({ description: "Current access token has been revoked." })
  logout(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.logout(user);
  }

  @Get("me")
  @UseGuards(AuthenticationGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Retrieve the authenticated employee profile" })
  @ApiOkResponse({ description: "Authenticated employee profile." })
  profile(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.profile(user);
  }
}
