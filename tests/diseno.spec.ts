// T025, T033 (spec 008) · RF-1 a RF-6: el Diseñador sube la primera propuesta;
// la Arquitecta la libera deslizando; el cliente, en el celular, marca un
// cambio sobre la imagen; el Diseñador publica la v2 que lo corrige y la deja
// lista; el cliente compara las dos versiones con el deslizador, aprueba la
// corrección y el ambiente, y ve el sello.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { deflateSync } from "node:zlib";
import { type BrowserContext, expect, type Locator, type Page, test } from "@playwright/test";
import { crearCliente, credenciales, ingresar, telefono, unico } from "./e2e/ingresar";

test.describe.configure({ mode: "serial" });

const arquitecta = credenciales("ARQUITECTA");
const administracion = credenciales("ADMINISTRACION");
const disenador = credenciales("DISENADOR");
const id = unico();
const apellido = `Diseño ${id}`;
const email = `diseno-${id}@pruebas.innovarq`;
const AMBIENTE = "Cocina";
const PNG_CHICO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

/** PNG liso de 600×400: lo bastante grande para tocar un punto. */
function render(gris = 0xc8): Buffer {
  const [ancho, alto] = [600, 400];
  const crc = (b: Buffer) => {
    let c = ~0;
    for (const x of b) {
      c ^= x;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  };
  const trozo = (tipo: string, datos: Buffer) => {
    const t = Buffer.concat([Buffer.from(tipo), datos]);
    const largo = Buffer.alloc(4);
    largo.writeUInt32BE(datos.length);
    const suma = Buffer.alloc(4);
    suma.writeUInt32BE(crc(t));
    return Buffer.concat([largo, t, suma]);
  };
  const cabecera = Buffer.alloc(13);
  cabecera.writeUInt32BE(ancho, 0);
  cabecera.writeUInt32BE(alto, 4);
  cabecera.set([8, 2, 0, 0, 0], 8);
  const fila = Buffer.concat([Buffer.from([0]), Buffer.alloc(ancho * 3, gris)]);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    trozo("IHDR", cabecera),
    trozo("IDAT", deflateSync(Buffer.concat(Array.from({ length: alto }, () => fila)))),
    trozo("IEND", Buffer.alloc(0)),
  ]);
}

let page: Page;
let cliente: BrowserContext;
let movil: Page;
let estudio: Page;
let obraUrl = "";

async function conRecarga(p: Page, comprobar: () => Promise<void>) {
  await expect(async () => {
    await p.reload();
    await comprobar();
  }).toPass({ timeout: 30_000 });
}

async function deslizar(p: Page | Locator, nombre: string) {
  const control = p.getByRole("slider", { name: nombre });
  await control.focus();
  await control.press("End");
}

test.beforeAll(async ({ browser }) => {
  test.skip(!arquitecta, "Hay otra Arquitecta activa en la base: no se usa para pruebas");
  test.skip(!disenador, "La preparación no creó el Diseñador");
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await ingresar(page, arquitecta!);
  await crearCliente(page, { nombre: "Inés", apellido, email, telefono: telefono() });
  // RNF: el cliente usa el celular.
  cliente = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
});

test.afterAll(async () => {
  await page?.close();
  await estudio?.close();
  await cliente?.close();
});

