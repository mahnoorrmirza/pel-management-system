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
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiOkResponse,
  ApiTags,
} from "@nestjs/swagger";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { AuthenticationGuard } from "../auth/guards/authentication.guard";
import { PermissionsGuard } from "../auth/guards/permissions.guard";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { CreateEmployeeDto } from "./dto/create-employee.dto";
import { SetTemporaryPasswordDto } from "./dto/set-temporary-password.dto";
import { UpdateEmployeeProfileDto } from "./dto/update-employee-profile.dto";
import { UpdateEmployeeRolesDto } from "./dto/update-employee-roles.dto";
import { UpdateEmployeeStatusDto } from "./dto/update-employee-status.dto";
import { EmployeesService } from "./employees.service";

@ApiTags("employees")
@ApiBearerAuth()
@UseGuards(AuthenticationGuard, PermissionsGuard)
@Controller("employees")
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Get()
  @RequirePermissions("employees.view")
  @ApiOperation({
    summary: "List employee accounts in the current organization",
  })
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.employeesService.list(user);
  }

  @Get("assignable")
  @ApiOperation({
    summary:
      "List active same-organization employees available for assignment or assignee filtering",
  })
  listAssignable(
    @CurrentUser() user: AuthenticatedUser,
    @Query("permission") permission?: string,
  ) {
    return this.employeesService.listAssignable(user, permission);
  }

  @Get("directory")
  @ApiOperation({
    summary:
      "List read-only employee directory profiles for active same-organization colleagues",
  })
  @ApiOkResponse({ description: "Read-only employee directory returned." })
  listDirectory(
    @CurrentUser() user: AuthenticatedUser,
    @Query("search") search?: string,
  ) {
    return this.employeesService.listDirectory(user, search);
  }

  @Get("directory/:employeeId")
  @ApiOperation({
    summary: "Retrieve a read-only employee profile from the directory",
  })
  @ApiOkResponse({ description: "Read-only employee profile returned." })
  @ApiNotFoundResponse({ description: "Employee not found." })
  findDirectoryProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Param("employeeId", new ParseUUIDPipe()) employeeId: string,
  ) {
    return this.employeesService.findDirectoryProfile(user, employeeId);
  }

  @Post()
  @RequirePermissions("employees.manage")
  @ApiOperation({
    summary: "Create an invited employee account in the current organization",
  })
  @ApiCreatedResponse({ description: "Employee account created." })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateEmployeeDto,
  ) {
    return this.employeesService.create(user, dto);
  }

  @Get(":employeeId")
  @RequirePermissions("employees.view")
  @ApiOperation({ summary: "Retrieve an employee account profile" })
  @ApiNotFoundResponse({ description: "Employee not found." })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param("employeeId", new ParseUUIDPipe()) employeeId: string,
  ) {
    return this.employeesService.findOne(user, employeeId);
  }

  @Patch(":employeeId")
  @RequirePermissions("employees.manage")
  @ApiOperation({
    summary: "Update an employee's persisted profile fields",
    description:
      "Updates contact, employment, and reporting-manager fields. Role and account status changes use separate protected operations.",
  })
  @ApiOkResponse({ description: "Employee profile updated." })
  @ApiBadRequestResponse({
    description: "No editable fields were provided or profile data is invalid.",
  })
  @ApiConflictResponse({
    description: "Email address is already assigned in this organization.",
  })
  @ApiNotFoundResponse({
    description: "Employee not found in this organization.",
  })
  @ApiForbiddenResponse({
    description:
      "Insufficient permission or administrator account is protected.",
  })
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Param("employeeId", new ParseUUIDPipe()) employeeId: string,
    @Body() dto: UpdateEmployeeProfileDto,
  ) {
    return this.employeesService.updateProfile(user, employeeId, dto);
  }

  @Patch(":employeeId/status")
  @RequirePermissions("employees.manage")
  @ApiOperation({ summary: "Activate or deactivate an employee account" })
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param("employeeId", new ParseUUIDPipe()) employeeId: string,
    @Body() dto: UpdateEmployeeStatusDto,
  ) {
    return this.employeesService.updateStatus(user, employeeId, dto);
  }

  @Patch(":employeeId/roles")
  @RequirePermissions("roles.manage")
  @ApiOperation({ summary: "Replace an employee's role assignments" })
  updateRoles(
    @CurrentUser() user: AuthenticatedUser,
    @Param("employeeId", new ParseUUIDPipe()) employeeId: string,
    @Body() dto: UpdateEmployeeRolesDto,
  ) {
    return this.employeesService.updateRoles(user, employeeId, dto);
  }

  @Patch(":employeeId/temporary-password")
  @RequirePermissions("employees.manage")
  @ApiOperation({
    summary: "Set a temporary password and require a forced password change",
  })
  setTemporaryPassword(
    @CurrentUser() user: AuthenticatedUser,
    @Param("employeeId", new ParseUUIDPipe()) employeeId: string,
    @Body() dto: SetTemporaryPasswordDto,
  ) {
    return this.employeesService.setTemporaryPassword(user, employeeId, dto);
  }
}
