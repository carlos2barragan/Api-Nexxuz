import { PrismaClient, Role } from "@prisma/client";
import * as bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  await prisma.notification.deleteMany();
  await prisma.like.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.post.deleteMany();
  await prisma.follow.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash("Password123!", 12);

  const ana = await prisma.user.create({
    data: {
      email: "ana@example.com",
      username: "anacodes",
      name: "Ana García",
      bio: "Backend engineer 🚀",
      role: Role.USER,
      passwordHash,
    },
  });

  const bob = await prisma.user.create({
    data: {
      email: "bob@example.com",
      username: "bobdev",
      name: "Bob Martínez",
      bio: "Frontend developer",
      role: Role.USER,
      passwordHash,
    },
  });

  const admin = await prisma.user.create({
    data: {
      email: "admin@nexus.dev",
      username: "admin",
      name: "Admin",
      role: Role.ADMIN,
      passwordHash,
    },
  });

  await prisma.follow.create({
    data: { followerId: bob.id, followingId: ana.id },
  });

  const posts = [
    {
      content: "Acabo de lanzar mi primer post en Nexus 🎉",
      tags: ["intro", "dev"],
      authorId: ana.id,
    },
    {
      content: "Tips para una API REST bien diseñada: versionado, paginación y errores consistentes.",
      tags: ["api", "backend"],
      authorId: ana.id,
    },
    {
      content: "Hoy aprendí sobre colas con BullMQ y Redis. ¡Increíble!",
      tags: ["redis", "queue"],
      authorId: bob.id,
    },
  ];

  for (const post of posts) {
    await prisma.post.create({ data: post });
  }

  console.log("✅ Seed completado");
  console.log("  ana@example.com / Password123!  (usuario)");
  console.log("  bob@example.com / Password123!  (usuario)");
  console.log("  admin@nexus.dev / Password123!  (admin)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
