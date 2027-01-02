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
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import type { Response } from "express";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { RequireAnyPermission } from "../auth/decorators/require-any-permission.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { AuthenticationGuard } from "../auth/guards/authentication.guard";
import { PermissionsGuard } from "../auth/guards/permissions.guard";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import {
  AddDocumentNoteDto,
  ListDocumentsQueryDto,
  UpdateDocumentDto,
  UploadDocumentDto,
} from "./documents.dto";
import { DocumentsService, type UploadedFilePayload } from "./documents.service";

@ApiTags("documents")
@ApiBearerAuth()
@UseGuards(AuthenticationGuard, PermissionsGuard)
@Controller("documents")
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get()
  @RequirePermissions("documents.view")
  @ApiOperation({ summary: "List documents for accessible students" })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListDocumentsQueryDto,
  ) {
    return this.documentsService.list(user, query);
  }

  @Post()
  @RequirePermissions("documents.upload")
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 50 * 1024 * 1024 },
    }),
  )
  @ApiOperation({ summary: "Upload a document file for a student" })
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UploadDocumentDto,
    @UploadedFile() file: UploadedFilePayload | undefined,
  ) {
    return this.documentsService.upload(user, dto, file);
  }

  @Get(":documentId")
  @RequirePermissions("documents.view")
  @ApiOperation({ summary: "Retrieve document metadata, status history, and review notes" })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param("documentId", new ParseUUIDPipe()) documentId: string,
  ) {
    return this.documentsService.findOne(user, documentId);
  }

  private static readonly PREVIEWABLE_MIME_TYPES = new Set([
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/webp",
  ]);

  private async streamDocument(
    user: AuthenticatedUser,
    documentId: string,
    mode: "download" | "preview",
    res: Response,
  ) {
    const file = await this.documentsService.openDownload(user, documentId, mode);
    const encodedName = encodeURIComponent(file.originalName);
    const fallbackName = file.originalName
      .replace(/[^\x20-\x7E]/g, "_")
      .replace(/[\r\n";\\]/g, "_");
    const normalizedMime =
      (file.mimeType || "application/octet-stream").split(";")[0].trim().toLowerCase() ||
      "application/octet-stream";
    const allowInline =
      mode === "preview" &&
      DocumentsController.PREVIEWABLE_MIME_TYPES.has(normalizedMime);
    const disposition = allowInline ? "inline" : "attachment";

    res.setHeader("Content-Type", normalizedMime);
    res.setHeader("Content-Length", String(file.sizeBytes));
    res.setHeader(
      "Content-Disposition",
      `${disposition}; filename="${fallbackName}"; filename*=UTF-8''${encodedName}`,
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");

    res.once("close", () => {
      if (!res.writableEnded) {
        file.stream.destroy();
      }
    });

    file.stream.on("error", () => {
      if (!res.headersSent) {
        res.status(500).json({
          statusCode: 500,
          message: "Failed to read stored document file.",
        });
      } else {
        res.destroy();
      }
    });
    file.stream.pipe(res);
  }

  @Get(":documentId/preview")
  @RequirePermissions("documents.view")
  @ApiOperation({ summary: "Stream an authorized document inline for preview when supported" })
  async preview(
    @CurrentUser() user: AuthenticatedUser,
    @Param("documentId", new ParseUUIDPipe()) documentId: string,
    @Res() res: Response,
  ) {
    await this.streamDocument(user, documentId, "preview", res);
  }

  @Get(":documentId/download")
  @RequirePermissions("documents.view")
  @ApiOperation({ summary: "Stream an authorized document download" })
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param("documentId", new ParseUUIDPipe()) documentId: string,
    @Res() res: Response,
  ) {
    await this.streamDocument(user, documentId, "download", res);
  }

  @Patch(":documentId")
  @RequireAnyPermission("documents.review", "documents.upload")
  @ApiOperation({ summary: "Update document metadata or review status" })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("documentId", new ParseUUIDPipe()) documentId: string,
    @Body() dto: UpdateDocumentDto,
  ) {
    return this.documentsService.update(user, documentId, dto);
  }

  @Post(":documentId/notes")
  @RequireAnyPermission("documents.review", "documents.upload")
  @ApiOperation({ summary: "Add a review note to a document" })
  addNote(
    @CurrentUser() user: AuthenticatedUser,
    @Param("documentId", new ParseUUIDPipe()) documentId: string,
    @Body() dto: AddDocumentNoteDto,
  ) {
    return this.documentsService.addNote(user, documentId, dto);
  }

  @Delete(":documentId")
  @RequirePermissions("documents.delete")
  @ApiOperation({ summary: "Move a document to Trash (recoverable; stored file preserved)" })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param("documentId", new ParseUUIDPipe()) documentId: string,
  ) {
    return this.documentsService.remove(user, documentId);
  }
}
