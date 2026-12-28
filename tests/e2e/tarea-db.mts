// Spec 015 (T014): tarea En curso del contratista en una obra existente (la de
// obra-db.mts), como queda después de enviarla, aceptarla sin materiales e
// iniciarla (tareas.spec ya recorre ese ciclo en la web): una etapa, la tarea
// con el contratista previsto y su asignación vigente aceptada. Así el
// contratista alcanza la obra y puede bloquear su tarea con una incidencia.
// Imprime en la última línea {id, titulo}.
// Uso: tsx tarea-db.mts <backendDir> <obraId> <titulo> <emailContratista> <emailArquitecta>
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [backend, obraId, titulo, emailContratista, emailArquitecta] = process.argv.slice(2);
if (!backend || !obraId || !titulo || !emailContratista || !emailArquitecta)
  throw new Error("uso: tarea-db.mts <backendDir> <obraId> <titulo> <emailContratista> <emailArquitecta>");

const desdeBackend = (ruta: string) => import(pathToFileURL(resolve(backend, ruta)).href);
const requerir = createRequire(resolve(backend, "package.json"));
const archivoEnv = resolve(backend, ".env");
if (existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);
const { PrismaClient } = await desdeBackend("src/generated/prisma/client.ts");
const { PrismaPg } = await import(pathToFileURL(requerir.resolve("@prisma/adapter-pg")).href);

/** Hoy en Buenos Aires (YYYY-MM-DD), como fecha sin hora. */
const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
const dia = new Date(`${hoy}T00:00:00Z`);

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  const contratista = await prisma.usuario.findUniqueOrThrow({ where: { email: emailContratista }, select: { id: true } });
  const arquitecta = await prisma.usuario.findUniqueOrThrow({ where: { email: emailArquitecta }, select: { id: true } });
  const etapa = await prisma.etapa.create({ data: { obraId, nombre: "Terminaciones", orden: 1 } });
  const tarea = await prisma.tarea.create({
    data: {
      obraId,
      titulo,
      etapaId: etapa.id,
      orden: 1,
      duracionHoras: "16.00",
      contratistaPrevistoId: contratista.id,
      inicio: dia,
      fin: new Date(dia.getTime() + 86_400_000),
      estado: "EN_CURSO",
      inicioReal: new Date(),
    },
  });
  const asignacion = await prisma.asignacionTarea.create({
    data: {
      tareaId: tarea.id,
      contratistaId: contratista.id,
      enviadaPor: arquitecta.id,
      respuesta: "ACEPTADA",
      respondidaEn: new Date(),
      sinMateriales: true,
    },
  });
  await prisma.tarea.update({ where: { id: tarea.id }, data: { asignacionVigenteId: asignacion.id } });
  console.log(JSON.stringify({ id: tarea.id, titulo: tarea.titulo }));
} finally {
  await prisma.$disconnect();
}
