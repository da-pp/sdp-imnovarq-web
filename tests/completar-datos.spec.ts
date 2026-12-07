// T045 · CA-3.5: con datos obligatorios pendientes, primero "Completar datos".
import { expect, test } from "@playwright/test";

test("un cliente sin teléfono completa sus datos antes de seguir", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(process.env.E2E_CLIENTE_EMAIL!);
  await page.getByLabel("Contraseña").fill(process.env.E2E_CLIENTE_PASSWORD!);
  await page.getByRole("button", { name: "Ingresar" }).click();

  await expect(page).toHaveURL(/\/completar-datos\?siguiente=%2Fperfil/);
  await expect(page.getByRole("heading", { name: "Completá tus datos" })).toBeVisible();

  // Mientras falte el dato, cualquier pantalla con sesión vuelve acá.
  await page.goto("/perfil");
  await expect(page).toHaveURL(/\/completar-datos/);

  await page.getByLabel("Teléfono").fill("11 5555-4444");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/\/perfil$/);
});
