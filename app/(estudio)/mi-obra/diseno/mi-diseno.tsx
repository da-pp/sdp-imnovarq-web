"use client";

import Link from "next/link";
import { useCallback } from "react";
import { Diseno } from "@/components/diseno/diseno";
import { Aviso } from "@/components/ui/aviso";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { CarpetaObra, ObraDeLista } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

/** Spec 008 (T023): el cliente mira, marca y aprueba el diseño desde el celular. */
export function MiDiseno() {
  const { api } = useSesion();
  const cargar = useCallback(async (): Promise<CarpetaObra[]> => {
    const obras = await pedir<ObraDeLista[]>(api.GET("/obras", { params: { query: {} } }));
    return Promise.all(
      obras.map((o) => pedir<CarpetaObra>(api.GET("/obras/{id}", { params: { path: { id: o.id } } }))),
    );
  }, [api]);
  const { datos, error, cargando } = useCarga(cargar);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;
  const conDiseno = datos.map((c) => c.obra).filter((o) => o.tieneDiseno);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
      <header>
        <p className="etiqueta text-salvia">
          <Link href="/mi-obra" className="hover:underline">
            Mi obra
          </Link>
        </p>
        <h1 className="font-serif text-4xl">Diseño</h1>
      </header>
      {!conDiseno.length ? (
        <EstadoVacio titulo="Tu obra no tiene diseño" pista="Si contrataste el diseño, lo vas a ver acá." />
      ) : null}
      {conDiseno.map((o) => (
        <section key={o.id} aria-label={o.nombre} className="flex flex-col gap-4">
          {conDiseno.length > 1 ? <h2 className="font-serif text-2xl">{o.nombre}</h2> : null}
          <Diseno obraId={o.id} />
        </section>
      ))}
    </div>
  );
}
