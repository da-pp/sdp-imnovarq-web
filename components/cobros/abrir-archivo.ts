import { ErrorApi } from "@/lib/api/errores";

/**
 * Abre en otra pestaña un archivo que la API sirve con sesión (PDF de un
 * recibo, comprobante). La pestaña se abre antes del pedido para que el
 * navegador no la bloquee.
 */
export async function abrirArchivo(
  pedido: () => Promise<{ data?: unknown; response: Response }>,
): Promise<void> {
  const ventana = window.open("", "_blank");
  const r = await pedido();
  if (!r.response.ok || !(r.data instanceof Blob)) {
    ventana?.close();
    throw new ErrorApi({
      status: r.response.status,
      codigo: r.response.status === 404 ? "NO_ENCONTRADO" : undefined,
    });
  }
  const url = URL.createObjectURL(r.data);
  if (ventana) ventana.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
