"use client";

// Spec 010: la foto del legajo o de un ayudante no tiene URL pública para el
// estudio: se pide con la sesión y se muestra desde un blob. Sin foto, las
// iniciales.
import { useEffect, useState } from "react";
import { iniciales } from "@/lib/legajos";
import { useSesion } from "@/lib/sesion/sesion";

type Origen = { legajoId: string; ayudanteId?: string };

export function FotoLegajo({
  origen,
  nombre,
  tieneFoto,
  version = 0,
  className = "size-20",
}: {
  origen: Origen;
  nombre: string;
  tieneFoto: boolean;
  /** Cambia cuando se sube otra foto, para volver a pedirla. */
  version?: number;
  className?: string;
}) {
  const { api } = useSesion();
  const [url, setUrl] = useState<string | null>(null);
  const { legajoId, ayudanteId } = origen;

  useEffect(() => {
    if (!tieneFoto) return;
    let vigente = true;
    let creada: string | null = null;
    (async () => {
      const r = ayudanteId
        ? await api.GET("/legajos/{id}/ayudantes/{aid}/foto", { params: { path: { id: legajoId, aid: ayudanteId } }, parseAs: "blob" })
        : await api.GET("/legajos/{id}/foto", { params: { path: { id: legajoId } }, parseAs: "blob" });
      if (!vigente || !r.response.ok || !(r.data instanceof Blob)) return;
      creada = URL.createObjectURL(r.data);
      setUrl(creada);
    })().catch(() => undefined);
    return () => {
      vigente = false;
      if (creada) URL.revokeObjectURL(creada);
    };
  }, [api, legajoId, ayudanteId, tieneFoto, version]);

  if (tieneFoto && url)
    // eslint-disable-next-line @next/next/no-img-element -- blob local, sin optimizar
    return <img src={url} alt={`Foto de ${nombre}`} className={`shrink-0 object-cover ${className}`} />;
  return <Iniciales nombre={nombre} className={className} />;
}

export function Iniciales({ nombre, className = "size-20" }: { nombre: string; className?: string }) {
  return (
    <div role="img" aria-label={`Sin foto de ${nombre}`} className={`flex shrink-0 items-center justify-center bg-tinta/10 font-serif text-2xl ${className}`}>
      {iniciales(nombre)}
    </div>
  );
}
