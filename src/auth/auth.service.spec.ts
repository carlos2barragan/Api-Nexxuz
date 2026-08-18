import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';

describe('AuthService', () => {
  let service: AuthService;

  const mockUser = {
    id: 'user-1',
    email: 'ana@example.com',
    username: 'anacodes',
    name: 'Ana',
    bio: null,
    avatar: null,
    role: 'USER',
    passwordHash: 'hashed-password',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const prismaMock = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
    },
  };

  const jwtMock = {
    sign: jest.fn(() => 'signed-token'),
    verify: jest.fn(() => ({ sub: 'user-1', exp: 9999999999 })),
  };

  const configMock = {
    get: jest.fn((key: string) => {
      const map: Record<string, string> = {
        JWT_ACCESS_SECRET: 'access-secret',
        JWT_REFRESH_SECRET: 'refresh-secret',
        JWT_ACCESS_TTL: '15m',
        JWT_REFRESH_TTL: '7d',
      };
      return map[key];
    }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: JwtService, useValue: jwtMock },
        { provide: ConfigService, useValue: configMock },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('register', () => {
    it('crea un usuario y emite tokens sin exponer el passwordHash', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.create.mockResolvedValue(mockUser);
      prismaMock.refreshToken.create.mockResolvedValue({});

      const result = await service.register({
        email: 'ana@example.com',
        username: 'anacodes',
        name: 'Ana',
        password: 'Password123!',
      });

      expect(result.accessToken).toBe('signed-token');
      expect(result.refreshToken).toBe('signed-token');
      expect(result.user).not.toHaveProperty('passwordHash');
      expect(prismaMock.user.create).toHaveBeenCalled();
    });

    it('lanza ConflictException si el email ya existe', async () => {
      prismaMock.user.findUnique.mockResolvedValue(mockUser);

      await expect(
        service.register({
          email: 'ana@example.com',
          username: 'otra',
          name: 'Ana',
          password: 'Password123!',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('login', () => {
    it('devuelve tokens con credenciales correctas', async () => {
      prismaMock.user.findFirst.mockResolvedValue({
        ...mockUser,
        passwordHash: await bcrypt.hash('Password123!', 12),
      });

      const result = await service.login({
        identifier: 'anacodes',
        password: 'Password123!',
      });

      expect(result.accessToken).toBe('signed-token');
    });

    it('lanza UnauthorizedException con contraseña incorrecta', async () => {
      prismaMock.user.findFirst.mockResolvedValue({
        ...mockUser,
        passwordHash: await bcrypt.hash('Password123!', 12),
      });

      await expect(
        service.login({ identifier: 'anacodes', password: 'incorrecta' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
