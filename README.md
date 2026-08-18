# Nexus API 🕸️

API REST de una **red social / blog** construida con **NestJS** y **TypeScript**. Pensada como pieza de portafolio para demostrar habilidades de **backend de producción**: arquitectura limpia, autenticación segura, base de datos relacional, caché, colas, tiempo real, observabilidad y testing.

## ✨ Características

- **Autenticación** con JWT (access token) + refresh tokens con **rotación y detección de reuso**
- **Autorización por roles** (`USER`, `ADMIN`) con guards globales y rutas públicas
- **Usuarios**: perfil, follow/unfollow, seguidores y seguidos
- **Posts**: CRUD, paginación, filtros por autor/tag, **búsqueda** y **feed** personalizado
- **Comentarios** (con respuestas anidadas) y **likes**
- **Notificaciones en tiempo real** vía **WebSockets** (Socket.IO) procesadas con **BullMQ** (cola en Redis)
- **Redis**: caché del feed + rate limiting (throttler)
- **PostgreSQL + Prisma** con migraciones e índices
- **Validación** con `class-validator` + `zod` (config)
- **Swagger/OpenAPI** autogenerado
- **Logging estructurado** con Pino (redacción de datos sensibles)
- **Manejo de errores global** y respuestas consistentes
- **Testing**: unitarios + e2e
- **CI** con GitHub Actions
- **Docker Compose** para Postgres + Redis

## 🧰 Stack

| Capa | Tecnología |
|------|-----------|
| Framework | NestJS 11 (TypeScript) |
| ORM | Prisma 6 |
| Base de datos | PostgreSQL 16 |
| Auth | `@nestjs/jwt` + `passport-jwt` + `bcryptjs` |
| Caché / colas | Redis 7 (ioredis + BullMQ) |
| Tiempo real | Socket.IO (`@nestjs/websockets`) |
| Rate limiting | `@nestjs/throttler` |
| Validación | `class-validator` + `class-transformer` + `zod` |
| Logging | `nestjs-pino` |
| Docs | `@nestjs/swagger` |
| Testing | Jest + Supertest |

## 🚀 Cómo ejecutar

### Requisitos

- Node.js 20+ y npm
- Docker (para Postgres y Redis)

### 1. Levantar infraestructura

```bash
docker compose up -d
```

Esto inicia **PostgreSQL** (puerto `5433`) y **Redis** (puerto `6379`).

### 2. Configurar variables de entorno

```bash
cp .env.example .env
# Edita los secretos JWT (openssl rand -base64 48)
```

### 3. Instalar, migrar y sembrar

```bash
npm install
npx prisma migrate dev   # crea la base de datos
npm run db:seed          # datos de ejemplo
```

### 4. Ejecutar

```bash
npm run start:dev        # desarrollo (watch)
# o
npm run build && npm run start:prod
```

La API queda en `http://localhost:3000/api/v1` y la documentación Swagger en `http://localhost:3000/docs`.

### Usuarios de prueba (seed)

| Correo | Contraseña | Rol |
|--------|-----------|-----|
| `ana@example.com` | `Password123!` | Usuario |
| `bob@example.com` | `Password123!` | Usuario |
| `admin@nexus.dev` | `Password123!` | Admin |

## 🔐 Autenticación

El API usa dos tokens:

- **Access token** (JWT, 15 min): se envía en el header `Authorization: Bearer <token>`.
- **Refresh token** (7 días): se envía en el body para renovar sesión, con rotación y detección de reuso.

Flujo:

1. `POST /auth/register` o `POST /auth/login` → devuelve `accessToken` + `refreshToken`
2. `POST /auth/refresh` con el refresh token → renueva ambos tokens
3. `POST /auth/logout` → revoca el refresh token

## 📡 Endpoints principales

| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/api/v1/auth/register` | Registro |
| `POST` | `/api/v1/auth/login` | Login |
| `POST` | `/api/v1/auth/refresh` | Renovar tokens |
| `GET` | `/api/v1/users/me` | Mi perfil |
| `PATCH` | `/api/v1/users/me` | Actualizar perfil |
| `POST` | `/api/v1/users/:username/follow` | Seguir |
| `GET` | `/api/v1/posts` | Listar posts (paginado, filtrable) |
| `GET` | `/api/v1/posts/feed` | Feed personalizado |
| `POST` | `/api/v1/posts` | Crear post |
| `POST` | `/api/v1/posts/:id/like` | Dar like |
| `GET` | `/api/v1/posts/:postId/comments` | Comentarios de un post |
| `POST` | `/api/v1/posts/:postId/comments` | Comentar |
| `GET` | `/api/v1/notifications` | Mis notificaciones |
| `GET` | `/api/v1/health` | Health check |

Todos los endpoints (salvo los marcados como públicos) requieren `Authorization: Bearer <token>`.

## 🔌 Tiempo real (WebSockets)

Conéctate al namespace `notifications` para recibir notificaciones al instante:

```js
import { io } from "socket.io-client";

const socket = io("http://localhost:3000/notifications", {
  auth: { token: "<accessToken>" },
});

socket.on("notification", (data) => console.log(data));
```

## 🧪 Testing

```bash
npm test              # tests unitarios
npm run test:e2e      # tests de integración (requiere Postgres + Redis)
```

## 🗂️ Estructura

```
src/
  common/          # guards, decorators, filtros e interceptores globales
  config/          # validación de variables de entorno (zod)
  prisma/          # PrismaService
  redis/           # cliente Redis (ioredis)
  queue/           # registro de colas BullMQ
  auth/            # registro, login, refresh, logout, JWT strategy
  users/           # perfiles y follows
  posts/           # posts, feed y likes
  comments/        # comentarios y likes
  notifications/   # servicio, gateway (WS) y processor (BullMQ)
  health/          # health check
prisma/
  schema.prisma    # modelo de datos
  migrations/      # migraciones
  seed.ts          # datos de ejemplo
```

## 📄 Licencia

MIT
