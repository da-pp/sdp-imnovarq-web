"use client";

// Spec 014 (CA-2.1, CA-4.1, CA-4.2): las partidas aceptadas del encargo con su
// plano de referencia (descarga con el alcance del rol). Los montos se
// muestran solo si la proyección los trae: costo para la Arquitecta, precio
// para el estudio y el cliente, nada para el Diseñador.
import { useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { mensajeDeError } from "@/lib/api/errores";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

type Partida = { id?: string; numero: number; titulo: string; vinietas: string[]; incluye: string[]; noIncluye: string[]; precio?: string; costo?: string; plano: { archivoId: string; nombre: string } | null };

/** Partidas aceptadas con su plano de referencia; montos solo si la proyección los trae. */
export function PartidasEncargo({ encargoId, partidas, moneda }: { encargoId: string; partidas: Partida[]; moneda?: "ARS" | "USD" }) {
  const { api } = useSesion();
  const [error, setError] = useState<string | null>(null);
  const ver = (archivoId: string) =>
    void abrirArchivo(() => api.GET("/encargos/{id}/archivos/{archivoId}", { params: { path: { id: encargoId, archivoId } }, parseAs: "blob" })).catch(
      (e) => setError(mensajeDeError(e)),
    );
  if (!partidas.length) return <p className="text-sm text-tinta/60">Sin partidas aceptadas.</p>;
  return (
    <>
      {error ? <Aviso>{error}</Aviso> : null}
      <ol aria-label="Partidas del encargo" className="flex flex-col gap-3">
        {partidas.map((x) => (
          <li key={x.numero} className="flex flex-col gap-1 border p-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-base">
                {x.numero}. {x.titulo}
              </span>
              <span className="flex flex-wrap gap-x-4 tabular-nums">
                {x.costo !== undefined ? <span className="text-tinta/60">Costo {montoParaMostrar(x.costo, moneda)}</span> : null}
                {x.precio !== undefined ? <span>Precio {montoParaMostrar(x.precio, moneda)}</span> : null}
              </span>
            </div>
            {x.vinietas.length ? (
              <ul className="list-disc pl-5">
                {x.vinietas.map((v, n) => (
                  <li key={n}>{v}</li>
                ))}
              </ul>
            ) : null}
            {x.incluye.length ? <p>Incluye: {x.incluye.join(" · ")}</p> : null}
            {x.noIncluye.length ? <p className="text-tinta/60">No incluye: {x.noIncluye.join(" · ")}</p> : null}
            {x.plano ? (
              <Boton variante="texto" className="self-start" onClick={() => ver(x.plano!.archivoId)} aria-label={`Ver el plano de ${x.titulo}`}>
                Ver plano ({x.plano.nombre})
              </Boton>
            ) : null}
          </li>
        ))}
      </ol>
    </>
  );
}
