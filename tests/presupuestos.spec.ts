// T036 · RF-10, RF-12 y RF-15: la Arquitecta arma un encargo con plan de
// cuotas y lo envía; el cliente lo abre en el celular sin cuenta, acepta una
// sola partida deslizando y la Arquitecta confirma el plan recalculado.
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { crearCliente, credenciales, ingresar, telefono, unico } from "./e2e/ingresar";

test.describe.configure({ mode: "serial" });

const arquitecta = credenciales("ARQUITECTA");
const id = unico();
let page: Page;
let cliente: BrowserContext;
let link = "";

test.beforeAll(async ({ browser }) => {
  test.skip(!arquitecta, "Hay otra Arquitecta activa en la base: no se usa para pruebas");
  page = await browser.newPage();
  await ingresar(page, arquitecta!);
  await crearCliente(page, { nombre: "Julia", apellido: `Presupuesto ${id}`, email: `presupuesto-${id}@pruebas.innovarq`, telefono: telefono() });
  // El cliente, sin sesión, en otro contexto.
  cliente = await browser.newContext();
});

test.afterAll(async () => {
  await page?.close();
  await cliente?.close();
});

test("crea un encargo desde la ficha del cliente (CA-5.1)", async () => {
  await page.getByRole("link", { name: "Nuevo presupuesto" }).click();
  const formulario = page.getByRole("form", { name: "Nuevo presupuesto" });
  await expect(formulario).toContainText(`Julia Presupuesto ${id}`);
  await formulario.getByLabel("Tipo").selectOption("ENCARGO");
  await formulario.getByLabel("Objeto").fill(`Mobiliario living ${id}`);
  await formulario.getByLabel("Dirección de la obra").fill("Av. Santa Fe 1234");
  await formulario.getByRole("button", { name: "Crear borrador" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Mobiliario living ${id}` })).toBeVisible();
});

test("arma dos partidas y el total lo calcula la API (RF-10)", async () => {
  for (const [titulo, precio] of [
    ["Biblioteca", "600"],
    ["Mesa ratona", "400"],
  ]) {
    await page.getByRole("button", { name: "Agregar partida" }).click();
    const formulario = page.getByRole("form", { name: "Nueva partida" });
    await formulario.getByLabel("Título").fill(titulo);
    await formulario.getByLabel("Especificación (una viñeta por línea)").fill("Melamina blanca\nHerrajes de cierre suave");
    await formulario.getByLabel("Precio global").fill(precio);
    await formulario.getByRole("button", { name: "Agregar partida" }).click();
    await expect(formulario).toBeHidden();
  }
  await expect(page.getByTestId("total")).toContainText("$ 1.000,00");
});

test("guarda el plan: seña del 30 % y el resto contra entrega (CA-10.2)", async () => {
  await page.getByLabel("Porcentaje").first().fill("30");
  await page.getByRole("button", { name: "Agregar cuota" }).click();
  await page.getByLabel("Porcentaje").nth(1).fill("70");
  await page.getByLabel("Hito").fill("Contra entrega");
  await page.getByRole("button", { name: "Guardar plan" }).click();
  await expect(page.getByText("Plan guardado.")).toBeVisible();
});

test("lo envía y obtiene el link público (RF-12)", async () => {
  await page.getByRole("button", { name: "Enviar al cliente" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Enviado\./ })).toBeVisible();
  link = (await page.getByTestId("link-publico").textContent()) ?? "";
  expect(link).toMatch(/\/p\/[\w-]+$/);
  await expect(page.getByText("Todavía no lo abrió")).toBeVisible();
});

test("el cliente elige una partida y ve total y cuotas recalculados (CA-15.2)", async () => {
  const movil = await cliente.newPage();
  await movil.goto(new URL(link).pathname);
  await expect(movil.getByRole("heading", { level: 1, name: `Mobiliario living ${id}` })).toBeVisible();
  // CA-14.3: nunca costos ni márgenes.
  await expect(movil.getByText(/costo|margen/i)).toHaveCount(0);

  await movil.getByRole("checkbox", { name: /Mesa ratona/ }).uncheck();
  await expect(movil.getByTestId("total-elegido")).toContainText("$ 600,00");
  const plan = movil.getByRole("region", { name: "Plan de pagos" });
  await expect(plan.getByRole("listitem").filter({ hasText: "Seña" })).toContainText("$ 180,00");
  await expect(plan.getByRole("listitem").filter({ hasText: "Cuota 2" })).toContainText("$ 420,00");
});

test("acepta los términos y desliza para confirmar (CA-15.1, CA-15.4)", async () => {
  const movil = cliente.pages()[0]!;
  const deslizar = movil.getByRole("slider", { name: "Deslizá para aceptar" });
  await expect(deslizar).toBeDisabled();
  await movil.getByRole("checkbox", { name: /Leí y acepto/ }).check();
  await deslizar.focus();
  await deslizar.press("End");
  await expect(movil.getByText("¡Gracias! Aceptaste el presupuesto.")).toBeVisible();
  await expect(movil.getByRole("link", { name: "Crear mi cuenta" })).toHaveAttribute("href", /\/registro\?presupuesto=/);
  await expect(movil.getByText("Aceptada", { exact: true })).toBeVisible();
});

test("la Arquitecta confirma el plan recalculado (CA-10.4)", async () => {
  await page.reload();
  await expect(page.getByText("Aceptado", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("El cliente aceptó $ 600,00.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Confirmar plan" }).click();
  await expect(page.getByText("Plan de cuotas a confirmar")).toBeHidden();
  await expect(page.getByText("$ 180,00").first()).toBeVisible();
});

test("el cliente crea su cuenta desde el link (CA-15.4)", async () => {
  const movil = cliente.pages()[0]!;
  await movil.getByRole("link", { name: "Crear mi cuenta" }).click();
  await expect(movil.getByLabel("Email")).toHaveValue(`presupuesto-${id}@pruebas.innovarq`);
  await movil.getByLabel("Contraseña").fill(`clave-presupuesto-${id}`);
  await movil.getByRole("button", { name: "Confirmar y crear cuenta" }).click();
  await expect(movil).not.toHaveURL(/\/registro/);
});

test("con su sesión, acepta después la partida que dejó pendiente (CA-19.1)", async () => {
  const movil = cliente.pages()[0]!;
  await movil.goto(new URL(link).pathname);
  await expect(movil.getByText("Todavía podés aceptar las partidas que quedaron pendientes.")).toBeVisible();
  await expect(movil.getByRole("checkbox", { name: /Mesa ratona/ })).toBeChecked();
  await movil.getByRole("checkbox", { name: /Leí y acepto/ }).check();
  const deslizar = movil.getByRole("slider", { name: "Deslizá para aceptar" });
  await deslizar.focus();
  await deslizar.press("End");
  await expect(movil.getByText(/va a confirmar el plan de pagos/)).toBeVisible();
  await expect(movil.getByRole("checkbox", { name: /Mesa ratona/ })).toHaveCount(0);

  await page.reload();
  await expect(page.getByText("El cliente aceptó $ 1.000,00.", { exact: false })).toBeVisible();
});
