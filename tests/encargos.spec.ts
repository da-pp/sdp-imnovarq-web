// T017 (spec 014) · RF-1 a RF-6, en el celular y como un solo flujo encadenado
// (plan §10, límite de pedidos): la Arquitecta da de alta un proveedor y lo
// elige en el encargo que se activó al pagarse el anticipo; programa y
// reprograma la entrega; Administración registra un pago al proveedor con
// comprobante y marca el hito "Fin de fabricación"; la Arquitecta ve el margen
// y el cliente ve su encargo en el portal, sin proveedor ni costos.
// La obra y la cuenta del titular se escriben en la base (tests/e2e/obra-db.mts);
// el presupuesto ENCARGO aceptado con el anticipo pagado, también, y el
// encargo lo activa el backend por el outbox (tests/e2e/encargo-db.mts).
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { type BrowserContext, expect, type Locator, type Page, test } from "@playwright/test";
import { credenciales, ingresar, unico } from "./e2e/ingresar";

const arquitecta = credenciales("ARQUITECTA");
const administracion = credenciales("ADMINISTRACION");
const id = unico();
const nombreObra = `Encargos ${id}`;
const emailCliente = `encargos-${id}@pruebas.innovarq`;
const passwordCliente = `clave-encargos-${id}-${crypto.randomUUID()}`;
const titulo = `Amoblamiento de cocina ${id}`;
const proveedor = `Carpintería Roble ${id}`;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

/** Día local (YYYY-MM-DD) a `dias` de hoy. */
function diaDesdeHoy(dias: number) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** "2027-01-17" → "17/1", como lo cuenta la web. */
const corto = (dia: string) => {
  const [, m, d] = dia.split("-").map(Number);
  return `${d}/${m}`;
};

