"use client";

import { type FormEvent, useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Clausula } from "@/lib/api/tipos";
import { nuevoId } from "@/lib/ids";
import { VARIABLES_CLAUSULA, variablesDesconocidas } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

/** RF-4: biblioteca de cláusulas con variables. Cambiarla no toca presupuestos ya armados (CA-4.3). */
export function Clausulas() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<Clausula[]>(api.GET("/clausulas")), [api]);
  const { datos, error, recargar } = useCarga(cargar);
  const [editando, setEditando] = useState<string | null>(null);

  if (error) return <Aviso>{error}</Aviso>;
  if (!datos)
    return (
      <p role="status" className="text-sm text-tinta/50">
        Cargando…
      </p>
    );

  const alGuardar = async () => {
    setEditando(null);
    await recargar();
  };

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <p className="text-sm text-tinta/60">
        Variables disponibles: {VARIABLES_CLAUSULA.map((v) => `{${v}}`).join(", ")}. Se completan en cada presupuesto.
      </p>
      {datos.length === 0 ? (
        <EstadoVacio titulo="Todavía no hay cláusulas" pista="Cargá las condiciones que suelen ir en tus presupuestos." />
      ) : (
        <ol aria-label="Cláusulas" className="divide-y border-y">
          {datos.map((c) => (
            <li key={c.id} className="py-4">
              {editando === c.id ? (
                <FormularioClausula clausula={c} alGuardar={alGuardar} alCancelar={() => setEditando(null)} />
              ) : (
                <div className="flex flex-col gap-1">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-lg">{c.titulo}</h3>
                    <Boton variante="texto" onClick={() => setEditando(c.id)} aria-label={`Editar ${c.titulo}`}>
                      Editar
                    </Boton>
                  </div>
                  <p className="whitespace-pre-line text-sm text-tinta/70">{c.texto}</p>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {editando === "nueva" ? (
        <FormularioClausula clausula={null} orden={datos.length} alGuardar={alGuardar} alCancelar={() => setEditando(null)} />
      ) : (
        <Boton variante="secundario" className="self-start" onClick={() => setEditando("nueva")}>
          Nueva cláusula
        </Boton>
      )}
    </div>
  );
}

function FormularioClausula({
  clausula,
  orden = 0,
  alGuardar,
  alCancelar,
}: {
  clausula: Clausula | null;
  orden?: number;
  alGuardar: () => Promise<void>;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const [id] = useState(() => nuevoId());
  const [titulo, setTitulo] = useState(clausula?.titulo ?? "");
  const [texto, setTexto] = useState(clausula?.texto ?? "");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const desconocidas = variablesDesconocidas(texto);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      const cuerpo = { titulo: titulo.trim(), texto: texto.trim() };
      if (clausula) await pedir(api.PATCH("/clausulas/{id}", { params: { path: { id: clausula.id } }, body: cuerpo }));
      else await pedir(api.POST("/clausulas", { body: { ...cuerpo, orden, id } }));
      await alGuardar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3" aria-label={clausula ? `Editar ${clausula.titulo}` : "Nueva cláusula"}>
      <Campo etiqueta="Título" value={titulo} maxLength={200} required onChange={(e) => setTitulo(e.target.value)} />
      <AreaTexto
        etiqueta="Texto"
        rows={5}
        value={texto}
        maxLength={5000}
        required
        error={desconocidas.length ? `Variables que no existen: ${desconocidas.map((v) => `{${v}}`).join(", ")}` : undefined}
        onChange={(e) => setTexto(e.target.value)}
      />
      <Aviso>{error}</Aviso>
      <div className="flex gap-3">
        <Boton type="submit" cargando={guardando} disabled={desconocidas.length > 0}>
          Guardar
        </Boton>
        <Boton type="button" variante="secundario" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}
