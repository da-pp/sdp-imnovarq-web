"use client";

// Spec 014 (CA-4.1, CA-4.2, H11): planos y especificaciones del encargo. Son
// inmutables y se versionan por reemplazo: se ve el vigente y, debajo, las
// versiones anteriores. La Arquitecta sube o reemplaza por tus
// (`encargo-documento`); los demás perfiles los ven con su alcance.
import { useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { DocumentoEncargo, TipoDocumentoEncargo } from "@/lib/api/tipos";
import { armarDocumento, documentosConVersiones, NOMBRE_TIPO_DOCUMENTO } from "@/lib/encargos";
import { nuevoId } from "@/lib/ids";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";

export function DocumentosEncargo({
  encargoId,
  documentos,
  puedoSubir,
  alCambiar,
}: {
  encargoId: string;
  documentos: DocumentoEncargo[];
  puedoSubir: boolean;
  alCambiar: (texto: string) => Promise<void>;
}) {
  const { api } = useSesion();
  // null: nuevo; id: reemplazo de ese documento; undefined: cerrado.
  const [subiendo, setSubiendo] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const vigentes = documentosConVersiones(documentos);

  const ver = (archivoId: string) =>
    void abrirArchivo(() => api.GET("/encargos/{id}/archivos/{archivoId}", { params: { path: { id: encargoId, archivoId } }, parseAs: "blob" })).catch(
      (e) => setError(mensajeDeError(e)),
    );

  return (
    <div className="flex flex-col gap-3" data-testid="documentos-encargo">
      {error ? <Aviso>{error}</Aviso> : null}
      {vigentes.length ? (
        <ul aria-label="Documentos del encargo" className="divide-y border-y">
          {vigentes.map((d) => (
            <li key={d.id} className="flex flex-col gap-1 py-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span>
                  <span className="etiqueta mr-2 text-tinta/60">{NOMBRE_TIPO_DOCUMENTO[d.tipo]}</span>
                  {d.titulo}
                </span>
                <span className="flex flex-wrap gap-x-4">
                  <Boton variante="texto" onClick={() => ver(d.archivo.id)} aria-label={`Ver ${d.titulo}`}>
                    Ver
                  </Boton>
                  {puedoSubir ? (
                    <Boton variante="texto" onClick={() => setSubiendo(d.id)} aria-label={`Reemplazar ${d.titulo}`}>
                      Reemplazar
                    </Boton>
                  ) : null}
                </span>
              </div>
              <span className="text-xs text-tinta/55">
                {d.archivo.nombre} · {fechaHora(d.subidoEn)}
              </span>
              {d.anteriores.length ? (
                <details className="text-xs text-tinta/60">
                  <summary className="min-h-11 cursor-pointer py-2">Versiones anteriores ({d.anteriores.length})</summary>
                  <ul className="flex flex-col gap-1 pl-4">
                    {d.anteriores.map((a) => (
                      <li key={a.id} className="flex flex-wrap items-baseline gap-x-3">
                        <span>
                          {a.titulo} · {fechaHora(a.subidoEn)} · Reemplazado
                        </span>
                        <Boton variante="texto" className="text-xs" onClick={() => ver(a.archivo.id)} aria-label={`Ver la versión anterior de ${a.titulo}`}>
                          Ver
                        </Boton>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
              {subiendo === d.id ? (
                <NuevoDocumento
                  encargoId={encargoId}
                  reemplaza={d}
                  alTerminar={async (texto) => {
                    setSubiendo(undefined);
                    await alCambiar(texto);
                  }}
                  alCancelar={() => setSubiendo(undefined)}
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-tinta/60">Todavía no hay planos ni especificaciones.</p>
      )}
      {puedoSubir && subiendo === undefined ? (
        <Boton variante="secundario" className="self-start" onClick={() => setSubiendo(null)}>
          Subir plano
        </Boton>
      ) : null}
      {subiendo === null ? (
        <NuevoDocumento
          encargoId={encargoId}
          reemplaza={null}
          alTerminar={async (texto) => {
            setSubiendo(undefined);
            await alCambiar(texto);
          }}
          alCancelar={() => setSubiendo(undefined)}
        />
      ) : null}
    </div>
  );
}

function NuevoDocumento({
  encargoId,
  reemplaza,
  alTerminar,
  alCancelar,
}: {
  encargoId: string;
  reemplaza: DocumentoEncargo | null;
  alTerminar: (texto: string) => Promise<void>;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [tipo, setTipo] = useState<TipoDocumentoEncargo>(reemplaza?.tipo ?? "PLANO");
  const [titulo, setTitulo] = useState(reemplaza?.titulo ?? "");
  const [archivo, setArchivo] = useState<{ id: string; nombre: string } | null>(null);
  const [errores, setErrores] = useState<{ titulo?: string; archivo?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function guardar() {
    const r = armarDocumento({ id, tipo, titulo, archivoId: archivo?.id ?? null, reemplazaId: reemplaza?.id });
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setError(null);
    setOcupado(true);
    try {
      await pedir(api.POST("/encargos/{id}/documentos", { params: { path: { id: encargoId } }, body: r.cuerpo }));
      await alTerminar(reemplaza ? `${r.cuerpo.titulo}: nueva versión guardada.` : `${r.cuerpo.titulo} quedó en los documentos del encargo.`);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 border p-3" aria-label={reemplaza ? `Reemplazar ${reemplaza.titulo}` : "Nuevo documento"}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Selector
          etiqueta="Tipo"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as TipoDocumentoEncargo)}
          opciones={[
            { valor: "PLANO", texto: NOMBRE_TIPO_DOCUMENTO.PLANO },
            { valor: "ESPECIFICACION", texto: NOMBRE_TIPO_DOCUMENTO.ESPECIFICACION },
          ]}
        />
        <Campo etiqueta="Título" value={titulo} maxLength={200} onChange={(e) => setTitulo(e.target.value)} error={errores.titulo} />
      </div>
      {archivo ? (
        <p className="text-sm">Archivo: {archivo.nombre}</p>
      ) : (
        <SubirArchivo
          etiqueta="Elegir archivo (imagen o PDF)"
          destino={{ entidad: "encargo-documento", entidadId: encargoId }}
          alSubir={(archivoId, nombre) => setArchivo({ id: archivoId, nombre })}
        />
      )}
      {errores.archivo ? <p className="text-xs">{errores.archivo}</p> : null}
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-3">
        <Boton cargando={ocupado} onClick={() => void guardar()}>
          {reemplaza ? "Guardar versión nueva" : "Guardar documento"}
        </Boton>
        <Boton variante="texto" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </div>
  );
}
