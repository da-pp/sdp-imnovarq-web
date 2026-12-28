// T017 (spec 013) · RF-1 a RF-6, en el celular y como un solo flujo encadenado
// (plan §10, límite de pedidos): la Arquitecta da de alta un producto del
// catálogo del estudio con su foto y crea una selección con una opción libre y
// una del catálogo; el cliente titular elige el producto deslizando, lo paga
// con comprobante y Administración lo valida con recibo; la Arquitecta agenda
// una visita de compras (aparece en su agenda y en el portal) y marca la compra.
// La obra y la cuenta del titular se escriben en la base (tests/e2e/obra-db.mts).
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { type BrowserContext, expect, type Locator, type Page, test } from "@playwright/test";
import { credenciales, ingresar, unico } from "./e2e/ingresar";

const arquitecta = credenciales("ARQUITECTA");
const administracion = credenciales("ADMINISTRACION");
const id = unico();
const nombreObra = `Terminaciones ${id}`;
const emailCliente = `terminaciones-${id}@pruebas.innovarq`;
const passwordCliente = `clave-terminaciones-${id}-${crypto.randomUUID()}`;
const producto = `Grifería Lumen ${id}`;
const libre = `Grifería de la tienda ${id}`;
const ubicacion = `Baño principal ${id}`;
const titulo = "Grifería";
const lugar = `Showroom Palermo ${id}`;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

/** Día local (YYYY-MM-DD) a `dias` de hoy. */
function diaDesdeHoy(dias: number) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

let obra: { id: string; nombre: string };
const contextos: BrowserContext[] = [];
let inicio = 0;

/**
 * El backend limita a 300 requests por minuto por IP, en ventana fija, y en
 * desarrollo React duplica las cargas. Antes de los tramos más cargados se
 * espera a que empiece otra ventana (como gastos-cliente.spec).
 */
async function esperarOtraVentana(p: Page) {
  const resta = inicio + 62_000 - Date.now();
  if (resta > 0) await p.waitForTimeout(resta);
  inicio = Date.now();
}

const seccion = (p: Page | Locator, nombre: string) => p.getByRole("region", { name: nombre, exact: true });

/** El aviso de la acción: las listas que se recargan muestran su propio "Cargando…", también role=status. */
const aviso = (p: Page) => p.getByRole("status").filter({ hasNotText: /^Cargando…$/ });

async function deslizar(zona: Page | Locator, nombre: string) {
  await zona.getByRole("slider", { name: nombre }).fill("100");
}

/** El titular entra con email y contraseña: el cliente no tiene 2FA. */
async function ingresarCliente(p: Page) {
  await p.goto("/login");
  await p.getByLabel("Email").fill(emailCliente);
  await p.getByLabel("Contraseña").fill(passwordCliente);
  await p.getByRole("button", { name: "Ingresar" }).click();
  await expect(p).not.toHaveURL(/\/login/);
}

