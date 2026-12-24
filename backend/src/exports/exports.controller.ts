import { Controller, Get, Param, Query, Res, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Response } from "express";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { RequireAnyPermission } from "../auth/decorators/require-any-permission.decorator";
import { AuthenticationGuard } from "../auth/guards/authentication.guard";
import { PermissionsGuard } from "../auth/guards/permissions.guard";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { ExportsService } from "./exports.service";

@ApiTags("exports")
@ApiBearerAuth()
@UseGuards(AuthenticationGuard, PermissionsGuard)
@Controller("exports")
export class ExportsController {
  constructor(private readonly exportsService: ExportsService) {}

  @Get(":module")
  @RequireAnyPermission("reports.view.all", "reports.view.team")
  @ApiOperation({ summary: "Export scoped module or analytics data as XLSX, CSV, or PDF" })
  async exportModule(
    @CurrentUser() user: AuthenticatedUser,
    @Param("module") moduleName: string,
    @Query("format") format: string | undefined,
    @Query("dateFrom") dateFrom: string | undefined,
    @Query("dateTo") dateTo: string | undefined,
    @Res() res: Response,
  ) {
    const result = await this.exportsService.generateExport(
      user,
      moduleName,
      format,
      dateFrom,
      dateTo,
    );

    res.setHeader("Content-Type", result.contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.filename}"`,
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.send(result.buffer);
  }
}
