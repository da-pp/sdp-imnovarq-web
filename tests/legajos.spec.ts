// T031 (spec 010) · RF-1, RF-6, RF-7, RF-8, RF-10, CA-1.5: en el celular,
// la Arquitecta ve el aviso de legajo incompleto de un contratista previsto;
// Administración completa ese legajo (gremios de GET /legajos/gremios) y sube
// la ART; el contratista ve su credencial y la verificación pública sin
// sesión; Administración registra un anticipo y paga la tarea aprobada con el
// anticipo descontado y comprobante; el contratista ve Mis cobros.
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type BrowserContext, expect, type Locator, type Page, test } from "@playwright/test";
import { crearCliente, credenciales, ingresar, telefono, unico } from "./e2e/ingresar";

test.describe.configure({ mode: "serial" });

const arquitecta = credenciales("ARQUITECTA");
const administracion = credenciales("ADMINISTRACION");
const contratista = credenciales("CONTRATISTA");
const incompleto = credenciales("CONTRATISTA_INCOMPLETO");
const id = unico();
const apellido = `Legajos ${id}`;
const email = `legajos-${id}@pruebas.innovarq`;
const tarea = `Carpintería ${id}`;
const tareaNueva = `Herrería ${id}`;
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
let adm: Page;
let celular: Page;
let obraUrl = "";
let inicio = 0;

async function conRecarga(p: Page, comprobar: () => Promise<void>) {
  await expect(async () => {
    await p.reload();
    await comprobar();
  }).toPass({ timeout: 30_000 });
}

/** Desliza el control dentro de `zona` (nunca el primero de la página). */
async function deslizar(zona: Page | Locator, nombre: string) {
  const s = zona.getByRole("slider", { name: nombre });
  await s.focus();
  await s.press("End");
}

/**
 * El backend limita a 300 requests por minuto por IP, en ventana fija
 * (THROTTLE_LIMITE_GENERAL), y en desarrollo React duplica las cargas: la
 * primera mitad del recorrido ya se acerca al límite. Antes de la segunda se
 * espera a que empiece otra ventana.
 */
async function esperarOtraVentana(p: Page) {
  const resta = inicio + 62_000 - Date.now();
  if (resta > 0) await p.waitForTimeout(resta);
}

/** Sección de la ficha del legajo por su título. */
const seccion = (p: Page, titulo: string) => p.locator("section").filter({ has: p.getByRole("heading", { level: 2, name: titulo, exact: true }) });

async function confirmarCambios() {
  const pendientes = page.getByRole("region", { name: "Cambios sin guardar" });
  await pendientes.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
}

/** En el Gantt, prevé un contratista (y el monto que se le paga) para la tarea y guarda. */
async function prever(titulo: string, nombre: string, monto?: string) {
  await page.getByRole("button", { name: titulo, exact: true }).click();
  const panel = page.getByRole("complementary", { name: `Tarea ${titulo}` });
  if (monto) {
    await panel.getByLabel("Monto al contratista").fill(monto);
    await panel.getByRole("button", { name: "Usar" }).click();
  }
  await panel.getByLabel("Duración (horas)").fill("8");
  await panel.getByLabel("Contratista previsto").selectOption({ label: nombre });
  await panel.getByRole("button", { name: "Aplicar" }).click();
  await confirmarCambios();
  await panel.getByRole("button", { name: "Cerrar" }).click();
}

test.beforeAll(async ({ browser }) => {
  test.skip(!arquitecta, "Hay otra Arquitecta activa en la base: no se usa para pruebas");
  test.skip(!incompleto, "La preparación no creó el contratista con el legajo incompleto");
  inicio = Date.now();
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await ingresar(page, arquitecta!);
  await crearCliente(page, { nombre: "Elsa", apellido, email, telefono: telefono() });
  cliente = await browser.newContext();
});

test.afterAll(async () => {
  await page?.close();
  await adm?.close();
  await celular?.close();
  await cliente?.close();
});

