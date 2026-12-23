import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { RequireAnyPermission } from "../auth/decorators/require-any-permission.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { AuthenticationGuard } from "../auth/guards/authentication.guard";
import { PermissionsGuard } from "../auth/guards/permissions.guard";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { CreateRoleDto } from "./dto/create-role.dto";
import { UpdateRoleDto } from "./dto/update-role.dto";
import { UpdateRolePermissionsDto } from "./dto/update-role-permissions.dto";
import { RolesService } from "./roles.service";

@ApiTags("roles")
@ApiBearerAuth()
@UseGuards(AuthenticationGuard, PermissionsGuard)
@Controller("roles")
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get("permissions")
  @RequireAnyPermission("roles.view", "roles.manage")
  @ApiOperation({ summary: "List all available permissions in the catalog" })
  @ApiOkResponse({ description: "Permission catalog returned." })
  listPermissions() {
    return this.rolesService.listPermissions();
  }

  @Get()
  @RequireAnyPermission("roles.view", "roles.manage", "employees.view")
  @ApiOperation({ summary: "List roles in the current organization" })
  @ApiOkResponse({ description: "Organization roles returned." })
  listRoles(@CurrentUser() user: AuthenticatedUser) {
    return this.rolesService.listRoles(user.organizationId);
  }

  @Post()
  @RequirePermissions("roles.manage")
  @ApiOperation({ summary: "Create a custom role in the current organization" })
  @ApiCreatedResponse({ description: "Role created." })
  @ApiConflictResponse({ description: "Role key already exists." })
  @ApiForbiddenResponse({ description: "Insufficient permissions." })
  createRole(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateRoleDto,
  ) {
    return this.rolesService.createRole(user, dto);
  }

  @Patch(":roleId")
  @RequirePermissions("roles.manage")
  @ApiOperation({ summary: "Update a role's metadata or active status" })
  @ApiOkResponse({ description: "Role updated." })
  @ApiNotFoundResponse({ description: "Role not found." })
  updateRole(
    @CurrentUser() user: AuthenticatedUser,
    @Param("roleId", new ParseUUIDPipe()) roleId: string,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.rolesService.updateRole(user, roleId, dto);
  }

  @Put(":roleId/permissions")
  @RequirePermissions("roles.manage")
  @ApiOperation({ summary: "Replace the permission set assigned to a role" })
  @ApiOkResponse({ description: "Role permissions updated." })
  @ApiNotFoundResponse({ description: "Role not found." })
  @ApiForbiddenResponse({
    description:
      "Cannot modify protected administrator permissions or escalate privileges.",
  })
  updateRolePermissions(
    @CurrentUser() user: AuthenticatedUser,
    @Param("roleId", new ParseUUIDPipe()) roleId: string,
    @Body() dto: UpdateRolePermissionsDto,
  ) {
    return this.rolesService.updateRolePermissions(user, roleId, dto);
  }
}
