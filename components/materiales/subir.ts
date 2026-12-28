// Spec 009 (CA-4.1, CA-3.6, CA-7.1): subida tus de fotos de recepción,
// comprobantes y facturas. El id lo genera el cliente: si se corta, la misma
// subida se retoma con el mismo id. Las imágenes se comprimen; sin ubicación.
import { type DetailedError, Upload } from "tus-js-client";
import { BASE_URL_POR_DEFECTO } from "@/lib/api/cliente";
import { admitidoEn, comprimir, type DestinoConId, metadatosMateriales, soloImagenes } from "@/lib/subidas";

const ENDPOINT = `${BASE_URL_POR_DEFECTO}/archivos/subidas`;

function textoError(e: Error, entidad: DestinoConId["entidad"]): string {
  const status = (e as DetailedError).originalResponse?.getStatus();
  if (status === 413) return "El archivo es demasiado grande.";
  if (status === 415) return "Ese tipo de archivo no se admite.";
  if (status === 403 || status === 401) return "No podés subir archivos acá ahora.";
  if (status === 409 || status === 422)
    return entidad === "entrega-foto"
      ? "Llegaste al límite de fotos de esta entrega."
      : entidad === "catalogo-producto-foto"
        ? "El producto ya tiene 8 fotos: quitá una para subir otra."
        : "No se pudo registrar el archivo. Probá de nuevo.";
  return "Se cortó la conexión. Reintentá cuando tengas señal.";
}

/** Sube el archivo (009 y 010); resuelve con su id cuando el servidor lo registró. */
export async function subirArchivoMateriales(o: {
  archivo: File;
  destino: DestinoConId;
  token: () => string | null;
  alProgresar?: (p: number) => void;
}): Promise<string> {
  if (!admitidoEn(o.destino.entidad, o.archivo.type))
    throw new Error(soloImagenes(o.destino.entidad) ? "Solo fotos JPEG, PNG o WebP." : "Solo imágenes o PDF.");
  const archivo = o.archivo.type.startsWith("image/") ? await comprimir(o.archivo).catch(() => o.archivo) : o.archivo;
  const huella = `innovarq-${o.destino.entidad}:${o.destino.entidadId}:${o.archivo.name}:${o.archivo.size}:${o.archivo.lastModified}`;
  const previas = await new Upload(archivo, { endpoint: ENDPOINT, fingerprint: async () => huella }).findPreviousUploads().catch(() => []);
  const previa = previas.find((p) => p.metadata?.archivoId);
  const archivoId = previa?.metadata.archivoId ?? crypto.randomUUID();
  await new Promise<void>((ok, mal) => {
    const subida = new Upload(archivo, {
      endpoint: ENDPOINT,
      chunkSize: 5 * 1024 * 1024,
      retryDelays: [0, 2_000, 5_000, 15_000, 30_000],
      metadata: metadatosMateriales({ ...o.destino, archivoId, nombre: archivo.name, tipo: archivo.type }),
      fingerprint: async () => huella,
      storeFingerprintForResuming: true,
      removeFingerprintOnSuccess: true,
      onBeforeRequest: (req) => {
        const t = o.token();
        if (t) req.setHeader("Authorization", `Bearer ${t}`);
      },
      onProgress: (enviados, total) => o.alProgresar?.(total ? enviados / total : 0),
      onError: (e) => mal(new Error(textoError(e, o.destino.entidad))),
      onSuccess: () => ok(),
    });
    if (previa) subida.resumeFromPreviousUpload(previa);
    subida.start();
  });
  return archivoId;
}
