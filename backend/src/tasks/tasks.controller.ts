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
  CompleteTaskDto,
  CreateFollowUpDto,
  CreateTaskDto,
  ListFollowUpsQueryDto,
  ListTasksQueryDto,
  UpdateTaskDto,
} from "./tasks.dto";
import { TasksService } from "./tasks.service";

@ApiTags("tasks")
@ApiBearerAuth()
@UseGuards(AuthenticationGuard, PermissionsGuard)
@Controller("tasks")
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get()
  @RequirePermissions("tasks.view")
  @ApiOperation({ summary: "List tasks with view filters (open, overdue, today, upcoming, completed, mine, team)" })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListTasksQueryDto,
  ) {
    return this.tasksService.list(user, query);
  }

  @Post()
  @RequirePermissions("tasks.manage")
  @ApiOperation({ summary: "Create a new task" })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateTaskDto) {
    return this.tasksService.create(user, dto);
  }

  @Get("follow-ups")
  @RequirePermissions("tasks.view")
  @ApiOperation({ summary: "List follow-up logs within permitted scope" })
  listFollowUps(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListFollowUpsQueryDto,
  ) {
    return this.tasksService.listFollowUps(user, query);
  }

  @Post("follow-ups")
  @RequirePermissions("tasks.manage")
  @ApiOperation({ summary: "Log a new follow-up interaction" })
  createFollowUp(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateFollowUpDto,
  ) {
    return this.tasksService.createFollowUp(user, dto);
  }

  @Get(":taskId")
  @RequirePermissions("tasks.view")
  @ApiOperation({ summary: "Retrieve a task and its history" })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param("taskId", new ParseUUIDPipe()) taskId: string,
  ) {
    return this.tasksService.findOne(user, taskId);
  }

  @Patch(":taskId")
  @RequirePermissions("tasks.manage")
  @ApiOperation({ summary: "Update a task" })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("taskId", new ParseUUIDPipe()) taskId: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasksService.update(user, taskId, dto);
  }

  @Post(":taskId/complete")
  @RequirePermissions("tasks.manage")
  @ApiOperation({ summary: "Mark a task completed" })
  complete(
    @CurrentUser() user: AuthenticatedUser,
    @Param("taskId", new ParseUUIDPipe()) taskId: string,
    @Body() dto: CompleteTaskDto,
  ) {
    return this.tasksService.complete(user, taskId, dto);
  }
}
