// T023 (spec 009) · RF-1 a RF-7: el contratista pide material en el celular
// al aceptar; la Arquitecta aprueba y compra; el contratista recibe con
// faltantes y la Arquitecta habilita el inicio; el cliente avisa una compra
// propia; Administración lee la compra; la semana muestra la entrega.
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type BrowserContext, expect, type Locator, type Page, test } from "@playwright/test";
import { crearCliente, credenciales, ingresar, telefono, unico } from "./e2e/ingresar";

test.describe.configure({ mode: "serial" });

const arquitecta = credenciales("ARQUITECTA");
const administracion = credenciales("ADMINISTRACION");
const contratista = credenciales("CONTRATISTA");
const id = unico();
const apellido = `Materiales ${id}`;
const email = `materiales-${id}@pruebas.innovarq`;
const tarea = `Pintura ${id}`;
const material = `Látex ${id}`;
const proveedor = `Pinturería ${id}`;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const JPEG = Buffer.from(
  "/9j/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCAAwAEADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAL/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAT/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCgEwAAAAAAAAAAAAAAAAAAAAAA/9k=",
  "base64",
);

/** Hoy en Buenos Aires, "AAAA-MM-DD": la entrega cae en la semana actual. */
const hoy = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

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

/** Desliza el control dentro de `zona` (nunca el primero de la página). */
async function deslizar(zona: Page | Locator, nombre: string) {
  const s = zona.getByRole("slider", { name: nombre });
  await s.focus();
  await s.press("End");
}

test.beforeAll(async ({ browser }) => {
  test.skip(!arquitecta, "Hay otra Arquitecta activa en la base: no se usa para pruebas");
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await ingresar(page, arquitecta!);
  await crearCliente(page, { nombre: "Rita", apellido, email, telefono: telefono() });
  cliente = await browser.newContext();
});

test.afterAll(async () => {
  await page?.close();
  await celular?.close();
  await cliente?.close();
});

test("se acepta un encargo, se abre la obra y se envía la asignación", async ({ browser }) => {
  test.setTimeout(150_000);
  await page.getByRole("link", { name: "Nuevo presupuesto" }).click();
  const formulario = page.getByRole("form", { name: "Nuevo presupuesto" });
  await formulario.getByLabel("Tipo").selectOption("ENCARGO");
  await formulario.getByLabel("Objeto").fill(`Living ${id}`);
  await formulario.getByLabel("Dirección de la obra").fill("Av. Santa Fe 3000");
  await formulario.getByRole("button", { name: "Crear borrador" }).click();
  await page.getByRole("button", { name: "Agregar partida" }).click();
  const partida = page.getByRole("form", { name: "Nueva partida" });
  await partida.getByLabel("Título").fill(tarea);
  await partida.getByLabel("Especificación (una viñeta por línea)").fill("Pintura del living");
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
  await deslizar(movil, "Deslizá para aceptar");
  await movil.getByRole("link", { name: "Crear mi cuenta" }).click();
  await movil.getByLabel("Contraseña").fill(`clave-materiales-${id}`);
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
    await deslizar(grupo, "Deslizá para validar el pago");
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
  await page.getByRole("button", { name: tarea, exact: true }).click();
  const panel = page.getByRole("complementary", { name: `Tarea ${tarea}` });
  await panel.getByLabel("Duración (horas)").fill("8");
  await panel.getByLabel("Contratista previsto").selectOption({ label: contratista!.nombre! });
  await panel.getByRole("button", { name: "Aplicar" }).click();
  const pendientes = page.getByRole("region", { name: "Cambios sin guardar" });
  await pendientes.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
  await panel.getByRole("button", { name: "Cerrar" }).click();
  const etapas = page.getByRole("complementary", { name: "Etapas" });
  await etapas.getByRole("button", { name: /^Enviar asignaciones/ }).click();
  await expect(etapas.getByText("1 enviada.")).toBeVisible();
});

test("el contratista acepta en el celular pidiendo material con nota (RF-1)", async ({ browser }) => {
  celular = await browser.newPage();
  await ingresar(celular, contratista!);
  await celular.goto("/mis-tareas");
  await celular.getByRole("link").filter({ hasText: tarea }).click();
  const aceptar = celular.getByRole("region", { name: "Aceptar" });
  await aceptar.getByRole("button", { name: "Pedir material" }).click();
  await aceptar.getByLabel("Qué").fill(material);
  await aceptar.getByLabel("Cantidad").fill("4");
  await aceptar.getByLabel("Unidad").fill("latas");
  await aceptar.getByLabel("Lo necesito el").fill(hoy);
  await aceptar.getByLabel("Nota (opcional)").fill("Blanco mate");
  await aceptar.getByRole("button", { name: "Aceptar con este pedido" }).click();
  await expect(celular.getByText("Aceptaste la tarea.")).toBeVisible();
  const materiales = celular.getByRole("region", { name: "Materiales" });
  await expect(materiales).toContainText(material);
  await expect(materiales).toContainText("Pedido");
});