test("se acepta un encargo con diseño y se abre la obra", async ({ browser }) => {
  // Largo: presupuesto, aceptación, seña y validación, con la web compilando en el primer uso.
  test.setTimeout(180_000);
  await page.getByRole("link", { name: "Nuevo presupuesto" }).click();
  const formulario = page.getByRole("form", { name: "Nuevo presupuesto" });
  await formulario.getByLabel("Tipo").selectOption("ENCARGO");
  await formulario.getByLabel("Objeto").fill(`Cocina ${id}`);
  await formulario.getByLabel("Dirección de la obra").fill("Av. Corrientes 4100");
  await formulario.getByRole("button", { name: "Crear borrador" }).click();
  await page.getByRole("button", { name: "Agregar partida" }).click();
  const partida = page.getByRole("form", { name: "Nueva partida" });
  await partida.getByLabel("Título").fill(`Diseño de cocina ${id}`);
  await partida.getByLabel("Especificación (una viñeta por línea)").fill("Diseño y renders");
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
  await deslizar(movil, "Deslizá para aceptar");
  await movil.getByRole("link", { name: "Crear mi cuenta" }).click();
  await movil.getByLabel("Contraseña").fill(`clave-diseno-${id}`);
  await movil.getByRole("button", { name: "Confirmar y crear cuenta" }).click();
  await expect(movil).not.toHaveURL(/\/registro/);
  await movil.goto("/mi-obra/pagos");
  const sena = movil.getByRole("listitem", { name: "Cuota 1" });
  await conRecarga(movil, () => expect(sena).toContainText("Para pagar"));
  await sena.getByRole("button", { name: "Pagar esta cuota" }).click();
  await sena
    .getByLabel(/^Comprobante/)
    .setInputFiles({ name: "transferencia.png", mimeType: "image/png", buffer: PNG_CHICO });
  await sena.getByRole("button", { name: "Enviar comprobante" }).click();
  await expect(sena).toContainText("En validación");

  const adm = await browser.newPage();
  try {
    await ingresar(adm, administracion!);
    await adm.goto("/administracion/cobros");
    await deslizar(adm.getByRole("region").filter({ hasText: apellido }), "Deslizá para validar el pago");
    await expect(adm.getByRole("status").filter({ hasText: "Pago validado" })).toContainText(apellido);
  } finally {
    await adm.close();
  }

  await page.goto("/obras?estado=PENDIENTE_DE_INICIO");
  const carpeta = page.getByRole("link").filter({ hasText: apellido });
  await conRecarga(page, () => expect(carpeta).toBeVisible({ timeout: 2_000 }));
  await carpeta.click();
  await page.waitForURL(/\/obras\/[0-9a-f-]{36}/);
  obraUrl = new URL(page.url()).pathname;

  // El equipo de la obra todavía no tiene pantalla: se asigna el Diseñador en la base.
  const backend = resolve(process.env.BACKEND_DIR ?? "../sdp-imnovarq-backend");
  execFileSync(
    process.execPath,
    [
      resolve(backend, "node_modules/tsx/dist/cli.mjs"),
      resolve("tests/e2e/obra-con-diseno.mts"),
      backend,
      obraUrl.split("/").at(-1)!,
      disenador!.email,
      AMBIENTE,
    ],
    { cwd: backend, stdio: "inherit" },
  );
});

test("el Diseñador sube la primera propuesta y la publica para la Arquitecta (CA-1.1, CA-1.3)", async ({ browser }) => {
  test.setTimeout(90_000);
  estudio = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await ingresar(estudio, disenador!);
  await estudio.goto(`${obraUrl}?pestana=DISENO`);
  const seccion = estudio.getByRole("region", { name: `Diseño de ${AMBIENTE}` });
  await seccion.getByLabel("Título de la primera propuesta").fill("Cocina abierta");
  await seccion.getByRole("button", { name: "Nueva versión" }).click();
  await seccion
    .getByLabel("Subir imágenes, PDF o modelos (DWG, DXF, SKP)")
    .setInputFiles({ name: "render.png", mimeType: "image/png", buffer: render() });
  await expect(seccion.getByRole("list", { name: "Archivos de la versión" })).toContainText("render.png", {
    timeout: 30_000,
  });
  await seccion.getByRole("button", { name: "Publicar para la Arquitecta" }).click();
  await expect(estudio.getByText("La Arquitecta la revisa antes de que la vea el cliente.")).toBeVisible();
});

test("la Arquitecta revisa la v1 y la libera deslizando (CA-2.3)", async () => {
  await page.goto(`${obraUrl}?pestana=DISENO`);
  await expect(page.getByRole("heading", { name: "Revisar la primera propuesta" })).toBeVisible();
  await expect(page.getByRole("img", { name: "render.png" })).toBeVisible();
  await deslizar(page, "Deslizá para liberarla al cliente");
  await expect(page.getByText("Liberada: el cliente ya la ve.")).toBeVisible();
});

