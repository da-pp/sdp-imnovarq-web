// Spec 002 (T027): cuentas del estudio con 2FA por app ya configurado, para
// entrar sin el paso de alta del segundo factor. Imprime en la última línea un
// JSON con los datos de ingreso. Uso: tsx crear-personal.mts <backendDir>
//
// La Arquitecta es única (índice de Arquitecta activa): se reusa la cuenta de
// prueba si ya existe; si hay otra Arquitecta activa que no es de prueba, no se
// toca y los tests que la necesitan se saltean.
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { generateSecret } from "otplib";

const [backend] = process.argv.slice(2);
if (!backend) throw new Error("uso: crear-personal.mts <backendDir>");

const desdeBackend = (ruta: string) => import(pathToFileURL(resolve(backend, ruta)).href);
const requerir = createRequire(resolve(backend, "package.json"));

const archivoEnv = resolve(backend, ".env");
if (existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);
const { PrismaClient } = await desdeBackend("src/generated/prisma/client.ts");
const { PrismaPg } = await import(pathToFileURL(requerir.resolve("@prisma/adapter-pg")).href);
const { hashContrasena } = await desdeBackend("src/modules/auth/contrasenas.ts");
const { Cifrador } = await desdeBackend("src/modules/auth/cifrado.ts");

const secretoCifrado = process.env.CIFRADO_CLAVE ?? process.env.JWT_ACCESS_SECRET;
if (!secretoCifrado) throw new Error("Falta CIFRADO_CLAVE o JWT_ACCESS_SECRET");
const cifrador = new Cifrador(secretoCifrado);
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const EMAIL_ARQUITECTA = "arquitecta-e2e@pruebas.innovarq";
const sufijo = Math.random().toString(36).slice(2, 10);

async function cuenta(
  email: string,
  perfil: "ARQUITECTA" | "ADMINISTRACION" | "CONTRATISTA" | "DISENADOR",
  nombre: string,
) {
  const password = `clave-e2e-${sufijo}-${perfil.toLowerCase()}`;
  const totp = generateSecret();
  const datos = {
    nombre,
    apellido: "E2E",
    perfil,
    telefono: "11 5555-0000",
    estado: "ACTIVA",
    passwordHash: await hashContrasena(password),
    dosfaMetodo: "TOTP",
    totpSecret: cifrador.cifrar(totp),
  };
  await prisma.usuario.upsert({ where: { email }, create: { email, ...datos }, update: datos });
  return { email, password, totp };
}

try {
  const otra = await prisma.usuario.findFirst({
    where: { perfil: "ARQUITECTA", estado: "ACTIVA", NOT: { email: EMAIL_ARQUITECTA } },
    select: { id: true },
  });
  const arquitecta = otra ? null : await cuenta(EMAIL_ARQUITECTA, "ARQUITECTA", "Arquitecta");
  const administracion = await cuenta(
    `administracion-e2e-${sufijo}@pruebas.innovarq`,
    "ADMINISTRACION",
    "Administración",
  );
  // Spec 006: contratista con nombre único, para elegirlo en el Gantt.
  const contratista = {
    ...(await cuenta(`contratista-e2e-${sufijo}@pruebas.innovarq`, "CONTRATISTA", `Contratista ${sufijo}`)),
    nombre: `Contratista ${sufijo} E2E`,
  };
  // Spec 008: Diseñador, para la pestaña Diseño.
  const disenador = await cuenta(`disenador-e2e-${sufijo}@pruebas.innovarq`, "DISENADOR", `Diseñador ${sufijo}`);
  console.log(JSON.stringify({ arquitecta, administracion, contratista, disenador }));
} finally {
  await prisma.$disconnect();
}
