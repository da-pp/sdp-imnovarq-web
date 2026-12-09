// T029 (spec 004) · RF-1, RF-2, RF-3: el cliente acepta un encargo, sube desde
// el celular el comprobante de la seña, Administración lo valida deslizando y
// el cliente ve la seña pagada con su recibo.
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { crearCliente, credenciales, ingresar, telefono, unico } from "./e2e/ingresar";

test.describe.configure({ mode: "serial" });

const arquitecta = credenciales("ARQUITECTA");
const administracion = credenciales("ADMINISTRACION");
const id = unico();
const apellido = `Cobros ${id}`;
const email = `cobros-${id}@pruebas.innovarq`;
// PNG de 1×1: la API mira los bytes reales, no solo el tipo declarado.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
let page: Page;
let cliente: BrowserContext;
let link = "";

/** Recarga hasta que se cumpla: las cuotas y el recibo se generan en segundo plano. */
async function conRecarga(p: Page, comprobar: () => Promise<void>) {
  await expect(async () => {
    await p.reload();
    await comprobar();
  }).toPass({ timeout: 30_000 });
}

test.beforeAll(async ({ browser }) => {
  test.skip(!arquitecta, "Hay otra Arquitecta activa en la base: no se usa para pruebas");
  page = await browser.newPage();
  await ingresar(page, arquitecta!);
  await crearCliente(page, { nombre: "Clara", apellido, email, telefono: telefono() });
  cliente = await browser.newContext();
});

test.afterAll(async () => {
  await page?.close();
  await cliente?.close();
});

test("la Arquitecta envía un encargo con seña del 30 %", async () => {
  await page.getByRole("link", { name: "Nuevo presupuesto" }).click();
  const formulario = page.getByRole("form", { name: "Nuevo presupuesto" });
  await formulario.getByLabel("Tipo").selectOption("ENCARGO");
  await formulario.getByLabel("Objeto").fill(`Placard ${id}`);
  await formulario.getByLabel("Dirección de la obra").fill("Av. Corrientes 1234");
  await formulario.getByRole("button", { name: "Crear borrador" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Placard ${id}` })).toBeVisible();

  await page.getByRole("button", { name: "Agregar partida" }).click();
  const partida = page.getByRole("form", { name: "Nueva partida" });
  await partida.getByLabel("Título").fill("Placard");
  await partida.getByLabel("Especificación (una viñeta por línea)").fill("Melamina blanca");
  await partida.getByLabel("Precio global").fill("1000");
  await partida.getByRole("button", { name: "Agregar partida" }).click();
  await expect(partida).toBeHidden();

  await page.getByLabel("Porcentaje").first().fill("30");
  await page.getByRole("button", { name: "Agregar cuota" }).click();
  await page.getByLabel("Porcentaje").nth(1).fill("70");
  await page.getByLabel("Hito").fill("Contra entrega");
  await page.getByRole("button", { name: "Guardar plan" }).click();
  await expect(page.getByText("Plan guardado.")).toBeVisible();

  await page.getByRole("button", { name: "Enviar al cliente" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Enviado\./ })).toBeVisible();
  link = (await page.getByTestId("link-publico").textContent()) ?? "";
  expect(link).toMatch(/\/p\/[\w-]+$/);
});

test("el cliente lo acepta y crea su cuenta", async () => {
  const movil = await cliente.newPage();
  await movil.goto(new URL(link).pathname);
  await movil.getByRole("checkbox", { name: /Leí y acepto/ }).check();
  const deslizar = movil.getByRole("slider", { name: "Deslizá para aceptar" });
  await deslizar.focus();
  await deslizar.press("End");
  await expect(movil.getByText("¡Gracias! Aceptaste el presupuesto.")).toBeVisible();
  await movil.getByRole("link", { name: "Crear mi cuenta" }).click();
  await movil.getByLabel("Contraseña").fill(`clave-cobros-${id}`);
  await movil.getByRole("button", { name: "Confirmar y crear cuenta" }).click();
  await expect(movil).not.toHaveURL(/\/registro/);
});

test("sube el comprobante de la seña desde Mis pagos (RF-1)", async () => {
  const movil = cliente.pages()[0]!;
  await movil.goto("/mi-obra/pagos");
  const sena = movil.getByRole("listitem", { name: "Cuota 1" });
  await conRecarga(movil, () => expect(sena).toContainText("Para pagar"));
  await expect(sena).toContainText("$ 300,00");
  // La 2 es de hito de evento: todavía no se paga.
  await expect(movil.getByRole("listitem", { name: "Cuota 2" })).toContainText("Programada");

  await sena.getByRole("button", { name: "Pagar esta cuota" }).click();
  await expect(sena.getByRole("heading", { name: "Transferí $ 300,00" })).toBeVisible();
  await expect(sena.getByLabel("Monto transferido")).toHaveValue("300,00");
  await sena.getByLabel(/^Comprobante/).setInputFiles({ name: "transferencia.png", mimeType: "image/png", buffer: PNG });
  await sena.getByRole("button", { name: "Enviar comprobante" }).click();

  await expect(sena).toContainText("En validación");
  await expect(sena.getByRole("list", { name: "Comprobantes" })).toContainText("En revisión");
});

test("Administración lo valida deslizando (RF-2)", async ({ browser }) => {
  const adm = await browser.newPage();
  try {
    await ingresar(adm, administracion!);
    await adm.goto("/administracion/cobros");
    const grupo = adm.getByRole("region").filter({ hasText: apellido });
    await expect(grupo).toContainText("Seña");
    await expect(grupo.getByLabel("Monto recibido")).toHaveValue("300,00");
    const deslizar = grupo.getByRole("slider", { name: "Deslizá para validar el pago" });
    await deslizar.focus();
    await deslizar.press("End");
    await expect(adm.getByRole("status").filter({ hasText: "Pago validado" })).toContainText(apellido);
    await expect(grupo).toHaveCount(0);
  } finally {
    await adm.close();
  }
});

test("el cliente ve la seña pagada y su recibo (RF-3)", async () => {
  const movil = cliente.pages()[0]!;
  const sena = movil.getByRole("listitem", { name: "Cuota 1" });
  await conRecarga(movil, async () => {
    await expect(sena).toContainText("Pagada", { timeout: 2_000 });
    await expect(sena.getByRole("button", { name: /^Recibo REC-\d{4}-\d+/ })).toBeVisible({ timeout: 2_000 });
  });
  await expect(movil.getByRole("list", { name: "Comprobantes" }).first()).toContainText("Validado");
});
