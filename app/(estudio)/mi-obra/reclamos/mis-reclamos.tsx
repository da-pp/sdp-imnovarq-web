"use client";

// Spec 015 en el portal (RF-1, RF-6; plan §6.8): el cliente y el contacto
// Completo hacen un reclamo con fotos (entra como Media, CA-1.5); todos ven
// sus reclamos y las incidencias que la Arquitecta hizo visibles, con la vista
// reducida (CA-6.5): tipo, descripción, fotos, estado, fechas y los
// comentarios visibles. Nunca responsable, tarea ni criticidad. El contacto
// Solo lectura solo mira (puedo.abrir lo decide la API).
import Link from "next/link";
import { useCallback, useState } from "react";
import { FotoApi, SubirFotos } from "@/components/incidencias/fotos";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { ObraDeLista, ReclamoCliente, ReclamosDeObra } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { nuevoId } from "@/lib/ids";
import { armarReclamo, estadoParaCliente, fotosPorMomento, mensajeIncidencia, NOMBRE_TIPO_INCIDENCIA, reclamosPorObra } from "@/lib/incidencias";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

const dia = (iso: string) => diaParaMostrar(iso.slice(0, 10));

export function MisReclamos() {
  const { api } = useSesion();
  const cargar = useCallback(async () => {
    const obras = await pedir<ObraDeLista[]>(api.GET("/obras", { params: { query: {} } }));
    const vistas = await Promise.allSettled(obras.map((o) => pedir<ReclamosDeObra>(api.GET("/obras/{obraId}/reclamos", { params: { path: { obraId: o.id } } }))));
    return reclamosPorObra(obras, vistas);
  }, [api]);
  const { datos, error, cargando, recargar } = useCarga(cargar);
  const [aviso, setAviso] = useState<string | null>(null);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-8 pb-24">
      <header className="flex flex-col gap-2">
        <Link href="/mi-obra" className="etiqueta text-tinta/60 hover:underline">
          ← Mi obra
        </Link>
        <p className="etiqueta text-salvia">Mi obra</p>
        <h1 className="font-serif text-4xl">Reclamos</h1>
        <p className="text-sm text-tinta/60">Si algo no está bien en la obra, contalo con una foto. El estudio lo revisa y te avisa cuando quede resuelto.</p>
      </header>

      {datos.error ? <Aviso>{datos.error}</Aviso> : null}
      {aviso ? <Aviso tipo="exito">{aviso}</Aviso> : null}

      {!datos.obras.length && !datos.error ? (
        <EstadoVacio titulo="Todavía no hay una obra en marcha" pista="Cuando tu obra empiece, acá vas a poder hacer reclamos y seguirlos." />
      ) : null}

      {datos.obras.map((v) => (
        <section key={v.obra.id} aria-label={v.obra.nombre} className="flex flex-col gap-6">
          {datos.obras.length > 1 ? <h2 className="font-serif text-2xl">{v.obra.nombre}</h2> : null}
          {v.puedo.abrir ? (
            <NuevoReclamo
              obraId={v.obra.id}
              alEnviar={async () => {
                setAviso("Recibimos tu reclamo. El estudio lo va a revisar.");
                await recargar();
              }}
            />
          ) : null}
          {v.reclamos.length ? (
            <ul className="flex flex-col gap-4" aria-label="Mis reclamos">
              {v.reclamos.map((r) => (
                <Reclamo key={r.id} r={r} />
              ))}
            </ul>
          ) : (
            <EstadoVacio compacto titulo="No hay reclamos" pista="Los reclamos que hagas, y lo que el estudio te comparta, aparecen acá." />
          )}
        </section>
      ))}
    </div>
  );
}

