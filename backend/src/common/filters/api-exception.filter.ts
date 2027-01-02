import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Request, Response } from "express";

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const statusCode =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const responseBody =
      exception instanceof HttpException ? exception.getResponse() : undefined;
    const message = this.getMessage(responseBody, statusCode);
    const errorCode = this.getErrorCode(responseBody);

    if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      const prismaError =
        typeof exception === "object" &&
        exception !== null &&
        "code" in exception &&
        typeof exception.code === "string"
          ? exception.code
          : undefined;
      this.logger.error(
        JSON.stringify({
          statusCode,
          method: request.method,
          path: request.originalUrl,
          errorName:
            exception instanceof Error ? exception.name : "UnknownError",
          errorCode: prismaError,
          message:
            exception instanceof Error
              ? exception.message
              : "Unhandled exception",
        }),
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    response.status(statusCode).json({
      statusCode,
      ...(errorCode ? { errorCode } : {}),
      timestamp: new Date().toISOString(),
      path: request.originalUrl,
      method: request.method,
      message,
    });
  }

  private getMessage(
    responseBody: string | object | undefined,
    statusCode: number,
  ): string | string[] {
    if (typeof responseBody === "string") {
      return responseBody;
    }

    if (
      responseBody &&
      "message" in responseBody &&
      (typeof responseBody.message === "string" ||
        (Array.isArray(responseBody.message) &&
          responseBody.message.every((item) => typeof item === "string")))
    ) {
      return responseBody.message;
    }

    return statusCode === HttpStatus.INTERNAL_SERVER_ERROR
      ? "Internal server error"
      : "Request failed";
  }

  private getErrorCode(
    responseBody: string | object | undefined,
  ): string | undefined {
    if (
      responseBody &&
      typeof responseBody === "object" &&
      "errorCode" in responseBody &&
      typeof responseBody.errorCode === "string" &&
      responseBody.errorCode.trim().length > 0
    ) {
      return responseBody.errorCode;
    }
    return undefined;
  }
}
