"use client";

// Spec 013: las fotos de productos y opciones no tienen URL pública. Se piden a
// la API con la sesión y se muestran desde un blob: primero la miniatura (que
// puede dar 404 mientras se genera) y, si no está, la foto.
import { useEffect, useState } from "react";

type Pedido = (miniatura: boolean) => Promise<{ data?: unknown; response: Response }>;

export function FotoApi({
  pedido,
  clave,
  miniatura,
  alt,
  className,
}: {
  pedido: Pedido;
  /** Cambia cuando cambia la foto (el archivo). */
  clave: string;
  miniatura: boolean;
  alt: string;
  className?: string;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    let creada: string | null = null;
    (async () => {
      let r = await pedido(miniatura);
      if (miniatura && !r.response.ok) r = await pedido(false);
      if (!vigente || !r.response.ok || !(r.data instanceof Blob)) return;
      creada = URL.createObjectURL(r.data);
      setUrl(creada);
    })().catch(() => undefined);
    return () => {
      vigente = false;
      if (creada) URL.revokeObjectURL(creada);
    };
    // `pedido` cambia en cada render; la foto la identifica `clave`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, miniatura]);

  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- blob local, sin optimizar
    <img src={url} alt={alt} className={`object-cover ${className ?? ""}`} />
  ) : (
    <div role="img" aria-label={alt} className={`bg-tinta/10 ${className ?? ""}`} />
  );
}