test("la Arquitecta lo ve en el tablero, aprueba y registra la compra (RF-2, RF-3)", async () => {
  test.setTimeout(60_000);
  await page.goto("/dashboard");
  const bloque = page.getByRole("region", { name: "Materiales" });
  // La obra se llama por su dirección: se la busca por su enlace.
  const fila = bloque.locator(`a[href^="${obraUrl}?"]`);
  await expect(fila).toBeVisible();
  await expect(bloque.getByRole("listitem").filter({ has: page.locator(`a[href^="${obraUrl}?"]`) })).toContainText("1 pedido por revisar");
  await fila.click();
  await expect(page.getByRole("region", { name: "Pedidos por revisar" })).toContainText(material);
  await deslizar(page.getByRole("article", { name: `Pedido ${material}` }), "Deslizá para aprobar");
  const lista = page.getByRole("region", { name: "Lista de compras" });
  await expect(lista).toContainText(material);
  await lista.getByRole("checkbox").first().check();
  await lista.getByRole("button", { name: "Registrar compra" }).click();
  await lista.getByLabel("Proveedor").fill(proveedor);
  await lista.getByLabel("Monto").fill("125000,50");
  await lista.getByLabel("Día").fill(hoy);
  await lista.getByLabel(/^Adjuntar comprobante/).setInputFiles({ name: "ticket.png", mimeType: "image/png", buffer: PNG });
  await expect(lista.getByText("Comprobante: ticket.png")).toBeVisible({ timeout: 15_000 });
  await lista.getByRole("button", { name: "Registrar compra" }).click();
  const entregas = page.getByRole("region", { name: "Entregas" });
  await expect(entregas).toContainText(material);
  await expect(entregas).toContainText("En camino");
  await expect(page.getByRole("region", { name: "Compras" })).toContainText("$ 125.000,50");
});

test("con la obra iniciada, el contratista no puede iniciar sin material; recibe con faltantes (RF-4)", async () => {
  test.setTimeout(90_000);
  await page.goto(obraUrl);
  const iniciar = page.getByRole("button", { name: "Iniciar la obra" });
  await conRecarga(page, () => expect(iniciar).toBeEnabled({ timeout: 2_000 }));
  await iniciar.click();
  await expect(page.getByText("En curso").first()).toBeVisible();

  await celular.reload();
  await celular.getByRole("button", { name: "Iniciar tarea" }).click();
  await expect(celular.getByText(/Faltan materiales/)).toBeVisible();

  const entrega = celular.getByRole("article").filter({ hasText: material });
  await entrega.getByRole("button", { name: "Recibir" }).click();
  const foto = join(tmpdir(), `recepcion-${id}.jpg`);
  writeFileSync(foto, JPEG);
  await entrega.getByLabel("Sacar fotos de lo que llegó").setInputFiles(foto);
  await expect(entrega.getByText("1 foto lista")).toBeVisible({ timeout: 30_000 });
  await entrega.getByLabel(new RegExp(`^${material}`)).fill("Llegaron 2 de 4");
  await entrega.getByRole("button", { name: "Recibido con faltantes" }).click();
  await expect(celular.getByRole("article").filter({ hasText: "Faltó" })).toContainText("Llegaron 2 de 4");
});

test("la Arquitecta habilita el inicio igual y el contratista inicia (CA-4.4)", async () => {
  await page.goto(`${obraUrl}?pestana=MATERIALES`);
  const conFaltantes = page.getByRole("article").filter({ hasText: "Con faltantes" });
  await conFaltantes.getByRole("button", { name: "Puede iniciar igual" }).click();
  await conFaltantes.getByLabel("Por qué puede empezar sin lo que falta").fill("Alcanza para empezar");
  await conFaltantes.getByRole("button", { name: "Habilitar el inicio" }).click();
  await expect(conFaltantes.getByRole("button", { name: "Puede iniciar igual" })).toBeVisible();

  await celular.reload();
  await celular.getByRole("button", { name: "Iniciar tarea" }).click();
  await expect(celular.getByText("Tarea iniciada.")).toBeVisible();
});

test("el cliente avisa una compra propia, sin monto (RF-7)", async () => {
  await movil.goto("/mi-obra/entregas");
  await movil.getByRole("button", { name: "Registré una compra" }).click();
  const form = movil.getByRole("region", { name: "Registré una compra" });
  await form.getByLabel("Dónde lo compraste").fill("Sanitarios Norte");
  await form.getByLabel("Qué compraste").fill(`Inodoro ${id}`);
  await form.getByLabel("Día").fill(hoy);
  await expect(form.getByLabel(/monto/i)).toHaveCount(0);
  await form.getByRole("button", { name: "Avisar la entrega" }).click();
  await expect(movil.getByRole("article").filter({ hasText: `Inodoro ${id}` })).toContainText("En camino");
});

test("Administración lee la compra y la semana muestra las entregas (CA-3.5, CA-6.1)", async ({ browser }) => {
  const adm = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    await ingresar(adm, administracion!);
    await adm.goto("/administracion/compras");
    const fila = adm.getByRole("row").filter({ hasText: proveedor });
    await expect(fila).toContainText("$ 125.000,50");
    await expect(fila.getByRole("button", { name: "Comprobante" })).toBeVisible();
  } finally {
    await adm.close();
  }
  await page.goto("/cronograma/semana");
  await expect(page.getByText(`Inodoro ${id}`)).toBeVisible();
});
