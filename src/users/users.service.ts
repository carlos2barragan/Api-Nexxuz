import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UpdateProfileDto } from './dto/update-profile.dto';

const userSelect = {
  id: true,
  email: true,
  username: true,
  name: true,
  bio: true,
  avatar: true,
  role: true,
  createdAt: true,
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async getProfile(username: string, viewerId?: string) {
    const user = await this.prisma.user.findUnique({ where: { username } });
    if (!user) throw new NotFoundException('Usuario no encontrado');

    const [followers, following, posts, isFollowing] = await Promise.all([
      this.prisma.follow.count({ where: { followingId: user.id } }),
      this.prisma.follow.count({ where: { followerId: user.id } }),
      this.prisma.post.count({ where: { authorId: user.id } }),
      viewerId
        ? this.prisma.follow.findUnique({
            where: {
              followerId_followingId: {
                followerId: viewerId,
                followingId: user.id,
              },
            },
          })
        : Promise.resolve(null),
    ]);

    const { passwordHash: _ph, ...safe } = user;
    return {
      ...safe,
      _count: { followers, following, posts },
      isFollowing: Boolean(isFollowing),
    };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        _count: {
          select: { followers: true, following: true, posts: true },
        },
      },
    });
    if (!user) throw new NotFoundException('Usuario no encontrado');
    const { passwordHash: _ph, ...safe } = user;
    return safe;
  }

  async updateMe(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: dto,
      select: userSelect,
    });
    return user;
  }

  async follow(userId: string, username: string) {
    const target = await this.prisma.user.findUnique({ where: { username } });
    if (!target) throw new NotFoundException('Usuario no encontrado');
    if (target.id === userId) {
      throw new BadRequestException('No puedes seguirte a ti mismo');
    }

    await this.prisma.follow.upsert({
      where: {
        followerId_followingId: { followerId: userId, followingId: target.id },
      },
      create: { followerId: userId, followingId: target.id },
      update: {},
    });

    await this.notifications.enqueue({
      userId: target.id,
      type: 'FOLLOW',
      actorId: userId,
    });

    return { following: true };
  }

  async unfollow(userId: string, username: string) {
    const target = await this.prisma.user.findUnique({ where: { username } });
    if (!target) throw new NotFoundException('Usuario no encontrado');

    await this.prisma.follow.deleteMany({
      where: { followerId: userId, followingId: target.id },
    });

    return { following: false };
  }

  async listFollowers(username: string, page: number, limit: number) {
    const user = await this.prisma.user.findUnique({ where: { username } });
    if (!user) throw new NotFoundException('Usuario no encontrado');

    const where = { followingId: user.id };
    const [total, items] = await Promise.all([
      this.prisma.follow.count({ where }),
      this.prisma.follow.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: { follower: { select: userSelect } },
      }),
    ]);

    return {
      data: items.map((f) => f.follower),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async listFollowing(username: string, page: number, limit: number) {
    const user = await this.prisma.user.findUnique({ where: { username } });
    if (!user) throw new NotFoundException('Usuario no encontrado');

    const where = { followerId: user.id };
    const [total, items] = await Promise.all([
      this.prisma.follow.count({ where }),
      this.prisma.follow.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: { following: { select: userSelect } },
      }),
    ]);

    return {
      data: items.map((f) => f.following),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }
}
