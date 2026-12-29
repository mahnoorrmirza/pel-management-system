import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { AuthenticationGuard } from "../auth/guards/authentication.guard";
import { PermissionsGuard } from "../auth/guards/permissions.guard";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import {
  CreateSavedFilterDto,
  RecordRecentViewDto,
  ToggleFavoriteDto,
} from "./workspace.dto";
import { WorkspaceService } from "./workspace.service";

@ApiTags("workspace")
@ApiBearerAuth()
@UseGuards(AuthenticationGuard, PermissionsGuard)
@Controller("workspace")
export class WorkspaceController {
  constructor(private readonly workspaceService: WorkspaceService) {}

  @Get("favorites")
  @ApiOperation({ summary: "List pinned favorite records for the signed-in user" })
  listFavorites(
    @CurrentUser() user: AuthenticatedUser,
    @Query("entityType") entityType?: string,
  ) {
    return this.workspaceService.listFavorites(user, entityType);
  }

  @Post("favorites/toggle")
  @ApiOperation({ summary: "Pin or unpin a favorite record for the signed-in user" })
  toggleFavorite(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ToggleFavoriteDto,
  ) {
    return this.workspaceService.toggleFavorite(user, dto);
  }

  @Get("saved-filters")
  @ApiOperation({ summary: "List saved filters for the signed-in user" })
  listSavedFilters(
    @CurrentUser() user: AuthenticatedUser,
    @Query("module") module?: string,
  ) {
    return this.workspaceService.listSavedFilters(user, module);
  }

  @Post("saved-filters")
  @ApiOperation({ summary: "Create a saved filter view for the signed-in user" })
  createSavedFilter(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSavedFilterDto,
  ) {
    return this.workspaceService.createSavedFilter(user, dto);
  }

  @Delete("saved-filters/:id")
  @ApiOperation({ summary: "Delete a saved filter owned by the signed-in user" })
  deleteSavedFilter(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.workspaceService.deleteSavedFilter(user, id);
  }

  @Get("recent")
  @ApiOperation({ summary: "List recently viewed records for the signed-in user" })
  listRecentViews(
    @CurrentUser() user: AuthenticatedUser,
    @Query("entityType") entityType?: string,
  ) {
    return this.workspaceService.listRecentViews(user, entityType);
  }

  @Post("recent")
  @ApiOperation({ summary: "Record a recently viewed record for the signed-in user" })
  recordRecentView(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RecordRecentViewDto,
  ) {
    return this.workspaceService.recordRecentView(user, dto);
  }

  @Delete("recent")
  @ApiOperation({ summary: "Clear all recently viewed records for the signed-in user" })
  clearRecentViews(@CurrentUser() user: AuthenticatedUser) {
    return this.workspaceService.clearRecentViews(user);
  }
}
