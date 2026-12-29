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
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { AuthenticationGuard } from "../auth/guards/authentication.guard";
import { PermissionsGuard } from "../auth/guards/permissions.guard";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import {
  BulkUpdateLeadsDto,
  ConvertLeadDto,
  CreateLeadDto,
  CreateLeadFollowUpDto,
  FindLeadDuplicatesQueryDto,
  ListLeadsQueryDto,
  UpdateLeadDto,
} from "./leads.dto";
import { LeadsService } from "./leads.service";

@ApiTags("leads")
@ApiBearerAuth()
@UseGuards(AuthenticationGuard, PermissionsGuard)
@Controller("leads")
export class LeadsController {
  constructor(private readonly leadsService: LeadsService) {}

  @Get()
  @RequirePermissions("leads.view")
  @ApiOperation({ summary: "List and filter enquiries within permitted scope" })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListLeadsQueryDto,
  ) {
    return this.leadsService.list(user, query);
  }

  @Get("summary")
  @RequirePermissions("leads.view")
  @ApiOperation({ summary: "Retrieve scoped enquiry pipeline summary counts" })
  summary(@CurrentUser() user: AuthenticatedUser) {
    return this.leadsService.getSummary(user);
  }

  @Get("duplicates")
  @RequirePermissions("leads.view")
  @ApiOperation({
    summary: "Check for matching active enquiries or students by email/phone",
  })
  duplicates(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: FindLeadDuplicatesQueryDto,
  ) {
    return this.leadsService.findDuplicates(user, query);
  }

  @Post("bulk")
  @RequirePermissions("leads.manage")
  @ApiOperation({
    summary: "Bulk update status and/or assigned employee on enquiries",
  })
  bulkUpdate(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BulkUpdateLeadsDto,
  ) {
    return this.leadsService.bulkUpdate(user, dto);
  }

  @Post()
  @RequirePermissions("leads.manage")
  @ApiOperation({ summary: "Create a new enquiry and sync follow-up task" })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateLeadDto) {
    return this.leadsService.create(user, dto);
  }

  @Get(":leadId")
  @RequirePermissions("leads.view")
  @ApiOperation({ summary: "Retrieve an enquiry and its contact history" })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param("leadId", new ParseUUIDPipe()) leadId: string,
  ) {
    return this.leadsService.findOne(user, leadId);
  }

  @Patch(":leadId")
  @RequirePermissions("leads.manage")
  @ApiOperation({ summary: "Update an enquiry and sync its follow-up task" })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("leadId", new ParseUUIDPipe()) leadId: string,
    @Body() dto: UpdateLeadDto,
  ) {
    return this.leadsService.update(user, leadId, dto);
  }

  @Post(":leadId/follow-ups")
  @RequirePermissions("leads.manage")
  @ApiOperation({ summary: "Log a follow-up note and optionally schedule next date" })
  addFollowUp(
    @CurrentUser() user: AuthenticatedUser,
    @Param("leadId", new ParseUUIDPipe()) leadId: string,
    @Body() dto: CreateLeadFollowUpDto,
  ) {
    return this.leadsService.addFollowUp(user, leadId, dto);
  }

  @Post(":leadId/convert")
  @RequirePermissions("leads.convert")
  @ApiOperation({ summary: "Convert an enquiry into a student record once" })
  convert(
    @CurrentUser() user: AuthenticatedUser,
    @Param("leadId", new ParseUUIDPipe()) leadId: string,
    @Body() dto: ConvertLeadDto,
  ) {
    return this.leadsService.convertToStudent(user, leadId, dto);
  }
}
