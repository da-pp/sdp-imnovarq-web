// Crea un Cliente activo sin teléfono directo en la base del backend, como queda
// tras el alta con Google (CA-3.5). Por la API no se puede: el registro necesita
// un presupuesto aceptado (spec 003). Uso: tsx crear-cliente.mts <backendDir> <email> <password>
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [backend, email, password] = process.argv.slice(2);
if (!backend || !email || !password) throw new Error("uso: crear-cliente.mts <backendDir> <email> <password>");

const desdeBackend = (ruta: string) => import(pathToFileURL(resolve(backend, ruta)).href);
const requerir = createRequire(resolve(backend, "package.json"));

// En CI no hay .env: las variables vienen del entorno del job.
const archivoEnv = resolve(backend, ".env");
if (existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);
const { PrismaClient } = await desdeBackend("src/generated/prisma/client.ts");
const { PrismaPg } = await import(pathToFileURL(requerir.resolve("@prisma/adapter-pg")).href);
const { hashContrasena } = await desdeBackend("src/modules/auth/contrasenas.ts");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  await prisma.usuario.create({
    data: {
      email,
      nombre: "Cliente",
      apellido: "E2E",
      perfil: "CLIENTE",
      estado: "ACTIVA",
      passwordHash: await hashContrasena(password),
    },
  });
} finally {
  await prisma.$disconnect();
}