test.beforeAll(() => {
  test.skip(!arquitecta, "Hay otra Arquitecta activa en la base: no se usa para pruebas");
  const backend = resolve(process.env.BACKEND_DIR ?? "../sdp-imnovarq-backend");
  const salida = execFileSync(
    process.execPath,
    [resolve(backend, "node_modules/tsx/dist/cli.mjs"), resolve("tests/e2e/obra-db.mts"), backend, nombreObra, emailCliente, passwordCliente],
    { cwd: backend, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  obra = JSON.parse(salida.trim().split(/\r?\n/).at(-1)!);
  inicio = Date.now();
});

test.afterAll(async () => {
  await Promise.all(contextos.map((c) => c.close()));
});

test("terminaciones de punta a punta: catálogo, selección, elección, pago, visita y compra (RF-1 a RF-6)", async ({ browser }) => {
  test.setTimeout(360_000);
  const nueva = async () => {
    const ctx = await browser.newContext();
    contextos.push(ctx);
    return ctx.newPage();
  };

  // 1. La Arquitecta da de alta un producto del catálogo del estudio con su foto (RF-3).
  const arq = await nueva();
  await ingresar(arq, arquitecta!);
  await arq.goto("/catalogo-estudio");
  await expect(arq.getByRole("heading", { level: 1, name: "Catálogo del estudio" })).toBeVisible();
  await arq.getByRole("button", { name: "Nuevo producto" }).click();
  const alta = seccion(arq, "Nuevo producto");
  await alta.getByLabel("Nombre").fill(producto);
  await alta.getByLabel("Categoría").selectOption({ index: 0 });
  await alta.getByLabel("Medidas").fill("Monocomando 20 cm");
  await alta.getByLabel("Proveedor").fill(`Sanitarios ${id}`);
  await alta.getByLabel("Precio de venta").fill("100000");
  await alta.getByLabel("Costo (no lo ve el cliente)").fill("60000");
  await expect(alta.getByText("Margen: $ 40.000,00")).toBeVisible();
  await alta.getByLabel("Descripción (opcional)").fill("Cromo pulido");
  await alta.getByRole("button", { name: "Guardar producto" }).click();
  await expect(aviso(arq)).toHaveText("Producto guardado. Ya podés sumarle fotos.");
  const edicion = seccion(arq, `Editar ${producto}`);
  await edicion.locator("label", { hasText: "Subir foto del producto" }).locator("input[type=file]").setInputFiles({
    name: "griferia.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await expect(edicion.getByRole("img", { name: `Foto 1 de ${producto}` })).toBeVisible();
  const ficha = arq.getByRole("listitem", { name: producto });
  await expect(ficha.getByTestId("margen")).toHaveText("$ 40.000,00 · 40 %");
  await expect(ficha.getByRole("img", { name: `Foto de ${producto}` })).toBeVisible();

  // 2. Crea una selección con una opción libre y una del catálogo (RF-1, CA-4.1).
  await arq.goto(`/obras/${obra.id}/terminaciones`);
  await expect(arq.getByRole("heading", { level: 1, name: nombreObra })).toBeVisible();
  await arq.getByRole("button", { name: "Nueva selección" }).click();
  const nuevaSeleccion = seccion(arq, "Nueva selección");
  await nuevaSeleccion.getByLabel("Ítem o ambiente").fill(ubicacion);
  await nuevaSeleccion.getByLabel("Qué hay que elegir").fill(titulo);
  await nuevaSeleccion.getByLabel("Fecha límite").fill(diaDesdeHoy(10));

  const opcion1 = nuevaSeleccion.getByRole("group", { name: "Opción 1" });
  await expect(opcion1.getByLabel("Tipo de opción")).toHaveValue("LIBRE");
  await opcion1.getByLabel("Título").fill(libre);
  await opcion1.getByLabel("Link").fill("https://tienda.example/griferia");
  await opcion1.getByLabel("Precio de referencia (opcional)").fill("85000");
  await opcion1.locator("label", { hasText: "Subir foto" }).locator("input[type=file]").setInputFiles({
    name: "tienda.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await expect(opcion1.getByText("Foto: tienda.png")).toBeVisible();

  const opcion2 = nuevaSeleccion.getByRole("group", { name: "Opción 2" });
  await opcion2.getByLabel("Tipo de opción").selectOption({ label: "Del catálogo del estudio" });
  await opcion2.getByLabel("Producto").selectOption({ label: `${producto} · $ 100.000,00` });
  await opcion2.getByLabel("Cantidad").fill("2");
  await expect(opcion2.getByText("Total para el cliente: $ 200.000,00")).toBeVisible();
  await opcion2.getByRole("checkbox", { name: "Recomendada" }).check();
  await nuevaSeleccion.getByRole("button", { name: "Enviar al cliente" }).click();
  await expect(aviso(arq)).toHaveText(new RegExp(`^Selección "${titulo}" enviada`));
  const seleccionEstudio = seccion(arq, `${ubicacion}: ${titulo}`);
  await expect(seleccionEstudio.locator("[data-estado]")).toHaveAttribute("data-estado", "ABIERTA");
  await expect(seleccionEstudio.getByRole("article", { name: libre })).toContainText("Precio de referencia: $ 85.000,00");
  await expect(seleccionEstudio.getByRole("article", { name: producto })).toContainText("2 × $ 100.000,00 = $ 200.000,00");

  // 3. El titular elige el producto del catálogo deslizando (RF-2, CA-2.2).
  const cli = await nueva();
  await ingresarCliente(cli);
  await cli.goto("/mi-obra/terminaciones");
  await expect(cli.getByRole("heading", { level: 1, name: "Terminaciones", exact: true })).toBeVisible();
  const seleccionCliente = seccion(cli, "Para elegir").getByRole("article", { name: `${ubicacion}: ${titulo}` });
  await expect(seleccionCliente.getByRole("article", { name: libre })).toContainText("Precio de referencia: $ 85.000,00");
  const fichaProducto = seleccionCliente.getByRole("article", { name: producto });
  await expect(fichaProducto).toContainText("Recomendada");
  await expect(fichaProducto).toContainText("$ 200.000,00");
  // El cliente nunca ve el costo ni el margen.
  await expect(seleccionCliente).not.toContainText("Costo");
  await fichaProducto.getByRole("button", { name: `Elegir ${producto}` }).click();
  await deslizar(seleccionCliente, "Deslizá para elegir");
  await expect(aviso(cli)).toHaveText(`Elegiste ${producto}. Ya podés pagarlo desde acá.`);

  // 4. Lo paga con comprobante (RF-4, CA-4.2).
  await esperarOtraVentana(cli);
  const elegida = seccion(cli, "Lo que elegiste").getByRole("article", { name: `${ubicacion}: ${titulo}` });
  await expect(elegida.getByTestId("venta")).toHaveText("Para pagar: $ 200.000,00");
  await elegida.getByRole("button", { name: "Pagar", exact: true }).click();
  const pagar = seccion(elegida, "Pagar la compra");
  await expect(pagar.getByLabel("Fecha de la transferencia")).not.toHaveValue("");
  await pagar.locator("label", { hasText: "Subir comprobante (foto o PDF)" }).locator("input[type=file]").setInputFiles({
    name: "transferencia.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await expect(pagar.getByText("Subido: transferencia.png")).toBeVisible();
  await pagar.getByRole("button", { name: "Enviar comprobante" }).click();
  await expect(aviso(cli)).toHaveText(
    "Recibimos tu comprobante por $ 200.000,00. Cuando Administración lo valide, te llega el recibo.",
  );

  // 5. Administración lo valida en el panel de cobros y emite el recibo (RF-4).
  const adm = await nueva();
  await ingresar(adm, administracion!);
  await adm.goto("/administracion/cobros");
  await adm.getByRole("tab", { name: "Ventas del catálogo" }).click();
  const comprobantes = seccion(adm, "Comprobantes de ventas del catálogo");
  const comprobante = comprobantes.getByRole("region").filter({ hasText: nombreObra });
  await expect(comprobante).toContainText("Total $ 200.000,00");
  await expect(comprobante.getByLabel("Fecha de acreditación")).not.toHaveValue("");
  await deslizar(comprobante, "Deslizá para validar el pago");
  await expect(aviso(adm)).toHaveText(/^Pago validado: recibo REC-\S+\.$/);
  const numero = (await aviso(adm).textContent())!.match(/recibo (REC-\S+)\.$/)![1];
  await expect(comprobante).toHaveCount(0);

  // El titular ve el pago con su recibo.
  await cli.reload();
  await expect(elegida.getByTestId("venta")).toHaveText(`Pagado: $ 200.000,00 · Recibo ${numero}`);
  await expect(elegida.getByRole("button", { name: "Ver recibo" })).toBeVisible();

  // 6. La Arquitecta agenda una visita de compras con la lista precargada (RF-5).
  await esperarOtraVentana(arq);
  const diaVisita = diaDesdeHoy(1);
  await arq.reload();
  await expect(seleccionEstudio.getByTestId("estado-compra")).toHaveText("Por comprar · Catálogo del estudio");
  await arq.getByRole("button", { name: "Agendar visita" }).click();
  const agendar = seccion(arq, "Agendar visita");
  await agendar.getByLabel("Día").fill(diaVisita);
  await agendar.getByLabel("Hora").fill("10:00");
  await agendar.getByLabel("Duración (minutos)").fill("90");
  await agendar.getByLabel("Lugar").fill(lugar);
  await expect(agendar.getByLabel("Lista a comprar (una cosa por renglón)")).toHaveValue(`${ubicacion}: ${producto}`);
  await agendar.getByRole("button", { name: "Agendar" }).click();
  await expect(aviso(arq)).toHaveText(/^Visita agendada/);
  await expect(seccion(arq, "Visitas de compras")).toContainText(`Lugar: ${lugar}`);

  // Aparece en la agenda de la Arquitecta y en el portal del cliente.
  await arq.goto(`/agenda?vista=dia&fecha=${diaVisita}`);
  const enAgenda = arq.getByRole("link", { name: /Visita de compras/ }).filter({ hasText: `${nombreObra} · ${lugar}` });
  await expect(enAgenda).toBeVisible();
  await expect(enAgenda).toHaveAttribute("href", `/obras/${obra.id}/terminaciones`);

  await cli.reload();
  const visitasCliente = seccion(cli, "Tus visitas de compras");
  await expect(visitasCliente).toContainText(`Lugar: ${lugar}`);
  await expect(visitasCliente).toContainText(`${ubicacion}: ${producto}`);

  // 7. La Arquitecta marca la compra (RF-6).
  await enAgenda.click();
  await expect(arq.getByRole("heading", { level: 1, name: nombreObra })).toBeVisible();
  await seleccionEstudio.getByRole("button", { name: "Marcar compra" }).click();
  await seleccionEstudio.getByLabel("Estado de la compra").selectOption({ label: "Comprado" });
  await seleccionEstudio.getByRole("button", { name: "Guardar compra" }).click();
  await expect(aviso(arq)).toHaveText("Compra marcada como comprado.");
  await expect(seleccionEstudio.getByTestId("estado-compra")).toHaveText("Comprado · Catálogo del estudio");
});
