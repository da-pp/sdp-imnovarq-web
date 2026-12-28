// T016 (spec 011) · RF-1 a RF-5, en el celular: Administración asigna el fondo
// de una obra a un Diseñador (y ante el 409 FONDO_EXISTENTE amplía el fondo
// existente, CA-1.3); el responsable carga dos gastos con foto, el segundo
// supera el saldo (CA-2.3); la Arquitecta los ve en el tablero, aprueba uno
// deslizando y rechaza el otro con motivo; Administración reintegra el
// aprobado y descarga el CSV de la rendición.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { credenciales, ingresar, unico } from "./e2e/ingresar";

test.describe.configure({ mode: "serial" });

const arquitecta = credenciales("ARQUITECTA");
const administracion = credenciales("ADMINISTRACION");
const disenador = credenciales("DISENADOR");
const id = unico();
const nombreObra = `Caja chica ${id}`;
const clavos = `Clavos ${id}`;
const pintura = `Pintura ${id}`;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const JPEG = Buffer.from(
  "/9j/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCAAwAEADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAL/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAT/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCgEwAAAAAAAAAAAAAAAAAAAAAA/9k=",
  "base64",
);

let obra: { id: string; nombre: string };
let adm: Page;
let ctxAdm: BrowserContext;
let inicio = 0;

/**
 * El backend limita a 300 requests por minuto por IP, en ventana fija, y en
 * desarrollo React duplica las cargas. Antes de la segunda mitad del
 * recorrido se espera a que empiece otra ventana (como legajos.spec).
 */
async function esperarOtraVentana(p: Page) {
  const resta = inicio + 62_000 - Date.now();
  if (resta > 0) await p.waitForTimeout(resta);
  inicio = Date.now();
}

const seccion = (p: Page, nombre: string) => p.getByRole("region", { name: nombre, exact: true });

/** Completa el alta del fondo en el formulario "Asignar fondo" sin enviarlo. */
async function completarAlta(p: Page) {
  await p.goto("/caja-chica");
  await p.getByRole("button", { name: "Asignar fondo" }).click();
  const alta = seccion(p, "Asignar fondo");
  await alta.getByLabel("Obra").selectOption(obra.id);
  await alta.getByLabel("Responsable").selectOption(disenador!.id!);
  await alta.getByLabel("Monto").fill("1000");
  await alta.getByLabel("Subir comprobante").setInputFiles({ name: "entrega.png", mimeType: "image/png", buffer: PNG });
  await expect(alta.getByText("Subido: entrega.png")).toBeVisible();
  return alta;
}

