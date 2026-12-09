// T048 (spec 003, H14): el editor de una obra, el seguimiento (comparar,
// regenerar, anular, duplicar) y lo que el cliente ve en el link: pedir
// cambios, versión más nueva, vencido, anulado y ficha con cuenta.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { crearCliente, credenciales, ingresar, telefono, unico } from "./e2e/ingresar";

test.describe.configure({ mode: "serial" });

const BACKEND = resolve(process.env.BACKEND_DIR ?? "../sdp-imnovarq-backend");
const arquitecta = credenciales("ARQUITECTA");
const id = unico();
const emailCliente = `obra-${id}@pruebas.innovarq`;
let otroCliente = "";
let page: Page;
let cliente: BrowserContext;
const links: string[] = [];

/** Escribe en la base lo que la UI no produce en una corrida (vencer, dar cuenta). */
const enLaBase = (...args: string[]) =>
  execFileSync(process.execPath, [resolve(BACKEND, "node_modules/tsx/dist/cli.mjs"), resolve("tests/e2e/presupuesto-db.mts"), args[0]!, BACKEND, ...args.slice(1)], {
    cwd: BACKEND,
    stdio: "inherit",
  });

const idActual = () => new URL(page.url()).pathname.split("/").pop()!;
// Next deja montada (oculta) la ruta anterior: solo cuenta el total visible.
const total = (texto: string) => expect(page.getByTestId("total").filter({ visible: true })).toContainText(texto);

async function enviar() {
  await page.getByRole("button", { name: "Enviar al cliente" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Enviado./ })).toBeVisible();
  const link = (await page.getByTestId("link-publico").filter({ visible: true }).textContent()) ?? "";
  expect(link).toContain("/p/");
  links.push(new URL(link).pathname);
}

async function abrirComoCliente(ruta: string) {
  const movil = cliente.pages()[0] ?? (await cliente.newPage());
  await movil.goto(ruta);
  return movil;
}

test.beforeAll(async ({ browser }) => {
  test.skip(!arquitecta, "Hay otra Arquitecta activa en la base: no se usa para pruebas");
  page = await browser.newPage();
  await ingresar(page, arquitecta!);
  // Para duplicar a otro cliente (CA-11.1).
  await crearCliente(page, { nombre: "Otto", apellido: `Copia ${id}`, telefono: telefono() });
  otroCliente = new URL(page.url()).pathname;
  await crearCliente(page, { nombre: "Olga", apellido: `Obra ${id}`, email: emailCliente, telefono: telefono() });
  cliente = await browser.newContext();
});

test.afterAll(async () => {
  await page?.close();
  await cliente?.close();
});

