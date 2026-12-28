"use client";

// Spec 009 CA-3.5 y CA-3.6: compras de materiales en lectura, por obra y
// moneda, con el comprobante. Nunca suma pesos con dólares.
import Link from "next/link";
import { useCallback, useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { CompraMaterial } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { textoMonto, totalesPorMoneda } from "@/lib/materiales";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

export function ComprasAdministracion() {
  const { api } = useSesion();
  const [moneda, setMoneda] = useState<"" | "ARS" | "USD">("");
  const [obraId, setObraId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const cargar = useCallback(
    () => pedir<CompraMaterial[]>(api.GET("/compras", { params: { query: { ...(moneda ? { moneda } : {}) } } })),
    [api, moneda],
  );
  const { datos, error: errorCarga, cargando } = useCarga(cargar);
  const obras = [...new Map((datos ?? []).map((c) => [c.obraId, c.obra ?? "Obra"])).entries()];
  const filas = (datos ?? []).filter((c) => !obraId || c.obraId === obraId);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="etiqueta text-salvia">Administración</p>
        <h1 className="font-serif text-4xl">Compras de materiales</h1>
      </header>
      <div className="flex flex-wrap gap-4">
        <Selector
          etiqueta="Obra"
          value={obraId}
          onChange={(e) => setObraId(e.target.value)}
          opciones={[{ valor: "", texto: "Todas" }, ...obras.map(([id, nombre]) => ({ valor: id, texto: nombre }))]}
        />
        <Selector
          etiqueta="Moneda"
          value={moneda}
          onChange={(e) => setMoneda(e.target.value as "" | "ARS" | "USD")}
          opciones={[
            { valor: "", texto: "Todas" },
            { valor: "ARS", texto: "Pesos" },
            { valor: "USD", texto: "Dólares" },
          ]}
        />
      </div>
      {errorCarga ? <Aviso>{errorCarga}</Aviso> : null}
      {error ? <Aviso>{error}</Aviso> : null}
      {cargando && !datos ? <p role="status">Cargando…</p> : null}
      {datos && !filas.length ? <EstadoVacio titulo="Sin compras" pista="Las compras que registra la Arquitecta aparecen acá." /> : null}
      {filas.length ? (
        <>
          <table className="w-full text-left text-sm">
            <thead className="etiqueta text-tinta/60">
              <tr>
                <th className="py-2">Fecha</th>
                <th>Obra</th>
                <th>Proveedor</th>
                <th>Paga</th>
                <th className="text-right">Monto</th>
                <th>
                  <span className="sr-only">Comprobante</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y border-y">
              {filas.map((c) => (
                <tr key={c.id}>
                  <td className="py-2">{diaParaMostrar(c.registradaEn.slice(0, 10))}</td>
                  <td>
                    <Link href={`/obras/${c.obraId}?pestana=MATERIALES`} className="underline underline-offset-4">
                      {c.obra}
                    </Link>
                  </td>
                  <td>{c.proveedor}</td>
                  <td>{c.paga === "CLIENTE" ? "Cliente" : "Estudio"}</td>
                  <td className="text-right tabular-nums">{textoMonto(c.monto, c.moneda)}</td>
                  <td className="text-right">
                    {c.comprobante ? (
                      <Boton
                        variante="texto"
                        onClick={() =>
                          void abrirArchivo(() => api.GET("/materiales/compras/{cid}/comprobante", { params: { path: { cid: c.id } }, parseAs: "blob" })).catch((e) =>
                            setError(mensajeDeError(e)),
                          )
                        }
                      >
                        Comprobante
                      </Boton>
                    ) : (
                      <span className="text-tinta/40">Sin comprobante</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-sm">
            Total: {totalesPorMoneda(filas).map((t) => textoMonto(t.total, t.moneda)).join(" · ")}
          </p>
        </>
      ) : null}
    </div>
  );
}
