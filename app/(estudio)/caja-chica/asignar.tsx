"use client";

// Spec 011 RF-1 (CA-1.1, CA-1.3, CA-1.4): Administración asigna el fondo de una
// obra con responsable, monto, fecha y comprobante de entrega. Si la obra ya
// tiene fondo, la API responde 409 FONDO_EXISTENTE y se ofrece ampliarlo.
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { ObraDeLista, RendicionCajaChica, ResponsableCajaChica } from "@/lib/api/tipos";
import { armarAmpliacion, armarFondo, type ErroresFondo, fondoExistente, nombrePersona, obrasSinFondo } from "@/lib/caja-chica";
import { hoyIso } from "@/lib/cobros";
import { nuevoId } from "@/lib/ids";
import { useSesion } from "@/lib/sesion/sesion";
import { NOMBRE_PERFIL } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

export function AsignarFondo({
  conFondo,
  alCerrar,
  alAsignar,
}: {
  conFondo: readonly string[];
  alCerrar: () => void;
  alAsignar: () => Promise<void>;
}) {
  const { api } = useSesion();
  const router = useRouter();
  const cargar = useCallback(
    async () => {
      const [obras, responsables] = await Promise.all([
        pedir<ObraDeLista[]>(api.GET("/obras", { params: { query: {} } })),
        pedir<ResponsableCajaChica[]>(api.GET("/caja-chica/responsables-posibles")),
      ]);
      return { obras, responsables };
    },
    [api],
  );
  const { datos, error: errorCarga } = useCarga(cargar);
  const [id, setId] = useState(nuevoId);
  const [obraId, setObraId] = useState("");
  const [responsableId, setResponsableId] = useState("");
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(hoyIso);
  const [comprobante, setComprobante] = useState<{ id: string; nombre: string } | null>(null);
  const [errores, setErrores] = useState<ErroresFondo>({});
  const [error, setError] = useState<string | null>(null);
  const [existente, setExistente] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const obras = datos ? obrasSinFondo(datos.obras, conFondo) : [];

  async function asignar() {
    setError(null);
    setExistente(null);
    const r = armarFondo({ id, obraId, responsableId, monto, fecha, comprobanteId: comprobante?.id ?? null, hoy: hoyIso() });
    if ("errores" in r) {
      setErrores(r.errores);
      return;
    }
    setErrores({});
    setEnviando(true);
    try {
      await pedir<RendicionCajaChica>(api.POST("/caja-chica/fondos", { body: r.cuerpo }));
      setId(nuevoId());
      await alAsignar();
      router.push(`/caja-chica/${obraId}`);
    } catch (e) {
      setExistente(fondoExistente(e));
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  /** CA-1.3: el mismo monto, fecha y comprobante (de esta obra, sin usar) van como ampliación. */
  async function ampliarExistente(fondoId: string) {
    setError(null);
    const r = armarAmpliacion({ id: nuevoId(), monto, fecha, comprobanteId: comprobante?.id ?? null, nota: "", hoy: hoyIso() });
    if ("errores" in r) {
      const { monto: m, fecha: f, comprobante: c } = r.errores;
      setErrores({ monto: m, fecha: f, comprobante: c });
      return;
    }
    setEnviando(true);
    try {
      await pedir(api.POST("/caja-chica/fondos/{id}/ampliaciones", { params: { path: { id: fondoId } }, body: r.cuerpo }));
      await alAsignar();
      router.push(`/caja-chica/${obraId}`);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Asignar fondo" className="flex flex-col gap-4 border p-4">
      <h2 className="text-2xl">Asignar fondo</h2>
      {errorCarga ? <Aviso>{errorCarga}</Aviso> : null}
      {datos && !obras.length ? (
        <p className="text-sm text-tinta/70">No hay obras Pendientes de inicio, En curso o Suspendidas sin fondo.</p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Selector
            etiqueta="Obra"
            value={obraId}
            onChange={(e) => {
              // El comprobante se sube a la carpeta de la obra: si cambia, hay que subirlo de nuevo.
              setObraId(e.target.value);
              setComprobante(null);
            }}
            opciones={[{ valor: "", texto: "Elegí la obra" }, ...obras.map((o) => ({ valor: o.id, texto: o.nombre }))]}
          />
          {errores.obra ? <p className="text-xs">{errores.obra}</p> : null}
        </div>
        <div className="flex flex-col gap-1">
          <Selector
            etiqueta="Responsable"
            value={responsableId}
            onChange={(e) => setResponsableId(e.target.value)}
            opciones={[
              { valor: "", texto: "Elegí el responsable" },
              ...(datos?.responsables ?? []).map((r) => ({ valor: r.id, texto: `${nombrePersona(r)} (${NOMBRE_PERFIL[r.perfil]})` })),
            ]}
          />
          {errores.responsable ? <p className="text-xs">{errores.responsable}</p> : null}
        </div>
        <Campo etiqueta="Monto" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} error={errores.monto} />
        <Campo etiqueta="Fecha de entrega" type="date" value={fecha} max={hoyIso()} onChange={(e) => setFecha(e.target.value)} error={errores.fecha} />
      </div>
      <div className="flex flex-col gap-1">
        <p className="etiqueta text-tinta/60">Comprobante de la entrega</p>
        {comprobante ? <p className="text-sm">Subido: {comprobante.nombre}</p> : null}
        {obraId ? (
          <SubirArchivo
            key={obraId}
            etiqueta={comprobante ? "Cambiar comprobante" : "Subir comprobante"}
            destino={{ entidad: "caja-chica-comprobante", entidadId: obraId }}
            alSubir={(archivoId, nombre) => setComprobante({ id: archivoId, nombre })}
          />
        ) : (
          <p className="text-sm text-tinta/60">Elegí la obra para subir el comprobante.</p>
        )}
        {errores.comprobante ? <p className="text-xs">{errores.comprobante}</p> : null}
      </div>
      {error ? <Aviso>{error}</Aviso> : null}
      {existente ? (
        <Boton variante="secundario" className="self-start" cargando={enviando} onClick={() => void ampliarExistente(existente)}>
          Ampliar el fondo existente
        </Boton>
      ) : null}
      <div className="flex flex-wrap gap-4">
        <Boton cargando={enviando} onClick={() => void asignar()}>
          Asignar fondo
        </Boton>
        <Boton variante="texto" type="button" onClick={alCerrar}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}
