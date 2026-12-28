// T037 (spec 007) · RF-2, RF-3, RF-5, RF-6, RF-10: la Arquitecta envía la
// tarea; el contratista, en el celular, acepta con "no necesito
// materiales", inicia, sube fotos y entrega; la Arquitecta destilda una foto
// y aprueba; el cliente ve solo la publicada en su galería.
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { crearCliente, credenciales, ingresar, telefono, unico } from "./e2e/ingresar";

test.describe.configure({ mode: "serial" });

const arquitecta = credenciales("ARQUITECTA");
const administracion = credenciales("ADMINISTRACION");
const contratista = credenciales("CONTRATISTA");
const id = unico();
const apellido = `Tareas ${id}`;
const email = `tareas-${id}@pruebas.innovarq`;
const tarea = `Revestimiento ${id}`;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const JPEG = Buffer.from(
  "/9j/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCAAwAEADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAL/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAT/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCgEwAAAAAAAAAAAAAAAAAAAAAA/9k=",
  "base64",
);

let page: Page;
let cliente: BrowserContext;
let movil: Page;
let celular: Page;
let obraUrl = "";

async function conRecarga(p: Page, comprobar: () => Promise<void>) {
  await expect(async () => {
    await p.reload();
    await comprobar();
  }).toPass({ timeout: 30_000 });
}

async function confirmar() {
  const pendientes = page.getByRole("region", { name: "Cambios sin guardar" });
  await expect(pendientes).toContainText("Vista previa");
  await pendientes.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
  test.skip(!arquitecta, "Hay otra Arquitecta activa en la base: no se usa para pruebas");
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await ingresar(page, arquitecta!);
  await crearCliente(page, { nombre: "Olga", apellido, email, telefono: telefono() });
  cliente = await browser.newContext();
});

test.afterAll(async () => {
  await page?.close();
  await celular?.close();
  await cliente?.close();
});

test("se acepta un encargo y se abre la obra", async ({ browser }) => {
  test.setTimeout(120_000);
  await page.getByRole("link", { name: "Nuevo presupuesto" }).click();
  const formulario = page.getByRole("form", { name: "Nuevo presupuesto" });
  await formulario.getByLabel("Tipo").selectOption("ENCARGO");
  await formulario.getByLabel("Objeto").fill(`Baño ${id}`);
  await formulario.getByLabel("Dirección de la obra").fill("Av. Corrientes 4000");
  await formulario.getByRole("button", { name: "Crear borrador" }).click();
  await page.getByRole("button", { name: "Agregar partida" }).click();
  const partida = page.getByRole("form", { name: "Nueva partida" });
  await partida.getByLabel("Título").fill(tarea);
  await partida.getByLabel("Especificación (una viñeta por línea)").fill("Revestimiento del baño");
  await partida.getByLabel("Precio global").fill("1000");
  await partida.getByRole("button", { name: "Agregar partida" }).click();
  await page.getByLabel("Porcentaje").first().fill("100");
  await page.getByRole("button", { name: "Guardar plan" }).click();
  await expect(page.getByText("Plan guardado.")).toBeVisible();
  await page.getByRole("button", { name: "Enviar al cliente" }).click();
  const link = (await page.getByTestId("link-publico").textContent()) ?? "";

  movil = await cliente.newPage();
  await movil.goto(new URL(link).pathname);
  await movil.getByRole("checkbox", { name: /Leí y acepto/ }).check();
  const aceptar = movil.getByRole("slider", { name: "Deslizá para aceptar" });
  await aceptar.focus();
  await aceptar.press("End");
  await movil.getByRole("link", { name: "Crear mi cuenta" }).click();
  await movil.getByLabel("Contraseña").fill(`clave-tareas-${id}`);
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

  await page.goto("/obras?estado=PENDIENTE_DE_INICIO");
  const carpeta = page.getByRole("link").filter({ hasText: apellido });
  await conRecarga(page, () => expect(carpeta).toBeVisible({ timeout: 2_000 }));
  await carpeta.click();
  await page.waitForURL(/\/obras\/[0-9a-f-]{36}/);
  obraUrl = new URL(page.url()).pathname;
  await page.goto(`${obraUrl}/cronograma`);
  await conRecarga(page, () => expect(page.getByRole("button", { name: tarea, exact: true })).toBeVisible({ timeout: 2_000 }));
});

test("la Arquitecta prevé al contratista y envía la asignación (RF-2)", async () => {
  test.setTimeout(60_000);
  await page.getByRole("button", { name: tarea, exact: true }).click();
  const panel = page.getByRole("complementary", { name: `Tarea ${tarea}` });
  await expect(panel.getByText("Planificada")).toBeVisible();
  await panel.getByLabel("Duración (horas)").fill("8");
  await panel.getByLabel("Contratista previsto").selectOption({ label: contratista!.nombre! });
  await panel.getByRole("button", { name: "Aplicar" }).click();
  await confirmar();
  await panel.getByRole("button", { name: "Cerrar" }).click();

  const etapas = page.getByRole("complementary", { name: "Etapas" });
  await etapas.getByRole("button", { name: /^Enviar asignaciones/ }).click();
  await expect(etapas.getByText("1 enviada.")).toBeVisible();
  // 010 (CA-1.5): la habilitación ya se verifica; el aviso viejo no sale.
  await expect(etapas.getByText(/Habilitación sin verificar/)).toHaveCount(0);
});

