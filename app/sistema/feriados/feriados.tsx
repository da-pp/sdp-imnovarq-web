"use client";

import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Feriado } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

/**
 * RF-2 (CA-2.4): el calendario de feriados. Cada cambio recalcula los
 * cronogramas de las obras activas y avisa si deja choques de contratistas.
 */
export function Feriados() {
  const { api } = useSesion();
  const [anio, setAnio] = useState(() => new Date().getFullYear());
  const cargar = useCallback(
    () => pedir<Feriado[]>(api.GET("/feriados", { params: { query: { anio } } })),
    [api, anio],
  );
  const { datos, error, recargar } = useCarga(cargar);
  const [fecha, setFecha] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [editando, setEditando] = useState<string | null>(null);
  const [edicion, setEdicion] = useState({ fecha: "", descripcion: "" });
  const [aviso, setAviso] = useState<{ tipo: "error" | "exito"; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  async function hacer(clave: string, accion: () => Promise<unknown>, exito: string) {
    setOcupado(clave);
    setAviso(null);
    try {
      await accion();
      setAviso({ tipo: "exito", texto: `${exito} Los cronogramas activos se recalculan solos.` });
      await recargar();
      return true;
    } catch (e) {
      setAviso({ tipo: "error", texto: mensajeDeError(e) });
      return false;
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="etiqueta text-salvia">Sistema</p>
          <h1 className="font-serif text-4xl">Feriados</h1>
        </div>
        <nav aria-label="Años" className="flex items-center gap-2">
          <Boton variante="secundario" onClick={() => setAnio(anio - 1)} aria-label="Año anterior">
            ←
          </Boton>
          <p className="min-w-16 text-center">{anio}</p>
          <Boton variante="secundario" onClick={() => setAnio(anio + 1)} aria-label="Año siguiente">
            →
          </Boton>
        </nav>
      </header>

      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!fecha || !descripcion.trim()) return;
          const ok = await hacer(
            "alta",
            () => pedir(api.POST("/feriados", { body: { fecha, descripcion: descripcion.trim() } })),
            "Feriado agregado.",
          );
          if (ok) {
            setFecha("");
            setDescripcion("");
          }
        }}
      >
        <Campo etiqueta="Fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
        <Campo etiqueta="Descripción" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} required />
        <Boton type="submit" cargando={ocupado === "alta"}>
          Agregar feriado
        </Boton>
      </form>

      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}
      {error ? <Aviso>{error}</Aviso> : null}
      {datos && !datos.length ? <EstadoVacio titulo={`Sin feriados en ${anio}`} pista="Agregalos con el formulario." /> : null}
      {datos?.length ? (
        <ul className="divide-y border-y">
          {datos.map((f) =>
            editando === f.fecha ? (
              <li key={f.fecha}>
                <form
                  className="flex flex-wrap items-end gap-3 py-3"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await hacer(
                      f.fecha,
                      () =>
                        pedir(
                          api.PATCH("/feriados/{fecha}", {
                            params: { path: { fecha: f.fecha } },
                            body: {
                              ...(edicion.fecha !== f.fecha ? { fecha: edicion.fecha } : {}),
                              ...(edicion.descripcion.trim() !== f.descripcion ? { descripcion: edicion.descripcion.trim() } : {}),
                            },
                          }),
                        ),
                      "Feriado actualizado.",
                    );
                    if (ok) setEditando(null);
                  }}
                >
                  <Campo etiqueta="Fecha" type="date" value={edicion.fecha} onChange={(e) => setEdicion({ ...edicion, fecha: e.target.value })} />
                  <Campo
                    etiqueta="Descripción"
                    value={edicion.descripcion}
                    onChange={(e) => setEdicion({ ...edicion, descripcion: e.target.value })}
                  />
                  <Boton type="submit" cargando={ocupado === f.fecha}>
                    Guardar
                  </Boton>
                  <Boton type="button" variante="texto" onClick={() => setEditando(null)}>
                    Cancelar
                  </Boton>
                </form>
              </li>
            ) : (
              <li key={f.fecha} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span>
                  <span className="font-medium">{diaParaMostrar(f.fecha)}</span> · {f.descripcion}
                </span>
                <span className="flex gap-2">
                  <Boton
                    variante="texto"
                    onClick={() => {
                      setEditando(f.fecha);
                      setEdicion({ fecha: f.fecha, descripcion: f.descripcion });
                    }}
                    aria-label={`Editar ${f.descripcion}`}
                  >
                    Editar
                  </Boton>
                  <Boton
                    variante="texto"
                    cargando={ocupado === `baja-${f.fecha}`}
                    aria-label={`Quitar ${f.descripcion}`}
                    onClick={() =>
                      hacer(
                        `baja-${f.fecha}`,
                        () => pedir(api.DELETE("/feriados/{fecha}", { params: { path: { fecha: f.fecha } } })),
                        "Feriado quitado.",
                      )
                    }
                  >
                    Quitar
                  </Boton>
                </span>
              </li>
            ),
          )}
        </ul>
      ) : null}
    </div>
  );
}
