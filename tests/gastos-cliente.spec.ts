// T017 (spec 012) · RF-1 a RF-5, en el celular y como un solo flujo encadenado
// (plan §10, límite de pedidos): la Arquitecta configura la cuenta en pesos y
// carga un gasto sin ticket; el cliente titular lo acepta deslizando; la
// Arquitecta pide aprobación y el cliente aprueba; el cliente paga la deuda con
// comprobante; Administración lo valida en el panel de cobros y se ve el recibo.
// La obra y la cuenta del titular se escriben en la base (tests/e2e/obra-db.mts).
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { type BrowserContext, expect, type Locator, type Page, test } from "@playwright/test";
import { credenciales, ingresar, unico } from "./e2e/ingresar";

const arquitecta = credenciales("ARQUITECTA");
const administracion = credenciales("ADMINISTRACION");
const id = unico();
const nombreObra = `Gastos cliente ${id}`;
const emailCliente = `gastos-cliente-${id}@pruebas.innovarq`;
const passwordCliente = `clave-gastos-${id}-${crypto.randomUUID()}`;
const volquete = `Volquete ${id}`;
const porcelanato = `Porcelanato ${id}`;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

let obra: { id: string; nombre: string };
const contextos: BrowserContext[] = [];
let inicio = 0;

/**
 * El backend limita a 300 requests por minuto por IP, en ventana fija, y en
 * desarrollo React duplica las cargas. Antes del pago y la validación se
 * espera a que empiece otra ventana (como caja-chica.spec).
 */
async function esperarOtraVentana(p: Page) {
  const resta = inicio + 62_000 - Date.now();
  if (resta > 0) await p.waitForTimeout(resta);
  inicio = Date.now();
}

const seccion = (p: Page | Locator, nombre: string) => p.getByRole("region", { name: nombre, exact: true });

async function deslizar(zona: Page | Locator, nombre: string) {
  const s = zona.getByRole("slider", { name: nombre });
  await s.focus();
  await s.press("End");
}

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
  const salida = execFileSync(
    process.execPath,
    [resolve(backend, "node_modules/tsx/dist/cli.mjs"), resolve("tests/e2e/obra-db.mts"), backend, nombreObra, emailCliente, passwordCliente],
    { cwd: backend, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  obra = JSON.parse(salida.trim().split(/\r?\n/).at(-1)!);
  inicio = Date.now();
});

test.afterAll(async () => {
  await Promise.all(contextos.map((c) => c.close()));
});

