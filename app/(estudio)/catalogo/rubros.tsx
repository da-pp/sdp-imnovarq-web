"use client";

import { type FormEvent, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Rubro } from "@/lib/api/tipos";
import { nuevoId } from "@/lib/ids";
import { useSesion } from "@/lib/sesion/sesion";

/** CA-1.2: rubros con su etapa por defecto para el cliente. */
export function Rubros({ rubros, alCambiar }: { rubros: Rubro[]; alCambiar: () => Promise<void> }) {
  const [editando, setEditando] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <ul aria-label="Rubros" className="divide-y border-y">
        {rubros.map((r) =>
          editando === r.id ? (
            <li key={r.id} className="py-3">
              <FormularioRubro
                rubro={r}
                alGuardar={async () => {
                  setEditando(null);
                  await alCambiar();
                }}
                alCancelar={() => setEditando(null)}
              />
            </li>
          ) : (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {r.nombre} <span className="text-sm text-tinta/55">· etapa {r.etapaDefecto}</span>
              </span>
              <Boton variante="texto" onClick={() => setEditando(r.id)} aria-label={`Editar el rubro ${r.nombre}`}>
                Editar
              </Boton>
            </li>
          ),
        )}
      </ul>
      {editando === "nuevo" ? (
        <FormularioRubro
          rubro={null}
          orden={rubros.length}
          alGuardar={async () => {
            setEditando(null);
            await alCambiar();
          }}
          alCancelar={() => setEditando(null)}
        />
      ) : (
        <Boton variante="secundario" className="self-start" onClick={() => setEditando("nuevo")}>
          Nuevo rubro
        </Boton>
      )}
    </div>
  );
}

function FormularioRubro({
  rubro,
  orden = 0,
  alGuardar,
  alCancelar,
}: {
  rubro: Rubro | null;
  orden?: number;
  alGuardar: () => Promise<void>;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const [id] = useState(() => nuevoId());
  const [nombre, setNombre] = useState(rubro?.nombre ?? "");
  const [etapa, setEtapa] = useState(rubro?.etapaDefecto ?? "");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      const cuerpo = { nombre: nombre.trim(), etapaDefecto: etapa.trim() };
      if (rubro) await pedir(api.PATCH("/rubros/{id}", { params: { path: { id: rubro.id } }, body: cuerpo }));
      else await pedir(api.POST("/rubros", { body: { ...cuerpo, orden, id } }));
      await alGuardar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3" aria-label={rubro ? `Editar ${rubro.nombre}` : "Nuevo rubro"}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Campo etiqueta="Nombre" value={nombre} maxLength={100} required onChange={(e) => setNombre(e.target.value)} />
        <Campo
          etiqueta="Etapa por defecto"
          value={etapa}
          maxLength={100}
          required
          ayuda="Cómo lo verá el cliente en el avance de obra"
          onChange={(e) => setEtapa(e.target.value)}
        />
      </div>
      <Aviso>{error}</Aviso>
      <div className="flex gap-3">
        <Boton type="submit" cargando={guardando}>
          Guardar
        </Boton>
        <Boton type="button" variante="secundario" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}