/** CUIT de persona jurídica al azar con su dígito verificador (módulo 11). */
function cuitValido(): string {
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  for (;;) {
    const cuerpo = `30${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
    const resto = 11 - ([...cuerpo].reduce((s, c, i) => s + Number(c) * pesos[i], 0) % 11);
    const dv = resto === 11 ? 0 : resto;
    if (dv !== 10) return `${cuerpo}${dv}`;
  }
}

let obra: { id: string; nombre: string };
const contextos: BrowserContext[] = [];
let inicio = 0;

/**
 * El backend limita a 300 requests por minuto por IP, en ventana fija, y en
 * desarrollo React duplica las cargas. Antes de los tramos más cargados se
 * espera a que empiece otra ventana (como gastos-cliente.spec).
 */
async function esperarOtraVentana(p: Page) {
  const resta = inicio + 62_000 - Date.now();
  if (resta > 0) await p.waitForTimeout(resta);
  inicio = Date.now();
}

const seccion = (p: Page | Locator, nombre: string) => p.getByRole("region", { name: nombre, exact: true });

/** El aviso de la acción: las listas que se recargan muestran su propio "Cargando…", también role=status. */
const aviso = (p: Page) => p.getByRole("status").filter({ hasNotText: /^Cargando…$/ });

/** El titular entra con email y contraseña: el cliente no tiene 2FA. */
async function ingresarCliente(p: Page) {
  await p.goto("/login");
  await p.getByLabel("Email").fill(emailCliente);
  await p.getByLabel("Contraseña").fill(passwordCliente);
  await p.getByRole("button", { name: "Ingresar" }).click();
  await expect(p).not.toHaveURL(/\/login/);
}

test.beforeAll(() => {
  test.skip(!arquitecta, "Hay otra Arquitecta activa en la base: no se usa para pruebas");
  const backend = resolve(process.env.BACKEND_DIR ?? "../sdp-imnovarq-backend");
  const tsx = (script: string, ...args: string[]) =>
    execFileSync(process.execPath, [resolve(backend, "node_modules/tsx/dist/cli.mjs"), resolve(script), backend, ...args], {
      cwd: backend,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    })
      .trim()
      .split(/\r?\n/)
      .at(-1)!;
  obra = JSON.parse(tsx("tests/e2e/obra-db.mts", nombreObra, emailCliente, passwordCliente));
  tsx("tests/e2e/encargo-db.mts", obra.id, titulo);
  inicio = Date.now();
});

test.afterAll(async () => {
  await Promise.all(contextos.map((c) => c.close()));
});

test("encargo a terceros de punta a punta: proveedor, entrega, pago al proveedor, hito y portal (RF-1 a RF-6)", async ({ browser }) => {
  test.setTimeout(300_000);
  const nueva = async () => {
    const ctx = await browser.newContext();
    contextos.push(ctx);
    return ctx.newPage();
  };
  const programada = diaDesdeHoy(20);
  const reprogramada = diaDesdeHoy(27);

  // 1. La Arquitecta da de alta un proveedor (RF-6).
  const arq = await nueva();
  await ingresar(arq, arquitecta!);
  await arq.goto("/proveedores");
  await expect(arq.getByRole("heading", { level: 1, name: "Proveedores" })).toBeVisible();
  await arq.getByRole("button", { name: "Nuevo proveedor" }).click();
  const alta = seccion(arq, "Nuevo proveedor");
  await alta.getByLabel("Nombre").fill(proveedor);
  await alta.getByLabel("CUIT").fill(cuitValido());
  await alta.getByLabel("Teléfono").fill("11 4777-1234");
  await alta.getByRole("button", { name: "Guardar proveedor" }).click();
  await expect(aviso(arq)).toHaveText(`${proveedor} quedó en la lista de proveedores.`);
  await arq.getByLabel("Buscar").fill(proveedor);
  await expect(arq.getByRole("listitem", { name: proveedor })).toContainText("Activo");

  // 2. Ve el encargo activado al pagarse el anticipo y le elige el proveedor (RF-1, RF-2).
  await arq.goto(`/obras/${obra.id}/encargos`);
  await expect(arq.getByRole("heading", { level: 1, name: nombreObra })).toBeVisible();
  await expect(arq.getByTestId("tarjeta-encargo")).toHaveCount(1);
  const detalle = arq.getByRole("article", { name: `Encargo ${titulo}` });
  await expect(detalle).toContainText("Adicional · En fabricación · Pesos");
  await expect(detalle).toContainText("Proveedor: sin elegir");
  await expect(detalle.getByTestId("entrega-encargo")).toHaveText("Fecha de entrega a confirmar");
  await expect(detalle.getByTestId("cobrado-encargo")).toHaveText("$ 750.000,00");
  await expect(detalle.getByTestId("saldo-encargo")).toHaveText("$ 750.000,00");
  const partidas = seccion(detalle, "Partidas");
  await expect(partidas).toContainText("Muebles de cocina");
  await expect(partidas).toContainText("Placares");
  await detalle.getByRole("button", { name: "Elegir proveedor" }).click();
  await detalle.getByLabel("Proveedor", { exact: true }).selectOption({ label: proveedor });
  await detalle.getByRole("button", { name: "Guardar proveedor" }).click();
  await expect(aviso(arq)).toHaveText("Proveedor del encargo actualizado.");
  await expect(detalle).toContainText(`Proveedor: ${proveedor}`);

  // 3. Programa la entrega y la reprograma con franja horaria (RF-3).
  const entrega = seccion(detalle, "Entrega");
  await entrega.getByRole("button", { name: "Programar entrega" }).click();
  await entrega.getByLabel("Fecha de entrega").fill(programada);
  await entrega.getByLabel("Motivo").fill("El taller confirmó la fecha");
  await entrega.getByRole("button", { name: "Guardar entrega" }).click();
  await expect(aviso(arq)).toHaveText(/^Entrega guardada\./);
  await expect(entrega.getByTestId("entrega-encargo")).toHaveText(`Llega el ${corto(programada)}`);

  await entrega.getByRole("button", { name: "Reprogramar entrega" }).click();
  await expect(entrega.getByLabel("Fecha de entrega")).toHaveValue(programada);
  await entrega.getByLabel("Fecha de entrega").fill(reprogramada);
  await entrega.getByLabel("Desde (opcional)").fill("09:00");
  await entrega.getByLabel("Hasta (opcional)").fill("12:00");
  await entrega.getByLabel("Motivo").fill("Se demoró el laqueado");
  await entrega.getByRole("button", { name: "Guardar entrega" }).click();
  await expect(aviso(arq)).toHaveText(/^Entrega guardada\./);
  await expect(entrega.getByTestId("entrega-encargo")).toHaveText(`Llega el ${corto(reprogramada)} (de 09:00 a 12:00)`);
  await expect(seccion(detalle, "Historial")).toContainText("Se demoró el laqueado");

  // 4. Administración registra un pago al proveedor con comprobante y marca el hito (RF-3, RF-5).
  await esperarOtraVentana(arq);
  const adm = await nueva();
  await ingresar(adm, administracion!);
  await adm.goto(`/obras/${obra.id}/encargos`);
  const detalleAdm = adm.getByRole("article", { name: `Encargo ${titulo}` });
  await expect(detalleAdm).toContainText(`Proveedor: ${proveedor}`);
  // Administración no ve el costo ni el margen (CA-1.2, CA-5.1).
  await expect(detalleAdm.getByTestId("margen-encargo")).toHaveCount(0);
  const pagos = seccion(detalleAdm, "Pagos al proveedor");
  await expect(pagos).toContainText("Todavía no hay pagos al proveedor.");
  await pagos.getByRole("button", { name: "Registrar pago al proveedor" }).click();
  await pagos.getByLabel("Monto", { exact: true }).fill("300000");
  await expect(pagos.getByLabel("Moneda")).toHaveValue("ARS");
  await expect(pagos.getByLabel("Fecha", { exact: true })).not.toHaveValue("");
  await pagos.getByLabel("Notas (opcional)").fill("Adelanto al taller");
  await pagos.locator("label", { hasText: "Subir comprobante" }).locator("input[type=file]").setInputFiles({
    name: "pago-taller.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await expect(pagos.getByText("Comprobante: pago-taller.png")).toBeVisible();
  await pagos.getByRole("button", { name: "Guardar pago" }).click();
  await expect(aviso(adm)).toHaveText("Pago de $ 300.000,00 registrado.");
  await expect(pagos.getByTestId("pagado-proveedor")).toHaveText("$ 300.000,00");
  await expect(pagos.getByRole("list", { name: "Pagos al proveedor" })).toContainText("Adelanto al taller");
  await expect(pagos.getByRole("button", { name: "Ver comprobante" })).toBeVisible();

  const cuotas = seccion(detalleAdm, "Plan de cuotas");
  const fabricacion = cuotas.getByRole("listitem", { name: "Cuota 2" });
  await expect(fabricacion).toContainText("Programada");
  await fabricacion.getByRole("button", { name: "Marcar hito cumplido" }).click();
  await expect(aviso(adm)).toHaveText('Hito "Fin de fabricación" cumplido: la cuota quedó para pagar y se avisó al cliente.');
  await expect(fabricacion).toContainText("Para pagar");
  await expect(fabricacion.getByRole("button", { name: "Marcar hito cumplido" })).toHaveCount(0);

  // 5. La Arquitecta ve el margen presupuestado y el real (RF-5, CA-5.2).
  await arq.reload();
  const margen = arq.getByTestId("margen-encargo");
  await expect(margen).toContainText("$ 500.000,00 (33,33 %)");
  await expect(margen.getByTestId("margen-real-ARS")).toHaveText(/\$ 750\.000,00\s*\$ 300\.000,00\s*\$ 450\.000,00/);

  // 6. El cliente ve su encargo en el portal, sin proveedor ni costos (RF-1, CA-2.3, CA-4.2).
  const cli = await nueva();
  await ingresarCliente(cli);
  await cli.goto("/mi-obra/encargos");
  await expect(cli.getByRole("heading", { level: 1, name: "Encargos" })).toBeVisible();
  const mio = cli.getByRole("article", { name: titulo });
  await expect(mio.getByTestId("entrega-mi-encargo")).toHaveText(`Llega el ${corto(reprogramada)}`);
  await expect(mio.getByTestId("pagado-mi-encargo")).toHaveText("$ 750.000,00");
  await expect(mio.getByTestId("saldo-mi-encargo")).toHaveText("$ 750.000,00");
  const plan = seccion(mio, "Plan de pagos");
  await expect(plan.getByRole("listitem")).toHaveCount(3);
  await expect(plan.getByRole("listitem").nth(1)).toContainText("Para pagar");
  await expect(plan.getByRole("link", { name: "Pagar" })).toHaveAttribute("href", "/mi-obra/pagos");
  await expect(seccion(mio, "Lo que incluye")).toContainText("Muebles de cocina");
  await expect(mio).not.toContainText(proveedor);
  await expect(mio).not.toContainText("Costo");
  await expect(mio).not.toContainText("Adelanto al taller");
});
