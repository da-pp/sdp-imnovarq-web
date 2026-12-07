// T036 · RF-1, RF-3, RF-4: login con 2FA y alta de una cuenta por Sis, en la web real.
import { expect, type Page, test } from "@playwright/test";
import { generateSync } from "otplib";

test.describe.configure({ mode: "serial" });

const email = () => process.env.E2E_SIS_EMAIL!;
const password = () => process.env.E2E_SIS_PASSWORD!;
let secreto = "";
let page: Page;

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
});

test.afterAll(async () => {
  await page.close();
});

async function ingresarCredenciales() {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email());
  await page.getByLabel("Contraseña").fill(password());
  await page.getByRole("button", { name: "Ingresar" }).click();
}

test("una contraseña incorrecta muestra el mensaje genérico (CA-3.2)", async () => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email());
  await page.getByLabel("Contraseña").fill("clave-equivocada-123");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(/email o la contraseña no son correctos/i);
});

test("en el primer ingreso Sis configura el 2FA con app autenticadora y entra (CA-4.1)", async () => {
  await ingresarCredenciales();

  await expect(page.getByRole("heading", { name: "Configurá el segundo factor" })).toBeVisible();
  await page.getByRole("button", { name: "App autenticadora" }).click();

  secreto = (await page.getByTestId("secreto-totp").textContent())!.replace(/\s/g, "");
  expect(secreto).toMatch(/^[A-Z2-7]+$/);
  await expect(page.getByRole("img", { name: /código QR/i })).toBeVisible();

  await page.getByLabel("Código").fill(generateSync({ secret: secreto }));
  await page.getByRole("button", { name: "Verificar" }).click();

  await expect(page).toHaveURL(/\/sistema\/usuarios$/);
  await expect(page.getByRole("heading", { name: "Usuarios" })).toBeVisible();
});

test("la sesión sobrevive a recargar la página (refresh en cookie)", async () => {
  await page.reload();
  await expect(page.getByRole("heading", { name: "Usuarios" })).toBeVisible();
});

test("Sis da de alta una cuenta y queda Invitada (CA-1.1)", async () => {
  const nueva = `disenio-${Date.now()}@pruebas.innovarq`;
  await page.getByRole("button", { name: "Nueva cuenta" }).click();
  const formulario = page.getByRole("form", { name: "Nueva cuenta" });
  await formulario.getByLabel("Nombre").fill("Lía");
  await formulario.getByLabel("Apellido").fill("Sosa");
  await formulario.getByLabel("Email").fill(nueva);
  await formulario.getByLabel("Perfil").selectOption("DISENADOR");
  await formulario.getByRole("button", { name: "Crear cuenta" }).click();

  await expect(page.getByRole("main").getByRole("status")).toContainText(nueva);
  const fila = page.getByRole("row", { name: new RegExp(nueva) });
  await expect(fila).toContainText("Invitada");
});

test("un email repetido muestra el error de duplicado (CA-1.2)", async () => {
  await page.getByRole("button", { name: "Nueva cuenta" }).click();
  const formulario = page.getByRole("form", { name: "Nueva cuenta" });
  await formulario.getByLabel("Nombre").fill("Otra");
  await formulario.getByLabel("Apellido").fill("Persona");
  await formulario.getByLabel("Email").fill(email().toUpperCase());
  await formulario.getByLabel("Perfil").selectOption("ADMINISTRACION");
  await formulario.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(formulario.getByRole("alert")).toHaveText(/ya existe una cuenta/i);
});

test("al cerrar sesión y volver a entrar pide el código de la app (CA-4.1)", async () => {
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login/);

  await ingresarCredenciales();
  await expect(page.getByRole("heading", { name: "Ingresá el código" })).toBeVisible();
  await page.getByLabel("Código").fill(generateSync({ secret: secreto }));
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page.getByRole("heading", { name: "Usuarios" })).toBeVisible();
});