test("se acepta un encargo de dos tareas, se abre la obra y se envía la primera", async ({ browser }) => {
  test.setTimeout(150_000);
  await page.getByRole("link", { name: "Nuevo presupuesto" }).click();
  const formulario = page.getByRole("form", { name: "Nuevo presupuesto" });
  await formulario.getByLabel("Tipo").selectOption("ENCARGO");
  await formulario.getByLabel("Objeto").fill(`Cocina ${id}`);
  await formulario.getByLabel("Dirección de la obra").fill("Av. Rivadavia 5000");
  await formulario.getByRole("button", { name: "Crear borrador" }).click();
  for (const titulo of [tarea, tareaNueva]) {
    await page.getByRole("button", { name: "Agregar partida" }).click();
    const partida = page.getByRole("form", { name: "Nueva partida" });
    await partida.getByLabel("Título").fill(titulo);
    await partida.getByLabel("Especificación (una viñeta por línea)").fill(`${titulo} de la cocina`);
    await partida.getByLabel("Precio global").fill("1000");
    await partida.getByRole("button", { name: "Agregar partida" }).click();
    await expect(partida).toHaveCount(0);
  }
  await page.getByLabel("Porcentaje").first().fill("100");
  await page.getByRole("button", { name: "Guardar plan" }).click();
  await expect(page.getByText("Plan guardado.")).toBeVisible();
  await page.getByRole("button", { name: "Enviar al cliente" }).click();
  const link = (await page.getByTestId("link-publico").textContent()) ?? "";

  movil = await cliente.newPage();
  await movil.goto(new URL(link).pathname);
  await movil.getByRole("checkbox", { name: /Leí y acepto/ }).check();
  await deslizar(movil, "Deslizá para aceptar");
  await movil.getByRole("link", { name: "Crear mi cuenta" }).click();
  await movil.getByLabel("Contraseña").fill(`clave-legajos-${id}`);
  await movil.getByRole("button", { name: "Confirmar y crear cuenta" }).click();
  await expect(movil).not.toHaveURL(/\/registro/);
  await movil.goto("/mi-obra/pagos");
  const sena = movil.getByRole("listitem", { name: "Cuota 1" });
  await conRecarga(movil, () => expect(sena).toContainText("Para pagar"));
  await sena.getByRole("button", { name: "Pagar esta cuota" }).click();
  await sena.getByLabel(/^Comprobante/).setInputFiles({ name: "transferencia.png", mimeType: "image/png", buffer: PNG });
  await sena.getByRole("button", { name: "Enviar comprobante" }).click();
  await expect(sena).toContainText("En validación");

  // Administración entra una sola vez en el celular y sigue en esta página.
  adm = await browser.newPage();
  await ingresar(adm, administracion!);
  await adm.goto("/administracion/cobros");
  await deslizar(adm.getByRole("region").filter({ hasText: apellido }), "Deslizá para validar el pago");
  await expect(adm.getByRole("status").filter({ hasText: "Pago validado" })).toContainText(apellido);

  await page.goto("/obras?estado=PENDIENTE_DE_INICIO");
  const carpeta = page.getByRole("link").filter({ hasText: apellido });
  await conRecarga(page, () => expect(carpeta).toBeVisible({ timeout: 2_000 }));
  await carpeta.click();
  await page.waitForURL(/\/obras\/[0-9a-f-]{36}/);
  obraUrl = new URL(page.url()).pathname;
  await page.goto(`${obraUrl}/cronograma`);
  await conRecarga(page, () => expect(page.getByRole("button", { name: tareaNueva, exact: true })).toBeVisible({ timeout: 2_000 }));
  await prever(tarea, contratista!.nombre!, "1000");
  const etapas = page.getByRole("complementary", { name: "Etapas" });
  await etapas.getByRole("button", { name: /^Enviar asignaciones/ }).click();
  await expect(etapas.getByText("1 enviada.")).toBeVisible();
});

test("la Arquitecta prevé un contratista con el legajo incompleto y ve el aviso (CA-1.5)", async () => {
  await prever(tareaNueva, incompleto!.nombre!);
  const aviso = page.getByRole("alert").filter({ hasText: `${incompleto!.nombre}: Legajo incompleto` });
  await expect(aviso).toBeVisible();
  await expect(aviso).toContainText("no reciben tareas nuevas");
});

