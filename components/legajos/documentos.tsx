"use client";

// Spec 010 CA-1.2 y CA-2.1: documentación con archivo y vencimiento. Un
// documento nuevo pasa a ser el actual de esa persona y ese tipo; el anterior
// queda guardado. La Arquitecta ve tipo y vencimiento, sin archivo (H11).
import { useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Seccion } from "@/components/ui/seccion";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Legajo, LegajoCompleto, TipoDocumentoLegajo } from "@/lib/api/tipos";
import { nuevoId } from "@/lib/ids";
import { esLegajoCompleto, NOMBRE_DOCUMENTO, textoVencimiento, TIPOS_DOCUMENTO } from "@/lib/legajos";
import { useSesion } from "@/lib/sesion/sesion";
import { SubirArchivo } from "./archivo";

/** Subir el archivo y elegir el vencimiento; registra el documento al confirmar. */
export function CargarDocumento({
  legajoId,
  tipo,
  ayudanteId,
  alCargar,
}: {
  legajoId: string;
  tipo: TipoDocumentoLegajo;
  ayudanteId?: string;
  alCargar: (l: LegajoCompleto) => void;
}) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [archivo, setArchivo] = useState<{ id: string; nombre: string } | null>(null);
  const [vencimiento, setVencimiento] = useState("");
  const [id, setId] = useState(nuevoId);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!abierto)
    return (
      <Boton variante="secundario" onClick={() => setAbierto(true)}>
        {ayudanteId ? "Cargar ART" : `Cargar ${tipo === "ART" ? "ART" : tipo === "SEGURO_RC" ? "seguro" : "certificado"}`}
      </Boton>
    );

  const falta = !archivo ? "Subí el archivo." : !vencimiento ? "Elegí la fecha de vencimiento." : null;

  async function guardar() {
    if (!archivo || !vencimiento) return;
    setGuardando(true);
    setError(null);
    try {
      const l = await pedir<LegajoCompleto>(
        api.POST("/legajos/{id}/documentos", {
          params: { path: { id: legajoId } },
          body: { id, tipo, archivoId: archivo.id, vencimiento, ...(ayudanteId ? { ayudanteId } : {}) },
        }),
      );
      setAbierto(false);
      setArchivo(null);
      setVencimiento("");
      setId(nuevoId());
      alCargar(l);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 border-l-2 border-salvia pl-4">
      {archivo ? (
        <p className="text-sm">Archivo listo: {archivo.nombre}</p>
      ) : (
        <SubirArchivo etiqueta="Elegir archivo (foto o PDF)" destino={{ entidad: "legajo-documento", entidadId: legajoId }} alSubir={(aid, nombre) => setArchivo({ id: aid, nombre })} />
      )}
      <Campo etiqueta="Vence el" type="date" value={vencimiento} onChange={(e) => setVencimiento(e.target.value)} ayuda="Vale hasta ese día inclusive." />
      <Aviso>{error}</Aviso>
      {falta ? <p className="text-sm text-tinta/60">{falta}</p> : null}
      <div className="flex gap-3">
        <Boton disabled={!!falta} cargando={guardando} onClick={() => void guardar()}>
          Guardar documento
        </Boton>
        <Boton variante="texto" onClick={() => setAbierto(false)}>
          Cancelar
        </Boton>
      </div>
    </div>
  );
}

/** Documentación del contratista (los diseñadores no tienen, CA-1.4). */
export function SeccionDocumentos({ l, editable, alCargar }: { l: Legajo; editable: boolean; alCargar: (l: LegajoCompleto) => void }) {
  const { api } = useSesion();
  const [error, setError] = useState<string | null>(null);
  if (l.usuario.perfil !== "CONTRATISTA") return null;
  return (
    <Seccion titulo="Documentación" descripcion="ART o accidentes personales, seguro de responsabilidad civil y certificado de antecedentes.">
      <Aviso>{error}</Aviso>
      <ul className="flex flex-col divide-y border-y">
        {TIPOS_DOCUMENTO.map((tipo) => {
          const d = l.documentos.find((x) => x.tipo === tipo);
          const archivo = esLegajoCompleto(l) ? l.documentos.find((x) => x.tipo === tipo)?.archivo : undefined;
          return (
            <li key={tipo} className="flex flex-col gap-2 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">{NOMBRE_DOCUMENTO[tipo]}</p>
                {d ? (
                  <p className={d.vigente ? "text-sm" : "etiqueta bg-tinta px-2 py-0.5 text-marfil"}>{textoVencimiento(d)}</p>
                ) : (
                  <p className="etiqueta border border-dashed border-tinta/40 px-2 py-0.5 text-tinta/60">Sin cargar</p>
                )}
              </div>
              {d && archivo ? (
                <Boton
                  variante="texto"
                  className="self-start"
                  onClick={() =>
                    void abrirArchivo(() =>
                      api.GET("/legajos/{id}/documentos/{docId}/archivo", { params: { path: { id: l.id, docId: d.id } }, parseAs: "blob" }),
                    ).catch((e) => setError(mensajeDeError(e)))
                  }
                >
                  Ver {archivo.nombre}
                </Boton>
              ) : null}
              {editable ? <CargarDocumento legajoId={l.id} tipo={tipo} alCargar={alCargar} /> : null}
            </li>
          );
        })}
      </ul>
    </Seccion>
  );
}
