"use client";

// Spec 010 RF-9 (CA-9.1): anticipo a un contratista, vinculado a una obra y,
// si se elige, a una de sus tareas, con comprobante obligatorio. La API valida
// que la obra y la tarea sean del contratista.
import { useCallback, useEffect, useState } from "react";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { AnticipoContratista, MedioPagoContratista, ObraDeLista, ResumenLegajo, TareaDeObra } from "@/lib/api/tipos";
import { hoyIso } from "@/lib/cobros";
import { nuevoId } from "@/lib/ids";
import { armarAnticipo, type ErroresAnticipo, NOMBRE_MEDIO, nombreContratista } from "@/lib/pagos-contratistas";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

export function RegistrarAnticipo({ alCerrar, alRegistrar }: { alCerrar: () => void; alRegistrar: (a: AnticipoContratista) => Promise<void> }) {
  const { api } = useSesion();
  const cargar = useCallback(async () => {
    const [legajos, obras] = await Promise.all([
      pedir<ResumenLegajo[]>(api.GET("/legajos", { params: { query: { perfil: "CONTRATISTA", pendientes: "false" } } })),
      pedir<ObraDeLista[]>(api.GET("/obras", { params: { query: {} } })),
    ]);
    return { contratistas: legajos.map((l) => l.usuario), obras };
  }, [api]);
  const { datos, error: errorCarga } = useCarga(cargar);

  const [id] = useState(nuevoId);
  const [contratistaId, setContratistaId] = useState("");
  const [obraId, setObraId] = useState("");
  const [tareaId, setTareaId] = useState("");
  const [tareas, setTareas] = useState<TareaDeObra[]>([]);
  const [monto, setMonto] = useState("");
  const [medio, setMedio] = useState<MedioPagoContratista>("TRANSFERENCIA");
  const [fecha, setFecha] = useState(hoyIso);
  const [nota, setNota] = useState("");
  const [comprobante, setComprobante] = useState<{ id: string; nombre: string } | null>(null);
  const [errores, setErrores] = useState<ErroresAnticipo>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Tareas de la obra que son del contratista y todavía se pueden anticipar.
  useEffect(() => {
    let vivo = true;
    if (!obraId || !contratistaId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTareas([]);
      return;
    }
    void pedir<TareaDeObra[]>(api.GET("/obras/{id}/tareas", { params: { path: { id: obraId }, query: {} } }))
      .then((ts) => vivo && setTareas(ts.filter((t) => t.contratista?.id === contratistaId && t.estado !== "PAGADA" && t.estado !== "CANCELADA")))
      .catch(() => vivo && setTareas([]));
    return () => {
      vivo = false;
    };
  }, [api, obraId, contratistaId]);

  async function registrar() {
    setError(null);
    const r = armarAnticipo({ id, contratistaId, obraId, tareaId, monto, medio, fecha, comprobanteId: comprobante?.id ?? null, nota, hoy: hoyIso() });
    if ("errores" in r) {
      setErrores(r.errores);
      return;
    }
    setErrores({});
    setEnviando(true);
    try {
      await alRegistrar(await pedir<AnticipoContratista>(api.POST("/anticipos", { body: r.cuerpo })));
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Registrar anticipo" className="flex flex-col gap-4 border p-4">
      <h2 className="font-serif text-2xl">Registrar anticipo</h2>
      {errorCarga ? <Aviso>{errorCarga}</Aviso> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Selector
            etiqueta="Contratista"
            value={contratistaId}
            onChange={(e) => {
              setContratistaId(e.target.value);
              setTareaId("");
              setComprobante(null);
            }}
            opciones={[
              { valor: "", texto: datos ? "Elegí" : "Cargando…" },
              ...(datos?.contratistas ?? []).map((c) => ({ valor: c.id, texto: nombreContratista(c) })),
            ]}
          />
          {errores.contratista ? <p className="text-xs">{errores.contratista}</p> : null}
        </div>
        <div className="flex flex-col gap-1">
          <Selector
            etiqueta="Obra"
            value={obraId}
            onChange={(e) => {
              setObraId(e.target.value);
              setTareaId("");
            }}
            opciones={[{ valor: "", texto: datos ? "Elegí" : "Cargando…" }, ...(datos?.obras ?? []).map((o) => ({ valor: o.id, texto: o.nombre }))]}
          />
          {errores.obra ? <p className="text-xs">{errores.obra}</p> : null}
        </div>
        <Selector
          etiqueta="Tarea (opcional)"
          value={tareaId}
          onChange={(e) => setTareaId(e.target.value)}
          opciones={[{ valor: "", texto: "Toda la obra" }, ...tareas.map((t) => ({ valor: t.id, texto: t.titulo }))]}
        />
        <Campo etiqueta="Monto" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} error={errores.monto} />
        <Selector
          etiqueta="Medio"
          value={medio}
          onChange={(e) => setMedio(e.target.value as MedioPagoContratista)}
          opciones={(Object.keys(NOMBRE_MEDIO) as MedioPagoContratista[]).map((m) => ({ valor: m, texto: NOMBRE_MEDIO[m] }))}
        />
        <Campo etiqueta="Fecha" type="date" value={fecha} max={hoyIso()} onChange={(e) => setFecha(e.target.value)} error={errores.fecha} />
      </div>
      <AreaTexto etiqueta="Nota (opcional)" value={nota} maxLength={300} onChange={(e) => setNota(e.target.value)} error={errores.nota} />
      <div className="flex flex-col gap-1">
        <p className="etiqueta text-tinta/60">Comprobante (transferencia o recibo firmado)</p>
        {comprobante ? <p className="text-sm">Subido: {comprobante.nombre}</p> : null}
        {contratistaId ? (
          <SubirArchivo
            etiqueta={comprobante ? "Cambiar comprobante" : "Subir comprobante"}
            destino={{ entidad: "pago-contratista-comprobante", entidadId: contratistaId }}
            alSubir={(archivoId, nombre) => setComprobante({ id: archivoId, nombre })}
          />
        ) : (
          <p className="text-xs text-tinta/60">Elegí el contratista para subir el comprobante.</p>
        )}
        {errores.comprobante ? <p className="text-xs">{errores.comprobante}</p> : null}
      </div>
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-2">
        <Boton cargando={enviando} onClick={() => void registrar()}>
          Registrar anticipo
        </Boton>
        <Boton variante="texto" onClick={alCerrar}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}
