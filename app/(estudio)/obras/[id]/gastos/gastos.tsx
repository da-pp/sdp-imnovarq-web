"use client";

// Spec 012 en el estudio (plan §6.10, H15): la cuenta del cliente de una obra,
// primero para el celular. Una tarjeta por moneda con modalidad, saldo, umbral
// y mínimo; solicitudes, gastos, movimientos e historial. Las acciones salen
// de `puedo`, que calcula la API: la Arquitecta configura, carga y pide
// aprobación; Administración valida, registra pagos y devuelve.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { DevolverSaldo, PagoManualCuenta, RevisarComprobante } from "@/components/gastos-cliente/administracion";
import { type BorradorSolicitud, CargarGastoCliente, ConfigurarCuenta, PedirAprobacion } from "@/components/gastos-cliente/formularios";
import { ListaGastos, ListaMovimientos, ListaSolicitudes } from "@/components/gastos-cliente/listas";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { CuentaCliente, EstadoObra, Moneda, VistaCuentaCliente } from "@/lib/api/tipos";
import { fechaHora } from "@/lib/textos";
import { deudaSugerida, liquidadoEnCancelacion, NOMBRE_MODALIDAD, NOMBRE_MONEDA, saldoParaEstudio, textoCambio } from "@/lib/gastos-cliente";
import { NOMBRE_ESTADO_OBRA } from "@/lib/obras";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

const MONEDAS: Moneda[] = ["ARS", "USD"];

type Accion =
  | { tipo: "configurar"; moneda: Moneda }
  | { tipo: "gasto" }
  | { tipo: "solicitud"; borrador: BorradorSolicitud | null }
  | { tipo: "pago"; cuenta: CuentaCliente }
  | { tipo: "devolucion"; cuenta: CuentaCliente }
  | null;