test("arma una obra con un ítem del catálogo y uno libre (RF-6, RF-7)", async () => {
  const ficha = page.url();
  await page.goto("/catalogo");
  await page.getByRole("button", { name: "Nuevo ítem" }).click();
  const nuevo = page.getByRole("form", { name: "Nuevo ítem" });
  await nuevo.getByLabel("Descripción").fill(`Pintura obra ${id}`);
  await nuevo.getByLabel("Rubro").selectOption({ label: "Pintura" });
  await nuevo.getByLabel("Costo mano de obra").fill("60");
  await nuevo.getByLabel("Precio mano de obra").fill("100");
  await nuevo.getByLabel("Costo materiales").fill("20");
  await nuevo.getByLabel("Precio materiales").fill("50");
  await nuevo.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("cell", { name: `Pintura obra ${id}`, exact: true })).toBeVisible();

  await page.goto(ficha);
  await page.getByRole("link", { name: "Nuevo presupuesto" }).click();
  const formulario = page.getByRole("form", { name: "Nuevo presupuesto" });
  await formulario.getByLabel("Objeto").fill(`Reforma baño ${id}`);
  await formulario.getByLabel("Dirección de la obra").fill("Calle Falsa 123");
  await formulario.getByRole("button", { name: "Crear borrador" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Reforma baño ${id}` })).toBeVisible();

  await page.getByRole("textbox", { name: "Nuevo ambiente" }).fill("Baño");
  await page.getByRole("button", { name: "Agregar ambiente" }).click();
  const bano = page.getByRole("region", { name: "Ambiente Baño" });
  // CA-6.1: el buscador filtra también por rubro.
  await bano.getByLabel("Agregar desde el catálogo").fill(`obra ${id}`);
  const encontrados = bano.getByRole("list", { name: "Ítems encontrados" });
  await expect(encontrados.getByRole("button", { name: new RegExp(`Pintura obra ${id}`) })).toBeVisible();
  await bano.getByLabel("Rubro").selectOption({ label: "Demolición" });
  await expect(encontrados).toHaveCount(0);
  await bano.getByLabel("Rubro").selectOption({ label: "Pintura" });
  await bano.getByRole("button", { name: new RegExp(`Pintura obra ${id}`) }).click();
  await total("$ 150,00");
  await bano.getByRole("button", { name: `Editar Pintura obra ${id}` }).click();
  await bano.getByLabel("Cantidad").fill("10");
  await bano.getByRole("button", { name: "Guardar ítem" }).click();
  await total("$ 1.500,00");

  await bano.getByRole("button", { name: "Ítem libre" }).click();
  await bano.getByLabel("Descripción").fill("Zócalo a medida");
  await bano.getByLabel("Unidad").fill("u");
  await bano.getByLabel("Cantidad").fill("1");
  await bano.getByLabel("Costo MO").fill("100");
  await bano.getByLabel("Precio MO").fill("200");
  await bano.getByRole("button", { name: "Agregar ítem" }).click();
  await total("$ 1.700,00");
});

test("guardar como plantilla avisa que el ítem libre queda afuera (H16)", async () => {
  await page.getByRole("button", { name: "Guardar como plantilla" }).click();
  const form = page.getByRole("form", { name: "Guardar como plantilla" });
  await expect(form.getByRole("note")).toHaveText("No se guarda 1 ítem libre: la plantilla solo lleva ítems del catálogo.");
  await form.getByRole("button", { name: "Cancelar" }).click();
});

test("con el plan guardado, lo envía (RF-10, RF-12)", async () => {
  await page.getByLabel("Porcentaje").first().fill("100");
  await page.getByRole("button", { name: "Guardar plan" }).click();
  await expect(page.getByText("Plan guardado.")).toBeVisible();
  await enviar();
});

test("el cliente pide cambios desde el link (CA-16.1, CA-16.2)", async () => {
  const movil = await abrirComoCliente(links[0]!);
  await movil.getByRole("button", { name: "Pedir cambios" }).click();
  await movil.getByLabel("¿Qué querés cambiar?").fill("Prefiero zócalo de madera");
  await movil.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(movil.getByRole("button", { name: "Pedir cambios" })).toHaveCount(0);

  await page.reload();
  await expect(page.getByText("Cambios solicitados").first()).toBeVisible();
});

test("genera una versión nueva y la compara con la anterior (RF-16, CA-11.2)", async () => {
  await page.getByRole("button", { name: "Nueva versión" }).click();
  await expect(page.getByText(/PRE-[0-9]{4}-[0-9]{4} v2/)).toBeVisible();
  const bano = page.getByRole("region", { name: "Ambiente Baño" });
  await bano.getByRole("button", { name: `Editar Pintura obra ${id}` }).click();
  await bano.getByLabel("Cantidad").fill("12");
  await bano.getByRole("button", { name: "Guardar ítem" }).click();
  await total("$ 2.000,00");
  await page.getByRole("button", { name: "Versiones" }).click();
  await page.getByRole("button", { name: "Comparar con esta" }).click();
  await expect(page.getByText("diferencia $ 300,00")).toBeVisible();
  await enviar();
});

test("el link de la versión vieja avisa que hay una más nueva (RF-16)", async () => {
  const movil = await abrirComoCliente(links[0]!);
  await expect(movil.getByText(/Hay una versión más nueva/)).toBeVisible();
  await expect(movil.getByRole("slider", { name: "Deslizá para aceptar" })).toHaveCount(0);
  await expect(movil.getByRole("button", { name: "Pedir cambios" })).toHaveCount(0);
});

test("vencido, el cliente pide una versión actualizada y la Arquitecta regenera (RF-17)", async () => {
  enLaBase("vencer", idActual());
  const movil = await abrirComoCliente(links[1]!);
  await expect(movil.getByText("Este presupuesto venció.")).toBeVisible();
  await movil.getByRole("button", { name: "Pedir una versión actualizada" }).click();
  await expect(movil.getByText(/le avisamos a la arquitecta/)).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Regenerar a precios actuales" }).click();
  await expect(page.getByText(/PRE-[0-9]{4}-[0-9]{4} v3/)).toBeVisible();
  await total("$ 2.000,00");
});

test("anulado con motivo, el link lo muestra (RF-18)", async () => {
  await enviar();
  await page.getByRole("button", { name: "Anular" }).click();
  await page.getByLabel("Motivo").fill("El cliente eligió otra propuesta");
  await page.getByRole("form", { name: "Anular el presupuesto" }).getByRole("button", { name: "Anular" }).click();
  await expect(page.getByText("El cliente eligió otra propuesta")).toBeVisible();

  const movil = await abrirComoCliente(links[2]!);
  await expect(movil.getByText("Este presupuesto fue anulado.")).toBeVisible();
});

test("duplica el presupuesto para otro cliente (CA-11.1)", async () => {
  const original = page.url();
  await page.getByRole("button", { name: "Duplicar", exact: true }).click();
  const form = page.getByRole("form", { name: "Duplicar el presupuesto" });
  await form.getByPlaceholder("Buscá por nombre, email o teléfono").fill(`Copia ${id}`);
  await form.getByRole("button", { name: new RegExp(`Otto Copia ${id}`) }).first().click();
  await expect(form.getByText(`La copia queda para Otto Copia ${id}.`)).toBeVisible();
  await form.getByRole("button", { name: "Duplicar" }).click();
  await expect(page.getByRole("link", { name: "Ficha del cliente" }).filter({ visible: true })).toHaveAttribute("href", otroCliente);
  await expect(page.getByText(/v1 · Obra/).first()).toBeVisible();
  await total("$ 2.000,00");
  await page.goto(original);
});

test("con la ficha con cuenta, el link pide iniciar sesión para responder (D-024)", async () => {
  enLaBase("con-cuenta", emailCliente, `clave-obra-${id}`);
  await page.getByRole("button", { name: "Duplicar", exact: true }).click();
  await page.getByRole("form", { name: "Duplicar el presupuesto" }).getByRole("button", { name: "Duplicar" }).click();
  await expect(page.getByText(/v1 · Obra/).first()).toBeVisible();
  await enviar();

  const movil = await abrirComoCliente(links[3]!);
  await expect(movil.getByText("Para aceptar o pedir cambios, iniciá sesión con tu cuenta.")).toBeVisible();
  await expect(movil.getByRole("link", { name: "Iniciar sesión" })).toBeVisible();
});
