// Spec 007 (T033, CA-5.1 y CA-5.3): subida de una foto de evidencia. El EXIF
// se lee del original (la compresión lo borra), la foto se comprime y sube
// por tus, que reintenta y retoma. La ubicación viaja solo en los metadatos
// tus: nunca a la consola ni a logs.
import { type DetailedError, Upload } from "tus-js-client";
import { BASE_URL_POR_DEFECTO } from "@/lib/api/cliente";
import { leerExif } from "@/lib/exif";
import { comprimir, tipoParaSubir } from "@/lib/subidas";
import { metadatosFoto, type UbicacionDispositivo } from "@/lib/tareas";

const ENDPOINT = `${BASE_URL_POR_DEFECTO}/archivos/subidas`;

/** Identifica la foto original en esta tarea para retomar su subida (CA-5.1). */
export const huellaFoto = (tareaId: string, f: Pick<File, "name" | "size" | "lastModified">) =>
  `innovarq-foto:${tareaId}:${f.name}:${f.size}:${f.lastModified}`;

/** Ubicación del celular, si la da en pocos segundos; si no, sin ubicación. */
export function ubicacionDispositivo(): Promise<UbicacionDispositivo | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((ok) =>
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ latitud: p.coords.latitude, longitud: p.coords.longitude, precisionM: p.coords.accuracy ?? null }),
      () => ok(null),
      { enableHighAccuracy: true, timeout: 5_000, maximumAge: 60_000 },
    ),
  );
}

export function textoErrorFoto(e: Error): string {
  const status = (e as DetailedError).originalResponse?.getStatus();
  if (status === 413) return "La foto es demasiado grande.";
  if (status === 415) return "Solo fotos JPEG, PNG o WebP.";
  if (status === 403 || status === 401) return "No podés subir fotos a esta tarea ahora.";
  if (status === 409 || status === 422) return "Llegaste al límite de fotos de esta entrega.";
  return "Se cortó la conexión. Reintentá cuando tengas señal.";
}

/** Sube una foto; resuelve con su id cuando el servidor la registró. */
export async function subirFoto(o: {
  archivo: File;
  tareaId: string;
  token: () => string | null;
  ubicacion: UbicacionDispositivo | null;
  alProgresar: (p: number) => void;
}): Promise<string> {
  const tipo = tipoParaSubir(o.archivo.type);
  if (!tipo || !tipo.comprimir) throw new Error("Solo fotos JPEG, PNG o WebP.");
  const exif = o.archivo.type === "image/jpeg" ? leerExif(await o.archivo.slice(0, 128 * 1024).arrayBuffer()) : null;
  const archivo = await comprimir(o.archivo).catch(() => o.archivo);
  const huella = huellaFoto(o.tareaId, o.archivo);
  // Si la misma foto quedó a medias (se cerró o recargó la página), se retoma
  // con su mismo fotoId: la huella sale del original, no del comprimido.
  const previas = await new Upload(archivo, { endpoint: ENDPOINT, fingerprint: async () => huella }).findPreviousUploads().catch(() => []);
  const previa = previas.find((p) => p.metadata?.fotoId);
  const fotoId = previa?.metadata.fotoId ?? crypto.randomUUID();
  const metadata = metadatosFoto({
    tareaId: o.tareaId,
    fotoId,
    nombre: archivo.name,
    tipo: archivo.type,
    exif,
    tomadaDispositivo: o.archivo.lastModified ? new Date(o.archivo.lastModified) : null,
    ubicacion: o.ubicacion,
  });
  await new Promise<void>((ok, mal) => {
    const subida = new Upload(archivo, {
      endpoint: ENDPOINT,
      chunkSize: 5 * 1024 * 1024,
      retryDelays: [0, 2_000, 5_000, 15_000, 30_000],
      metadata,
      fingerprint: async () => huella,
      storeFingerprintForResuming: true,
      removeFingerprintOnSuccess: true,
      onBeforeRequest: (req) => {
        const t = o.token();
        if (t) req.setHeader("Authorization", `Bearer ${t}`);
      },
      onProgress: (enviados, total) => o.alProgresar(total ? enviados / total : 0),
      onError: (e) => mal(new Error(textoErrorFoto(e))),
      onSuccess: () => ok(),
    });
    if (previa) subida.resumeFromPreviousUpload(previa);
    subida.start();
  });
  return fotoId;
}
