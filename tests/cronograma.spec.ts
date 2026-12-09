// T038 (spec 006) · RF-6, RF-8, RF-10: la Arquitecta arma el Gantt, mueve una
// tarea y ve la cascada; el cliente ve su línea de tiempo y el contratista,
// su agenda en el celular.
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { crearCliente, credenciales, ingresar, telefono, unico } from "./e2e/ingresar";

test.describe.configure({ mode: "serial" });

const arquitecta = credenciales("ARQUITECTA");
const administracion = credenciales("ADMINISTRACION");
const contratista = credenciales("CONTRATISTA");
const id = unico();
const apellido = `Gantt ${id}`;
const email = `gantt-${id}@pruebas.innovarq`;
const objeto = `Baño ${id}`;
const demolicion = `Demolición ${id}`;
const pintura = `Pintura ${id}`;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
let page: Page;
let cliente: BrowserContext;
let movil: Page;
let nombreObra = "";

async function conRecarga(p: Page, comprobar: () => Promise<void>) {
  await expect(async () => {
    await p.reload();
    await comprobar();
  }).toPass({ timeout: 30_000 });
}

/** Confirma la vista previa de los cambios pendientes del Gantt. */
async function confirmar() {
  const pendientes = page.getByRole("region", { name: "Cambios sin guardar" });
  await expect(pendientes).toContainText("Vista previa");
  await pendientes.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
}

const barra = (titulo: string) => page.getByRole("button", { name: new RegExp(`^${titulo}: `) });

test.beforeAll(async ({ browser }) => {
  test.skip(!arquitecta, "Hay otra Arquitecta activa en la base: no se usa para pruebas");
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await ingresar(page, arquitecta!);
  await crearCliente(page, { nombre: "Inés", apellido, email, telefono: telefono() });
  cliente = await browser.newContext();
});

test.afterAll(async () => {
  await page?.close();
  await cliente?.close();
});

test("se acepta un encargo y se abre la obra", async ({ browser }) => {
  test.setTimeout(120_000);
  await page.getByRole("link", { name: "Nuevo presupuesto" }).click();
  const formulario = page.getByRole("form", { name: "Nuevo presupuesto" });
  await formulario.getByLabel("Tipo").selectOption("ENCARGO");
  await formulario.getByLabel("Objeto").fill(objeto);
  await formulario.getByLabel("Dirección de la obra").fill("Av. Rivadavia 5000");
  await formulario.getByRole("button", { name: "Crear borrador" }).click();
  await page.getByRole("button", { name: "Agregar partida" }).click();
  const partida = page.getByRole("form", { name: "Nueva partida" });
  await partida.getByLabel("Título").fill("Baño");
  await partida.getByLabel("Especificación (una viñeta por línea)").fill("Revestimiento");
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
  await movil.getByLabel("Contraseña").fill(`clave-gantt-${id}`);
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
  await page.getByRole("navigation", { name: "Pestañas de la obra" }).getByRole("link", { name: "Cronograma" }).click();
  const gantt = page.getByRole("link", { name: "Abrir el Gantt de la obra" });
  await page.goto((await gantt.getAttribute("href"))!);
  await conRecarga(page, () => expect(page.getByRole("complementary", { name: "Etapas" })).toBeVisible({ timeout: 2_000 }));
  nombreObra = (await page.locator("header p.etiqueta a").textContent()) ?? "";
  expect(nombreObra).not.toBe("");
});

test("la Arquitecta arma dos tareas encadenadas (RF-6)", async () => {
  test.setTimeout(90_000);
  const etapas = page.getByRole("complementary", { name: "Etapas" });
  for (const titulo of [demolicion, pintura]) {
    await etapas.getByLabel("Nueva tarea").fill(titulo);
    await etapas.getByRole("button", { name: "Agregar tarea" }).click();
    await confirmar();
  }

  await page.getByRole("button", { name: demolicion, exact: true }).click();
  let panel = page.getByRole("complementary", { name: `Tarea ${demolicion}` });
  await panel.getByLabel("Duración (horas)").fill("16");
  await panel.getByLabel("Contratista previsto").selectOption({ label: contratista!.nombre! });
  await panel.getByRole("button", { name: "Aplicar" }).click();
  await confirmar();

  await page.getByRole("button", { name: pintura, exact: true }).click();
  panel = page.getByRole("complementary", { name: `Tarea ${pintura}` });
  await panel.getByLabel("Duración (horas)").fill("8");
  await panel.getByRole("button", { name: "Aplicar" }).click();
  await panel.getByLabel("Agregar: espera a").selectOption({ label: demolicion });
  await confirmar();
  await expect(panel.getByRole("button", { name: `Quitar dependencia de ${demolicion}` })).toBeVisible();
  await expect(barra(demolicion)).toBeVisible();
  await expect(barra(pintura)).toBeVisible();
});

