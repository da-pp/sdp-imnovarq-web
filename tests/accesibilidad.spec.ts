// T036 · Constitución X: áreas táctiles de 44 px o más en el celular (proyecto "movil").
import { expect, type Locator, test } from "@playwright/test";
import { crearCliente, credenciales, ingresar, telefono, unico } from "./e2e/ingresar";

const MINIMO = 44;

async function esTocable(boton: Locator) {
  await expect(boton).toBeVisible();
  const caja = await boton.boundingBox();
  expect(caja, "el botón no tiene caja").not.toBeNull();
  expect.soft(caja!.height, `alto de «${await boton.innerText()}»`).toBeGreaterThanOrEqual(MINIMO);
  expect.soft(caja!.width, `ancho de «${await boton.innerText()}»`).toBeGreaterThanOrEqual(MINIMO);
}

// PNG de 1×1.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

test("el botón principal del ingreso mide al menos 44 px", async ({ page }) => {
  await page.goto("/login");
  await esTocable(page.getByRole("button", { name: "Ingresar" }));
});

test("los botones del relevamiento y de la cola de subidas miden al menos 44 px", async ({ page }) => {
  const arquitecta = credenciales("ARQUITECTA");
  test.skip(!arquitecta, "Hay otra Arquitecta activa en la base: no se usa para pruebas");
  const id = unico();
  await ingresar(page, arquitecta!);
  await crearCliente(page, { nombre: "Tacto", apellido: `Accesible ${id}`, telefono: telefono() });

  // Variante texto en la ficha.
  await esTocable(page.getByRole("button", { name: "Editar" }));
  // Enlaces con aspecto de botón.
  await esTocable(page.getByRole("link", { name: "Agendar cita" }));
  await esTocable(page.getByRole("link", { name: "Nuevo relevamiento" }));

  await page.getByRole("link", { name: "Nuevo relevamiento" }).click();
  const formulario = page.getByRole("form", { name: "Nuevo relevamiento" });
  await formulario.getByLabel("Dirección").fill(`Av. Accesible ${id}`);
  await formulario.getByLabel("Tipo de inmueble").selectOption("CASA");
  await formulario.getByRole("button", { name: "Empezar relevamiento" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Av. Accesible ${id}` })).toBeVisible();

  const ambiente = page.getByRole("form", { name: "Nuevo ambiente" });
  await ambiente.getByLabel("Ambiente").selectOption("COCINA");
  await ambiente.getByRole("button", { name: "Guardar ambiente" }).click();
  await expect(page.getByRole("article", { name: "Cocina" })).toBeVisible();

  // Variantes secundario y texto.
  await esTocable(page.getByRole("button", { name: "Sacar foto" }));
  await esTocable(page.getByRole("button", { name: "Elegir de la galería" }));

  // Cola de subidas: «Cerrar» cuando todo subió (se cierra sola a los 4 s)…
  const cola = page.getByRole("complementary", { name: "Subidas" });
  await page.getByLabel("Fotos de Cocina").setInputFiles({ name: "cocina.png", mimeType: "image/png", buffer: PNG });
  await expect(cola.getByRole("status")).toHaveText("Todo subido", { timeout: 15_000 });
  await esTocable(cola.getByRole("button", { name: "Cerrar" }));

  // …y «Reintentar» cuando una falla (un tipo no admitido falla sin red).
  await page.getByLabel("Fotos de Cocina").setInputFiles({ name: "notas.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(cola).toContainText("Tipo de archivo no admitido.");
  await esTocable(cola.getByRole("button", { name: "Reintentar" }));
});
