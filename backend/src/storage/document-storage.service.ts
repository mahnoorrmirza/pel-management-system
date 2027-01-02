import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, type ReadStream } from "node:fs";
import { lstat, mkdir, unlink, writeFile } from "node:fs/promises";
import * as path from "node:path";

export interface StoredFileResult {
  storageProvider: string;
  storageKey: string;
  sizeBytes: number;
  sha256: string;
  mimeType: string;
  originalName: string;
}

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
]);

const EXTENSION_BY_MIME: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
  "text/plain": ".txt",
};

const DEFAULT_MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MiB

function startsWithBytes(buffer: Buffer, signature: number[], offset = 0): boolean {
  if (buffer.byteLength < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i += 1) {
    if (buffer[offset + i] !== signature[i]) return false;
  }
  return true;
}

function isLikelyPlainText(buffer: Buffer): boolean {
  const sampleLength = Math.min(buffer.byteLength, 4096);
  // Reject executable headers (MZ / ELF / Mach-O / shebang scripts)
  if (startsWithBytes(buffer, [0x4d, 0x5a])) return false;
  if (startsWithBytes(buffer, [0x7f, 0x45, 0x4c, 0x46])) return false;
  if (startsWithBytes(buffer, [0x23, 0x21])) return false;
  for (let i = 0; i < sampleLength; i += 1) {
    const byte = buffer[i];
    if (byte === 0x00) return false;
  }
  return true;
}

function matchesMagicBytes(mimeType: string, buffer: Buffer): boolean {
  switch (mimeType) {
    case "application/pdf":
      return startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    case "image/png":
      return startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "image/jpeg":
      return startsWithBytes(buffer, [0xff, 0xd8, 0xff]);
    case "image/webp":
      return (
        startsWithBytes(buffer, [0x52, 0x49, 0x46, 0x46], 0) &&
        startsWithBytes(buffer, [0x57, 0x45, 0x42, 0x50], 8)
      );
    case "application/msword":
    case "application/vnd.ms-excel":
      return startsWithBytes(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
      return (
        startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04]) ||
        startsWithBytes(buffer, [0x50, 0x4b, 0x05, 0x06]) ||
        startsWithBytes(buffer, [0x50, 0x4b, 0x07, 0x08])
      );
    case "text/plain":
      return isLikelyPlainText(buffer);
    default:
      return false;
  }
}

@Injectable()
export class DocumentStorageService {
  private readonly baseDir: string;
  private readonly maxBytes: number;

  constructor(private readonly config: ConfigService) {
    const isProduction = this.config.get<string>("NODE_ENV") === "production";
    const configuredDir = this.config.get<string>("UPLOAD_DIR")?.trim();

    if (isProduction) {
      if (!configuredDir || !path.isAbsolute(configuredDir)) {
        throw new Error(
          "UPLOAD_DIR must be configured as an absolute path outside the public web root in production.",
        );
      }
      const resolved = path.resolve(configuredDir);
      const cwd = path.resolve(process.cwd());
      const cwdBoundary = cwd.endsWith(path.sep) ? cwd : `${cwd}${path.sep}`;
      if (
        /(^|\/)(public_html|www|htdocs)(\/|$)/i.test(resolved.replaceAll("\\", "/")) ||
        resolved === cwd ||
        resolved.startsWith(cwdBoundary)
      ) {
        throw new Error(
          "UPLOAD_DIR must reside outside the application directory and public web root in production.",
        );
      }
      this.baseDir = resolved;
    } else {
      this.baseDir = path.resolve(
        configuredDir || path.join(process.cwd(), "storage", "uploads"),
      );
    }

    const configuredMax = this.config.get<number>("MAX_UPLOAD_SIZE_BYTES");
    this.maxBytes =
      typeof configuredMax === "number" && configuredMax > 0
        ? configuredMax
        : DEFAULT_MAX_UPLOAD_BYTES;
  }

