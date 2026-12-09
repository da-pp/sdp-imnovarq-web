// T026 (spec 005) · RF-1, RF-5: al validarse la seña se abre la obra; la
// Arquitecta la encuentra en el estante y ve las condiciones de inicio, con
// la seña cumplida y lo que falta enlazado.
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { crearCliente, credenciales, ingresar, telefono, unico } from "./e2e/ingresar";

test.describe.configure({ mode: "serial" });

const arquitecta = credenciales("ARQUITECTA");
const administracion = credenciales("ADMINISTRACION");
const id = unico();
const apellido = `Obras ${id}`;
const email = `obras-${id}@pruebas.innovarq`;
const objeto = `Vestidor ${id}`;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
let page: Page;
let cliente: BrowserContext;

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
  await crearCliente(page, { nombre: "Olga", apellido, email, telefono: telefono() });
  cliente = await browser.newContext();
});

test.afterAll(async () => {
  await page?.close();
  await cliente?.close();
});

test("se acepta un encargo y se valida la seña", async ({ browser }) => {
  await page.getByRole("link", { name: "Nuevo presupuesto" }).click();
  const formulario = page.getByRole("form", { name: "Nuevo presupuesto" });
  await formulario.getByLabel("Tipo").selectOption("ENCARGO");
  await formulario.getByLabel("Objeto").fill(objeto);
  await formulario.getByLabel("Dirección de la obra").fill("Av. Cabildo 2000");
  await formulario.getByRole("button", { name: "Crear borrador" }).click();
  await page.getByRole("button", { name: "Agregar partida" }).click();
  const partida = page.getByRole("form", { name: "Nueva partida" });
  await partida.getByLabel("Título").fill("Vestidor");
  await partida.getByLabel("Especificación (una viñeta por línea)").fill("Melamina gris");
  await partida.getByLabel("Precio global").fill("1000");
  await partida.getByRole("button", { name: "Agregar partida" }).click();
  await page.getByLabel("Porcentaje").first().fill("100");
  await page.getByRole("button", { name: "Guardar plan" }).click();
  await expect(page.getByText("Plan guardado.")).toBeVisible();
  await page.getByRole("button", { name: "Enviar al cliente" }).click();
  const link = (await page.getByTestId("link-publico").textContent()) ?? "";

  const movil = await cliente.newPage();
  await movil.goto(new URL(link).pathname);
  await movil.getByRole("checkbox", { name: /Leí y acepto/ }).check();
  const aceptar = movil.getByRole("slider", { name: "Deslizá para aceptar" });
  await aceptar.focus();
  await aceptar.press("End");
  await movil.getByRole("link", { name: "Crear mi cuenta" }).click();
  await movil.getByLabel("Contraseña").fill(`clave-obras-${id}`);
  await movil.getByRole("button", { name: "Confirmar y crear cuenta" }).click();
  await expect(movil).not.toHaveURL(/\/registro/);
  await movil.goto("/mi-obra/pagos");
  const sena = movil.getByRole("listitem", { name: "Cuota 1" });
  await conRecarga(movil, () => expect(sena).toContainText("Para pagar"));
  await sena.getByRole("button", { name: "Pagar esta cuota" }).click();
  await sena.getByLabel(/^Comprobante/).setInputFiles({ name: "transferencia.png", mimeType: "image/png", buffer: PNG });
  await sena.getByRole("button", { name: "Enviar comprobante" }).click();
  await expect(sena).toContainText("En validación");

  const adm = await browser.newPage();
  try {
    await ingresar(adm, administracion!);
    await adm.goto("/administracion/cobros");
    const grupo = adm.getByRole("region").filter({ hasText: apellido });
    const validar = grupo.getByRole("slider", { name: "Deslizá para validar el pago" });
    await validar.focus();
    await validar.press("End");
    await expect(adm.getByRole("status").filter({ hasText: "Pago validado" })).toContainText(apellido);
  } finally {
    await adm.close();
  }
});

test("la obra aparece en el estante, pendiente de inicio (RF-1)", async () => {
  await page.goto("/obras?estado=PENDIENTE_DE_INICIO");
  const carpeta = page.getByRole("link").filter({ hasText: apellido });
  await conRecarga(page, () => expect(carpeta).toBeVisible({ timeout: 2_000 }));
  await expect(carpeta).toContainText("Pendiente de inicio");
  await carpeta.click();
  await expect(page.getByRole("navigation", { name: "Pestañas de la obra" })).toContainText("Resumen");
});

test("las condiciones de inicio muestran la seña cumplida y lo que falta (RF-5)", async () => {
  const condiciones = page.getByRole("list", { name: "Condiciones de inicio" });
  await expect(condiciones.getByRole("listitem").filter({ hasText: "Seña validada" })).toContainText("(cumplida)");
  const cronograma = condiciones.getByRole("listitem").filter({ hasText: "Cronograma armado" });
  await expect(cronograma).toContainText("(pendiente)");
  await expect(cronograma.getByRole("link", { name: "Resolver" })).toHaveAttribute("href", /\?pestana=CRONOGRAMA$/);
  await expect(page.getByRole("button", { name: "Iniciar la obra" })).toBeDisabled();
});
