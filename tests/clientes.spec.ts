// T027 · RF-1, RF-2, RF-3, RF-6: clientes en la web real. Administración ve la
// ficha y nada más (visibilidad de la spec 002).
import { expect, type Page, test } from "@playwright/test";
import { crearCliente, credenciales, ingresar, unico } from "./e2e/ingresar";

test.describe.configure({ mode: "serial" });

const arquitecta = credenciales("ARQUITECTA");
const id = unico();
const email = `cliente-${id}@pruebas.innovarq`;
let page: Page;
let fichaUrl = "";

test.beforeAll(async ({ browser }) => {
  test.skip(!arquitecta, "Hay otra Arquitecta activa en la base: no se usa para pruebas");
  page = await browser.newPage();
  await ingresar(page, arquitecta!);
});

test.afterAll(async () => {
  await page?.close();
});

test("la Arquitecta entra a su agenda y da de alta un cliente (CA-1.1)", async () => {
  await expect(page).toHaveURL(/\/agenda/);
  await crearCliente(page, { nombre: "Lucía", apellido: `Prueba ${id}`, email });
  fichaUrl = page.url();
  await expect(page.getByTestId("estado-cliente")).toHaveText("Potencial");
  await expect(page.getByText(email)).toBeVisible();
});

test("avisa el duplicado antes de guardar y ofrece abrir la ficha existente (CA-1.2)", async () => {
  await page.goto("/clientes");
  await page.getByRole("button", { name: "Nuevo cliente" }).click();
  const formulario = page.getByRole("form", { name: "Nuevo cliente" });
  await formulario.getByLabel("Nombre").fill("Lucía");
  await formulario.getByLabel("Apellido").fill("Repetida");
  await formulario.getByLabel("Email").fill(email);
  await formulario.getByLabel("Teléfono").focus();
  await expect(formulario.getByRole("status")).toContainText("Ya hay fichas con ese email o teléfono");

  await formulario.getByRole("button", { name: "Crear cliente" }).click();
  await expect(formulario.getByRole("alert")).toContainText("Ya hay un cliente con ese email o teléfono");
  await formulario.getByRole("link", { name: "Abrir la ficha existente" }).click();
  await expect(page).toHaveURL(fichaUrl);
});

test("carga y edita los datos fiscales con la validación de la 001 (CA-1.3)", async () => {
  await page.goto("/clientes");
  await page.getByRole("button", { name: "Nuevo cliente" }).click();
  const alta = page.getByRole("form", { name: "Nuevo cliente" });
  await alta.getByLabel("Nombre").fill("Fiscal");
  await alta.getByLabel("Apellido").fill(`Prueba ${id}`);
  await alta.getByLabel("Email").fill(`fiscal-${id}@pruebas.innovarq`);
  await alta.getByLabel("Documento").selectOption("CUIT");
  await alta.getByLabel("Número de CUIT / CUIL").fill("20-12345678-0");
  await alta.getByLabel("Condición frente al IVA").selectOption("RESPONSABLE_INSCRIPTO");
  await alta.getByRole("button", { name: "Crear cliente" }).click();
  await expect(alta.getByText("el CUIT no es válido")).toBeVisible();

  await alta.getByLabel("Número de CUIT / CUIL").fill("20-12345678-6");
  await alta.getByRole("button", { name: "Crear cliente" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Fiscal Prueba ${id}` })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: "CUIT 20123456786" })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: "Responsable inscripto" })).toBeVisible();

  await page.getByRole("button", { name: "Editar" }).click();
  const edicion = page.getByRole("form", { name: "Editar cliente" });
  await expect(edicion.getByLabel("Número de CUIT / CUIL")).toHaveValue("20123456786");
  await edicion.getByLabel("Documento").selectOption("DNI");
  await edicion.getByLabel("Número de DNI").fill("12.345.678");
  await edicion.getByLabel("Condición frente al IVA").selectOption("MONOTRIBUTO");
  await edicion.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("definition").filter({ hasText: "DNI 12345678" })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: "Monotributo" })).toBeVisible();
});

test("busca por email en la lista (RF-2)", async () => {
  await page.goto("/clientes");
  await page.getByLabel("Buscar").fill(email);
  const lista = page.getByRole("list", { name: "Clientes" });
  await expect(lista.getByRole("link")).toHaveCount(1);
  await expect(lista).toContainText(`Lucía Prueba ${id}`);
});

test("inactiva con motivo y reactiva (CA-1.5)", async () => {
  await page.goto(fichaUrl);
  await page.getByRole("button", { name: "Inactivar" }).click();
  const formulario = page.getByRole("form", { name: "Inactivar cliente" });
  await formulario.getByLabel("Motivo (opcional)").fill("No avanzó");
  await formulario.getByRole("button", { name: "Inactivar" }).click();
  await expect(page.getByTestId("estado-cliente")).toHaveText("Inactivo · No avanzó");

  await page.getByRole("button", { name: "Reactivar" }).click();
  await expect(page.getByRole("status")).toContainText("Reactivamos la ficha");
  await expect(page.getByTestId("estado-cliente")).toHaveText("Potencial");
});

test("sin cuenta activa no ofrece agregar contactos adicionales (CA-3.4, H15)", async () => {
  await page.goto(fichaUrl);
  await expect(page.getByTestId("estado-cliente")).toHaveText("Potencial");
  await expect(page.getByRole("heading", { name: "Contactos adicionales" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Agregar contacto adicional" })).toHaveCount(0);
  await expect(page.getByText("Se pueden agregar cuando el cliente tenga su cuenta activa.")).toBeVisible();
});

test("guarda un contacto externo en la ficha (RF-6)", async () => {
  await page.getByRole("button", { name: "Agregar contacto externo" }).click();
  const formulario = page.getByRole("form", { name: "Nuevo contacto externo" });
  await formulario.getByLabel("Nombre").fill("Raúl");
  await formulario.getByLabel("Rol").fill("Encargado");
  await formulario.getByRole("button", { name: "Guardar contacto" }).click();
  await expect(page.getByRole("list", { name: "Contactos externos" })).toContainText("Raúl · Encargado");
});

test("Administración ve la ficha, pero no la agenda, la línea de tiempo ni los relevamientos", async ({ browser }) => {
  const adm = await browser.newPage();
  await ingresar(adm, credenciales("ADMINISTRACION")!);
  await expect(adm).toHaveURL(/\/clientes$/);
  await expect(adm.getByRole("button", { name: "Nuevo cliente" })).toHaveCount(0);

  await adm.goto(fichaUrl);
  await expect(adm.getByRole("heading", { level: 1, name: `Lucía Prueba ${id}` })).toBeVisible();
  await expect(adm.getByText(email)).toBeVisible();
  for (const ausente of ["Línea de tiempo", "Contactos externos", "Contactos adicionales"])
    await expect(adm.getByRole("heading", { name: ausente })).toHaveCount(0);
  await expect(adm.getByRole("link", { name: "Agendar cita" })).toHaveCount(0);
  await expect(adm.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Agenda" })).toHaveCount(0);

  await adm.goto("/agenda");
  await expect(adm.getByRole("main").getByRole("alert")).toHaveText("No tenés acceso a esta sección.");
  await adm.goto("/relevamientos/nuevo?cliente=x");
  await expect(adm.getByRole("main").getByRole("alert")).toHaveText("No tenés acceso a esta sección.");
  await adm.close();
});
