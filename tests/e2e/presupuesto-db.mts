// T048 (spec 003): estados que la UI no puede producir en una corrida de
// Playwright, escritos en la base del backend:
// - vencer <backendDir> <presupuestoId>: la vigencia ya pasó y quedó Vencido
//   (en producción lo hace el job de BullMQ a la hora exacta);
// - con-cuenta <backendDir> <emailFicha> <password>: la ficha tiene cuenta
//   de cliente (en producción, el registro desde el link de un aceptado).
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [accion, backend, ...args] = process.argv.slice(2);
if (!accion || !backend) throw new Error("uso: presupuesto-db.mts vencer|con-cuenta <backendDir> ...");

const desdeBackend = (ruta: string) => import(pathToFileURL(resolve(backend, ruta)).href);
const requerir = createRequire(resolve(backend, "package.json"));

// En CI no hay .env: las variables vienen del entorno del job.
const archivoEnv = resolve(backend, ".env");
if (existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);
const { PrismaClient } = await desdeBackend("src/generated/prisma/client.ts");
const { PrismaPg } = await import(pathToFileURL(requerir.resolve("@prisma/adapter-pg")).href);

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  if (accion === "vencer") {
    const [id] = args;
    const { count } = await prisma.presupuesto.updateMany({
      where: { id, estado: { in: ["ENVIADO", "VISTO"] } },
      data: { estado: "VENCIDO", venceEn: new Date(Date.now() - 60_000) },
    });
    if (count !== 1) throw new Error(`el presupuesto ${id} no estaba Enviado ni Visto`);
  } else if (accion === "con-cuenta") {
    const [email, password] = args;
    const { hashContrasena } = await desdeBackend("src/modules/auth/contrasenas.ts");
    const ficha = await prisma.cliente.findFirstOrThrow({ where: { email }, select: { id: true, nombre: true, apellido: true } });
    const usuario = await prisma.usuario.create({
      data: {
        email,
        nombre: ficha.nombre,
        apellido: ficha.apellido ?? "E2E",
        perfil: "CLIENTE",
        estado: "ACTIVA",
        passwordHash: await hashContrasena(password),
      },
    });
    await prisma.cliente.update({ where: { id: ficha.id }, data: { usuarioId: usuario.id } });
  } else throw new Error(`acción desconocida: ${accion}`);
} finally {
  await prisma.$disconnect();
}