test("el contratista acepta en el celular sin pedir materiales (RF-3)", async ({ browser }) => {
  celular = await browser.newPage();
  await ingresar(celular, contratista!);
  await celular.goto("/mis-tareas");
  const fila = celular.getByRole("link").filter({ hasText: tarea });
  await expect(fila).toContainText("Esperando tu respuesta");
  await fila.click();
  await celular.getByRole("button", { name: "Aceptar: no necesito materiales" }).click();
  await expect(celular.getByText("Aceptaste la tarea.")).toBeVisible();
  await expect(celular.getByText("Aceptada", { exact: true })).toBeVisible();
});

test("con la obra iniciada, inicia, sube dos fotos y entrega (RF-4, RF-5)", async () => {
  test.setTimeout(90_000);
  await page.goto(obraUrl);
  const iniciar = page.getByRole("button", { name: "Iniciar la obra" });
  await conRecarga(page, () => expect(iniciar).toBeEnabled({ timeout: 2_000 }));
  await iniciar.click();
  await expect(page.getByText("En curso").first()).toBeVisible();

  await celular.reload();
  await celular.getByRole("button", { name: "Iniciar tarea" }).click();
  await expect(celular.getByText("Tarea iniciada.")).toBeVisible();

  // CA-5.1: una subida cortada se retoma después de recargar. Un archivo en
  // disco conserva nombre, tamaño y fecha (la huella), como en el celular.
  const frente = join(tmpdir(), `frente-${id}.jpg`);
  const detalle = join(tmpdir(), `detalle-${id}.jpg`);
  writeFileSync(frente, JPEG);
  writeFileSync(detalle, JPEG);
  const subidas = "**/api/v1/archivos/subidas**";
  let creadas = 0;
  celular.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/archivos/subidas")) creadas++;
  });
  // Sin señal: se crea la subida, pero los datos no llegan.
  await celular.route(subidas, (ruta) => (ruta.request().method() === "PATCH" ? ruta.abort() : ruta.fallback()));
  const creada = celular.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/archivos/subidas"));
  await celular.getByLabel("Agregar fotos").setInputFiles(frente);
  expect((await creada).status()).toBe(201);
  // Se recarga todavía sin señal: el reintento de tus no llega a completarla.
  await celular.reload();
  await celular.unroute(subidas);

  await celular.getByLabel("Agregar fotos").setInputFiles([frente, detalle]);
  const entregar = celular.getByRole("button", { name: "Entregar (2 fotos)" });
  await expect(entregar).toBeVisible({ timeout: 30_000 });
  // La de frente retomó su subida (y su fotoId): solo se creó una más, la de detalle.
  expect(creadas).toBe(2);
  await celular.getByLabel("Comentario").fill("Revestimiento terminado");
  await entregar.click();
  await expect(celular.getByText("En revisión").first()).toBeVisible();
});

test("la Arquitecta recorre las fotos con el teclado, destilda una, califica y aprueba (RF-6)", async () => {
  test.setTimeout(60_000);
  // CA-6.2: con movimiento reducido el sello aparece sin animación.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${obraUrl}/tareas`);
  await page.getByRole("link").filter({ hasText: tarea }).click();
  const revision = page.getByRole("region", { name: "Revisión" });
  await expect(revision.getByText("Revestimiento terminado")).toBeVisible();

  // CA-6.1: visor con ← → y Escape.
  await revision.getByRole("button", { name: /^Ver / }).first().click();
  await expect(page.getByRole("dialog", { name: "Foto 1 de 2" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("dialog", { name: "Foto 2 de 2" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("dialog", { name: "Foto 1 de 2" })).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("dialog", { name: "Foto 2 de 2" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const publicar = revision.getByRole("checkbox", { name: "Publicar" });
  await expect(publicar).toHaveCount(2);
  await publicar.first().uncheck();
  for (const criterio of ["Calidad", "Puntualidad", "Limpieza"])
    await revision.getByRole("radiogroup", { name: criterio }).getByRole("radio").nth(3).check({ force: true });
  const aprobar = revision.getByRole("slider", { name: "Deslizá para aprobar" });
  await aprobar.focus();
  await aprobar.press("End");
  await expect(page.getByText("Tarea aprobada. 1 foto publicada para el cliente.")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Aprobada" }).first()).toBeVisible();
  const sello = page.locator(".sello");
  await expect(sello).toBeVisible();
  const duracion = await sello.evaluate((el) => parseFloat(getComputedStyle(el).animationDuration));
  expect(duracion).toBeLessThan(0.01);
});

test("el cliente ve solo la foto publicada en su galería, sin montos (RF-10)", async () => {
  await movil.goto("/mi-obra/galeria");
  await expect(movil.getByRole("heading", { name: "Fotos" })).toBeVisible();
  const fotos = movil.getByRole("button", { name: /^Ver la foto del/ });
  await expect(fotos).toHaveCount(1);
  await expect(movil.getByText(tarea)).toHaveCount(0);
  await expect(movil.getByText(/\$\s?\d/)).toHaveCount(0);
  await fotos.first().click();
  await expect(movil.getByRole("dialog")).toBeVisible();
  await movil.keyboard.press("Escape");
  await expect(movil.getByRole("dialog")).toHaveCount(0);
});

test("Administración ve la tarea en A pagar, sin fotos (CA-6.2)", async ({ browser }) => {
  const adm = await browser.newPage();
  try {
    await ingresar(adm, administracion!);
    await adm.goto("/administracion/a-pagar");
    // 010 (T029): Administración arma el pago por contratista, con las tareas para elegir.
    const grupo = adm.getByRole("region", { name: contratista!.nombre!, exact: true });
    await expect(grupo.getByRole("group", { name: "Tareas" }).getByRole("checkbox", { name: new RegExp(tarea) })).toBeVisible();
    await expect(adm.getByRole("main").getByRole("img")).toHaveCount(0);
  } finally {
    await adm.close();
  }
});
