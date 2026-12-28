"use client";

// Spec 013 (CA-4.2, H7, regla 4): el cliente paga al estudio el producto del
// catálogo que eligió, por el total y con el comprobante de la transferencia
// por tus. Administración lo valida y emite el recibo, como las cuotas de la
// 004; no toca el plan de cuotas ni la cuenta de gastos.
import { useState } from "react";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import { armarPagoVenta, type ErroresPagoVenta } from "@/lib/catalogo-estudio";
import { hoyIso } from "@/lib/cobros";
import { nuevoId } from "@/lib/ids";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

export function PagarVenta({
  ventaId,
  obraId,
  total,
  alCancelar,
  alPagar,
}: {
  ventaId: string;
  obraId: string;
  total: string;
  alCancelar: () => void;
  alPagar: (texto: string) => Promise<void>;
}) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [fecha, setFecha] = useState(hoyIso);
  const [comprobante, setComprobante] = useState<{ id: string; nombre: string } | null>(null);
  const [errores, setErrores] = useState<ErroresPagoVenta>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    setError(null);
    const r = armarPagoVenta({ id, fecha, comprobanteId: comprobante?.id ?? null, hoy: hoyIso() });
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setEnviando(true);
    try {
      await pedir(api.POST("/catalogo-estudio/ventas/{id}/pagos", { params: { path: { id: ventaId } }, body: r.cuerpo }));
      await alPagar(`Recibimos tu comprobante por ${montoParaMostrar(total)}. Cuando Administración lo valide, te llega el recibo.`);
    } catch (e) {
      setError(mensajeDeError(e));
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Pagar la compra" className="flex flex-col gap-4 border p-4">
      <div>
        <h4 className="text-xl">Pagar {montoParaMostrar(total)}</h4>
        <p className="text-sm text-tinta/60">Transferí el total a la cuenta del estudio y subí el comprobante. Es un pago aparte de las cuotas de la obra.</p>
      </div>
      <Campo
        etiqueta="Fecha de la transferencia"
        type="date"
        value={fecha}
        max={hoyIso()}
        onChange={(e) => setFecha(e.target.value)}
        error={errores.fecha}
      />
      <div className="flex flex-col gap-1">
        {comprobante ? <p className="text-sm">Subido: {comprobante.nombre}</p> : null}
        <SubirArchivo
          variante={comprobante ? "secundario" : "principal"}
          etiqueta={comprobante ? "Cambiar comprobante" : "Subir comprobante (foto o PDF)"}
          destino={{ entidad: "catalogo-venta-comprobante", entidadId: obraId }}
          alSubir={(archivoId, nombre) => setComprobante({ id: archivoId, nombre })}
        />
        {errores.comprobante ? <p className="text-xs">{errores.comprobante}</p> : null}
      </div>
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-4">
        <Boton cargando={enviando} onClick={() => void enviar()}>
          Enviar comprobante
        </Boton>
        <Boton variante="texto" type="button" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}