test.beforeAll(async ({ browser }) => {
  test.skip(!arquitecta, "Hay otra Arquitecta activa en la base: no se usa para pruebas");
  test.skip(!disenador?.id, "La preparación no creó el Diseñador");
  const backend = resolve(process.env.BACKEND_DIR ?? "../sdp-imnovarq-backend");
  const salida = execFileSync(
    process.execPath,
    [resolve(backend, "node_modules/tsx/dist/cli.mjs"), resolve("tests/e2e/obra-db.mts"), backend, nombreObra],
    { cwd: backend, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  obra = JSON.parse(salida.trim().split(/\r?\n/).at(-1)!);
  inicio = Date.now();
  ctxAdm = await browser.newContext();
  adm = await ctxAdm.newPage();
  await ingresar(adm, administracion!);
});

test.afterAll(async () => {
  await ctxAdm?.close();
});

test("Administración asigna el fondo al Diseñador; si ya existe, amplía el existente (RF-1, CA-1.3)", async ({ browser }) => {
  test.setTimeout(90_000);
  const alta = await completarAlta(adm);

  // Otra sesión de Administración (otro celular) asigna antes el fondo de la misma obra.
  const ctxOtra = await browser.newContext();
  const otra = await ctxOtra.newPage();
  await ingresar(otra, administracion!);
  const primera = await completarAlta(otra);
  await primera.getByRole("button", { name: "Asignar fondo" }).click();
  await otra.waitForURL(`**/caja-chica/${obra.id}`);
  await expect(otra.getByRole("heading", { level: 1, name: nombreObra })).toBeVisible();
  await ctxOtra.close();

  // La primera pestaña recibe el 409 y ofrece ampliar con el mismo monto y comprobante.
  await alta.getByRole("button", { name: "Asignar fondo" }).click();
  await expect(alta.getByRole("alert")).toContainText("Esta obra ya tiene un fondo; podés ampliarlo.");
  await alta.getByRole("button", { name: "Ampliar el fondo existente" }).click();
  await adm.waitForURL(`**/caja-chica/${obra.id}`);
  const resumen = seccion(adm, "Resumen");
  await expect(resumen).toContainText("$ 2.000,00");
  await expect(adm.getByTestId("saldo")).toHaveText("$ 2.000,00");
  await expect(seccion(adm, "Asignación y ampliaciones").getByRole("listitem")).toHaveCount(2);
});

test("el responsable carga dos gastos con foto; el segundo supera el saldo (RF-2, CA-2.3)", async ({ browser }) => {
  test.setTimeout(90_000);
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await ingresar(p, disenador!);
  await p.goto("/caja-chica");
  const tarjeta = seccion(p, "Fondos").getByRole("listitem", { name: nombreObra });
  await expect(tarjeta).toContainText("$ 2.000,00");
  await tarjeta.getByRole("link", { name: nombreObra }).click();
  await p.waitForURL(`**/caja-chica/${obra.id}`);

  for (const [concepto, monto] of [
    [clavos, "500"],
    [pintura, "1800"],
  ] as const) {
    await p.getByRole("button", { name: "Cargar gasto" }).click();
    const carga = seccion(p, "Cargar gasto");
    await carga.getByLabel("Sacar foto del recibo").setInputFiles({ name: "ticket.jpg", mimeType: "image/jpeg", buffer: JPEG });
    await expect(carga.getByText("Subido: ticket.jpg")).toBeVisible();
    await carga.getByLabel("Concepto").fill(concepto);
    await carga.getByLabel("Proveedor").fill(`Ferretería ${id}`);
    await carga.getByLabel("Monto").fill(monto);
    if (concepto === pintura) await expect(carga.getByRole("alert")).toContainText("supera el saldo del fondo; queda en −$ 300,00");
    await carga.getByRole("button", { name: "Guardar gasto" }).click();
    await expect(carga).toHaveCount(0);
  }
  await expect(p.getByText("Supera el saldo del fondo: queda en −$ 300,00.")).toBeVisible();
  await expect(p.getByTestId("saldo")).toHaveText("−$ 300,00");
  await expect(seccion(p, "Resumen").getByRole("alert")).toContainText("El responsable puso plata propia");
  const gastos = seccion(p, "Gastos");
  await expect(gastos.getByRole("listitem", { name: clavos })).toContainText("Cargado");
  await expect(gastos.getByRole("listitem", { name: pintura })).toContainText("Al cargarlo superó el saldo (quedó en −$ 300,00)");
  // El responsable no aprueba ni reintegra.
  await expect(p.getByRole("slider")).toHaveCount(0);
  await expect(p.getByRole("button", { name: "Reintegrar" })).toHaveCount(0);
  await ctx.close();
});

test("la Arquitecta ve los pendientes en el tablero, aprueba uno y rechaza otro con motivo (RF-3)", async ({ browser }) => {
  test.setTimeout(120_000);
  await esperarOtraVentana(adm);
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await ingresar(p, arquitecta!);
  await p.goto("/dashboard");
  const fila = seccion(p, "Caja chica").getByRole("listitem").filter({ has: p.getByRole("link", { name: nombreObra }) });
  await expect(fila).toContainText("2 gastos por aprobar");
  await expect(fila).toContainText("Alguno superó el saldo");
  await fila.getByRole("link", { name: nombreObra }).click();
  await p.waitForURL(`**/caja-chica/${obra.id}`);

  const gastos = seccion(p, "Gastos");
  const g1 = gastos.getByRole("listitem", { name: clavos });
  const s = g1.getByRole("slider", { name: "Deslizá para aprobar" });
  await s.focus();
  await s.press("End");
  await expect(p.getByText(`Gasto "${clavos}" aprobado.`)).toBeVisible();
  await expect(g1).toContainText("Aprobado");

  const g2 = gastos.getByRole("listitem", { name: pintura });
  await g2.getByRole("button", { name: "Rechazar" }).click();
  await g2.getByRole("button", { name: "Confirmar rechazo" }).click();
  await expect(g2).toContainText("Contá por qué lo rechazás.");
  await g2.getByLabel("Motivo del rechazo").fill("El ticket no se lee");
  await g2.getByRole("button", { name: "Confirmar rechazo" }).click();
  await expect(p.getByText(`Gasto "${pintura}" rechazado.`)).toBeVisible();
  await expect(g2).toContainText("Rechazado");
  await expect(g2).toContainText("Motivo: El ticket no se lee");
  // Rechazado sigue descontado del saldo (CA-3.2).
  await expect(p.getByTestId("saldo")).toHaveText("−$ 300,00");
  await ctx.close();
});

test("Administración reintegra el gasto aprobado y descarga el CSV (RF-4, RF-5)", async () => {
  test.setTimeout(90_000);
  await adm.goto("/caja-chica");
  const porReintegrar = seccion(adm, "Por reintegrar").getByRole("listitem").filter({ has: adm.getByRole("link", { name: nombreObra }) });
  await expect(porReintegrar).toContainText("1 gasto aprobado");
  await porReintegrar.getByRole("link", { name: nombreObra }).click();
  await adm.waitForURL(`**/caja-chica/${obra.id}`);

  await adm.getByRole("button", { name: "Reintegrar" }).click();
  const reintegro = seccion(adm, "Reintegrar");
  await expect(reintegro.getByRole("checkbox", { name: new RegExp(clavos) })).toBeChecked();
  await expect(reintegro.getByRole("checkbox")).toHaveCount(1);
  await expect(reintegro.getByRole("status")).toHaveText("$ 500,00");
  await reintegro.getByLabel("Medio").selectOption("EFECTIVO");
  await reintegro.getByLabel("Subir comprobante").setInputFiles({ name: "recibo-firmado.png", mimeType: "image/png", buffer: PNG });
  await expect(reintegro.getByText("Subido: recibo-firmado.png")).toBeVisible();
  await reintegro.getByRole("button", { name: "Registrar reintegro" }).click();
  await expect(adm.getByText("Reintegro registrado por $ 500,00.")).toBeVisible();
  // Saldo = 2.000 asignado + 500 reintegrado − 2.300 gastado (regla 4).
  await expect(adm.getByTestId("saldo")).toHaveText("$ 200,00");
  await expect(seccion(adm, "Gastos").getByRole("listitem", { name: clavos })).toContainText("Reintegrado");
  await expect(seccion(adm, "Reintegros").getByRole("listitem")).toContainText("Efectivo · 1 gasto");

  const descarga = adm.waitForEvent("download");
  await adm.getByRole("button", { name: "Descargar CSV" }).click();
  const archivo = await descarga;
  expect(archivo.suggestedFilename()).toMatch(new RegExp(`^caja-chica-${obra.id}-\\d{4}-\\d{2}-\\d{2}\\.csv$`));
  const csv = readFileSync((await archivo.path())!, "utf8");
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain("Fecha;Movimiento;Concepto;Proveedor;Estado;Motivo;Monto;Efecto en el saldo;Saldo acumulado;Cargado por;Reintegro");
  expect(csv).toContain(clavos);
  expect(csv).toContain("El ticket no se lee");
  expect(csv).toMatch(/Saldo;[^\r\n]*200,00/);
});
