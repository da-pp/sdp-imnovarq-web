import { expect, type Page } from "@playwright/test";
import { generateSync } from "otplib";

export type Credenciales = { id?: string; email: string; password: string; totp: string; nombre?: string };

/** Datos de ingreso que dejó la preparación (tests/e2e/preparar.ts). */
export function credenciales(
  perfil: "ARQUITECTA" | "ADMINISTRACION" | "CONTRATISTA" | "DISENADOR" | "CONTRATISTA_INCOMPLETO",
): Credenciales | null {
  const json = process.env.E2E_PERSONAL;
  if (!json) return null;
  const p = JSON.parse(json) as {
    arquitecta: Credenciales | null;
    administracion: Credenciales;
    contratista: Credenciales & { nombre: string };
    disenador?: Credenciales;
    contratistaIncompleto?: Credenciales & { nombre: string };
  };
  if (perfil === "DISENADOR") return p.disenador ?? null;
  if (perfil === "CONTRATISTA_INCOMPLETO") return p.contratistaIncompleto ?? null;
  return perfil === "ARQUITECTA" ? p.arquitecta : perfil === "CONTRATISTA" ? p.contratista : p.administracion;
}

/** Login con contraseña y código de la app autenticadora. */
export async function ingresar(page: Page, c: Credenciales) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(c.email);
  await page.getByLabel("Contraseña").fill(c.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page.getByRole("heading", { name: "Ingresá el código" })).toBeVisible();
  await page.getByLabel("Código").fill(generateSync({ secret: c.totp }));
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** Alta rápida de un cliente desde la lista; deja la página en su ficha. */
export async function crearCliente(
  page: Page,
  datos: { nombre: string; apellido: string; email?: string; telefono?: string },
) {
  await page.goto("/clientes");
  await page.getByRole("button", { name: "Nuevo cliente" }).click();
  const formulario = page.getByRole("form", { name: "Nuevo cliente" });
  await formulario.getByLabel("Nombre").fill(datos.nombre);
  await formulario.getByLabel("Apellido").fill(datos.apellido);
  if (datos.email) await formulario.getByLabel("Email").fill(datos.email);
  if (datos.telefono) await formulario.getByLabel("Teléfono").fill(datos.telefono);
  await formulario.getByRole("button", { name: "Crear cliente" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `${datos.nombre} ${datos.apellido}` })).toBeVisible();
}

export const unico = () => Math.random().toString(36).slice(2, 8);

/** Celular de Buenos Aires al azar: el teléfono también identifica la ficha. */
export const telefono = () =>
  `11 ${String(Math.floor(10_000_000 + Math.random() * 89_999_999)).replace(/(\d{4})(\d{4})/, "$1-$2")}`;
