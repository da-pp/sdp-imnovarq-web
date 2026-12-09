// T027 · RF-4: cita desde la ficha, reprogramación y realización en la agenda.
import { expect, type Page, test } from "@playwright/test";
import { crearCliente, credenciales, ingresar, telefono, unico } from "./e2e/ingresar";

test.describe.configure({ mode: "serial" });

const arquitecta = credenciales("ARQUITECTA");
const id = unico();
const nombre = `Martín Agenda ${id}`;
// Un día al azar entre 2033 y 2040: casi nunca se pisa con corridas anteriores (y si se pisa, solo avisa).
const dos = (n: number) => String(n).padStart(2, "0");
const dia = `${2033 + Math.floor(Math.random() * 8)}-${dos(1 + Math.floor(Math.random() * 12))}-${dos(10 + Math.floor(Math.random() * 18))}`;
let page: Page;

test.beforeAll(async ({ browser }) => {
  test.skip(!arquitecta, "Hay otra Arquitecta activa en la base: no se usa para pruebas");
  page = await browser.newPage();
  await ingresar(page, arquitecta!);
  await crearCliente(page, { nombre: "Martín", apellido: `Agenda ${id}`, telefono: telefono() });
});

test.afterAll(async () => {
  await page?.close();
});

test("agenda una cita desde la ficha (CA-4.1)", async () => {
  await page.getByRole("link", { name: "Agendar cita" }).click();
  const formulario = page.getByRole("form", { name: "Nueva cita" });
  await expect(formulario.getByText(nombre)).toBeVisible();
  await formulario.getByLabel("Fecha").fill(dia);
  await formulario.getByLabel("Hora").fill("10:00");
  await formulario.getByLabel("Lugar").fill("Estudio");
  await formulario.getByRole("button", { name: "Agendar" }).click();

  await expect(page.getByRole("status")).toContainText(`Agendamos la cita con ${nombre}`);
  // Sin email no hay confirmación, y se avisa.
  await expect(page.getByRole("status")).toContainText("No tiene email");
  await expect(page).toHaveURL(new RegExp(`fecha=${dia}`));
  await expect(page.getByRole("button", { name: new RegExp(nombre) })).toBeVisible();
});

test("la reprograma y queda una sola cita, en el horario nuevo (CA-4.4)", async () => {
  await page.getByRole("button", { name: new RegExp(nombre) }).click();
  const detalle = page.getByRole("region", { name: "Detalle de la cita" });
  await detalle.getByRole("button", { name: "Reprogramar" }).click();
  await detalle.getByLabel("Nueva hora").fill("15:30");
  await detalle.getByRole("button", { name: "Confirmar" }).click();

  await expect(page.getByRole("status")).toContainText("Reprogramamos la cita");
  // La original queda Reprogramada y no se muestra; la nueva sí.
  const citas = page.getByRole("button", { name: new RegExp(nombre) });
  await expect(citas).toHaveCount(1);
  await expect(citas).toContainText("15:30");
});

test("la marca realizada (CA-4.4)", async () => {
  await page.getByRole("button", { name: new RegExp(nombre) }).click();
  await page.getByRole("region", { name: "Detalle de la cita" }).getByRole("button", { name: "Marcar realizada" }).click();
  await expect(page.getByRole("status")).toContainText("Marcamos la cita como realizada");
  await expect(page.getByRole("button", { name: new RegExp(nombre) })).toContainText("Realizada");
});

test("la vista mes muestra la cita y lleva al día (CA-4.5)", async () => {
  await page.getByRole("button", { name: "Mes" }).click();
  await expect(page).toHaveURL(/vista=mes/);
  const celda = page.getByRole("gridcell", { name: new RegExp(`^${Number(dia.slice(8))}: [1-9]\\d* citas`) });
  await celda.click();
  await expect(page).toHaveURL(/vista=dia/);
  await expect(page).toHaveURL(new RegExp(`fecha=${dia}`));
});