export function GastosObra() {
  const { id } = useParams<{ id: string }>();
  const { api } = useSesion();
  const cargar = useCallback(
    () => pedir<VistaCuentaCliente>(api.GET("/obras/{obraId}/cuenta-cliente", { params: { path: { obraId: id } } })),
    [api, id],
  );
  const { datos: v, error, recargar } = useCarga(cargar);
  const [accion, setAccion] = useState<Accion>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function hecho(texto: string) {
    setAccion(null);
    setAviso(texto);
    await recargar();
  }

  if (error) return <Aviso>{error}</Aviso>;
  if (!v) return <p role="status">Cargando…</p>;

  const { puedo, cuentas } = v;
  const monedaDe = (cuentaId: string): Moneda => cuentas.find((c) => c.id === cuentaId)?.moneda ?? "ARS";
  const sinConfigurar = MONEDAS.filter((m) => !cuentas.some((c) => c.moneda === m));
  const porValidar = v.movimientos.filter((m) => m.estado === "SUBIDO");
  const cerrar = () => setAccion(null);
  // H16 (T019): con la obra cancelada el saldo ya se liquidó en la 005; sin deuda ni acciones de pago.
  const cancelada = liquidadoEnCancelacion(v.obra.estado);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <Link href={`/obras/${id}`} className="etiqueta text-tinta/60 hover:underline">
          ← Carpeta de la obra
        </Link>
        <p className="etiqueta text-salvia">Gastos del cliente</p>
        <h1 className="font-serif text-4xl">{v.obra.nombre}</h1>
        <p className="text-sm text-tinta/70">
          {NOMBRE_ESTADO_OBRA[v.obra.estado as EstadoObra] ?? v.obra.estado}
          {cuentas.length ? (v.liquidada ? " · Cuenta liquidada" : " · Cuenta con saldo o pendientes") : ""}
        </p>
      </header>

      {aviso ? <Aviso tipo="exito">{aviso}</Aviso> : null}

      {!cuentas.length ? (
        <EstadoVacio
          titulo="La cuenta del cliente no está configurada"
          pista={
            puedo.configurar
              ? "Elegí con el cliente la modalidad de cada moneda antes de cargar el primer gasto o una compra que paga el cliente."
              : "La Arquitecta la configura antes del primer gasto."
          }
        />
      ) : (
        <section aria-label="Saldo por moneda" className="grid gap-4 sm:grid-cols-2">
          {cuentas.map((c) => (
            <article key={c.id} aria-label={`Cuenta en ${NOMBRE_MONEDA[c.moneda].toLowerCase()}`} className="flex flex-col gap-3 border p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-xl">{NOMBRE_MONEDA[c.moneda]}</h2>
                <span className="etiqueta text-tinta/60">{NOMBRE_MODALIDAD[c.modalidad]}</span>
              </div>
              <p className="font-serif text-2xl" data-testid={`saldo-${c.moneda}`} data-sentido={c.resumen.sentido}>
                {saldoParaEstudio(c.resumen, c.moneda, v.obra.estado)}
              </p>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <dt className="text-tinta/60">Gastado</dt>
                <dd className="text-right tabular-nums">{montoParaMostrar(c.resumen.gastado, c.moneda)}</dd>
                <dt className="text-tinta/60">{c.modalidad === "FONDO_ANTICIPADO" ? "Depositado" : "Pagado"}</dt>
                <dd className="text-right tabular-nums">{montoParaMostrar(c.resumen.acreditado, c.moneda)}</dd>
                {c.resumen.devuelto !== "0.00" ? (
                  <>
                    <dt className="text-tinta/60">Devuelto</dt>
                    <dd className="text-right tabular-nums">{montoParaMostrar(c.resumen.devuelto, c.moneda)}</dd>
                  </>
                ) : null}
                <dt className="text-tinta/60">Umbral</dt>
                <dd className="text-right tabular-nums">
                  {montoParaMostrar(c.umbral, c.moneda)}
                  {c.umbralPorDefecto ? " (por defecto)" : ""}
                </dd>
                {c.modalidad === "FONDO_ANTICIPADO" ? (
                  <>
                    <dt className="text-tinta/60">Mínimo</dt>
                    <dd className="text-right tabular-nums">
                      {montoParaMostrar(c.minimoReposicion, c.moneda)}
                      {c.minimoPorDefecto ? " (20 %)" : ""}
                    </dd>
                  </>
                ) : null}
              </dl>
              <p className="text-sm text-tinta/70">
                {c.resumen.porAprobar} por aprobar · {c.resumen.porAceptar} por aceptar · {c.resumen.porValidar} por validar
              </p>
              {c.bajoMinimo && !cancelada ? <Aviso>El fondo bajó del mínimo: avisamos al cliente que lo reponga.</Aviso> : null}
              <div className="flex flex-wrap gap-3">
                {puedo.configurar ? (
                  <Boton variante="texto" onClick={() => setAccion({ tipo: "configurar", moneda: c.moneda })}>
                    Cambiar configuración
                  </Boton>
                ) : null}
                {puedo.registrarPago && !cancelada ? (
                  <Boton variante="secundario" onClick={() => setAccion({ tipo: "pago", cuenta: c })}>
                    Registrar pago
                  </Boton>
                ) : null}
                {puedo.devolver && !cancelada && c.resumen.sentido === "A_FAVOR" ? (
                  <Boton variante="secundario" onClick={() => setAccion({ tipo: "devolucion", cuenta: c })}>
                    Devolver saldo a favor
                  </Boton>
                ) : null}
              </div>
            </article>
          ))}
        </section>
      )}

      {puedo.configurar || puedo.cargarGasto || puedo.solicitar ? (
        <div className="flex flex-wrap gap-3">
          {puedo.cargarGasto && cuentas.length ? (
            <Boton aria-expanded={accion?.tipo === "gasto"} onClick={() => setAccion(accion?.tipo === "gasto" ? null : { tipo: "gasto" })}>
              Cargar gasto
            </Boton>
          ) : null}
          {puedo.solicitar && cuentas.length ? (
            <Boton
              variante="secundario"
              aria-expanded={accion?.tipo === "solicitud"}
              onClick={() => setAccion(accion?.tipo === "solicitud" ? null : { tipo: "solicitud", borrador: null })}
            >
              Pedir aprobación
            </Boton>
          ) : null}
          {puedo.configurar
            ? sinConfigurar.map((m) => (
                <Boton key={m} variante={cuentas.length ? "secundario" : "principal"} onClick={() => setAccion({ tipo: "configurar", moneda: m })}>
                  Configurar cuenta en {NOMBRE_MONEDA[m].toLowerCase()}
                </Boton>
              ))
            : null}
        </div>
      ) : null}

      {accion?.tipo === "configurar" ? (
        <ConfigurarCuenta
          key={accion.moneda}
          obraId={id}
          moneda={accion.moneda}
          cuenta={cuentas.find((c) => c.moneda === accion.moneda) ?? null}
          alCancelar={cerrar}
          alGuardar={hecho}
        />
      ) : null}
      {accion?.tipo === "gasto" ? (
        <CargarGastoCliente
          obraId={id}
          cuentas={cuentas}
          solicitudes={v.solicitudes}
          alCancelar={cerrar}
          alCargar={hecho}
          alPedirAprobacion={(borrador) => setAccion({ tipo: "solicitud", borrador })}
        />
      ) : null}
      {accion?.tipo === "solicitud" ? <PedirAprobacion cuentas={cuentas} borrador={accion.borrador} alCancelar={cerrar} alEnviar={hecho} /> : null}
      {accion?.tipo === "pago" ? (
        <PagoManualCuenta
          cuentaId={accion.cuenta.id}
          obraId={id}
          moneda={accion.cuenta.moneda}
          sugerido={deudaSugerida(accion.cuenta.resumen)}
          alCancelar={cerrar}
          alRegistrar={hecho}
        />
      ) : null}
      {accion?.tipo === "devolucion" ? (
        <DevolverSaldo
          cuentaId={accion.cuenta.id}
          obraId={id}
          moneda={accion.cuenta.moneda}
          saldo={accion.cuenta.resumen.saldo}
          alCancelar={cerrar}
          alRegistrar={hecho}
        />
      ) : null}

      {puedo.validar && porValidar.length ? (
        <section aria-label="Comprobantes por validar" className="flex flex-col gap-3">
          <h2 className="text-2xl">Comprobantes por validar</h2>
          {porValidar.map((m) => (
            <RevisarComprobante
              key={m.id}
              movimiento={m}
              moneda={monedaDe(m.cuentaId)}
              titulo={`Comprobante en ${NOMBRE_MONEDA[monedaDe(m.cuentaId)].toLowerCase()}`}
              alTerminar={hecho}
            />
          ))}
        </section>
      ) : null}

      <section aria-label="Solicitudes de aprobación" className="flex flex-col gap-3">
        <h2 className="text-2xl">Solicitudes de aprobación</h2>
        <ListaSolicitudes solicitudes={v.solicitudes} monedaDe={monedaDe} decidir={puedo.decidir} alHacer={hecho} />
      </section>

      <section aria-label="Gastos" className="flex flex-col gap-3">
        <h2 className="text-2xl">Gastos</h2>
        <ListaGastos gastos={v.gastos} monedaDe={monedaDe} decidir={puedo.decidir} alHacer={hecho} />
      </section>

      <section aria-label="Pagos, depósitos y devoluciones" className="flex flex-col gap-3">
        <h2 className="text-2xl">Pagos, depósitos y devoluciones</h2>
        <ListaMovimientos movimientos={v.movimientos} monedaDe={monedaDe} />
      </section>

      {v.historial.length ? (
        <section aria-label="Historial de la cuenta" className="flex flex-col gap-3">
          <h2 className="text-2xl">Historial de la cuenta</h2>
          <ul className="divide-y border-y text-sm">
            {v.historial.map((h) => (
              <li key={h.id} className="flex flex-col gap-1 py-2">
                <span className="text-tinta/60">
                  {fechaHora(h.fecha)} · {NOMBRE_MONEDA[monedaDe(h.cuentaId)]}
                </span>
                <span>{textoCambio(h.detalle, monedaDe(h.cuentaId)) || "Sin cambios"}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
