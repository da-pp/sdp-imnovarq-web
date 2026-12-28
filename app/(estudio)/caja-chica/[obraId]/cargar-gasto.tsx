"use client";

// Spec 011 RF-2 (CA-2.1, CA-2.3): el responsable carga el gasto con la foto
// del recibo o ticket (obligatoria, comprimida y con subida que se retoma) o
// un PDF. Antes de enviar avisa si supera el saldo; la API guarda igual.
import { useState } from "react";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { GastoCajaChica, GastoCajaChicaCargado } from "@/lib/api/tipos";
import { armarGasto, type ErroresGasto, saldoTras, superaSaldo } from "@/lib/caja-chica";
import { hoyIso } from "@/lib/cobros";
import { nuevoId } from "@/lib/ids";
import { aDecimalApi, montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

export function CargarGasto({
  fondoId,
  obraId,
  saldo,
  alCancelar,
  alCargar,
}: {
  fondoId: string;
  obraId: string;
  saldo: string;
  alCancelar: () => void;
  alCargar: (g: GastoCajaChica) => Promise<void>;
}) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [concepto, setConcepto] = useState("");
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(hoyIso);
  const [proveedor, setProveedor] = useState("");
  const [recibo, setRecibo] = useState<{ id: string; nombre: string } | null>(null);
  const [errores, setErrores] = useState<ErroresGasto>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const legible = aDecimalApi(monto);
  const supera = typeof legible === "string" && superaSaldo(saldo, legible);

  async function cargar() {
    setError(null);
    const r = armarGasto({ id, concepto, monto, fecha, proveedor, reciboId: recibo?.id ?? null, hoy: hoyIso() });
    if ("errores" in r) {
      setErrores(r.errores);
      return;
    }
    setErrores({});
    setEnviando(true);
    try {
      const res = await pedir<GastoCajaChicaCargado>(api.POST("/caja-chica/fondos/{id}/gastos", { params: { path: { id: fondoId } }, body: r.cuerpo }));
      await alCargar(res.gasto);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Cargar gasto" className="flex flex-col gap-4 border p-4">
      <h2 className="text-2xl">Cargar gasto</h2>
      <div className="flex flex-col gap-1">
        <p className="etiqueta text-tinta/60">Recibo o ticket (foto o PDF)</p>
        {recibo ? <p className="text-sm">Subido: {recibo.nombre}</p> : null}
        <SubirArchivo
          variante={recibo ? "secundario" : "principal"}
          etiqueta={recibo ? "Cambiar foto del recibo" : "Sacar foto del recibo"}
          destino={{ entidad: "caja-chica-recibo", entidadId: obraId }}
          alSubir={(archivoId, nombre) => setRecibo({ id: archivoId, nombre })}
        />
        {errores.recibo ? <p className="text-xs">{errores.recibo}</p> : null}
      </div>
      <Campo etiqueta="Concepto" value={concepto} maxLength={200} onChange={(e) => setConcepto(e.target.value)} error={errores.concepto} />
      <Campo etiqueta="Proveedor" value={proveedor} maxLength={200} onChange={(e) => setProveedor(e.target.value)} error={errores.proveedor} />
      <div className="grid grid-cols-2 gap-4">
        <Campo etiqueta="Monto" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} error={errores.monto} />
        <Campo etiqueta="Fecha" type="date" value={fecha} max={hoyIso()} onChange={(e) => setFecha(e.target.value)} error={errores.fecha} />
      </div>
      {supera ? (
        <Aviso>Este gasto supera el saldo del fondo; queda en {montoParaMostrar(saldoTras(saldo, legible))}. Se carga igual y la Arquitecta lo ve al aprobar.</Aviso>
      ) : null}
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-4">
        <Boton cargando={enviando} onClick={() => void cargar()}>
          Guardar gasto
        </Boton>
        <Boton variante="texto" type="button" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}
