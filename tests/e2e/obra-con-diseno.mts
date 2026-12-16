// Spec 008 (T025): asigna el Diseñador a una obra y deja un ambiente con su
// checklist completo. La web todavía no tiene la pantalla de equipo (spec 005
// la expone solo por la API). Uso: tsx obra-con-diseno.mts <backendDir> <obraId> <emailDisenador> <ambiente>
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [backend, obraId, email, ambiente] = process.argv.slice(2);
if (!backend || !obraId || !email || !ambiente)
  throw new Error("uso: obra-con-diseno.mts <backendDir> <obraId> <emailDisenador> <ambiente>");

const desdeBackend = (ruta: string) => import(pathToFileURL(resolve(backend, ruta)).href);
const requerir = createRequire(resolve(backend, "package.json"));
const archivoEnv = resolve(backend, ".env");
if (existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);
const { PrismaClient } = await desdeBackend("src/generated/prisma/client.ts");
const { PrismaPg } = await import(pathToFileURL(requerir.resolve("@prisma/adapter-pg")).href);

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  const disenador = await prisma.usuario.findUniqueOrThrow({ where: { email }, select: { id: true } });
  await prisma.obra.update({ where: { id: obraId }, data: { disenadorId: disenador.id, tieneDiseno: true } });
  await prisma.itemChecklist.deleteMany({ where: { obraId } });
  await prisma.itemChecklist.create({
    data: { obraId, ambiente, concepto: `Mesada de ${ambiente}`, estado: "COMPLETO" },
  });
} finally {
  await prisma.$disconnect();
}
