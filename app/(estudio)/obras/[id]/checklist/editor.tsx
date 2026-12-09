"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { erroresPorCampo, mensajeDeError, pedir } from "@/lib/api/errores";
import type { ItemChecklist } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { agruparPorAmbiente, progresoChecklist } from "@/lib/obras";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

/** CA-4.1: la Arquitecta arma el checklist; el diseñador lo lee. */
export function EditorChecklist() {
  const { api, usuario } = useSesion();
  const { id } = useParams<{ id: string }>();
  const editable = usuario?.perfil === "ARQUITECTA";
  const cargar = useCallback(
    () => pedir<ItemChecklist[]>(api.GET("/obras/{id}/checklist", { params: { path: { id } } })),
    [api, id],
  );
  const { datos, error, cargando, recargar } = useCarga(cargar);
  const [falla, setFalla] = useState<string | null>(null);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;
  const { completos, total } = progresoChecklist(datos);

  async function quitar(itemId: string) {
    setFalla(null);
    try {
      await pedir(api.DELETE("/obras/{id}/checklist/{item}", { params: { path: { id, item: itemId } } }));
      await recargar();
    } catch (e) {
      setFalla(mensajeDeError(e));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="etiqueta text-salvia">
          <Link href={`/obras/${id}`} className="hover:underline">
            Carpeta de obra
          </Link>
        </p>
        <h1 className="font-serif text-4xl">Checklist del cliente</h1>
        <p className="mt-1 text-sm text-tinta/60">
          {total ? `${completos} de ${total} datos cargados por el cliente.` : "Sin ítems."}
        </p>
      </header>
      {falla ? <Aviso>{falla}</Aviso> : null}

      {datos.length ? (
        agruparPorAmbiente(datos).map(([ambiente, items]) => (
          <section key={ambiente} aria-label={ambiente} className="flex flex-col gap-2">
            <h2 className="text-2xl">{ambiente}</h2>
            <ul className="divide-y border-y">
              {items.map((i) => (
                <FilaItem key={i.id} obraId={id} item={i} editable={editable} alQuitar={() => void quitar(i.id)} alCambiar={recargar} />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <EstadoVacio titulo="El checklist está vacío" pista="Agregá lo que el cliente tiene que informar: medidas y modelo de artefactos." />
      )}

      {editable ? <AltaItem obraId={id} alAgregar={recargar} /> : null}
    </div>
  );
}

function FilaItem({
  obraId,
  item,
  editable,
  alQuitar,
  alCambiar,
}: {
  obraId: string;
  item: ItemChecklist;
  editable: boolean;
  alQuitar: () => void;
  alCambiar: () => Promise<void>;
}) {
  const { api } = useSesion();
  const [fecha, setFecha] = useState(item.fechaLimite ?? "");
  const [error, setError] = useState<string | null>(null);

  async function cambiarFecha(valor: string) {
    setFecha(valor);
    setError(null);
    try {
      await pedir(
        api.PATCH("/obras/{id}/checklist/{item}", {
          params: { path: { id: obraId, item: item.id } },
          body: { fechaLimite: valor || null },
        }),
      );
      await alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }

  return (
    <li className="flex flex-col gap-2 py-3" aria-label={item.concepto}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">{item.concepto}</p>
          <p className="text-sm text-tinta/60">
            {item.estado === "COMPLETO"
              ? [item.medidas, item.modelo].filter(Boolean).join(" · ") || "Completo"
              : "Pendiente del cliente"}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {item.foto ? (
            <Boton
              variante="texto"
              onClick={() =>
                void abrirArchivo(() =>
                  api.GET("/obras/{id}/checklist/{item}/foto", {
                    params: { path: { id: obraId, item: item.id } },
                    parseAs: "blob",
                  }),
                ).catch((e) => setError(mensajeDeError(e)))
              }
            >
              Ver foto
            </Boton>
          ) : null}
          {editable ? (
            <>
              <Campo etiqueta="Fecha límite" type="date" value={fecha} onChange={(e) => void cambiarFecha(e.target.value)} />
              {item.estado === "PENDIENTE" ? (
                <Boton variante="secundario" onClick={alQuitar}>
                  Quitar
                </Boton>
              ) : null}
            </>
          ) : (
            <span className="text-sm text-tinta/60">Límite: {diaParaMostrar(item.fechaLimite)}</span>
          )}
        </div>
      </div>
      {error ? <Aviso>{error}</Aviso> : null}
    </li>
  );
}

function AltaItem({ obraId, alAgregar }: { obraId: string; alAgregar: () => Promise<void> }) {
  const { api } = useSesion();
  const [f, setF] = useState({ ambiente: "", concepto: "", fechaLimite: "" });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function agregar() {
    setEnviando(true);
    setError(null);
    try {
      await pedir(
        api.POST("/obras/{id}/checklist", {
          params: { path: { id: obraId } },
          body: {
            id: crypto.randomUUID(),
            ambiente: f.ambiente.trim(),
            concepto: f.concepto.trim(),
            fechaLimite: f.fechaLimite || null,
          },
        }),
      );
      setF({ ...f, concepto: "" });
      setErrores({});
      await alAgregar();
    } catch (e) {
      setErrores(erroresPorCampo(e));
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form
      aria-label="Agregar ítem"
      className="flex flex-col gap-3 border-t pt-6"
      onSubmit={(e) => {
        e.preventDefault();
        void agregar();
      }}
    >
      <h2 className="text-xl">Agregar ítem</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo etiqueta="Ambiente" value={f.ambiente} onChange={(e) => setF({ ...f, ambiente: e.target.value })} error={errores.ambiente} required />
        <Campo etiqueta="Qué falta" placeholder="Heladera" value={f.concepto} onChange={(e) => setF({ ...f, concepto: e.target.value })} error={errores.concepto} required />
        <Campo etiqueta="Fecha límite" type="date" value={f.fechaLimite} onChange={(e) => setF({ ...f, fechaLimite: e.target.value })} />
      </div>
      {error ? <Aviso>{error}</Aviso> : null}
      <div>
        <Boton type="submit" cargando={enviando}>
          Agregar
        </Boton>
      </div>
    </form>
  );
}
