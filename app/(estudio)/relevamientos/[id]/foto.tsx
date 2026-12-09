"use client";

import { useEffect, useState } from "react";
import type { Archivo } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";

/**
 * Las fotos no tienen URL pública: se piden a la API con la sesión (CA-5.3) y
 * se muestran desde un blob. Primero la miniatura; si todavía no está, la foto.
 */
export function FotoProtegida({ archivo, className }: { archivo: Archivo; className?: string }) {
  const { api } = useSesion();
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    let creada: string | null = null;
    const params = { path: { id: archivo.id } };
    (async () => {
      const intento = archivo.miniatura
        ? await api.GET("/archivos/{id}/miniatura", { params, parseAs: "blob" })
        : await api.GET("/archivos/{id}", { params, parseAs: "blob" });
      if (!vigente || !intento.response.ok || !(intento.data instanceof Blob)) return;
      creada = URL.createObjectURL(intento.data);
      setUrl(creada);
    })().catch(() => undefined);
    return () => {
      vigente = false;
      if (creada) URL.revokeObjectURL(creada);
    };
  }, [api, archivo.id, archivo.miniatura]);

  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- blob local, sin optimizar
    <img src={url} alt={archivo.nombre} className={`object-cover ${className ?? ""}`} />
  ) : (
    <div role="img" aria-label={archivo.nombre} className={`animate-pulse bg-tinta/10 ${className ?? ""}`} />
  );
}

/** Abre el archivo (PDF, plano) en otra pestaña desde un blob. */
export function useAbrirArchivo() {
  const { api } = useSesion();
  return async (archivo: Archivo) => {
    const ventana = window.open("", "_blank");
    const r = await api.GET("/archivos/{id}", { params: { path: { id: archivo.id } }, parseAs: "blob" });
    if (!r.response.ok || !(r.data instanceof Blob)) return ventana?.close();
    const url = URL.createObjectURL(r.data);
    if (ventana) ventana.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
}
