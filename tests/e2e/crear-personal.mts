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
  const { id } = await prisma.usuario.upsert({ where: { email }, create: { email, ...datos }, update: datos });
  return { id, email, password, totp };
}

// Spec 010 (H24): el contratista nace con el legajo completo y vigente (todos
// los rubros como gremios, foto y los tres documentos con vencimiento lejano),
// para que la habilitación real no lo deje afuera del Gantt ni de la asignación.
// Solo filas en la base: los archivos no tienen bytes en el almacenamiento.
async function legajoCompleto(usuarioId: string) {
  const archivo = (entidad: string, entidadId: string, mime: string, nombre: string) =>
    prisma.archivo.create({
      data: {
        entidad,
        entidadId,
        storageKey: `pruebas-e2e/${entidad}/${crypto.randomUUID()}`,
        nombre,
        mime,
        bytes: 10,
        subidoPorId: usuarioId,
      },
    });
  const base = await prisma.legajo.upsert({ where: { usuarioId }, create: { usuarioId }, update: {} });
  const foto = await archivo("legajo-foto", base.id, "image/jpeg", "foto.jpg");
  const legajo = await prisma.legajo.update({
    where: { id: base.id },
    data: {
      dni: "12345678",
      fechaNacimiento: new Date("1985-04-12T00:00:00.000Z"),
      fotoArchivoId: foto.id,
      cuit: "20123456786",
      condicionIva: "MONOTRIBUTO",
      banco: "Banco de pruebas",
      cbu: "2850590940090418135201",
      zona: "Zona de pruebas",
      cantidadAyudantes: 0,
    },
  });
  let rubros: { id: string }[] = await prisma.rubro.findMany({ select: { id: true } });
  if (!rubros.length) {
    rubros = [
      await prisma.rubro.create({ data: { nombre: "Gremio de pruebas (legajos)", etapaDefecto: "Obra gruesa" } }),
    ];
  }
  await prisma.legajoGremio.createMany({
    data: rubros.map((r) => ({ legajoId: legajo.id, rubroId: r.id })),
    skipDuplicates: true,
  });
  for (const tipo of ["ART", "SEGURO_RC", "ANTECEDENTES"] as const) {
    await prisma.documentoLegajo.updateMany({
      where: { legajoId: legajo.id, ayudanteId: null, tipo, actual: true },
      data: { actual: false },
    });
    const doc = await archivo("legajo-documento", legajo.id, "application/pdf", `${tipo}.pdf`);
    await prisma.documentoLegajo.create({
      data: {
        legajoId: legajo.id,
        tipo,
        archivoId: doc.id,
        vencimiento: new Date("2099-12-31T00:00:00.000Z"),
        cargadoPor: usuarioId,
      },
    });
  }
}

// Spec 010 (T031): contratista con el legajo a medio cargar (solo el seguro y
// los antecedentes), para que Administración lo complete desde la web.
async function legajoParcial(usuarioId: string) {
  const legajo = await prisma.legajo.upsert({ where: { usuarioId }, create: { usuarioId }, update: {} });
  for (const tipo of ["SEGURO_RC", "ANTECEDENTES"] as const) {
    const doc = await prisma.archivo.create({
      data: {
        entidad: "legajo-documento",
        entidadId: legajo.id,
        storageKey: `pruebas-e2e/legajo-documento/${crypto.randomUUID()}`,
        nombre: `${tipo}.pdf`,
        mime: "application/pdf",
        bytes: 10,
        subidoPorId: usuarioId,
      },
    });
    await prisma.documentoLegajo.create({
      data: { legajoId: legajo.id, tipo, archivoId: doc.id, vencimiento: new Date("2099-12-31T00:00:00.000Z"), cargadoPor: usuarioId },
    });
  }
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
  await legajoCompleto(contratista.id);
  // Spec 008: Diseñador, para la pestaña Diseño. Spec 010: legajo vacío.
  const disenador = await cuenta(`disenador-e2e-${sufijo}@pruebas.innovarq`, "DISENADOR", `Diseñador ${sufijo}`);
  await prisma.legajo.upsert({ where: { usuarioId: disenador.id }, create: { usuarioId: disenador.id }, update: {} });
  const contratistaIncompleto = {
    ...(await cuenta(`contratista-inc-e2e-${sufijo}@pruebas.innovarq`, "CONTRATISTA", `Incompleto ${sufijo}`)),
    nombre: `Incompleto ${sufijo} E2E`,
  };
  await legajoParcial(contratistaIncompleto.id);
  console.log(JSON.stringify({ arquitecta, administracion, contratista, disenador, contratistaIncompleto }));
} finally {
  await prisma.$disconnect();
}
