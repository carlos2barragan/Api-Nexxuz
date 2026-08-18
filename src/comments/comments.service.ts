import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateCommentDto } from './dto/create-comment.dto';

const authorSelect = {
  id: true,
  username: true,
  name: true,
  avatar: true,
};

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(userId: string, postId: string, dto: CreateCommentDto) {
    const post = await this.prisma.post.findUnique({ where: { id: postId } });
    if (!post) throw new NotFoundException('Post no encontrado');

    const comment = await this.prisma.comment.create({
      data: {
        content: dto.content,
        postId,
        authorId: userId,
        parentId: dto.parentId ?? null,
      },
      include: {
        author: { select: authorSelect },
        _count: { select: { likes: true, replies: true } },
      },
    });

    if (post.authorId !== userId) {
      await this.notifications.enqueue({
        userId: post.authorId,
        type: 'COMMENT',
        actorId: userId,
        postId,
        commentId: comment.id,
      });
    }

    return { ...comment, likedByMe: false };
  }

  async listByPost(postId: string, page: number, limit: number) {
    const where = { postId, parentId: null };
    const [total, comments] = await Promise.all([
      this.prisma.comment.count({ where }),
      this.prisma.comment.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          author: { select: authorSelect },
          _count: { select: { likes: true, replies: true } },
        },
      }),
    ]);

    return {
      data: comments.map((c) => ({ ...c, likedByMe: false })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async remove(userId: string, id: string) {
    const comment = await this.prisma.comment.findUnique({ where: { id } });
    if (!comment) throw new NotFoundException('Comentario no encontrado');
    if (comment.authorId !== userId) {
      throw new ForbiddenException('No puedes eliminar un comentario ajeno');
    }
    await this.prisma.comment.delete({ where: { id } });
    return { success: true };
  }

  async like(userId: string, id: string) {
    const comment = await this.prisma.comment.findUnique({ where: { id } });
    if (!comment) throw new NotFoundException('Comentario no encontrado');

    await this.prisma.like.upsert({
      where: { userId_commentId: { userId, commentId: id } },
      create: { userId, commentId: id },
      update: {},
    });

    if (comment.authorId !== userId) {
      await this.notifications.enqueue({
        userId: comment.authorId,
        type: 'LIKE',
        actorId: userId,
        commentId: id,
        postId: comment.postId,
      });
    }

    return { liked: true };
  }

  async unlike(userId: string, id: string) {
    await this.prisma.like.deleteMany({ where: { userId, commentId: id } });
    return { liked: false };
  }
}
