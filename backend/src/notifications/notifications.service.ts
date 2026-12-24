import { Injectable, NotFoundException } from "@nestjs/common";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { PrismaService } from "../prisma/prisma.service";

export interface CreateNotificationInput {
  organizationId: string;
  userId: string;
  title: string;
  message: string;
  entityType?: string | null;
  entityId?: string | null;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    actor: AuthenticatedUser,
    options: { unreadOnly?: boolean; page?: number; pageSize?: number } = {},
  ) {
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
}
