import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import {
  NOTIFICATIONS_QUEUE,
  NotificationJob,
} from './notifications.constants';

export type Pagination = { page: number; limit: number };

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(NOTIFICATIONS_QUEUE) private readonly queue: Queue,
  ) {}

  async enqueue(job: NotificationJob) {
    if (job.actorId === job.userId) return;
    await this.queue.add('send', job, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: true,
    });
  }

  async list(
    userId: string,
    { page, limit, unreadOnly }: Pagination & { unreadOnly?: boolean },
  ) {
    const where = { userId, ...(unreadOnly ? { read: false } : {}) };
    const [total, items] = await Promise.all([
      this.prisma.notification.count({ where }),
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          actor: {
            select: { id: true, username: true, name: true, avatar: true },
          },
        },
      }),
    ]);

    return {
      data: items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async unreadCount(userId: string) {
    const count = await this.prisma.notification.count({
      where: { userId, read: false },
    });
    return { count };
  }

  async markAsRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { read: true },
    });
    return { success: true };
  }

  async markAllAsRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    });
    return { success: true };
  }

  // Llamado por el processor: crea el registro en DB
  async create({ userId, type, actorId, postId, commentId }: NotificationJob) {
    return this.prisma.notification.create({
      data: {
        userId,
        type: type,
        actorId,
        postId,
        commentId,
      },
    });
  }
}