test("el cliente, en el celular, marca un cambio sobre la imagen (CA-3.1)", async () => {
  await movil.goto("/mi-obra");
  await movil.getByRole("link", { name: "Ver y comentar el diseño" }).click();
  await expect(movil.getByRole("heading", { name: AMBIENTE })).toBeVisible();
  const imagen = movil.getByRole("img", { name: "render.png" });
  await expect(imagen).toBeVisible();
  await imagen.click({ position: { x: 60, y: 40 } });
  const comentario = movil.getByRole("form", { name: "Nuevo comentario" });
  await comentario.getByLabel("¿Qué te gustaría cambiar acá?").fill("La isla más chica");
  await comentario.getByRole("button", { name: "Guardar" }).click();
  const marcadores = movil.getByRole("list", { name: "Marcadores" });
  await expect(marcadores).toContainText("La isla más chica");
  await expect(marcadores).toContainText("Pendiente");
});

test("el Diseñador publica la v2 que corrige la observación y la deja lista (CA-4.2, CA-6.1)", async () => {
  test.setTimeout(60_000);
  await estudio.reload();
  const seccion = estudio.getByRole("region", { name: `Diseño de ${AMBIENTE}` });
  await seccion.getByLabel("Título de la nueva versión").fill("Isla más chica");
  await seccion.getByLabel("Notas para el cliente (opcional)").fill("Achicamos la isla 20 cm.");
  await seccion.getByRole("button", { name: "Nueva versión" }).click();
  await seccion
    .getByLabel("Subir imágenes, PDF o modelos (DWG, DXF, SKP)")
    .setInputFiles({ name: "render-v2.png", mimeType: "image/png", buffer: render(0x64) });
  await expect(seccion.getByRole("list", { name: "Archivos de la versión" })).toContainText("render-v2.png", {
    timeout: 30_000,
  });
  await seccion.getByRole("checkbox", { name: /La isla más chica/ }).check();
  await seccion.getByRole("button", { name: "Publicar al cliente" }).click();
  await expect(estudio.getByText("Publicada. El cliente ya la puede ver.")).toBeVisible();
  await estudio.getByRole("button", { name: "Marcar lista para aprobar" }).click();
  await expect(estudio.getByText("Avisamos al cliente que la puede aprobar.")).toBeVisible();
});

test("el cliente compara la v1 con la v2 con el deslizador (CA-5.1)", async () => {
  await movil.reload();
  await expect(movil.getByText("Achicamos la isla 20 cm.")).toBeVisible();
  await movil.getByRole("button", { name: "Comparar versiones" }).click();
  const comparar = movil.getByRole("region", { name: "Comparar versiones" });
  await comparar.getByRole("radio", { name: "Deslizador" }).click();
  await expect(comparar.getByRole("img", { name: "Versión 1" })).toBeVisible();
  await expect(comparar.getByRole("img", { name: "Versión 2" })).toBeVisible();
  await comparar.getByRole("slider").fill("20");
  await movil.getByRole("button", { name: "Volver a la versión" }).click();
});

test("el cliente aprueba la corrección y el ambiente, y ve el sello (CA-4.3, CA-6.2, CA-6.3)", async () => {
  // CA-6.2: con movimiento reducido el sello aparece sin animación.
  await movil.emulateMedia({ reducedMotion: "reduce" });
  await movil.reload();
  // La observación quedó en la v1: se mira ahí.
  await movil.getByLabel("Versión").selectOption({ index: 0 });
  await movil
    .getByRole("list", { name: "Marcadores" })
    .getByRole("button")
    .filter({ hasText: "La isla más chica" })
    .click();
  await movil.getByRole("button", { name: "Aprobar la corrección" }).click();
  await expect(movil.getByRole("list", { name: "Marcadores" })).toContainText("Aprobado");
  await movil.getByLabel("Versión").selectOption({ index: 1 });
  await expect(movil.getByText(/queda firme/)).toBeVisible();
  await deslizar(movil, `Deslizá para aprobar ${AMBIENTE}`);
  await expect(movil.getByRole("status").filter({ hasText: /^Aprobado$/ })).toBeVisible();
  // El cierre vuelve en la respuesta de la aprobación: la pantalla lo muestra sin recargar.
  await expect(movil.getByText("Aprobaste el diseño de toda la obra.")).toBeVisible();

  await page.reload();
  await expect(page.getByText("El cliente aprobó el diseño de toda la obra.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reabrir por un adicional" })).toBeVisible();
});
