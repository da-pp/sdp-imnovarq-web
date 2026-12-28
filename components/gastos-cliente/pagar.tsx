"use client";

// Spec 012 (CA-4.3, CA-5.1, H4, regla 5): el cliente paga el saldo (cuenta
// corriente, monto sugerido = deuda) o deposita en el fondo, con el
// comprobante de la transferencia por tus. Administración lo valida y emite el
// recibo, como las cuotas de la 004.
import { useState } from "react";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { CuentaCliente } from "@/lib/api/tipos";
import { hoyIso } from "@/lib/cobros";
import { armarPagoCliente, deudaSugerida, type ErroresPago, NOMBRE_MONEDA } from "@/lib/gastos-cliente";
import { nuevoId } from "@/lib/ids";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

export function PagarCuenta({
  cuenta,
  obraId,
  alCancelar,
  alPagar,
}: {
  cuenta: CuentaCliente;
  obraId: string;
  alCancelar: () => void;
  alPagar: (texto: string) => Promise<void>;
}) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const fondo = cuenta.modalidad === "FONDO_ANTICIPADO";
  const [monto, setMonto] = useState(() => (fondo ? "" : deudaSugerida(cuenta.resumen)));
  const [fecha, setFecha] = useState(hoyIso);
  const [comprobante, setComprobante] = useState<{ id: string; nombre: string } | null>(null);
  const [errores, setErrores] = useState<ErroresPago>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const moneda = NOMBRE_MONEDA[cuenta.moneda].toLowerCase();

  async function enviar() {
    setError(null);
    const r = armarPagoCliente({ id, monto, fecha, comprobanteId: comprobante?.id ?? null, hoy: hoyIso() });
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setEnviando(true);
    try {
      await pedir(api.POST("/cuentas-cliente/{cuentaId}/pagos", { params: { path: { cuentaId: cuenta.id } }, body: r.cuerpo }));
      await alPagar(
        `Recibimos tu comprobante por ${montoParaMostrar(r.cuerpo.monto, cuenta.moneda)}. Cuando Administración lo valide, te llega el recibo.`,
      );
    } catch (e) {
      setError(mensajeDeError(e));
      setEnviando(false);
    }
  }

  return (
    <section aria-label={fondo ? `Depositar en ${moneda}` : `Pagar en ${moneda}`} className="flex flex-col gap-4 border p-4">
      <div>
        <h3 className="text-xl">{fondo ? "Depositar en el fondo" : "Pagar los gastos"}</h3>
        <p className="text-sm text-tinta/60">
          Transferí a la cuenta del estudio y subí el comprobante. Podés pagar cualquier monto: se descuenta de los gastos más viejos.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Campo etiqueta="Monto transferido" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} error={errores.monto} />
        <Campo
          etiqueta="Fecha de la transferencia"
          type="date"
          value={fecha}
          max={hoyIso()}
          onChange={(e) => setFecha(e.target.value)}
          error={errores.fecha}
        />
      </div>
      <div className="flex flex-col gap-1">
        {comprobante ? <p className="text-sm">Subido: {comprobante.nombre}</p> : null}
        <SubirArchivo
          variante={comprobante ? "secundario" : "principal"}
          etiqueta={comprobante ? "Cambiar comprobante" : "Subir comprobante (foto o PDF)"}
          destino={{ entidad: "gastos-cliente-comprobante", entidadId: obraId }}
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
