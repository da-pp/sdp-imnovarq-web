// Spec 011 (T016): obra En curso escrita en la base, con su cliente y su
// presupuesto aceptado, para los recorridos que no prueban la apertura de la
// obra (la cubren obras.spec, materiales.spec y legajos.spec) y así no gastar
// el límite de pedidos por minuto. Imprime en la última línea {id, nombre}.
// Spec 012 (T017): con email y contraseña, el titular de la ficha tiene cuenta
// de Cliente activa (sin 2FA, con teléfono) para entrar al portal.
// Uso: tsx obra-db.mts <backendDir> <nombre> [<emailCliente> <passwordCliente>]
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [backend, nombre, emailCliente, passwordCliente] = process.argv.slice(2);
if (!backend || !nombre || (emailCliente && !passwordCliente)) {
  throw new Error("uso: obra-db.mts <backendDir> <nombre> [<emailCliente> <passwordCliente>]");
}

const desdeBackend = (ruta: string) => import(pathToFileURL(resolve(backend, ruta)).href);
const requerir = createRequire(resolve(backend, "package.json"));
const archivoEnv = resolve(backend, ".env");
if (existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);
const { PrismaClient } = await desdeBackend("src/generated/prisma/client.ts");
const { PrismaPg } = await import(pathToFileURL(requerir.resolve("@prisma/adapter-pg")).href);

const { hashContrasena } = await desdeBackend("src/modules/auth/contrasenas.ts");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  const usuario = emailCliente
    ? await prisma.usuario.create({
        data: {
          email: emailCliente,
          nombre: "Cliente",
          apellido: nombre,
          telefono: "11 5555-0000",
          perfil: "CLIENTE",
          estado: "ACTIVA",
          passwordHash: await hashContrasena(passwordCliente),
        },
      })
    : null;
  const cliente = await prisma.cliente.create({
    data: {
      nombre: "Cliente",
      apellido: nombre,
      email: emailCliente ?? `caja-chica-${crypto.randomUUID().slice(0, 8)}@pruebas.innovarq`,
      estado: "ACTIVO",
      usuarioId: usuario?.id,
    },
  });
  const presupuesto = await prisma.presupuesto.create({
    data: {
      numero: `E2E-${crypto.randomUUID().slice(0, 8)}`,
      clienteId: cliente.id,
      tipo: "ENCARGO",
      objeto: nombre,
      direccion: nombre,
      estado: "ACEPTADO",
      vigenciaDias: 15,
    },
  });
  const obra = await prisma.obra.create({
    data: {
      nombre,
      clienteId: cliente.id,
      presupuestoId: presupuesto.id,
      estado: "EN_CURSO",
      mesesGarantia: 12,
      fechaInicio: new Date(),
    },
  });
  console.log(JSON.stringify({ id: obra.id, nombre: obra.nombre }));
} finally {
  await prisma.$disconnect();
}
