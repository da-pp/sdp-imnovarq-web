"use client";

// Spec 011 CA-1.2 y H3: Administración amplía el fondo (monto, fecha,
// comprobante y nota) y cambia el responsable (con la versión del fondo).
import { useCallback, useState } from "react";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { AmpliacionCajaChicaRegistrada, RendicionCajaChica, ResponsableCajaChica } from "@/lib/api/tipos";
import { armarAmpliacion, type ErroresAmpliacion, nombrePersona } from "@/lib/caja-chica";
import { hoyIso } from "@/lib/cobros";
import { nuevoId } from "@/lib/ids";
import { useSesion } from "@/lib/sesion/sesion";
import { NOMBRE_PERFIL } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

export function Ampliar({
  fondoId,
  obraId,
  alCancelar,
  alAmpliar,
}: {
  fondoId: string;
  obraId: string;
  alCancelar: () => void;
  alAmpliar: (monto: string) => Promise<void>;
}) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(hoyIso);
  const [nota, setNota] = useState("");
  const [comprobante, setComprobante] = useState<{ id: string; nombre: string } | null>(null);
  const [errores, setErrores] = useState<ErroresAmpliacion>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function ampliar() {
    setError(null);
    const r = armarAmpliacion({ id, monto, fecha, comprobanteId: comprobante?.id ?? null, nota, hoy: hoyIso() });
    if ("errores" in r) {
      setErrores(r.errores);
      return;
    }
    setErrores({});
    setEnviando(true);
    try {
      const res = await pedir<AmpliacionCajaChicaRegistrada>(
        api.POST("/caja-chica/fondos/{id}/ampliaciones", { params: { path: { id: fondoId } }, body: r.cuerpo }),
      );
      await alAmpliar(res.ampliacion.monto);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Ampliar fondo" className="flex flex-col gap-4 border p-4">
      <h2 className="text-2xl">Ampliar fondo</h2>
      <div className="grid grid-cols-2 gap-4">
        <Campo etiqueta="Monto" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} error={errores.monto} />
        <Campo etiqueta="Fecha de entrega" type="date" value={fecha} max={hoyIso()} onChange={(e) => setFecha(e.target.value)} error={errores.fecha} />
      </div>
      <Campo etiqueta="Nota (opcional)" value={nota} maxLength={300} onChange={(e) => setNota(e.target.value)} error={errores.nota} />
      <div className="flex flex-col gap-1">
        <p className="etiqueta text-tinta/60">Comprobante de la entrega</p>
        {comprobante ? <p className="text-sm">Subido: {comprobante.nombre}</p> : null}
        <SubirArchivo
          etiqueta={comprobante ? "Cambiar comprobante" : "Subir comprobante"}
          destino={{ entidad: "caja-chica-comprobante", entidadId: obraId }}
          alSubir={(archivoId, nombre) => setComprobante({ id: archivoId, nombre })}
        />
        {errores.comprobante ? <p className="text-xs">{errores.comprobante}</p> : null}
      </div>
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-4">
        <Boton cargando={enviando} onClick={() => void ampliar()}>
          Registrar ampliación
        </Boton>
        <Boton variante="texto" type="button" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}

export function CambiarResponsable({
  fondo,
  alCancelar,
  alCambiar,
}: {
  fondo: RendicionCajaChica["fondo"];
  alCancelar: () => void;
  alCambiar: (nombre: string) => Promise<void>;
}) {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<ResponsableCajaChica[]>(api.GET("/caja-chica/responsables-posibles")), [api]);
  const { datos, error: errorCarga } = useCarga(cargar);
  const [responsableId, setResponsableId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const opciones = (datos ?? []).filter((r) => r.id !== fondo.responsable.id);

  async function cambiar() {
    const nuevo = opciones.find((r) => r.id === responsableId);
    if (!nuevo) {
      setError("Elegí el nuevo responsable.");
      return;
    }
    setError(null);
    setEnviando(true);
    try {
      await pedir(api.PATCH("/caja-chica/fondos/{id}", { params: { path: { id: fondo.id } }, body: { version: fondo.version, responsableId } }));
      await alCambiar(nombrePersona(nuevo));
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Cambiar responsable" className="flex flex-col gap-4 border p-4">
      <h2 className="text-2xl">Cambiar responsable</h2>
      <p className="text-sm text-tinta/70">Los gastos ya cargados conservan quién los cargó. Si el anterior es Diseñador, deja de ver este fondo.</p>
      {errorCarga ? <Aviso>{errorCarga}</Aviso> : null}
      <Selector
        etiqueta="Nuevo responsable"
        value={responsableId}
        onChange={(e) => setResponsableId(e.target.value)}
        opciones={[
          { valor: "", texto: "Elegí el responsable" },
          ...opciones.map((r) => ({ valor: r.id, texto: `${nombrePersona(r)} (${NOMBRE_PERFIL[r.perfil]})` })),
        ]}
      />
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-4">
        <Boton cargando={enviando} onClick={() => void cambiar()}>
          Cambiar responsable
        </Boton>
        <Boton variante="texto" type="button" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}
