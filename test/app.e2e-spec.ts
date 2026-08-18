import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';
import { HttpExceptionFilter } from './../src/common/filters/http-exception.filter';
import { TransformInterceptor } from './../src/common/interceptors/transform.interceptor';

describe('Nexus API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalInterceptors(new TransformInterceptor());
    await app.init();

    prisma = app.get(PrismaService);

    // Limpieza previa
    await prisma.notification.deleteMany();
    await prisma.like.deleteMany();
    await prisma.comment.deleteMany();
    await prisma.post.deleteMany();
    await prisma.follow.deleteMany();
    await prisma.refreshToken.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health devuelve estado ok', () => {
    return request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200)
      .expect((res) => {
        expect(res.body.status).toBe('ok');
      });
  });

  describe('Auth', () => {
    it('registra un usuario y devuelve tokens sin exponer passwordHash', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: 'test@example.com',
          username: 'testuser',
          name: 'Test User',
          password: 'Password123!',
        })
        .expect(201);

      expect(res.body.accessToken).toBeDefined();
      expect(res.body.refreshToken).toBeDefined();
      expect(res.body.user.email).toBe('test@example.com');
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it('rechaza credenciales inválidas', () => {
      return request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ identifier: 'testuser', password: 'wrong-password' })
        .expect(401);
    });

    it('hace login correctamente', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ identifier: 'testuser', password: 'Password123!' })
        .expect(200);
      expect(res.body.accessToken).toBeDefined();
    });
  });

  describe('Posts', () => {
    let token: string;
    let postId: string;

    beforeAll(async () => {
      const login = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ identifier: 'testuser', password: 'Password123!' });
      token = login.body.accessToken;
    });

    it('protege la creación de posts sin token', () => {
      return request(app.getHttpServer())
        .post('/api/v1/posts')
        .send({ content: 'hola' })
        .expect(401);
    });

    it('crea un post autenticado', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/posts')
        .set('Authorization', `Bearer ${token}`)
        .send({ content: 'Mi post de prueba', tags: ['test'] })
        .expect(201);
      postId = res.body.id;
      expect(res.body.author.username).toBe('testuser');
    });

    it('lista posts públicamente con paginación', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/posts')
        .expect(200);
      expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
      expect(res.body.meta).toHaveProperty('totalPages');
    });

    it('busca posts por contenido', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/posts?search=prueba')
        .expect(200);
      expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
    });

    it('elimina un post propio', async () => {
      await request(app.getHttpServer())
        .delete(`/api/v1/posts/${postId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });
  });
});
