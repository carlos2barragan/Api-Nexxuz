import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import {
  NOTIFICATIONS_QUEUE,
  NotificationJob,
} from './notifications.constants';
import { NotificationsService } from './notifications.service';
import { NotificationsGateway } from './notifications.gateway';

@Injectable()
@Processor(NOTIFICATIONS_QUEUE)
export class NotificationsProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(
    private readonly notifications: NotificationsService,
    private readonly gateway: NotificationsGateway,
  ) {
    super();
  }

  async process(job: Job<NotificationJob>) {
    const data = job.data;
    const notification = await this.notifications.create(data);

    this.gateway.emitToUser(data.userId, 'notification', {
      id: notification.id,
      type: notification.type,
      createdAt: notification.createdAt,
    });

    this.logger.log(
      `Notificación ${notification.type} enviada a ${data.userId}`,
    );
    return notification;
  }
}
