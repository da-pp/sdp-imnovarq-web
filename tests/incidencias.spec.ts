// T014 (spec 015) · RF-1 a RF-6, en el celular y como un solo flujo encadenado
// (límite de pedidos, como encargos.spec): el contratista bloquea su tarea con
// una foto y la tarea queda Bloqueada; la Arquitecta lo ve en su bandeja y se
// lo asigna; el contratista lo resuelve con foto y la tarea vuelve a En curso;
// la Arquitecta lo hace visible para el cliente y lo cierra con un comentario
// para él; el cliente hace un reclamo con foto y ve los dos con la vista
// reducida, sin responsable, tarea ni criticidad.
// La obra y la cuenta del titular se escriben en la base (tests/e2e/obra-db.mts);
// la tarea En curso del contratista, también (tests/e2e/tarea-db.mts).
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { type BrowserContext, expect, type Locator, type Page, test } from "@playwright/test";
import { credenciales, ingresar, unico } from "./e2e/ingresar";

const arquitecta = credenciales("ARQUITECTA");
const contratista = credenciales("CONTRATISTA");
const id = unico();
const nombreObra = `Incidencias ${id}`;
const emailCliente = `incidencias-${id}@pruebas.innovarq`;
const passwordCliente = `clave-incidencias-${id}-${crypto.randomUUID()}`;
const titulo = `Colocación de porcelanato ${id}`;
const problema = `No llegó el pegamento para el porcelanato ${id}`;
const solucion = `Se compró el pegamento en el corralón ${id}`;
const cierre = `Ya se retomó la colocación del piso ${id}`;
const reclamo = `Hay una mancha de humedad en el techo del baño ${id}`;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

let obra: { id: string; nombre: string };
let tarea: { id: string; titulo: string };
const contextos: BrowserContext[] = [];
let inicio = 0;

/**
 * El backend limita a 300 requests por minuto por IP, en ventana fija, y en
 * desarrollo React duplica las cargas. Antes de los tramos más cargados se
 * espera a que empiece otra ventana (como encargos.spec).
 */
async function esperarOtraVentana(p: Page) {
  const resta = inicio + 62_000 - Date.now();
  if (resta > 0) await p.waitForTimeout(resta);
  inicio = Date.now();
}

/** Elige una foto en el selector de fotos y espera a que termine de subir. */
async function subirFoto(zona: Locator, nombre: string) {
  await zona.getByTestId("subir-fotos").locator("input[type=file]").setInputFiles({ name: nombre, mimeType: "image/png", buffer: PNG });
  const subida = zona.getByTestId("foto-subida").filter({ has: zona.page().getByAltText(nombre) });
  await expect(subida).toHaveCount(1);
  await expect(subida.locator("img")).not.toHaveClass(/opacity-50/, { timeout: 30_000 });
  await expect(subida).not.toContainText("Reintentar");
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
  const tsx = (script: string, ...args: string[]) =>
    execFileSync(process.execPath, [resolve(backend, "node_modules/tsx/dist/cli.mjs"), resolve(script), backend, ...args], {
      cwd: backend,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    })
      .trim()
      .split(/\r?\n/)
      .at(-1)!;
  obra = JSON.parse(tsx("tests/e2e/obra-db.mts", nombreObra, emailCliente, passwordCliente));
  tarea = JSON.parse(tsx("tests/e2e/tarea-db.mts", obra.id, titulo, contratista!.email, arquitecta!.email));
  inicio = Date.now();
});

test.afterAll(async () => {
  await Promise.all(contextos.map((c) => c.close()));
});

