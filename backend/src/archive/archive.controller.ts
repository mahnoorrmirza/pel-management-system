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
import { EmptyTrashDto } from "./archive.dto";
import { ArchiveService } from "./archive.service";

@ApiTags("trash")
@ApiBearerAuth()
@UseGuards(AuthenticationGuard, PermissionsGuard)
@Controller(["archive", "trash"])
export class ArchiveController {
  constructor(private readonly archiveService: ArchiveService) {}

  @Get()
  @ApiOperation({ summary: "List trashed records visible to the signed-in user" })
  listArchived(
    @CurrentUser() user: AuthenticatedUser,
    @Query("entityType") entityType?: string,
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    const parsedPage = page ? Number.parseInt(page, 10) : undefined;
    const parsedPageSize = pageSize ? Number.parseInt(pageSize, 10) : undefined;
    return this.archiveService.listArchived(user, {
      entityType,
      search,
      page: Number.isFinite(parsedPage) ? parsedPage : undefined,
      pageSize: Number.isFinite(parsedPageSize) ? parsedPageSize : undefined,
    });
  }

  @Post("empty")
  @ApiOperation({ summary: "Permanently delete eligible records from Trash (Administrator only)" })
  emptyTrash(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: EmptyTrashDto,
  ) {
    return this.archiveService.emptyTrash(user, {
      entityType: dto.entityType,
      confirm: dto.confirm,
    });
  }

  @Post(":entityType/:id")
  @ApiOperation({ summary: "Move a record to Trash (recoverable soft delete)" })
  archiveRecord(
    @CurrentUser() user: AuthenticatedUser,
    @Param("entityType") entityType: string,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.archiveService.archiveRecord(user, entityType, id);
  }

  @Post(":entityType/:id/restore")
  @ApiOperation({ summary: "Restore a trashed record to its original state" })
  restoreRecord(
    @CurrentUser() user: AuthenticatedUser,
    @Param("entityType") entityType: string,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.archiveService.restoreRecord(user, entityType, id);
  }

  @Delete(":entityType/:id/permanent")
  @ApiOperation({ summary: "Permanently delete a trashed record (Administrator only)" })
  permanentlyDeleteRecord(
    @CurrentUser() user: AuthenticatedUser,
    @Param("entityType") entityType: string,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.archiveService.permanentlyDeleteRecord(user, entityType, id);
  }
}
