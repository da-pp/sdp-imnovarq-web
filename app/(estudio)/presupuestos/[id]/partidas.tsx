"use client";

import { type FormEvent, useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Seccion } from "@/components/ui/seccion";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Partida, Presupuesto } from "@/lib/api/tipos";
import { nuevoId } from "@/lib/ids";
import { aDecimalApi, montoParaMostrar } from "@/lib/presupuestos";
import { fechaHora } from "@/lib/textos";
import { useSesion } from "@/lib/sesion/sesion";
import { useEditor } from "./contexto";

/** Una línea por viñeta; las vacías no cuentan. */
const lineas = (t: string) =>
  t
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

/** RF-7: partidas con especificación, incluye / no incluye, costo y precio global. */
export function Partidas() {
  const { p, editable } = useEditor();
  const [editando, setEditando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const m = (v: string | null | undefined) => montoParaMostrar(v, p.moneda);

  const terminar = (e: string | null) => {
    setError(e);
    if (!e) setEditando(null);
  };

  return (
    <Seccion titulo="Partidas" descripcion="La instalación puede ir como una partida aparte.">
      <Aviso>{error}</Aviso>
      {p.partidas.length === 0 ? (
        <EstadoVacio compacto titulo="Todavía no hay partidas" pista="Cada partida es un trabajo con su precio global; el cliente elige cuáles acepta." />
      ) : null}
      <ol aria-label="Partidas" className="flex flex-col gap-4">
        {p.partidas.map((x) =>
          editando === x.id ? (
            <li key={x.id}>
              <FormularioPartida partida={x} alTerminar={terminar} alCancelar={() => setEditando(null)} />
            </li>
          ) : (
            <li key={x.id} className="flex flex-col gap-2 border p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h3 className="text-xl">
                  {x.numero}. {x.titulo}
                </h3>
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  {x.estado === "ACEPTADA" ? <span className="etiqueta border px-2 py-0.5">Aceptada</span> : null}
                  {p.estado === "ACEPTADO" && x.estado === "PENDIENTE" ? (
                    <span className="text-tinta/60">Pendiente · vence {fechaHora(x.venceEn)}</span>
                  ) : null}
                  <span className="tabular-nums text-tinta/60">Costo {m(x.costo)}</span>
                  <span className="tabular-nums">Precio {m(x.precio)}</span>
                  {editable ? (
                    <Boton variante="texto" onClick={() => setEditando(x.id)} aria-label={`Editar la partida ${x.titulo}`}>
                      Editar
                    </Boton>
                  ) : null}
                </div>
              </div>
              {x.vinietas.length ? (
                <ul className="list-disc pl-5 text-sm">
                  {x.vinietas.map((v, n) => (
                    <li key={n}>{v}</li>
                  ))}
                </ul>
              ) : null}
              {x.incluye.length || x.noIncluye.length ? (
                <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                  {x.incluye.length ? <p>Incluye: {x.incluye.join(" · ")}</p> : null}
                  {x.noIncluye.length ? <p className="text-tinta/60">No incluye: {x.noIncluye.join(" · ")}</p> : null}
                </div>
              ) : null}
              {p.tipo === "ENCARGO" ? <PlanoDePartida partida={x} alError={setError} /> : null}
            </li>
          ),
        )}
      </ol>
      {editable ? (
        editando === "nueva" ? (
          <FormularioPartida partida={null} alTerminar={terminar} alCancelar={() => setEditando(null)} />
        ) : (
          <Boton variante="secundario" className="self-start" onClick={() => setEditando("nueva")}>
            Agregar partida
          </Boton>
        )
      ) : null}
    </Seccion>
  );
}

function FormularioPartida({
  partida,
  alTerminar,
  alCancelar,
}: {
  partida: Partida | null;
  alTerminar: (error: string | null) => void;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const { p, ejecutar } = useEditor();
  const [d, setD] = useState({
    titulo: partida?.titulo ?? "",
    vinietas: partida?.vinietas.join("\n") ?? "",
    incluye: partida?.incluye.join("\n") ?? "",
    noIncluye: partida?.noIncluye.join("\n") ?? "",
    costo: (partida?.costo ?? "").replace(".", ","),
    precio: (partida?.precio ?? "").replace(".", ","),
  });
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const costo = aDecimalApi(d.costo || "0");
    const precio = aDecimalApi(d.precio);
    if (!costo || !precio) return setError("Ingresá el costo y el precio de la partida.");
    const valores = {
      titulo: d.titulo.trim(),
      vinietas: lineas(d.vinietas),
      incluye: lineas(d.incluye),
      noIncluye: lineas(d.noIncluye),
      costo,
      precio,
    };
    setGuardando(true);
    const r = await ejecutar(() =>
      partida
        ? pedir(api.PATCH("/presupuestos/{id}/partidas/{partidaId}", { params: { path: { id: p.id, partidaId: partida.id } }, body: valores }))
        : pedir(api.POST("/presupuestos/{id}/partidas", { params: { path: { id: p.id } }, body: { ...valores, id: nuevoId() } })),
    );
    setGuardando(false);
    setError(r);
    alTerminar(r);
  }

  async function borrar() {
    if (!partida || !confirm(`¿Quitar la partida «${partida.titulo}»?`)) return;
    alTerminar(
      await ejecutar(() => pedir(api.DELETE("/presupuestos/{id}/partidas/{partidaId}", { params: { path: { id: p.id, partidaId: partida.id } } }))),
    );
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3 border p-4" aria-label={partida ? `Editar ${partida.titulo}` : "Nueva partida"}>
      <Campo etiqueta="Título" value={d.titulo} maxLength={200} required onChange={(e) => setD({ ...d, titulo: e.target.value })} />
      <AreaTexto etiqueta="Especificación (una viñeta por línea)" value={d.vinietas} onChange={(e) => setD({ ...d, vinietas: e.target.value })} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <AreaTexto etiqueta="Incluye (uno por línea)" value={d.incluye} onChange={(e) => setD({ ...d, incluye: e.target.value })} />
        <AreaTexto etiqueta="No incluye (uno por línea)" value={d.noIncluye} onChange={(e) => setD({ ...d, noIncluye: e.target.value })} />
      </div>
      <div className="grid max-w-md grid-cols-2 gap-3">
        <Campo etiqueta="Costo" inputMode="decimal" value={d.costo} onChange={(e) => setD({ ...d, costo: e.target.value })} />
        <Campo etiqueta="Precio global" inputMode="decimal" value={d.precio} required onChange={(e) => setD({ ...d, precio: e.target.value })} />
      </div>
      <Aviso>{error}</Aviso>
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" cargando={guardando}>
          {partida ? "Guardar partida" : "Agregar partida"}
        </Boton>
        <Boton type="button" variante="secundario" onClick={alCancelar}>
          Cancelar
        </Boton>
        {partida ? (
          <Boton type="button" variante="texto" onClick={() => void borrar()}>
            Quitar
          </Boton>
        ) : null}
      </div>
    </form>
  );
}

/**
 * 014 CA-4.1 (N-072): plano de referencia de la partida de un encargo, por tus
 * (`partida-plano`). Se sube, reemplaza y quita en Borrador; se ve siempre.
 */
function PlanoDePartida({ partida, alError }: { partida: Presupuesto["partidas"][number]; alError: (e: string | null) => void }) {
  const { api } = useSesion();
  const { p, editable, recargar, ejecutar } = useEditor();
  const ver = () =>
    void abrirArchivo(() =>
      api.GET("/presupuestos/{id}/partidas/{partidaId}/plano", { params: { path: { id: p.id, partidaId: partida.id } }, parseAs: "blob" }),
    ).catch((e) => alError(mensajeDeError(e)));
  const quitar = async () => {
    if (!confirm(`¿Quitar el plano de «${partida.titulo}»?`)) return;
    alError(await ejecutar(() => pedir(api.DELETE("/presupuestos/{id}/partidas/{partidaId}/plano", { params: { path: { id: p.id, partidaId: partida.id } } }))));
  };
  if (!partida.plano && !editable) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-2 text-sm" data-testid="plano-partida">
      {partida.plano ? (
        <>
          <span className="text-tinta/70">Plano: {partida.plano.nombre}</span>
          <Boton variante="texto" onClick={ver} aria-label={`Ver el plano de ${partida.titulo}`}>
            Ver
          </Boton>
          {editable ? (
            <Boton variante="texto" onClick={() => void quitar()} aria-label={`Quitar el plano de ${partida.titulo}`}>
              Quitar plano
            </Boton>
          ) : null}
        </>
      ) : (
        <span className="text-tinta/60">Sin plano de referencia</span>
      )}
      {editable ? (
        <SubirArchivo
          etiqueta={partida.plano ? "Reemplazar plano" : "Subir plano"}
          destino={{ entidad: "partida-plano", entidadId: partida.id }}
          alSubir={() => void recargar()}
        />
      ) : null}
    </div>
  );
}
