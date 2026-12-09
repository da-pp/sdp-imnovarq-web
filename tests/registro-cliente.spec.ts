// T037 · CA-1.4: al crear la cuenta desde el link del presupuesto aceptado, el
// cliente confirma o corrige los datos que ya cargó el estudio. El link es un
// doble: hasta la spec 003 el backend no resuelve presupuestos, así que la
// respuesta del prellenado se simula en la red y el registro va al backend real.
import { expect, type Page, test } from "@playwright/test";

const PRELLENADO = /\/api\/v1\/auth\/registro-cliente\/prellenado\?/;
const TOKEN = "presupuesto-e2e";

async function doblePrellenado(page: Page, cuerpo: object) {
  await page.route(PRELLENADO, (route) => {
    const origen = route.request().headers().origin ?? "http://localhost:3000";
    const cors = {
      "Access-Control-Allow-Origin": origen,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Headers": "*",
    };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify(cuerpo) });
  });
}

test("con la ficha del estudio, el cliente confirma o corrige sus datos prellenados", async ({ page }) => {
  await doblePrellenado(page, {
    nombre: "Dora",
    apellido: "Luna",
    email: "dora.luna@pruebas.innovarq",
    telefono: "+5491155554444",
    datosFiscales: { tipoDocumento: "DNI", numero: "30123456", condicionIva: "CONSUMIDOR_FINAL" },
  });
  await page.goto(`/registro?presupuesto=${TOKEN}`);

  await expect(page.getByRole("heading", { name: "Confirmá tus datos" })).toBeVisible();
  await expect(page.getByLabel("Nombre")).toHaveValue("Dora");
  await expect(page.getByLabel("Apellido")).toHaveValue("Luna");
  await expect(page.getByLabel("Email")).toHaveValue("dora.luna@pruebas.innovarq");
  await expect(page.getByLabel("Teléfono")).toHaveValue("11 5555-4444");
  await expect(page.getByLabel("Número de DNI")).toHaveValue("30123456");
  await expect(page.getByLabel("Condición frente al IVA")).toHaveValue("CONSUMIDOR_FINAL");

  // Corrige el teléfono y elige su contraseña.
  await page.getByLabel("Teléfono").fill("11 6666-7777");
  await page.getByLabel("Contraseña").fill("una-clave-larga-123");
  const envio = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/auth/registro-cliente"));
  await page.getByRole("button", { name: "Confirmar y crear cuenta" }).click();

  expect((await envio).postDataJSON()).toMatchObject({
    tokenPresupuesto: TOKEN,
    nombre: "Dora",
    apellido: "Luna",
    email: "dora.luna@pruebas.innovarq",
    telefono: "11 6666-7777",
    password: "una-clave-larga-123",
    datosFiscales: { tipoDocumento: "DNI", numero: "30123456", condicionIva: "CONSUMIDOR_FINAL" },
  });
});

test("si la ficha ya tiene cuenta, el prellenado llega vacío y el formulario se completa a mano", async ({ page }) => {
  await doblePrellenado(page, { datosFiscales: {} });
  await page.goto(`/registro?presupuesto=${TOKEN}`);

  await expect(page.getByRole("heading", { name: "Crear tu cuenta" })).toBeVisible();
  await expect(page.getByLabel("Nombre")).toHaveValue("");
  await expect(page.getByLabel("Email")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Crear cuenta" })).toBeVisible();
});
