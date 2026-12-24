import {
  Body,
  Controller,
  Delete,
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
  CreateCustomFieldDto,
  CreateSystemOptionDto,
  ListOptionsQueryDto,
  UpdateCustomFieldDto,
  UpdateOrganizationSettingsDto,
  UpdateSystemOptionDto,
  UpdateUserPreferencesDto,
} from "./settings.dto";
import { SettingsService } from "./settings.service";

@ApiTags("settings")
@ApiBearerAuth()
@UseGuards(AuthenticationGuard, PermissionsGuard)
@Controller("settings")
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @ApiOperation({ summary: "Load workspace settings, options, custom fields, and preferences" })
  getAll(@CurrentUser() user: AuthenticatedUser) {
    return this.settingsService.getAll(user);
  }

  @Patch("organization")
  @RequirePermissions("settings.org.manage")
  @ApiOperation({ summary: "Update organization name and workspace settings" })
  updateOrganization(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateOrganizationSettingsDto,
  ) {
    return this.settingsService.updateOrganization(user, dto);
  }

  @Patch("preferences")
  @ApiOperation({ summary: "Update the signed-in user's personal preferences" })
  updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateUserPreferencesDto,
  ) {
    return this.settingsService.updatePreferences(user, dto);
  }

  @Get("options")
  @ApiOperation({ summary: "List dropdown and management option lists" })
  listOptions(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListOptionsQueryDto,
  ) {
    return this.settingsService.listOptions(user, query);
  }

  @Post("options")
  @RequirePermissions("settings.options.manage")
  @ApiOperation({ summary: "Add a custom option to a management list" })
  createOption(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSystemOptionDto,
  ) {
    return this.settingsService.createOption(user, dto);
  }

  @Patch("options/:optionId")
  @RequirePermissions("settings.options.manage")
  @ApiOperation({ summary: "Update a management option (built-in statuses stay active)" })
  updateOption(
    @CurrentUser() user: AuthenticatedUser,
    @Param("optionId", new ParseUUIDPipe()) optionId: string,
    @Body() dto: UpdateSystemOptionDto,
  ) {
    return this.settingsService.updateOption(user, optionId, dto);
  }

  @Delete("options/:optionId")
  @RequirePermissions("settings.options.manage")
  @ApiOperation({ summary: "Delete a non-built-in management option" })
  deleteOption(
    @CurrentUser() user: AuthenticatedUser,
    @Param("optionId", new ParseUUIDPipe()) optionId: string,
  ) {
    return this.settingsService.deleteOption(user, optionId);
  }

  @Get("custom-fields")
  @ApiOperation({ summary: "List custom field definitions" })
  listCustomFields(@CurrentUser() user: AuthenticatedUser) {
    return this.settingsService.listCustomFields(user);
  }

  @Post("custom-fields")
  @RequirePermissions("settings.fields.manage")
  @ApiOperation({ summary: "Create a custom student field" })
  createCustomField(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCustomFieldDto,
  ) {
    return this.settingsService.createCustomField(user, dto);
  }

  @Patch("custom-fields/:fieldId")
  @RequirePermissions("settings.fields.manage")
  @ApiOperation({ summary: "Update a custom student field" })
  updateCustomField(
    @CurrentUser() user: AuthenticatedUser,
    @Param("fieldId", new ParseUUIDPipe()) fieldId: string,
    @Body() dto: UpdateCustomFieldDto,
  ) {
    return this.settingsService.updateCustomField(user, fieldId, dto);
  }

  @Delete("custom-fields/:fieldId")
  @RequirePermissions("settings.fields.manage")
  @ApiOperation({ summary: "Delete a custom student field" })
  deleteCustomField(
    @CurrentUser() user: AuthenticatedUser,
    @Param("fieldId", new ParseUUIDPipe()) fieldId: string,
  ) {
    return this.settingsService.deleteCustomField(user, fieldId);
  }
}
