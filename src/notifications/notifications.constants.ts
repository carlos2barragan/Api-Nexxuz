export const NOTIFICATIONS_QUEUE = 'notifications';

export type NotificationType = 'LIKE' | 'COMMENT' | 'FOLLOW';

export type NotificationJob = {
  userId: string;
  type: NotificationType;
  actorId?: string;
  postId?: string;
  commentId?: string;
};
