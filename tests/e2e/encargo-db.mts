// Spec 014 (T017): encargo a terceros adicional de una obra existente (la de
// obra-db.mts), sin proveedor ni plazo, activado como en producción: el
// presupuesto ENCARGO queda aceptado con sus dos partidas y el plan 50/30/20
// (anticipo, "Fin de fabricación" y "Contra entrega"), el anticipo pagado, y
// se publica `cobros.adicional-validado` en el outbox para que el consumidor
// `encargos` del backend en marcha cree el encargo. Espera a que exista e
// imprime en la última línea {id, titulo}.
// Uso: tsx encargo-db.mts <backendDir> <obraId> <titulo>
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [backend, obraId, titulo] = process.argv.slice(2);
if (!backend || !obraId || !titulo) throw new Error("uso: encargo-db.mts <backendDir> <obraId> <titulo>");

const desdeBackend = (ruta: string) => import(pathToFileURL(resolve(backend, ruta)).href);
const requerir = createRequire(resolve(backend, "package.json"));
const archivoEnv = resolve(backend, ".env");
if (existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);
const { PrismaClient } = await desdeBackend("src/generated/prisma/client.ts");
const { PrismaPg } = await import(pathToFileURL(requerir.resolve("@prisma/adapter-pg")).href);

/** Hoy en Buenos Aires (YYYY-MM-DD), como fecha sin hora. */
const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  const obra = await prisma.obra.findUniqueOrThrow({ where: { id: obraId }, select: { clienteId: true } });
  const administracion = await prisma.usuario.findFirstOrThrow({
    where: { perfil: "ADMINISTRACION", estado: "ACTIVA" },
    select: { id: true },
  });
  const presupuesto = await prisma.presupuesto.create({
    data: {
      numero: `E2E-${crypto.randomUUID().slice(0, 8)}`,
      clienteId: obra.clienteId,
      obraId,
      tipo: "ENCARGO",
      moneda: "ARS",
      objeto: titulo,
      direccion: titulo,
      estado: "ACEPTADO",
      vigenciaDias: 15,
      enviadoEn: new Date(),
      partidas: {
        create: [
          { numero: 1, titulo: "Muebles de cocina", vinietas: [], incluye: [], noIncluye: [], precio: "1000000.00", costo: "700000.00", estado: "ACEPTADA" },
          { numero: 2, titulo: "Placares", vinietas: [], incluye: [], noIncluye: [], precio: "500000.00", costo: "300000.00", estado: "ACEPTADA" },
        ],
      },
    },
  });
  const cuota = (numero: number, concepto: string, monto: string, disparadorTipo: string, hito?: string) => ({
    presupuestoId: presupuesto.id,
    obraId,
    numero,
    concepto,
    monto,
    moneda: "ARS",
    disparadorTipo,
    disparadorValor: hito ? { hito } : undefined,
  });
  const anticipo = await prisma.cuota.create({
    data: { ...cuota(1, "Anticipo", "750000.00", "AL_ACEPTAR"), esSena: true, estado: "PAGADA", habilitadaEn: new Date(), pagadaEn: new Date() },
  });
  await prisma.cuota.create({ data: cuota(2, "Fin de fabricación", "450000.00", "HITO_EVENTO", "Fin de fabricación") });
  await prisma.cuota.create({ data: cuota(3, "Contra entrega", "300000.00", "HITO_EVENTO", "Contra entrega") });
  await prisma.pago.create({
    data: {
      cuotaId: anticipo.id,
      monto: "750000.00",
      moneda: "ARS",
      medio: "TRANSFERENCIA",
      fechaAcreditacion: new Date(`${hoy}T00:00:00Z`),
      registradoPorId: administracion.id,
    },
  });

  // Lo que publica la seña de un adicional al validarse (cobros/sena/sena.ts).
  const ahora = BigInt(Date.now());
  const mensaje = {
    id: crypto.randomUUID(),
    topic: "cobros.adicional-validado",
    key: `adicional-${presupuesto.id}`,
    payload: JSON.stringify({ presupuestoId: presupuesto.id, obraId, cuotaId: anticipo.id }),
  };
  await prisma.$executeRaw`
    INSERT INTO nest_outbox.messages (id, topic, payload, headers, key, created_at, available_at)
    VALUES (${mensaje.id}, ${mensaje.topic}, ${mensaje.payload}::jsonb, '{}'::jsonb, ${mensaje.key}, ${ahora}, ${ahora})`;

  // El relay del backend revisa el outbox cada medio segundo.
  let encargo: { id: string; titulo: string } | null = null;
  for (let i = 0; i < 60 && !encargo; i++) {
    encargo = await prisma.encargo.findUnique({ where: { presupuestoId: presupuesto.id }, select: { id: true, titulo: true } });
    if (!encargo) await new Promise((ok) => setTimeout(ok, 500));
  }
  if (!encargo) throw new Error(`el backend no activó el encargo del presupuesto ${presupuesto.id}: ¿está corriendo?`);
  console.log(JSON.stringify(encargo));
} finally {
  await prisma.$disconnect();
}