/** CA-1.1 y CA-1.5: descripción y fotos (reclamo-foto); sin tipo ni criticidad. */
function NuevoReclamo({ obraId, alEnviar }: { obraId: string; alEnviar: () => Promise<void> }) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [id, setId] = useState(nuevoId);
  const [descripcion, setDescripcion] = useState("");
  const [fotos, setFotos] = useState<{ ids: string[]; subiendo: boolean }>({ ids: [], subiendo: false });
  const [errores, setErrores] = useState<{ descripcion?: string; fotos?: string }>({});
  const [falla, setFalla] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [vuelta, setVuelta] = useState(0);

  if (!abierto)
    return (
      <Boton className="w-full" onClick={() => setAbierto(true)}>
        Hacer un reclamo
      </Boton>
    );

  async function enviar() {
    const r = armarReclamo({ id, descripcion, fotoIds: fotos.ids });
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setFalla(null);
    setEnviando(true);
    try {
      await pedir(api.POST("/obras/{obraId}/reclamos", { params: { path: { obraId } }, body: r.cuerpo }));
      setDescripcion("");
      setId(nuevoId());
      setVuelta((n) => n + 1);
      setAbierto(false);
      await alEnviar();
    } catch (e) {
      setFalla(mensajeIncidencia(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Hacer un reclamo" className="flex flex-col gap-4 border p-4">
      <h2 className="etiqueta">Hacer un reclamo</h2>
      <AreaTexto
        etiqueta="Qué pasa"
        name="descripcion"
        value={descripcion}
        maxLength={2000}
        onChange={(e) => setDescripcion(e.target.value)}
        error={errores.descripcion}
        placeholder="Por ejemplo: hay una mancha de humedad en el techo del baño"
      />
      <SubirFotos
        key={vuelta}
        destino={{ entidad: "reclamo-foto", entidadId: obraId }}
        etiqueta="Sacar o elegir fotos"
        error={errores.fotos}
        alCambiar={(ids, subiendo) => setFotos({ ids, subiendo })}
      />
      {falla ? <Aviso>{falla}</Aviso> : null}
      <div className="flex gap-2">
        <Boton cargando={enviando} disabled={fotos.subiendo} onClick={() => void enviar()}>
          {fotos.subiendo ? "Subiendo fotos…" : "Enviar el reclamo"}
        </Boton>
        <Boton variante="texto" onClick={() => setAbierto(false)}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}

/** CA-6.5: la vista reducida, con el detalle al tocar. */
function Reclamo({ r }: { r: ReclamoCliente }) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const { apertura, resolucion } = fotosPorMomento(r.fotos);
  const foto = (fotoId: string) => () => api.GET("/reclamos/{id}/fotos/{fotoId}", { params: { path: { id: r.id, fotoId } }, parseAs: "blob" });
  return (
    <li data-testid="reclamo" className="flex flex-col gap-3 border p-4">
      <button type="button" className="flex min-h-11 flex-col items-start gap-1 text-left" aria-expanded={abierto} onClick={() => setAbierto((a) => !a)}>
        <span className="etiqueta text-tinta/60">
          {r.propio ? NOMBRE_TIPO_INCIDENCIA[r.tipo] : `${NOMBRE_TIPO_INCIDENCIA[r.tipo]} · te lo compartió el estudio`} · {dia(r.creadaEn)}
        </span>
        <span className="line-clamp-2">{r.descripcion}</span>
        <span className="text-sm" data-testid="estado-reclamo">
          {estadoParaCliente(r, dia)}
        </span>
      </button>
      {abierto ? (
        <div className="flex flex-col gap-3" data-testid="detalle-reclamo">
          <p className="whitespace-pre-line">{r.descripcion}</p>
          {apertura.length ? (
            <div className="flex flex-col gap-1">
              <p className="etiqueta text-tinta/60">Fotos</p>
              <ul className="grid grid-cols-3 gap-2">
                {apertura.map((f) => (
                  <li key={f.id}>
                    <FotoApi cargar={foto(f.id)} nombre="Foto del reclamo" />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {resolucion.length ? (
            <div className="flex flex-col gap-1">
              <p className="etiqueta text-tinta/60">Cómo quedó</p>
              <ul className="grid grid-cols-3 gap-2">
                {resolucion.map((f) => (
                  <li key={f.id}>
                    <FotoApi cargar={foto(f.id)} nombre="Foto de la resolución" />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {r.comentarios.length ? (
            <div className="flex flex-col gap-1">
              <p className="etiqueta text-tinta/60">Lo que te dice el estudio</p>
              <ul className="flex flex-col gap-1 text-sm">
                {r.comentarios.map((c, n) => (
                  <li key={n} className="border-l-2 border-salvia pl-3">
                    <span className="text-tinta/60">{dia(c.fecha)}:</span> {c.texto}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
