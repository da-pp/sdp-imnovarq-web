"use client";

import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { ItemChecklist, ObraDeLista } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { agruparPorAmbiente, checklistEditable, progresoChecklist, validarCompletado } from "@/lib/obras";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

type Datos = { obra: ObraDeLista; items: ItemChecklist[] }[];

/**
 * CA-4.2, mobile-first: el cliente carga medidas, modelo y una foto de cada
 * artefacto. Sus contactos lo ven pero no lo completan (N-016).
 */
export function MisDatos() {
  const { api, usuario } = useSesion();
  const puedeCompletar = usuario?.perfil === "CLIENTE";
  const cargar = useCallback(async (): Promise<Datos> => {
    const obras = await pedir<ObraDeLista[]>(api.GET("/obras", { params: { query: {} } }));
    return Promise.all(
      obras.map(async (obra) => ({
        obra,
        items: await pedir<ItemChecklist[]>(api.GET("/obras/{id}/checklist", { params: { path: { id: obra.id } } })),
      })),
    );
  }, [api]);
  const { datos, error, cargando, recargar } = useCarga(cargar);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-8">
      <header>
        <p className="etiqueta text-salvia">Mi obra</p>
        <h1 className="font-serif text-4xl">Datos para tu obra</h1>
        <p className="mt-2 text-tinta/70">
          Para diseñar a medida necesitamos las medidas y el modelo de algunos artefactos. Si tenés una foto, sumala.
        </p>
      </header>

      {!datos.length ? (
        <EstadoVacio titulo="Todavía no hay datos para cargar" pista="Cuando tu obra arranque, acá vas a ver lo que necesitamos que nos cuentes." />
      ) : null}

      {datos.map(({ obra, items }) => {
        const { completos, total } = progresoChecklist(items);
        const editable = puedeCompletar && checklistEditable(obra.estado);
        return (
          <section key={obra.id} aria-label={obra.nombre} className="flex flex-col gap-4">
            {datos.length > 1 ? <h2 className="font-serif text-2xl">{obra.nombre}</h2> : null}
            <p className="text-sm text-tinta/60" role="status">
              {total ? (completos === total ? "¡Listo! Ya cargaste todo." : `Cargaste ${completos} de ${total}.`) : "No hay nada para cargar."}
            </p>
            {agruparPorAmbiente(items).map(([ambiente, lista]) => (
              <div key={ambiente} className="flex flex-col gap-3">
                <h3 className="etiqueta text-tinta/60">{ambiente}</h3>
                <ul className="flex flex-col gap-3">
                  {lista.map((i) => (
                    <Tarjeta key={i.id} obraId={obra.id} item={i} editable={editable} alGuardar={recargar} />
                  ))}
                </ul>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}

function Tarjeta({
  obraId,
  item,
  editable,
  alGuardar,
}: {
  obraId: string;
  item: ItemChecklist;
  editable: boolean;
  alGuardar: () => Promise<void>;
}) {
  const { api } = useSesion();
  const [abierta, setAbierta] = useState(false);
  const [medidas, setMedidas] = useState(item.medidas ?? "");
  const [modelo, setModelo] = useState(item.modelo ?? "");
  const [foto, setFoto] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const completo = item.estado === "COMPLETO";

  async function guardar() {
    const falta = validarCompletado({ medidas, modelo });
    if (falta) return setError(falta);
    const formulario = new FormData();
    if (medidas.trim()) formulario.append("medidas", medidas.trim());
    if (modelo.trim()) formulario.append("modelo", modelo.trim());
    if (foto) formulario.append("foto", foto);
    setEnviando(true);
    setError(null);
    try {
      await pedir(
        api.PATCH("/obras/{id}/checklist/{item}/completar", {
          params: { path: { id: obraId, item: item.id } },
          body: formulario as never,
          bodySerializer: (b: unknown) => b as FormData,
        }),
      );
      setAbierta(false);
      await alGuardar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <li className={`flex flex-col gap-3 border p-4 ${completo ? "border-salvia/50" : "border-tinta/20"}`} aria-label={item.concepto}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg">{item.concepto}</p>
          <p className="text-sm text-tinta/60">
            {completo
              ? [item.medidas, item.modelo].filter(Boolean).join(" · ") || "Cargado"
              : item.fechaLimite
                ? `Hasta el ${diaParaMostrar(item.fechaLimite)}`
                : "Pendiente"}
          </p>
        </div>
        <span className={`etiqueta ${completo ? "text-salvia" : "text-tinta/50"}`}>{completo ? "Listo" : "Falta"}</span>
      </div>
      {editable && !abierta ? (
        <Boton variante={completo ? "secundario" : "principal"} onClick={() => setAbierta(true)}>
          {completo ? "Corregir" : "Cargar datos"}
        </Boton>
      ) : null}
      {abierta ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          <Campo etiqueta="Medidas" placeholder="Ancho × profundidad × alto" value={medidas} onChange={(e) => setMedidas(e.target.value)} />
          <Campo etiqueta="Marca y modelo" value={modelo} onChange={(e) => setModelo(e.target.value)} />
          <label className="flex flex-col gap-1">
            <span className="etiqueta text-tinta/60">Foto (opcional)</span>
            <input type="file" accept="image/*" capture="environment" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
          </label>
          {error ? <Aviso>{error}</Aviso> : null}
          <div className="flex gap-3">
            <Boton type="submit" cargando={enviando}>
              Guardar
            </Boton>
            <Boton type="button" variante="texto" onClick={() => setAbierta(false)}>
              Cancelar
            </Boton>
          </div>
        </form>
      ) : null}
    </li>
  );
}