test("Administración completa el legajo con los gremios de la API y sube la ART (RF-1)", async () => {
  test.setTimeout(90_000);
  await adm.goto("/legajos");
  await adm.getByLabel("Buscar por nombre o email").fill(incompleto!.email);
  await adm.getByRole("button", { name: "Buscar" }).click();
  const fila = adm.getByRole("link").filter({ hasText: incompleto!.nombre! });
  await expect(fila).toContainText("No habilitado: Legajo incompleto");
  const respuestaGremios = adm.waitForResponse((r) => r.url().includes("/api/v1/legajos/gremios") && r.request().method() === "GET");
  await fila.click();
  const gremios = (await (await respuestaGremios).json()) as { id: string; nombre: string }[];
  expect(gremios.length).toBeGreaterThan(0);
  await expect(adm.getByRole("heading", { level: 1, name: incompleto!.nombre! })).toBeVisible();

  const identidad = seccion(adm, "Identidad");
  await identidad.getByLabel("Subir foto").setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await expect(identidad.getByText("Cambiar foto")).toBeVisible({ timeout: 30_000 });
  await identidad.getByRole("button", { name: "Editar" }).click();
  await identidad.getByLabel("DNI").fill("30111222");
  await identidad.getByLabel("Fecha de nacimiento").fill("1988-03-15");
  await identidad.getByRole("button", { name: "Guardar" }).click();
  await expect(identidad).toContainText("30111222");

  const fiscal = seccion(adm, "Fiscal y bancario");
  await fiscal.getByRole("button", { name: "Editar" }).click();
  await fiscal.getByLabel("CUIT").fill("20123456786");
  await fiscal.getByLabel("Condición frente al IVA").selectOption("MONOTRIBUTO");
  await fiscal.getByLabel("Banco").fill("Banco de pruebas");
  await fiscal.getByLabel("CBU").fill("2850590940090418135201");
  await fiscal.getByRole("button", { name: "Guardar" }).click();
  await expect(fiscal).toContainText("2850590940090418135201");

  const zona = seccion(adm, "Gremios y zona");
  await zona.getByRole("button", { name: "Editar" }).click();
  await zona.getByRole("group", { name: "Gremios" }).getByRole("checkbox", { name: gremios[0].nombre, exact: true }).check();
  await zona.getByLabel("Zona de trabajo").fill("Zona oeste");
  await zona.getByLabel("Cantidad de ayudantes").fill("0");
  await zona.getByRole("button", { name: "Guardar" }).click();
  await expect(zona).toContainText(gremios[0].nombre);

  // CA-1.2: la ART se sube como foto (comprimida) con su vencimiento.
  const art = seccion(adm, "Documentación").getByRole("listitem").filter({ hasText: "ART o accidentes personales" });
  await expect(art).toContainText("Sin cargar");
  await art.getByRole("button", { name: "Cargar ART" }).click();
  await art.getByLabel("Elegir archivo (foto o PDF)").setInputFiles({ name: "art.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await expect(art.getByText(/^Archivo listo: art/)).toBeVisible({ timeout: 30_000 });
  await art.getByLabel("Vence el").fill("2099-12-31");
  await art.getByRole("button", { name: "Guardar documento" }).click();
  await expect(art.getByRole("button", { name: /^Ver art/ })).toBeVisible();
  await expect(art).not.toContainText("Sin cargar");

  await expect(adm.getByText("Habilitado para recibir tareas")).toBeVisible();
});

test("con el legajo completo sale el aviso y la tarea se le envía (CA-1.3, CA-1.5)", async ({ browser }) => {
  await page.reload();
  const etapas = page.getByRole("complementary", { name: "Etapas" });
  const enviar = etapas.getByRole("button", { name: "Enviar asignaciones (1)" });
  await expect(enviar).toBeVisible();
  await expect(page.getByText(`${incompleto!.nombre}: Legajo incompleto`)).toHaveCount(0);
  await enviar.click();
  await expect(etapas.getByText("1 enviada.")).toBeVisible();

  const otro = await browser.newPage();
  try {
    await ingresar(otro, incompleto!);
    await otro.goto("/mis-tareas");
    await otro.getByRole("link").filter({ hasText: tareaNueva }).click();
    await otro.getByRole("button", { name: "Aceptar: no necesito materiales" }).click();
    await expect(otro.getByText("Aceptaste la tarea.")).toBeVisible();
  } finally {
    await otro.close();
  }
});

test("el contratista acepta, la obra se inicia y empieza la tarea", async ({ browser }) => {
  test.setTimeout(150_000);
  await esperarOtraVentana(page);
  celular = await browser.newPage();
  await ingresar(celular, contratista!);
  await celular.goto("/mis-tareas");
  await celular.getByRole("link").filter({ hasText: tarea }).click();
  await celular.getByRole("button", { name: "Aceptar: no necesito materiales" }).click();
  await expect(celular.getByText("Aceptaste la tarea.")).toBeVisible();

  await page.goto(obraUrl);
  const iniciar = page.getByRole("button", { name: "Iniciar la obra" });
  await conRecarga(page, () => expect(iniciar).toBeEnabled({ timeout: 2_000 }));
  await iniciar.click();
  await expect(page.getByText("En curso").first()).toBeVisible();

  await celular.reload();
  await celular.getByRole("button", { name: "Iniciar tarea" }).click();
  await expect(celular.getByText("Tarea iniciada.")).toBeVisible();
});

// CA-7.1b (H8): "habilitado hoy" pide además un turno hoy en una tarea abierta;
// la obra se inició hoy, así que su tarea en curso tiene turno hoy (día hábil).
test("el contratista ve su credencial y la verificación pública sin sesión (RF-6, RF-7)", async ({ browser }) => {
  const respuesta = celular.waitForResponse((r) => r.url().endsWith("/api/v1/mi-credencial") && r.request().method() === "GET");
  await celular.goto("/mi-credencial");
  const { titular } = (await (await respuesta).json()) as { titular: { url: string | null } };
  const tarjeta = celular.getByRole("article", { name: `Credencial de ${contratista!.nombre}` });
  const dato = (termino: string) => tarjeta.locator("div").filter({ has: celular.getByRole("term").filter({ hasText: termino }) }).getByRole("definition");
  await expect(tarjeta.getByRole("img", { name: /^Código QR de la credencial/ })).toBeVisible();
  await expect(dato("Obra de hoy")).toContainText("Av. Rivadavia");
  await expect(dato("ART")).toHaveText("Vence el 31/12/2099");
  await expect(dato("Habilitado hoy")).toHaveText("Sí");
  expect(titular.url).toMatch(/\/c\/[A-Za-z0-9_-]+$/);

  const anonimo = await browser.newContext();
  try {
    const publica = await anonimo.newPage();
    await publica.goto(new URL(titular.url!).pathname);
    const credencial = publica.getByRole("region", { name: "Credencial" });
    await expect(credencial.getByRole("heading", { level: 1 })).toHaveText(contratista!.nombre!);
    await expect(credencial.getByRole("status")).toHaveText("Habilitado hoy: Sí");
    await expect(credencial).not.toContainText("DNI");
  } finally {
    await anonimo.close();
  }
});

test("el contratista entrega y la Arquitecta aprueba", async () => {
  test.setTimeout(90_000);
  await celular.goto("/mis-tareas");
  await celular.getByRole("link").filter({ hasText: tarea }).click();
  const foto = join(tmpdir(), `carpinteria-${id}.jpg`);
  writeFileSync(foto, JPEG);
  await celular.getByLabel("Agregar fotos").setInputFiles(foto);
  const entregar = celular.getByRole("button", { name: "Entregar (1 foto)" });
  await expect(entregar).toBeVisible({ timeout: 30_000 });
  await celular.getByLabel("Comentario").fill("Carpintería terminada");
  await entregar.click();
  await expect(celular.getByText("En revisión").first()).toBeVisible();

  await page.goto(`${obraUrl}/tareas`);
  await page.getByRole("link").filter({ hasText: tarea }).click();
  const revision = page.getByRole("region", { name: "Revisión" });
  await expect(revision.getByText("Carpintería terminada")).toBeVisible();
  for (const criterio of ["Calidad", "Puntualidad", "Limpieza"])
    await revision.getByRole("radiogroup", { name: criterio }).getByRole("radio").nth(3).check({ force: true });
  await deslizar(revision, "Deslizá para aprobar");
  await expect(page.getByText(/^Tarea aprobada\./)).toBeVisible();
});

test("Administración registra un anticipo y paga la tarea con el anticipo descontado (RF-8)", async () => {
  test.setTimeout(90_000);
  const obraId = obraUrl.split("/").at(-1)!;
  await adm.goto("/administracion/pagos-contratistas");
  await adm.getByRole("button", { name: "Registrar anticipo" }).click();
  const anticipo = adm.getByRole("region", { name: "Registrar anticipo" });
  await anticipo.getByLabel("Contratista").selectOption(contratista!.id!);
  await anticipo.getByLabel("Obra").selectOption(obraId);
  await anticipo.getByLabel("Tarea (opcional)").selectOption({ label: tarea });
  await anticipo.getByLabel("Monto").fill("300");
  await anticipo.getByLabel("Subir comprobante").setInputFiles({ name: "anticipo.png", mimeType: "image/png", buffer: PNG });
  await expect(anticipo.getByText("Subido: anticipo.png")).toBeVisible({ timeout: 30_000 });
  await anticipo.getByRole("button", { name: "Registrar anticipo" }).click();
  await expect(adm.getByRole("status").filter({ hasText: "Anticipo a" })).toContainText(`${contratista!.nombre} registrado por $ 300,00`);

  await adm.goto("/administracion/a-pagar");
  const grupo = adm.getByRole("region", { name: contratista!.nombre!, exact: true });
  const tareas = grupo.getByRole("group", { name: "Tareas" });
  await expect(tareas.getByRole("checkbox", { name: new RegExp(tarea) })).toBeChecked();
  // Si en la corrida hay otras tareas aprobadas del mismo contratista, quedan afuera.
  for (const otra of await tareas.locator("label").filter({ hasNotText: tarea }).getByRole("checkbox").all()) await otra.uncheck();
  const anticipos = grupo.getByRole("group", { name: "Anticipos a descontar" });
  await expect(anticipos).toContainText(tarea);
  await expect(anticipos.getByLabel("Descontar")).not.toHaveValue("");
  await expect(grupo.locator("dd[aria-live]")).toHaveText("$ 700,00");
  await grupo.getByLabel("Subir comprobante").setInputFiles({ name: "pago.png", mimeType: "image/png", buffer: PNG });
  await expect(grupo.getByText("Subido: pago.png")).toBeVisible({ timeout: 30_000 });
  await grupo.getByRole("button", { name: "Registrar pago" }).click();
  await expect(adm.getByRole("status").filter({ hasText: "Pago a" })).toContainText(`${contratista!.nombre} registrado por $ 700,00`);
});

test("el contratista ve Mis cobros con el anticipo, lo pagado y el saldo (RF-10)", async () => {
  await celular.goto("/mis-cobros");
  const fila = celular.getByRole("region", { name: "Por tarea" }).getByRole("row").filter({ hasText: tarea });
  const celdas = fila.getByRole("cell");
  await expect(celdas.nth(1)).toHaveText("$ 1.000,00");
  await expect(celdas.nth(2)).toHaveText("$ 300,00");
  await expect(celdas.nth(3)).toHaveText("$ 700,00");
  await expect(celdas.nth(4)).toHaveText("$ 0,00");
  const pagos = celular.getByRole("region", { name: "Pagos" });
  await expect(pagos).toContainText("Anticipos descontados $ 300,00");
  await expect(pagos.getByRole("button", { name: "Comprobante" }).first()).toBeVisible();
});
