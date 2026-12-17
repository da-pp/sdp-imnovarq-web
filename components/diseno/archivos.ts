"use client";
// Spec 008: archivos del diseño. Se piden con la sesión (la API valida el
// alcance) y se muestran como blob; los modelos se bajan (CA-1.4).
import { Upload } from "tus-js-client";
import { useEffect, useState } from "react";
import { BASE_URL_POR_DEFECTO } from "@/lib/api/cliente";
import { useSesion } from "@/lib/sesion/sesion";

const ENDPOINT = `${BASE_URL_POR_DEFECTO}/archivos/subidas`;

/** Blob de un archivo de la versión (o adjunto de su hilo). */
export function useArchivo(versionId: string, archivoId: string | null, miniatura = false) {
  const { api } = useSesion();
  const [estado, setEstado] = useState<{ clave: string; blob: Blob | null; url: string | null } | null>(null);
  const clave = `${versionId}:${archivoId}:${miniatura}`;
  useEffect(() => {
    if (!archivoId) return;
    let vivo = true;
    let u: string | null = null;
    const params = { params: { path: { vid: versionId, archivoId } }, parseAs: "blob" as const };
    void (
      miniatura
        ? api.GET("/diseno/versiones/{vid}/archivos/{archivoId}/miniatura", params)
        : api.GET("/diseno/versiones/{vid}/archivos/{archivoId}", params)
    )
      .then((r) => {
        if (!vivo) return;
        const blob = (r.data as Blob | undefined) ?? null;
        u = blob ? URL.createObjectURL(blob) : null;
        setEstado({ clave, blob, url: u });
      })
      .catch(() => vivo && setEstado({ clave, blob: null, url: null }));
    return () => {
      vivo = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [api, versionId, archivoId, miniatura, clave]);
  return estado?.clave === clave ? estado : null;
}

/** Baja un modelo (DWG, DXF, SKP) con su nombre. */
export function useDescargar() {
  const { api } = useSesion();
  return async (versionId: string, archivo: { id: string; nombre: string }) => {
    const r = await api.GET("/diseno/versiones/{vid}/archivos/{archivoId}", {
      params: { path: { vid: versionId, archivoId: archivo.id } },
      parseAs: "blob",
    });
    if (!r.data) return;
    const url = URL.createObjectURL(r.data as Blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = archivo.nombre;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
}

export function textoErrorSubida(status: number | undefined): string {
  if (status === 413) return "El archivo supera el tamaño máximo.";
  if (status === 415) return "Ese tipo de archivo no se admite.";
  if (status === 403 || status === 401) return "No podés subir archivos acá.";
  if (status === 400) return "Llegaste al límite de archivos de la versión.";
  if (status === 409) return "La versión ya no es un borrador.";
  return "Se cortó la conexión. Reintentá cuando tengas señal.";
}

/**
 * Sube por tus a una versión (`diseno-version`) o como foto de referencia de
 * un hilo (`diseno-adjunto`); retoma si se corta. Resuelve cuando el servidor
 * lo registró.
 */
export function subirArchivoDiseno(o: {
  entidad: "diseno-version" | "diseno-adjunto";
  versionId: string;
  archivo: File;
  tipo: string;
  /** Solo adjuntos: el id que tendrá el archivo (Const. VI). */
  archivoId?: string;
  token: () => string | null;
  alProgresar?: (p: number) => void;
}): Promise<void> {
  // Con el archivoId: una foto de referencia nueva no retoma la subida de otro marcador.
  const huella = `innovarq-diseno:${o.entidad}:${o.versionId}:${o.archivoId ?? ""}:${o.archivo.name}:${o.archivo.size}:${o.archivo.lastModified}`;
  return new Promise((ok, mal) => {
    const subida = new Upload(o.archivo, {
      endpoint: ENDPOINT,
      chunkSize: 5 * 1024 * 1024,
      retryDelays: [0, 2_000, 5_000, 15_000, 30_000],
      metadata: {
        entidad: o.entidad,
        entidadId: o.versionId,
        nombre: o.archivo.name,
        tipo: o.tipo,
        filetype: o.tipo,
        ...(o.archivoId ? { archivoId: o.archivoId } : {}),
      },
      fingerprint: async () => huella,
      storeFingerprintForResuming: true,
      removeFingerprintOnSuccess: true,
      onBeforeRequest: (req) => {
        const t = o.token();
        if (t) req.setHeader("Authorization", `Bearer ${t}`);
      },
      onProgress: (enviados, total) => o.alProgresar?.(total ? enviados / total : 0),
      onError: (e) =>
        mal(
          new Error(
            textoErrorSubida((e as { originalResponse?: { getStatus(): number } }).originalResponse?.getStatus()),
          ),
        ),
      onSuccess: () => ok(),
    });
    void subida
      .findPreviousUploads()
      .then((previas) => {
        if (previas[0]) subida.resumeFromPreviousUpload(previas[0]);
        subida.start();
      })
      .catch(() => subida.start());
  });
}
