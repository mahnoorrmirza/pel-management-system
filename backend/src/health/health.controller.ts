import { Controller, Get } from "@nestjs/common";
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from "@nestjs/swagger";
import { HealthService } from "./health.service";

@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: "Check API and database availability" })
  @ApiOkResponse({
    schema: {
      example: {
        status: "ok",
        database: "connected",
        timestamp: "2026-01-01T00:00:00.000Z",
      },
    },
  })
  @ApiServiceUnavailableResponse({
    description: "The database connectivity check failed.",
  })
  check(): Promise<{ status: "ok"; database: "connected"; timestamp: string }> {
    return this.healthService.check();
  }
}