test("incidencia de punta a punta: bloqueo con foto, asignación, resolución, cierre y reclamo del cliente (RF-1 a RF-6)", async ({ browser }) => {
  test.setTimeout(300_000);
  const nueva = async () => {
    const ctx = await browser.newContext();
    contextos.push(ctx);
    return ctx.newPage();
  };
  const estadoTarea = (p: Page) => p.getByRole("main").getByText(/^(En curso|Bloqueada)$/).first();

  // 1. El contratista reporta un bloqueo de su tarea con una foto (RF-1, RF-4, CA-4.1).
  const con = await nueva();
  await ingresar(con, contratista!);
  await con.goto(`/mis-tareas/${tarea.id}`);
  await expect(estadoTarea(con)).toHaveText("En curso");
  await con.getByRole("link", { name: "Reportar un problema" }).click();
  await expect(con).toHaveURL(new RegExp(`/obras/${obra.id}/incidencias/nueva\\?tarea=${tarea.id}`));
  await expect(con.getByRole("heading", { level: 1, name: "Reportar un problema" })).toBeVisible();
  await expect(con.getByLabel("Tu tarea")).toHaveValue(tarea.id);
  await con.getByLabel("Tipo de problema").selectOption({ label: "Bloqueo de tarea" });
  await expect(con.getByText("La tarea queda frenada hasta que se resuelva, y el cronograma se corre.")).toBeVisible();
  await con.getByLabel("Criticidad").selectOption({ label: "Alta" });
  await con.getByLabel("Qué pasa").fill(problema);
  // Sin foto no se reporta (regla 1).
  await con.getByRole("button", { name: "Reportar el problema" }).click();
  await expect(con.getByTestId("subir-fotos").getByRole("alert")).toBeVisible();
  await subirFoto(con.getByRole("main"), "sin-pegamento.png");
  await con.getByRole("button", { name: "Reportar el problema" }).click();

  await expect(con).toHaveURL(new RegExp(`/obras/${obra.id}/incidencias/[0-9a-f-]{36}`));
  const urlIncidencia = new URL(con.url()).pathname;
  const detalleCon = con.getByTestId("detalle-incidencia");
  await expect(con.getByRole("status").filter({ hasText: "Listo: la incidencia quedó abierta." })).toBeVisible();
  await expect(detalleCon.getByTestId("estado-incidencia")).toHaveText("Abierta");
  await expect(detalleCon.getByTestId("criticidad-incidencia")).toHaveText("Alta");
  await expect(detalleCon.getByTestId("foto-incidencia")).toHaveCount(1);
  await expect(detalleCon).toContainText("La tarea quedó frenada hasta que se resuelva.");

  // La tarea quedó Bloqueada, con el enlace a la incidencia.
  await con.goto(`/mis-tareas/${tarea.id}`);
  await expect(estadoTarea(con)).toHaveText("Bloqueada");
  await expect(con.getByText(/Frenada por una incidencia/)).toContainText(problema);
  await expect(con.getByRole("link", { name: "Ver la incidencia" })).toHaveAttribute("href", urlIncidencia);

  // 2. La Arquitecta la ve en su bandeja y se la asigna al contratista (RF-2, RF-3, CA-3.1).
  await esperarOtraVentana(con);
  const arq = await nueva();
  await ingresar(arq, arquitecta!);
  await arq.goto("/incidencias");
  const pendiente = arq.getByTestId("bandeja-pendientes").getByTestId("incidencia").filter({ hasText: problema });
  await expect(pendiente).toContainText("Abierta");
  await expect(pendiente).toContainText("Sin asignar");
  await expect(pendiente).toContainText(titulo);
  await pendiente.getByRole("link").click();
  await expect(arq).toHaveURL(new RegExp(`${urlIncidencia}$`));
  const detalleArq = arq.getByTestId("detalle-incidencia");
  await expect(detalleArq.getByTestId("foto-incidencia")).toHaveCount(1);
  const asignar = detalleArq.getByRole("region", { name: "Asignar", exact: true });
  await asignar.getByLabel("Quién se encarga").selectOption({ label: `${contratista!.nombre} (Contratista)` });
  await asignar.getByRole("button", { name: "Asignar", exact: true }).click();
  await expect(arq.getByRole("status").filter({ hasText: "Asignada." })).toBeVisible();
  await expect(detalleArq.getByTestId("estado-incidencia")).toHaveText("En gestión");
  await expect(detalleArq).toContainText(`${contratista!.nombre} (Contratista)`);
  await expect(detalleArq.getByTestId("historial-incidencia")).toContainText(`Asignada a ${contratista!.nombre}`);
  await arq.goto("/incidencias");
  await expect(arq.getByTestId("bandeja-en-gestion").getByTestId("incidencia").filter({ hasText: problema })).toContainText("En gestión");

  // 3. El contratista la ve asignada y la resuelve con foto: la tarea vuelve a En curso (RF-3, CA-3.2, CA-4.2).
  await con.goto(`/mis-tareas/${tarea.id}`);
  await con.getByRole("link", { name: "Mis incidencias" }).click();
  const asignada = con.getByTestId("bandeja-pendientes").getByTestId("incidencia").filter({ hasText: problema });
  await expect(asignada).toContainText("En gestión");
  await asignada.getByRole("link").click();
  await expect(con).toHaveURL(new RegExp(`${urlIncidencia}$`));
  const resolver = detalleCon.getByRole("region", { name: "Marcar resuelta" });
  // Sin foto ni comentario no se resuelve.
  await resolver.getByRole("button", { name: "Marcar resuelta" }).click();
  await expect(resolver.getByTestId("subir-fotos").getByRole("alert")).toBeVisible();
  await subirFoto(resolver, "con-pegamento.png");
  await resolver.getByLabel("Qué se hizo").fill(solucion);
  await resolver.getByRole("button", { name: "Marcar resuelta" }).click();
  await expect(con.getByRole("status").filter({ hasText: "Marcaste la incidencia resuelta: la tarea vuelve a En curso." })).toBeVisible();
  await expect(detalleCon.getByTestId("estado-incidencia")).toHaveText("Resuelta");
  await expect(detalleCon.getByRole("region", { name: "Fotos de la resolución" }).getByTestId("foto-incidencia")).toHaveCount(1);
  await con.goto(`/mis-tareas/${tarea.id}`);
  await expect(estadoTarea(con)).toHaveText("En curso");
  await expect(con.getByText(/Frenada por una incidencia/)).toHaveCount(0);

  // 4. La Arquitecta la hace visible para el cliente y la cierra con un comentario para él (RF-3, RF-6, CA-6.2).
  await esperarOtraVentana(arq);
  await arq.goto(urlIncidencia);
  await expect(detalleArq.getByTestId("estado-incidencia")).toHaveText("Resuelta");
  await expect(detalleArq.getByTestId("historial-incidencia")).toContainText(solucion);
  await detalleArq.getByRole("checkbox", { name: "Visible para el cliente" }).click(); // controlada: se marca cuando responde la API
  await expect(arq.getByRole("status").filter({ hasText: "Ahora el cliente la ve (sin responsable ni tarea)." })).toBeVisible();
  await expect(detalleArq.getByRole("checkbox", { name: "Visible para el cliente" })).toBeChecked();
  const cerrar = detalleArq.getByRole("region", { name: "Cerrar", exact: true });
  await cerrar.getByLabel("Comentario (opcional)").fill(cierre);
  await cerrar.getByRole("checkbox", { name: "Que lo vea el cliente" }).check();
  await cerrar.getByRole("button", { name: "Cerrar", exact: true }).click();
  await expect(arq.getByRole("status").filter({ hasText: "Incidencia cerrada." })).toBeVisible();
  await expect(detalleArq.getByTestId("estado-incidencia")).toHaveText("Cerrada");
  await expect(detalleArq.getByTestId("historial-incidencia")).toContainText(`${cierre} (lo ve el cliente)`);

  // 5. El cliente hace un reclamo con foto y ve la vista reducida (RF-1, RF-6, CA-1.5, CA-6.5).
  const cli = await nueva();
  await ingresarCliente(cli);
  await cli.goto("/mi-obra/reclamos");
  await expect(cli.getByRole("heading", { level: 1, name: "Reclamos" })).toBeVisible();
  await cli.getByRole("button", { name: "Hacer un reclamo" }).click();
  const formulario = cli.getByRole("region", { name: "Hacer un reclamo" });
  await formulario.getByLabel("Qué pasa").fill(reclamo);
  await subirFoto(formulario, "humedad.png");
  await formulario.getByRole("button", { name: "Enviar el reclamo" }).click();
  await expect(cli.getByRole("status").filter({ hasText: "Recibimos tu reclamo. El estudio lo va a revisar." })).toBeVisible();

  const mio = cli.getByTestId("reclamo").filter({ hasText: reclamo });
  await expect(mio).toContainText("Reclamo del cliente");
  await expect(mio.getByTestId("estado-reclamo")).toHaveText("Recibido: el estudio lo va a revisar");
  await mio.getByRole("button").first().click();
  await expect(mio.getByTestId("detalle-reclamo").getByTestId("foto-incidencia")).toHaveCount(1);

  // La incidencia que compartió el estudio: cerrada, con las fotos y el comentario visible.
  const compartida = cli.getByTestId("reclamo").filter({ hasText: problema });
  await expect(compartida).toContainText("Bloqueo de tarea · te lo compartió el estudio");
  await expect(compartida.getByTestId("estado-reclamo")).toHaveText(/^Cerrado el /);
  await compartida.getByRole("button").first().click();
  const detalleCli = compartida.getByTestId("detalle-reclamo");
  await expect(detalleCli.getByTestId("foto-incidencia")).toHaveCount(2);
  await expect(detalleCli).toContainText(cierre);
  // Nunca responsable, tarea, criticidad ni el comentario interno (CA-6.5).
  for (const r of [mio, compartida]) {
    await expect(r).not.toContainText(contratista!.nombre!);
    await expect(r).not.toContainText(titulo);
    await expect(r).not.toContainText(/Responsable|Criticidad|Alta|Media/);
  }
  await expect(detalleCli).not.toContainText(solucion);

  // 6. La Arquitecta ve el reclamo en la obra, como Media y sin asignar (CA-1.5).
  await arq.goto(`/obras/${obra.id}/incidencias`);
  const delCliente = arq.getByTestId("incidencia").filter({ hasText: reclamo });
  await expect(delCliente).toContainText("Reclamo del cliente");
  await expect(delCliente).toContainText("Media");
  await expect(delCliente).toContainText("Abierta");
  await expect(delCliente).toContainText("Sin asignar");
});
