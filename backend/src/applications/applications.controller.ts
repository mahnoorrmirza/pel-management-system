import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { AuthenticationGuard } from "../auth/guards/authentication.guard";
import { PermissionsGuard } from "../auth/guards/permissions.guard";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import {
  CreateApplicationDto,
  CreateApplicationUpdateDto,
  ListApplicationsQueryDto,
  UpdateApplicationDto,
} from "./applications.dto";
import { ApplicationsService } from "./applications.service";

@ApiTags("applications")
@ApiBearerAuth()
@UseGuards(AuthenticationGuard, PermissionsGuard)
@Controller("applications")
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Get()
  @RequirePermissions("applications.view")
  @ApiOperation({ summary: "List and filter applications within permitted scope" })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListApplicationsQueryDto,
  ) {
    return this.applicationsService.list(user, query);
  }

  @Post()
  @RequirePermissions("applications.manage")
  @ApiOperation({ summary: "Create a new university application" })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateApplicationDto,
  ) {
    return this.applicationsService.create(user, dto);
  }

  @Get(":applicationId")
  @RequirePermissions("applications.view")
  @ApiOperation({ summary: "Retrieve an application with deadlines and history" })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param("applicationId", new ParseUUIDPipe()) applicationId: string,
  ) {
    return this.applicationsService.findOne(user, applicationId);
  }

  @Patch(":applicationId")
  @RequirePermissions("applications.manage")
  @ApiOperation({ summary: "Update an application, visa status, offer, or deadlines" })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("applicationId", new ParseUUIDPipe()) applicationId: string,
    @Body() dto: UpdateApplicationDto,
  ) {
    return this.applicationsService.update(user, applicationId, dto);
  }

  @Post(":applicationId/updates")
  @RequirePermissions("applications.manage")
  @ApiOperation({ summary: "Add a progress note to an application" })
  addUpdate(
    @CurrentUser() user: AuthenticatedUser,
    @Param("applicationId", new ParseUUIDPipe()) applicationId: string,
    @Body() dto: CreateApplicationUpdateDto,
  ) {
    return this.applicationsService.addUpdate(user, applicationId, dto);
  }
}