test("al mover la primera tarea, la siguiente se corre en cascada (CA-6.1)", async () => {
  const antes = await barra(pintura).getAttribute("aria-label");
  await barra(demolicion).focus();
  await barra(demolicion).press("ArrowRight");
  await barra(demolicion).press("ArrowRight");
  await expect(page.getByRole("region", { name: "Cambios sin guardar" })).toContainText("Vista previa");
  await expect(barra(pintura)).not.toHaveAttribute("aria-label", antes!);
  const previa = await barra(pintura).getAttribute("aria-label");
  await confirmar();
  await page.reload();
  await expect(barra(pintura)).toHaveAttribute("aria-label", previa!);
});

/** Arrastra con el mouse de (x, y) a (x + dx, y + dy), en pasos. */
async function arrastrar(x: number, y: number, dx: number, dy = 0) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
  await page.mouse.move(x + dx, y + dy, { steps: 4 });
  await page.mouse.up();
}

test("con el puntero se mueve una barra y se estira otra (CA-6.2)", async () => {
  test.setTimeout(60_000);
  const antes = await barra(pintura).getAttribute("aria-label");
  let caja = (await barra(pintura).boundingBox())!;
  await arrastrar(caja.x + 4, caja.y + caja.height / 2, 64);
  await expect(barra(pintura)).not.toHaveAttribute("aria-label", antes!);
  await confirmar();

  const larga = await barra(demolicion).getAttribute("aria-label");
  caja = (await barra(demolicion).boundingBox())!;
  // El tirador de estirar está a 12-20 px del borde derecho.
  await arrastrar(caja.x + caja.width - 16, caja.y + caja.height / 2, 40);
  await expect(barra(demolicion)).not.toHaveAttribute("aria-label", larga!);
  await confirmar();
});

test("arrastrar el punto de una barra a otra crea la dependencia (CA-3.1)", async () => {
  test.setTimeout(60_000);
  await page.getByRole("button", { name: pintura, exact: true }).click();
  const panel = page.getByRole("complementary", { name: `Tarea ${pintura}` });
  await panel.getByRole("button", { name: `Quitar dependencia de ${demolicion}` }).click();
  await confirmar();
  await expect(panel.getByRole("button", { name: `Quitar dependencia de ${demolicion}` })).toHaveCount(0);

  const origen = (await barra(demolicion).boundingBox())!;
  const destino = (await barra(pintura).boundingBox())!;
  // El punto de enlace está en el extremo derecho de la barra.
  const x = origen.x + origen.width - 7;
  const y = origen.y + 13;
  await arrastrar(x, y, destino.x + 6 - x, destino.y + destino.height / 2 - y);
  await confirmar();
  await expect(panel.getByRole("button", { name: `Quitar dependencia de ${demolicion}` })).toBeVisible();
});

test("la etapa lleva su hito (CA-9.1)", async () => {
  await page.getByRole("complementary", { name: `Tarea ${pintura}` }).getByRole("button", { name: "Cerrar" }).click();
  const etapa = page.getByRole("complementary", { name: "Etapas" }).getByRole("form").first();
  await etapa.getByLabel("Hito de la etapa").fill(`Obra gruesa ${id}`);
  await etapa.getByRole("button", { name: "Guardar etapa" }).click();
  await confirmar();
  await expect(page.getByText(`Obra gruesa ${id}`, { exact: true })).toBeVisible();
});

test("el cliente ve la línea de tiempo de su obra (RF-8)", async () => {
  await movil.goto("/mi-obra/cronograma");
  await expect(movil.getByRole("heading", { name: "Cronograma" })).toBeVisible();
  await expect(movil.getByRole("list", { name: "Etapas de la obra" })).toBeVisible();
  await expect(movil.getByText(/Fecha estimada de fin/)).toBeVisible();
  await expect(movil.getByText(demolicion)).toHaveCount(0);
});

test("el contratista ve la obra en su agenda del celular (RF-10)", async ({ browser }) => {
  const celular = await browser.newPage();
  try {
    await ingresar(celular, contratista!);
    await celular.goto("/mi-agenda");
    await expect(celular.getByRole("heading", { name: "Mi agenda" })).toBeVisible();
    await expect(celular.getByText(nombreObra).first()).toBeVisible();
    await expect(celular.getByText(/Previsto\. Vas a ver el detalle/).first()).toBeVisible();
    await expect(celular.getByText(demolicion)).toHaveCount(0);
  } finally {
    await celular.close();
  }
});
