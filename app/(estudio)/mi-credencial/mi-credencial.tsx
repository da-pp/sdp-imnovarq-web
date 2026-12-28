"use client";

// Spec 010 RF-6 (CA-6.1, CA-6.2): mi credencial y las de mis ayudantes, para
// mostrarlas en la obra desde el celular.
import { useCallback, useState } from "react";
import { TarjetaCredencial } from "@/components/legajos/credencial";
import { Aviso } from "@/components/ui/aviso";
import { pedir } from "@/lib/api/errores";
import type { MiCredencial as Datos } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

export function MiCredencial() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<Datos>(api.GET("/mi-credencial")), [api]);
  const { datos, error } = useCarga(cargar);
  const [elegida, setElegida] = useState(0);

  if (error) return <Aviso>{error}</Aviso>;
  if (!datos)
    return (
      <p role="status" className="text-sm text-tinta/50">
        Cargando…
      </p>
    );

  const todas = [datos.titular, ...datos.ayudantes];
  const actual = todas[Math.min(elegida, todas.length - 1)];

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <h1 className="font-serif text-4xl">Mi credencial</h1>
      {todas.length > 1 ? (
        <div role="tablist" aria-label="Credenciales" className="flex overflow-x-auto border-b">
          {todas.map((c, i) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={i === elegida}
              onClick={() => setElegida(i)}
              className={`etiqueta min-h-11 shrink-0 px-4 ${i === elegida ? "border-b-2 border-tinta" : "text-tinta/55"}`}
            >
              {i === 0 ? "Yo" : c.nombre}
            </button>
          ))}
        </div>
      ) : null}
      <div role={todas.length > 1 ? "tabpanel" : undefined}>
        <TarjetaCredencial c={actual} />
      </div>
    </div>
  );
}
