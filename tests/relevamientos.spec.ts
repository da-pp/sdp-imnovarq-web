// T027 · RF-5: relevamiento en el celular (proyecto "movil"), con fotos que se
// comprimen y suben por tus, y un PDF adjunto.
import { expect, type Page, test } from "@playwright/test";
import { crearCliente, credenciales, ingresar, telefono, unico } from "./e2e/ingresar";

test.describe.configure({ mode: "serial" });

const arquitecta = credenciales("ARQUITECTA");
const id = unico();
// PNG de 1×1.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
let page: Page;

test.beforeAll(async ({ browser }) => {
  test.skip(!arquitecta, "Hay otra Arquitecta activa en la base: no se usa para pruebas");
  page = await browser.newPage();
  await ingresar(page, arquitecta!);
  await crearCliente(page, { nombre: "Sofía", apellido: `Relevamiento ${id}`, telefono: telefono() });
});

test.afterAll(async () => {
  await page?.close();
});

test("empieza el relevamiento desde la ficha (CA-5.1)", async () => {
  await page.getByRole("link", { name: "Nuevo relevamiento" }).click();
  const formulario = page.getByRole("form", { name: "Nuevo relevamiento" });
  await formulario.getByLabel("Dirección").fill(`Av. Corrientes ${id}`);
  await formulario.getByLabel("Tipo de inmueble").selectOption("DEPARTAMENTO");
  await formulario.getByLabel("Tiene ascensor").check();
  await formulario.getByRole("button", { name: "Empezar relevamiento" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Av. Corrientes ${id}` })).toBeVisible();
});

test("agrega un ambiente con medidas escritas con coma (CA-5.2)", async () => {
  const formulario = page.getByRole("form", { name: "Nuevo ambiente" });
  await formulario.getByLabel("Ambiente").selectOption("COCINA");
  await formulario.getByLabel("Largo (m)").fill("3,2");
  await formulario.getByLabel("Ancho (m)").fill("2,5");
  await formulario.getByLabel("Observaciones").fill("Ventana al patio");
  await formulario.getByRole("button", { name: "Guardar ambiente" }).click();
  const cocina = page.getByRole("article", { name: "Cocina" });
  await expect(cocina).toContainText("3,20 × 2,50 m");
  await expect(cocina).toContainText("Ventana al patio");
});

test("sube una foto del ambiente y se ve en la cola y en el ambiente (CA-5.3)", async () => {
  await page.getByLabel("Fotos de Cocina").setInputFiles({ name: "cocina.png", mimeType: "image/png", buffer: PNG });
  const cola = page.getByRole("complementary", { name: "Subidas" });
  await expect(cola).toContainText("cocina.jpg");
  await expect(cola.getByRole("status")).toHaveText("Todo subido", { timeout: 15_000 });
  await expect(page.getByRole("list", { name: "Fotos de Cocina" }).getByRole("img", { name: "cocina.jpg" })).toBeVisible();
});

test("adjunta un PDF (CA-5.5)", async () => {
  await page.getByLabel("Adjuntar archivo").setInputFiles({
    name: "reglamento.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
  });
  await expect(page.getByRole("list", { name: "Adjuntos" })).toContainText("reglamento.pdf", { timeout: 15_000 });
});

test("guarda superficies exactas y la ficha técnica (CA-5.1, CA-5.4)", async () => {
  const inmueble = page.getByRole("form", { name: "Inmueble" });
  await inmueble.getByLabel("Superficie total (m²)").fill("85,5");
  await inmueble.getByRole("button", { name: "Guardar" }).click();
  await expect(inmueble.getByRole("status")).toHaveText("Guardado");

  const ficha = page.getByRole("form", { name: "Ficha técnica" });
  // Con teclado: en la emulación móvil el visual viewport queda corrido tras
  // escribir y el toque de Playwright cae unos píxeles más arriba.
  await ficha.getByLabel("agua").focus();
  await page.keyboard.press("Space");
  await expect(ficha.getByLabel("agua")).toBeChecked();
  await ficha.getByLabel("Estado previo").fill("Humedad en el baño");
  await ficha.getByLabel("Uso del ascensor").fill("Montacargas con reserva");
  await ficha.getByRole("button", { name: "Guardar" }).click();
  await expect(ficha.getByRole("status")).toHaveText("Guardado");

  await page.reload();
  await expect(page.getByLabel("Superficie total (m²)")).toHaveValue("85,50");
  await expect(page.getByLabel("Uso del ascensor")).toHaveValue("Montacargas con reserva");
});
