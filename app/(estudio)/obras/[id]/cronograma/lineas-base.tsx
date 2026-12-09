"use client";

import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto } from "@/components/ui/campo";
import { Seccion } from "@/components/ui/seccion";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Cronograma, EstadoObra, LineaBase } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { NOMBRE_LINEA_BASE } from "@/lib/cronograma";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

type Props = { obraId: string; obraEstado: EstadoObra; gantt: Cronograma; alCambiar: () => Promise<void> };

/** RF-7 y RF-9: historial de líneas base, alta por adicional y aprobación de hitos. */
export function LineasBase({ obraId, obraEstado, gantt, alCambiar }: Props) {
  const { api } = useSesion();
  const path = { params: { path: { id: obraId } } };
  const cargar = useCallback(
    () => pedir<LineaBase[]>(api.GET("/obras/{id}/cronograma/lineas-base", { params: { path: { id: obraId } } })),
    [api, obraId],
  );
  const { datos, error, recargar } = useCarga(cargar);
  const [motivo, setMotivo] = useState("");
  const [aviso, setAviso] = useState<{ tipo: "error" | "exito"; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const enCurso = obraEstado === "EN_CURSO";

  const hitos = [
    ...gantt.etapas.flatMap((e) => (e.hito ? [{ ...e.hito, de: `Etapa ${e.nombre}` }] : [])),
    ...gantt.tareas.flatMap((t) => (t.hito ? [{ ...t.hito, de: t.titulo, fecha: t.fin }] : [])),
  ];

  async function hacer(clave: string, accion: () => Promise<unknown>, exito: string) {
    setOcupado(clave);
    setAviso(null);
    try {
      await accion();
      setAviso({ tipo: "exito", texto: exito });
      await Promise.all([recargar(), alCambiar()]);
    } catch (e) {
      setAviso({ tipo: "error", texto: mensajeDeError(e) });
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Seccion titulo="Hitos" descripcion="Al aprobar un hito se habilita su cuota y se avisa al cliente.">
        {hitos.length ? (
          <ul className="flex flex-col gap-2">
            {hitos.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                <span>
                  <span className="font-medium">{h.nombre}</span>
                  <span className="block text-xs text-tinta/60">
                    {h.de}
                    {h.cuotaId ? " · con cuota" : ""}
                    {h.aprobadoEn ? ` · aprobado el ${fechaHora(h.aprobadoEn)}` : ""}
                  </span>
                </span>
                {!h.aprobadoEn && enCurso ? (
                  <Boton
                    variante="secundario"
                    cargando={ocupado === h.id}
                    onClick={() =>
                      hacer(
                        h.id,
                        () =>
                          pedir(
                            api.POST("/obras/{id}/cronograma/hitos/{hitoId}/aprobar", {
                              params: { path: { id: obraId, hitoId: h.id } },
                            }),
                          ),
                        `Hito «${h.nombre}» aprobado.`,
                      )
                    }
                  >
                    Aprobar
                  </Boton>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-tinta/60">Sin hitos. Marcalos desde el panel de cada tarea.</p>
        )}
        {!enCurso && hitos.some((h) => !h.aprobadoEn) ? (
          <p className="text-xs text-tinta/60">Los hitos se aprueban con la obra en curso.</p>
        ) : null}
      </Seccion>

      <Seccion titulo="Líneas base" descripcion="La planificación congelada contra la que se mide el desvío.">
        {error ? <Aviso>{error}</Aviso> : null}
        {datos?.length ? (
          <ol className="flex flex-col gap-2">
            {datos.map((l) => (
              <li key={l.id} className="border-b pb-2 text-sm">
                <span className="font-medium">
                  N.º {l.numero} · {NOMBRE_LINEA_BASE[l.tipo]}
                </span>
                <span className="block text-xs text-tinta/60">
                  {fechaHora(l.fecha)} · fin {diaParaMostrar(l.finEstimado)} · {l.motivo}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-tinta/60">Se congela la primera al iniciar la obra.</p>
        )}
        {enCurso ? (
          <form
            className="mt-2 flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (motivo.trim().length < 3) return;
              void hacer(
                "linea",
                () => pedir(api.POST("/obras/{id}/cronograma/lineas-base", { ...path, body: { motivo: motivo.trim() } })),
                "Nueva línea base guardada.",
              ).then(() => setMotivo(""));
            }}
          >
            <AreaTexto
              etiqueta="Nueva línea base por un adicional (motivo)"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              rows={2}
            />
            <Boton variante="secundario" type="submit" cargando={ocupado === "linea"} disabled={motivo.trim().length < 3}>
              Congelar línea base
            </Boton>
          </form>
        ) : null}
        {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}
      </Seccion>
    </div>
  );
}
