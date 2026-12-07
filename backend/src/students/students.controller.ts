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
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { AuthenticationGuard } from "../auth/guards/authentication.guard";
import { PermissionsGuard } from "../auth/guards/permissions.guard";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { CreateStudentDto } from "./dto/create-student.dto";
import { ListStudentsQueryDto } from "./dto/list-students-query.dto";
import { UpdateStudentDto } from "./dto/update-student.dto";
import { StudentsService } from "./students.service";

@ApiTags("students")
@ApiBearerAuth()
@UseGuards(AuthenticationGuard, PermissionsGuard)
@Controller("students")
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Get()
  @RequirePermissions("students.view")
  @ApiOperation({
    summary: "Search and list students in the current organization",
  })
  @ApiQuery({ name: "page", required: false, type: Number, example: 1 })
  @ApiQuery({ name: "pageSize", required: false, type: Number, example: 20 })
  @ApiQuery({ name: "search", required: false, type: String })
  @ApiQuery({
    name: "status",
    required: false,
    enum: [
      "New enquiry",
      "In progress",
      "Offer received",
      "Visa approved",
      "On hold",
    ],
  })
  @ApiQuery({ name: "intendedDestination", required: false, type: String })
  @ApiQuery({ name: "educationLevel", required: false, type: String })
  @ApiQuery({ name: "assignedEmployeeId", required: false, type: String })
  @ApiQuery({
    name: "sortBy",
    required: false,
    enum: ["createdAt", "fullName"],
  })
  @ApiQuery({ name: "sortOrder", required: false, enum: ["asc", "desc"] })
  @ApiOkResponse({
    description: "Paginated student results and pagination metadata.",
  })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListStudentsQueryDto,
  ) {
    return this.studentsService.list(user.organizationId, query);
  }

  @Post()
  @RequirePermissions("students.manage")
  @ApiOperation({
    summary: "Create a student and generate an organization-unique reference",
  })
  @ApiCreatedResponse({ description: "Student record created." })
  @ApiBadRequestResponse({
    description: "Student data or assignee is invalid.",
  })
  @ApiConflictResponse({
    description:
      "A student reference number already exists in this organization.",
  })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateStudentDto,
  ) {
    return this.studentsService.create(user, dto);
  }

  @Get(":studentId")
  @RequirePermissions("students.view")
  @ApiOperation({ summary: "Retrieve a student profile and academic history" })
  @ApiNotFoundResponse({ description: "Student not found." })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param("studentId", new ParseUUIDPipe()) studentId: string,
  ) {
    return this.studentsService.findOne(user.organizationId, studentId);
  }

  @Patch(":studentId")
  @RequirePermissions("students.manage")
  @ApiOperation({ summary: "Update a student profile and academic history" })
  @ApiOkResponse({ description: "Student record updated." })
  @ApiBadRequestResponse({
    description: "No editable fields were provided or student data is invalid.",
  })
  @ApiConflictResponse({
    description:
      "A student reference number conflicts within the organization.",
  })
  @ApiForbiddenResponse({
    description: "The authenticated user lacks permission.",
  })
  @ApiNotFoundResponse({
    description: "Student not found in the current organization.",
  })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("studentId", new ParseUUIDPipe()) studentId: string,
    @Body() dto: UpdateStudentDto,
  ) {
    return this.studentsService.update(user, studentId, dto);
  }
}
