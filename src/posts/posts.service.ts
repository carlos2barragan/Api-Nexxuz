import { Prisma } from '@prisma/client';
import {
  Inject,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';

const authorSelect = {
  id: true,
  username: true,
  name: true,
  avatar: true,
};

const postInclude = {
  author: { select: authorSelect },
  _count: { select: { likes: true, comments: true } },
} satisfies Prisma.PostInclude;

type PostWithCounts = Prisma.PostGetPayload<{ include: typeof postInclude }>;

type FeedResult = {
  data: (PostWithCounts & { likedByMe: boolean })[];
  meta: { page: number; limit: number; total: number; totalPages: number };
};

@Injectable()
export class PostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  private feedKey(userId: string) {
    return `feed:${userId}`;
  }

  private async decorate(posts: PostWithCounts[], viewerId?: string) {
    if (!viewerId || posts.length === 0) {
      return posts.map((p) => ({ ...p, likedByMe: false }));
    }
    const ids = posts.map((p) => p.id);
    const likes = await this.prisma.like.findMany({
      where: { userId: viewerId, postId: { in: ids } },
      select: { postId: true },
    });
    const liked = new Set(likes.map((l) => l.postId!));
    return posts.map((p) => ({ ...p, likedByMe: liked.has(p.id) }));
  }

  async create(userId: string, dto: CreatePostDto) {
    const post = await this.prisma.post.create({
      data: {
        content: dto.content,
        imageUrl: dto.imageUrl,
        tags: dto.tags ?? [],
        authorId: userId,
      },
      include: postInclude,
    });

    await this.redis.del(this.feedKey(userId));
    return { ...post, likedByMe: false };
  }

  async list(params: {
    page: number;
    limit: number;
    search?: string;
    author?: string;
    tag?: string;
    viewerId?: string;
  }) {
    const { page, limit, search, author, tag, viewerId } = params;
    const where: Prisma.PostWhereInput = {
      ...(search ? { content: { contains: search, mode: 'insensitive' } } : {}),
      ...(author ? { author: { username: author } } : {}),
      ...(tag ? { tags: { has: tag } } : {}),
    };

    const [total, posts] = await Promise.all([
      this.prisma.post.count({ where }),
      this.prisma.post.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: postInclude,
      }),
    ]);

    const data = await this.decorate(posts, viewerId);
    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async feed(userId: string, page: number, limit: number): Promise<FeedResult> {
    const cacheKey = this.feedKey(userId);
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as FeedResult;
    }

    const following = await this.prisma.follow.findMany({
      where: { followerId: userId },
      select: { followingId: true },
    });
    const authorIds = [userId, ...following.map((f) => f.followingId)];

    const where: Prisma.PostWhereInput = { authorId: { in: authorIds } };
    const [total, posts] = await Promise.all([
      this.prisma.post.count({ where }),
      this.prisma.post.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: postInclude,
      }),
    ]);

    const data = await this.decorate(posts, userId);
    const result = {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };

    await this.redis.set(cacheKey, JSON.stringify(result), 'EX', 30);
    return result;
  }

  async findOne(id: string, viewerId?: string) {
    const post = await this.prisma.post.findUnique({
      where: { id },
      include: postInclude,
    });
    if (!post) throw new NotFoundException('Post no encontrado');

    const [decorated] = await this.decorate([post], viewerId);
    return decorated;
  }

  async update(userId: string, id: string, dto: UpdatePostDto) {
    const post = await this.prisma.post.findUnique({ where: { id } });
    if (!post) throw new NotFoundException('Post no encontrado');
    if (post.authorId !== userId) {
      throw new ForbiddenException('No puedes editar un post que no es tuyo');
    }

    const updated = await this.prisma.post.update({
      where: { id },
      data: { ...dto },
      include: postInclude,
    });
    return { ...updated, likedByMe: false };
  }

  async remove(userId: string, id: string) {
    const post = await this.prisma.post.findUnique({ where: { id } });
    if (!post) throw new NotFoundException('Post no encontrado');
    if (post.authorId !== userId) {
      throw new ForbiddenException('No puedes eliminar un post que no es tuyo');
    }

    await this.prisma.post.delete({ where: { id } });
    await this.redis.del(this.feedKey(userId));
    return { success: true };
  }

  async like(userId: string, id: string) {
    const post = await this.prisma.post.findUnique({ where: { id } });
    if (!post) throw new NotFoundException('Post no encontrado');

    await this.prisma.like.upsert({
      where: { userId_postId: { userId, postId: id } },
      create: { userId, postId: id },
      update: {},
    });

    await this.notifications.enqueue({
      userId: post.authorId,
      type: 'LIKE',
      actorId: userId,
      postId: id,
    });

    return { liked: true };
  }

  async unlike(userId: string, id: string) {
    await this.prisma.like.deleteMany({ where: { userId, postId: id } });
    return { liked: false };
  }
}
