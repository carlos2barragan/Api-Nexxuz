import { createHash, randomUUID } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { Prisma, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

export type SafeUser = Omit<User, 'passwordHash'>;

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
};

type AccessPayload = { sub: string; email: string; role: string };
type RefreshPayload = { sub: string; jti: string };

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private get accessSecret() {
    return this.config.get<string>('JWT_ACCESS_SECRET')!;
  }
  private get refreshSecret() {
    return this.config.get<string>('JWT_REFRESH_SECRET')!;
  }
  private get accessTtl() {
    return this.config.get<string>('JWT_ACCESS_TTL') ?? '15m';
  }
  private get refreshTtl() {
    return this.config.get<string>('JWT_REFRESH_TTL') ?? '7d';
  }

  private toSafeUser(user: User): SafeUser {
    const { passwordHash: _passwordHash, ...safe } = user;
    return safe;
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private signAccessToken(user: User): string {
    const payload: AccessPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
    return this.jwt.sign(payload, {
      secret: this.accessSecret,
      expiresIn: this.accessTtl as JwtSignOptions['expiresIn'],
    });
  }

  private async signRefreshToken(user: User): Promise<string> {
    const jti = randomUUID();
    const payload: RefreshPayload = { sub: user.id, jti };
    const token = this.jwt.sign(payload, {
      secret: this.refreshSecret,
      expiresIn: this.refreshTtl as JwtSignOptions['expiresIn'],
    });

    const decoded = this.jwt.verify<RefreshPayload & { exp: number }>(token, {
      secret: this.refreshSecret,
    });

    await this.prisma.refreshToken.create({
      data: {
        tokenHash: this.hashToken(token),
        userId: user.id,
        expiresAt: new Date(decoded.exp * 1000),
      },
    });

    return token;
  }

  private async issueTokens(user: User): Promise<AuthTokens> {
    const accessToken = this.signAccessToken(user);
    const refreshToken = await this.signRefreshToken(user);
    return { accessToken, refreshToken };
  }

  async register(dto: RegisterDto) {
    const emailTaken = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (emailTaken) {
      throw new ConflictException('Ya existe una cuenta con ese email');
    }
    const usernameTaken = await this.prisma.user.findUnique({
      where: { username: dto.username },
    });
    if (usernameTaken) {
      throw new ConflictException('Ese nombre de usuario ya está en uso');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    let user: User;
    try {
      user = await this.prisma.user.create({
        data: {
          email: dto.email.toLowerCase(),
          username: dto.username,
          name: dto.name,
          bio: dto.bio,
          passwordHash,
        },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('Email o nombre de usuario ya registrado');
      }
      throw e;
    }

    const tokens = await this.issueTokens(user);
    return { user: this.toSafeUser(user), ...tokens };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: dto.identifier.toLowerCase() },
          { username: dto.identifier },
        ],
      },
    });

    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const tokens = await this.issueTokens(user);
    return { user: this.toSafeUser(user), ...tokens };
  }

  async refresh(refreshToken: string) {
    let payload: RefreshPayload;
    try {
      payload = this.jwt.verify<RefreshPayload>(refreshToken, {
        secret: this.refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Refresh token inválido o expirado');
    }

    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hashToken(refreshToken) },
    });

    if (!stored) {
      throw new UnauthorizedException('Refresh token inválido');
    }

    if (payload.sub !== stored.userId) {
      throw new UnauthorizedException('Refresh token inválido');
    }

    if (stored.revokedAt) {
      // Reuse detection: revoke all user tokens
      await this.prisma.refreshToken.updateMany({
        where: { userId: stored.userId },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token reutilizado');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: stored.userId },
    });
    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado');
    }

    // Rotación: revoca el token actual y emite uno nuevo
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.issueTokens(user);
    return { user: this.toSafeUser(user), ...tokens };
  }

  async logout(refreshToken: string) {
    const hash = this.hashToken(refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: hash },
      data: { revokedAt: new Date() },
    });
    return { success: true };
  }
}