  get maxUploadBytes(): number {
    return this.maxBytes;
  }

  get providerName(): string {
    return "local";
  }

  private resolveSafePath(storageKey: string): string {
    if (!storageKey || storageKey.includes("\0")) {
      throw new BadRequestException("Invalid storage key");
    }
    const normalizedKey = storageKey.replaceAll("\\", "/");
    if (
      normalizedKey.startsWith("/") ||
      /^[a-zA-Z]:\//.test(normalizedKey) ||
      normalizedKey.split("/").some((segment) => segment === "..")
    ) {
      throw new BadRequestException("Invalid storage key");
    }
    const resolved = path.resolve(this.baseDir, ...normalizedKey.split("/").filter(Boolean));
    const boundary = this.baseDir.endsWith(path.sep)
      ? this.baseDir
      : `${this.baseDir}${path.sep}`;
    if (!resolved.startsWith(boundary)) {
      throw new BadRequestException("Invalid storage path");
    }
    return resolved;
  }

  sanitizeOriginalName(name: string): string {
    const base = path.basename(name || "document").replace(/[\r\n"\\/:*?<>|]/g, "_").trim();
    return (base || "document").slice(0, 200);
  }

  async save(
    organizationId: string,
    file: { originalname: string; mimetype: string; buffer: Buffer; size: number },
  ): Promise<StoredFileResult> {
    if (!file || !file.buffer || file.size <= 0) {
      throw new BadRequestException("Choose a non-empty file to upload.");
    }
    if (file.size > this.maxBytes) {
      throw new BadRequestException(
        `File exceeds the maximum allowed size of ${Math.round(this.maxBytes / (1024 * 1024))} MB.`,
      );
    }
    const mimeType = (file.mimetype || "").toLowerCase().trim();
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new BadRequestException(
        "Unsupported file type. Upload a PDF, image, Word, Excel, or text file.",
      );
    }
    if (!matchesMagicBytes(mimeType, file.buffer)) {
      throw new BadRequestException(
        "File content does not match the declared file type.",
      );
    }

    const safeOrg = organizationId.replace(/[^a-f0-9-]/gi, "");
    const ext = EXTENSION_BY_MIME[mimeType] ?? "";
    const storageKey = path.posix.join(safeOrg, `${randomUUID()}${ext}`);
    const fullPath = this.resolveSafePath(storageKey);

    await mkdir(path.dirname(fullPath), { recursive: true, mode: 0o750 });
    await writeFile(fullPath, file.buffer, { mode: 0o640 });

    const sha256 = createHash("sha256").update(file.buffer).digest("hex");

    return {
      storageProvider: this.providerName,
      storageKey,
      sizeBytes: file.buffer.byteLength,
      sha256,
      mimeType,
      originalName: this.sanitizeOriginalName(file.originalname),
    };
  }

  async openReadStream(storageKey: string): Promise<{ stream: ReadStream; sizeBytes: number }> {
    const fullPath = this.resolveSafePath(storageKey);
    try {
      const info = await lstat(fullPath);
      if (!info.isFile() || info.isSymbolicLink()) {
        throw new NotFoundException("Stored document file not found.");
      }
      return {
        stream: createReadStream(fullPath),
        sizeBytes: info.size,
      };
    } catch (error: unknown) {
      if (error instanceof NotFoundException) throw error;
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: unknown }).code ?? "")
          : "";
      if (code === "EACCES" || code === "EPERM") {
        throw new NotFoundException(
          "Stored document file cannot be read due to server storage permissions.",
        );
      }
      throw new NotFoundException("Stored document file not found.");
    }
  }

  async delete(storageKey: string): Promise<void> {
    const fullPath = this.resolveSafePath(storageKey);
    try {
      await unlink(fullPath);
    } catch (error: unknown) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? (error as { code?: string }).code
          : undefined;
      if (code !== "ENOENT") {
        throw error;
      }
    }
  }
}