test("la cuenta del cliente de punta a punta: gasto sin ticket, aprobación, pago y recibo (RF-1 a RF-5)", async ({ browser }) => {
  test.setTimeout(240_000);
  const nueva = async () => {
    const ctx = await browser.newContext();
    contextos.push(ctx);
    return ctx.newPage();
  };

  // 1. La Arquitecta configura la cuenta en pesos y carga un gasto sin ticket (RF-1, RF-2).
  const arq = await nueva();
  await ingresar(arq, arquitecta!);
  await arq.goto(`/obras/${obra.id}/gastos`);
  await expect(arq.getByRole("heading", { level: 1, name: nombreObra })).toBeVisible();
  await expect(arq.getByText("La cuenta del cliente no está configurada")).toBeVisible();
  await arq.getByRole("button", { name: "Configurar cuenta en pesos" }).click();
  const configurar = seccion(arq, "Configurar cuenta en pesos");
  await configurar.getByRole("radio", { name: /Cuenta corriente/ }).check();
  await configurar.getByRole("button", { name: "Guardar cuenta" }).click();
  await expect(arq.getByRole("status")).toHaveText("Cuenta en pesos guardada.");
  await expect(arq.getByTestId("saldo-ARS")).toHaveText("Saldo en cero");

  await arq.getByRole("button", { name: "Cargar gasto" }).click();
  const carga = seccion(arq, "Cargar gasto");
  await carga.getByLabel("Concepto").fill(volquete);
  await carga.getByLabel("Proveedor").fill(`Volquetes ${id}`);
  await carga.getByLabel("Monto").fill("15000");
  await expect(carga.getByLabel("Fecha")).not.toHaveValue("");
  await carga.getByLabel("Comprobante a nombre de").selectOption("CLIENTE");
  await carga.getByRole("button", { name: "Guardar gasto" }).click();
  await expect(arq.getByRole("status")).toHaveText("Gasto cargado sin ticket: queda pendiente hasta que el cliente lo acepte.");
  const gastoEstudio = seccion(arq, "Gastos").getByRole("listitem", { name: `Gasto: ${volquete}` });
  await expect(gastoEstudio.locator("[data-estado]")).toHaveAttribute("data-estado", "PENDIENTE_ACEPTACION");
  // Sin ticket no suma hasta que el cliente lo acepte (CA-2.3).
  await expect(arq.getByTestId("saldo-ARS")).toHaveText("Saldo en cero");

  // 2. El titular lo acepta deslizando en el celular (RF-2, CA-2.3).
  const cli = await nueva();
  await ingresarCliente(cli);
  await cli.goto("/mi-obra/gastos");
  const revisar = seccion(cli, "Para revisar");
  const gastoCliente = revisar.getByRole("listitem", { name: `Gasto: ${volquete}` });
  await expect(gastoCliente).toContainText("$ 15.000,00");
  await deslizar(gastoCliente, "Deslizá para aceptar");
  await expect(cli.getByRole("status")).toHaveText(`Aceptaste "${volquete}".`);
  await expect(revisar).toContainText("No hay nada esperando tu respuesta.");
  await expect(cli.getByTestId("saldo-ARS")).toHaveText("Para pagar: $ 15.000,00");
  await expect(cli.getByTestId("saldo-ARS")).toHaveAttribute("data-sentido", "EN_CONTRA");

  // 3. La Arquitecta pide aprobación y el titular aprueba (RF-3).
  await arq.reload();
  await expect(gastoEstudio.locator("[data-estado]")).toHaveAttribute("data-estado", "ACEPTADO");
  await expect(arq.getByTestId("saldo-ARS")).toHaveText("Debe el cliente: $ 15.000,00");
  await arq.getByRole("button", { name: "Pedir aprobación" }).click();
  const pedido = seccion(arq, "Pedir aprobación");
  await pedido.getByLabel("Qué hay que comprar").fill(porcelanato);
  await pedido.getByLabel("Monto estimado").fill("250000");
  await pedido.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(arq.getByRole("status")).toHaveText("Solicitud enviada: le avisamos al cliente para que la apruebe.");
  const solicitudEstudio = seccion(arq, "Solicitudes de aprobación").getByRole("listitem", { name: `Solicitud: ${porcelanato}` });
  await expect(solicitudEstudio.locator("[data-estado]")).toHaveAttribute("data-estado", "POR_APROBAR");

  await cli.reload();
  const solicitud = revisar.getByRole("listitem", { name: `Solicitud: ${porcelanato}` });
  await expect(solicitud).toContainText("$ 250.000,00");
  await deslizar(solicitud, "Deslizá para aprobar");
  await expect(cli.getByRole("status")).toHaveText(`Aprobaste "${porcelanato}".`);
  const respondida = seccion(cli, "Aprobaciones respondidas").getByRole("listitem", { name: `Solicitud: ${porcelanato}` });
  await expect(respondida.locator("[data-estado]")).toHaveAttribute("data-estado", "APROBADA");
  // Aprobar no suma a la deuda: solo el gasto aceptado.
  await expect(cli.getByTestId("saldo-ARS")).toHaveText("Para pagar: $ 15.000,00");

  // 4. El titular paga la deuda con comprobante (RF-4).
  await esperarOtraVentana(cli);
  await cli.getByRole("button", { name: "Pagar", exact: true }).click();
  const pagar = seccion(cli, "Pagar en pesos");
  await expect(pagar.getByLabel("Monto transferido")).toHaveValue("15000,00");
  await pagar.getByLabel("Subir comprobante (foto o PDF)").setInputFiles({ name: "transferencia.png", mimeType: "image/png", buffer: PNG });
  await expect(pagar.getByText("Subido: transferencia.png")).toBeVisible();
  await pagar.getByRole("button", { name: "Enviar comprobante" }).click();
  await expect(cli.getByRole("status")).toHaveText(
    "Recibimos tu comprobante por $ 15.000,00. Cuando Administración lo valide, te llega el recibo.",
  );
  await expect(cli.getByText("Tenés un comprobante en revisión.")).toBeVisible();

  // 5. Administración valida en el panel de cobros y se emite el recibo (RF-5).
  const adm = await nueva();
  await ingresar(adm, administracion!);
  await adm.goto("/administracion/cobros");
  await adm.getByRole("tab", { name: "Gastos del cliente" }).click();
  const comprobantes = seccion(adm, "Comprobantes de gastos del cliente");
  await expect(comprobantes.getByRole("heading", { name: "Comprobantes por validar" })).toBeVisible();
  const comprobante = comprobantes.getByRole("region").filter({ hasText: nombreObra });
  await expect(comprobante).toContainText("Declarado $ 15.000,00");
  await expect(comprobante.getByLabel("Monto acreditado")).toHaveValue("15000,00");
  await expect(comprobante.getByLabel("Fecha de acreditación")).not.toHaveValue("");
  await deslizar(comprobante, "Deslizá para validar el pago");
  await expect(adm.getByRole("status")).toHaveText(/^Pago validado: recibo REC-\S+\.$/);
  const numero = (await adm.getByRole("status").textContent())!.match(/recibo (REC-\S+)\.$/)![1];
  await expect(comprobante).toHaveCount(0);
  const cuenta = seccion(adm, "Cuentas de gastos del cliente").getByRole("listitem").filter({ hasText: nombreObra });
  await expect(cuenta).toContainText("Saldo en cero");
  await expect(cuenta.locator("[data-sentido]")).toHaveAttribute("data-sentido", "CERO");

  // El titular ve el recibo y queda al día.
  await cli.reload();
  await expect(cli.getByTestId("saldo-ARS")).toHaveText("Estás al día");
  const pagos = seccion(cli, "Pagos y recibos");
  await expect(pagos.locator("[data-estado]")).toHaveAttribute("data-estado", "VALIDADO");
  await expect(pagos.getByRole("button", { name: `Ver recibo ${numero}` })).toBeVisible();
});
