import {
  Controller,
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
import { ArchiveService } from "./archive.service";

@ApiTags("archive")
@ApiBearerAuth()
@UseGuards(AuthenticationGuard, PermissionsGuard)
@Controller("archive")
export class ArchiveController {
  constructor(private readonly archiveService: ArchiveService) {}

  @Get()
  @ApiOperation({ summary: "List archived records visible to the signed-in user" })
  listArchived(
    @CurrentUser() user: AuthenticatedUser,
    @Query("entityType") entityType?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    const parsedPage = page ? Number.parseInt(page, 10) : undefined;
    const parsedPageSize = pageSize ? Number.parseInt(pageSize, 10) : undefined;
    return this.archiveService.listArchived(user, {
      entityType,
      page: Number.isFinite(parsedPage) ? parsedPage : undefined,
      pageSize: Number.isFinite(parsedPageSize) ? parsedPageSize : undefined,
    });
  }

  @Post(":entityType/:id")
  @ApiOperation({ summary: "Safely archive a record (recoverable)" })
  archiveRecord(
    @CurrentUser() user: AuthenticatedUser,
    @Param("entityType") entityType: string,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.archiveService.archiveRecord(user, entityType, id);
  }

  @Post(":entityType/:id/restore")
  @ApiOperation({ summary: "Restore an archived record" })
  restoreRecord(
    @CurrentUser() user: AuthenticatedUser,
    @Param("entityType") entityType: string,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.archiveService.restoreRecord(user, entityType, id);
  }
}
