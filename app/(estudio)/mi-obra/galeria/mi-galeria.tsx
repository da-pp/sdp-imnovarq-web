"use client";

import Link from "next/link";
import { useCallback } from "react";
import { GaleriaObra } from "@/components/obras/galeria";
import { Aviso } from "@/components/ui/aviso";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { ObraDeLista } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

/** RF-10: las fotos publicadas de las obras del cliente (y su contacto). */
export function MiGaleria() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<ObraDeLista[]>(api.GET("/obras", { params: { query: {} } })), [api]);
  const { datos, error, cargando } = useCarga(cargar);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      <header>
        <p className="etiqueta text-salvia">
          <Link href="/mi-obra" className="hover:underline">
            Mi obra
          </Link>
        </p>
        <h1 className="font-serif text-4xl">Fotos</h1>
      </header>
      {!datos.length ? <EstadoVacio titulo="Todavía no hay una obra en marcha" pista="Cuando empiece tu obra, acá vas a ver sus fotos." /> : null}
      {datos.map((o) => (
        <section key={o.id} aria-label={o.nombre} className="flex flex-col gap-4">
          {datos.length > 1 ? <h2 className="font-serif text-2xl">{o.nombre}</h2> : null}
          <GaleriaObra obraId={o.id} />
        </section>
      ))}
    </div>
  );
}
