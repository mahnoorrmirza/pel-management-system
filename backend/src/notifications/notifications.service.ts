import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { TaskStatus, UserStatus } from "../generated/prisma/client";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { PrismaService } from "../prisma/prisma.service";

export type NotificationPreferenceKey =
  | "newLeadAssignments"
  | "newStudentAssignments"
  | "upcomingFollowUps"
  | "overdueTasks"
  | "applicationStatusUpdates"
  | "documentStatusUpdates";

export interface CreateNotificationInput {
  organizationId: string;
  userId: string;
  title: string;
  message: string;
  entityType?: string | null;
  entityId?: string | null;
  preferenceKey?: NotificationPreferenceKey;
  dedupeWindowMinutes?: number;
  dedupeMatchMessage?: boolean;
}

const DEFAULT_DEDUPE_WINDOW_MINUTES = 5;
const OVERDUE_DEDUPE_WINDOW_MINUTES = 24 * 60;
const OVERDUE_SYNC_COOLDOWN_MS = 5 * 60 * 1000;
const MAX_OVERDUE_TASKS_PER_SYNC = 25;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly lastOverdueSyncByUser = new Map<string, number>();

  constructor(private readonly prisma: PrismaService) {}

  async list(
    actor: AuthenticatedUser,
    options: { unreadOnly?: boolean; page?: number; pageSize?: number } = {},
  ) {
    await this.syncOverdueTaskNotifications(actor, false);

    const page = Math.max(1, Math.floor(options.page ?? 1));
    const pageSize = Math.min(100, Math.max(1, Math.floor(options.pageSize ?? 20)));
    const where = {
      organizationId: actor.organizationId,
      userId: actor.id,
      ...(options.unreadOnly ? { isRead: false } : {}),
    };

    const [data, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          title: true,
          message: true,
          entityType: true,
          entityId: true,
          isRead: true,
          readAt: true,
          createdAt: true,
        },
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({
        where: {
          organizationId: actor.organizationId,
          userId: actor.id,
          isRead: false,
        },
      }),
    ]);

    return {
      data,
      unreadCount,
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  async markRead(actor: AuthenticatedUser, notificationId: string) {
    const existing = await this.prisma.notification.findFirst({
      where: {
        id: notificationId,
        organizationId: actor.organizationId,
        userId: actor.id,
      },
      select: { id: true, isRead: true, readAt: true },
    });

    if (!existing) {
      throw new NotFoundException("Notification not found");
    }

    if (existing.isRead) {
      return existing;
    }

    return this.prisma.notification.update({
      where: { id: existing.id },
      data: { isRead: true, readAt: new Date() },
      select: {
        id: true,
        title: true,
        message: true,
        entityType: true,
        entityId: true,
        isRead: true,
        readAt: true,
        createdAt: true,
      },
    });
  }

  async markAllRead(actor: AuthenticatedUser) {
    const result = await this.prisma.notification.updateMany({
      where: {
        organizationId: actor.organizationId,
        userId: actor.id,
        isRead: false,
      },
      data: { isRead: true, readAt: new Date() },
    });

    return { updated: result.count };
  }

  async createNotification(input: CreateNotificationInput) {
    return this.prisma.notification.create({
      data: {
        organizationId: input.organizationId,
        userId: input.userId,
        title: input.title.trim().slice(0, 180),
        message: input.message.trim().slice(0, 500),
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
      },
      select: {
        id: true,
        title: true,
        message: true,
        entityType: true,
        entityId: true,
        isRead: true,
        readAt: true,
        createdAt: true,
      },
    });
  }

  /**
   * Safely creates an in-app notification after a business transaction succeeds.
   * Validates active recipient membership inside the organization, respects user
   * notification preferences, prevents duplicates inside the configured window,
   * and never throws so upstream business operations are unaffected.
   */
  async notifySafe(input: CreateNotificationInput) {
    const organizationId = input.organizationId?.trim();
    const userId = input.userId?.trim();
    if (!organizationId || !userId) {
      return null;
    }

    const title = input.title.trim().slice(0, 180);
    const message = input.message.trim().slice(0, 500);
    if (!title || !message) {
      return null;
    }

    try {
      if (typeof this.prisma.user?.findFirst === "function") {
        const recipient = await this.prisma.user.findFirst({
          where: {
            id: userId,
            organizationId,
            status: UserStatus.ACTIVE,
            deactivatedAt: null,
          },
          select: { id: true, preferences: true },
        });
        if (!recipient) {
          return null;
        }
        if (input.preferenceKey && recipient.preferences && typeof recipient.preferences === "object") {
          const prefs = (recipient.preferences as { notifications?: Record<string, unknown> }).notifications;
          if (prefs && prefs[input.preferenceKey] === false) {
            return null;
          }
        }
      }

      const dedupeWindow = input.dedupeWindowMinutes ?? DEFAULT_DEDUPE_WINDOW_MINUTES;
      if (dedupeWindow > 0 && typeof this.prisma.notification?.findFirst === "function") {
        const since = new Date(Date.now() - dedupeWindow * 60 * 1000);
        const duplicate = await this.prisma.notification.findFirst({
          where: {
            organizationId,
            userId,
            title,
            ...(input.dedupeMatchMessage ? { message } : {}),
            entityType: input.entityType ?? null,
            entityId: input.entityId ?? null,
            createdAt: { gte: since },
          },
          select: { id: true },
        });
        if (duplicate) {
          return null;
        }
      }

      return await this.createNotification({
        organizationId,
        userId,
        title,
        message,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
      });
    } catch (error) {
      this.logger.warn(
        JSON.stringify({
          event: "notification.create_failed",
          entityType: input.entityType ?? null,
          errorName: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return null;
    }
  }

  /**
   * Generates at most one overdue-task reminder per task per 24 hours for the
   * signed-in user within their organization. Never throws and never leaks
   * tasks belonging to other users or organizations.
   */
  async syncOverdueTaskNotifications(
    actor: AuthenticatedUser,
    force = false,
  ): Promise<number> {
    if (!actor?.id || !actor?.organizationId) {
      return 0;
    }
    if (typeof this.prisma.task?.findMany !== "function") {
      return 0;
    }

    const cacheKey = `${actor.organizationId}:${actor.id}`;
    const nowMs = Date.now();
    const lastSync = this.lastOverdueSyncByUser.get(cacheKey) ?? 0;
    if (!force && nowMs - lastSync < OVERDUE_SYNC_COOLDOWN_MS) {
      return 0;
    }
    this.lastOverdueSyncByUser.set(cacheKey, nowMs);

    try {
      const now = new Date();
      const startOfTodayUtc = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
      );

      const overdueTasks = await this.prisma.task.findMany({
        where: {
          organizationId: actor.organizationId,
          assignedEmployeeId: actor.id,
          archivedAt: null,
          status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
          dueAt: { lt: startOfTodayUtc },
        },
        select: {
          id: true,
          title: true,
          category: true,
          dueAt: true,
        },
        orderBy: [{ dueAt: "asc" }],
        take: MAX_OVERDUE_TASKS_PER_SYNC,
      });

      let created = 0;
      for (const task of overdueTasks) {
        const dueLabel = task.dueAt.toISOString().slice(0, 10);
        const result = await this.notifySafe({
          organizationId: actor.organizationId,
          userId: actor.id,
          title: "Overdue task reminder",
          message: `Task "${task.title}" (${task.category}) was due on ${dueLabel}.`,
          entityType: "Task",
          entityId: task.id,
          preferenceKey: "overdueTasks",
          dedupeWindowMinutes: OVERDUE_DEDUPE_WINDOW_MINUTES,
        });
        if (result) {
          created += 1;
        }
      }
      return created;
    } catch (error) {
      this.logger.warn(
        JSON.stringify({
          event: "notification.overdue_sync_failed",
          errorName: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return 0;
    }
  }
}
