"use client";

// Spec 012 en el panel de cobros (plan §6.10, regla 5): los comprobantes de
// las cuentas de clientes por validar o rechazar, y la lista de cuentas con su
// saldo, el pago manual (H13) y la devolución de un saldo a favor (H8). La
// Arquitecta ve solo la lista, en lectura.
import Link from "next/link";
import { useCallback, useState } from "react";
import { DevolverSaldo, PagoManualCuenta, RevisarComprobante } from "@/components/gastos-cliente/administracion";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { ComprobanteCuentaCliente, CuentaClienteEstudio } from "@/lib/api/tipos";
import { deudaSugerida, NOMBRE_MODALIDAD, NOMBRE_MONEDA, saldoParaEstudio } from "@/lib/gastos-cliente";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

type Datos = { comprobantes: ComprobanteCuentaCliente[]; cuentas: CuentaClienteEstudio[] };

export function GastosDelCliente({ gestiona }: { gestiona: boolean }) {
  const { api } = useSesion();
  const cargar = useCallback(async (): Promise<Datos> => {
    const [comprobantes, cuentas] = await Promise.all([
      gestiona
        ? pedir<ComprobanteCuentaCliente[]>(api.GET("/gastos-cliente/comprobantes", { params: { query: { estado: "SUBIDO" } } }))
        : Promise.resolve([]),
      pedir<CuentaClienteEstudio[]>(api.GET("/gastos-cliente/cuentas")),
    ]);
    return { comprobantes, cuentas };
  }, [api, gestiona]);
  const { datos, error, cargando, recargar } = useCarga(cargar);
  const [aviso, setAviso] = useState<string | null>(null);
  const [abierta, setAbierta] = useState<{ cuentaId: string; tipo: "pago" | "devolucion" } | null>(null);

  async function hecho(texto: string) {
    setAbierta(null);
    setAviso(texto);
    await recargar();
  }

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;

  return (
    <div className="flex flex-col gap-8">
      {aviso ? <Aviso tipo="exito">{aviso}</Aviso> : null}

      {gestiona ? (
        <section aria-label="Comprobantes de gastos del cliente" className="flex flex-col gap-4">
          <h2 className="text-2xl">Comprobantes por validar</h2>
          {datos.comprobantes.length ? (
            datos.comprobantes.map((c) => (
              <RevisarComprobante
                key={c.movimiento.id}
                movimiento={c.movimiento}
                moneda={c.cuenta.moneda}
                titulo={`${c.cliente.nombre} · ${c.obra.nombre}`}
                alTerminar={hecho}
              />
            ))
          ) : (
            <EstadoVacio compacto titulo="No hay comprobantes de gastos por validar" pista="Cuando un cliente pague o deposite en su cuenta, aparece acá." />
          )}
        </section>
      ) : null}

      <section aria-label="Cuentas de gastos del cliente" className="flex flex-col gap-4">
        <h2 className="text-2xl">Cuentas</h2>
        {datos.cuentas.length ? (
          <ul className="flex flex-col gap-3">
            {datos.cuentas.map((c) => (
              <li key={c.id} aria-label={`${c.cliente.nombre} · ${c.obra.nombre} · ${NOMBRE_MONEDA[c.moneda]}`} className="flex flex-col gap-2 border p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link href={`/obras/${c.obra.id}/gastos`} className="text-lg underline underline-offset-4">
                    {c.obra.nombre}
                  </Link>
                  <span className="etiqueta text-tinta/60">
                    {NOMBRE_MONEDA[c.moneda]} · {NOMBRE_MODALIDAD[c.modalidad]}
                  </span>
                </div>
                <p className="text-sm text-tinta/70">{c.cliente.nombre}</p>
                <p data-sentido={c.resumen.sentido}>{saldoParaEstudio(c.resumen, c.moneda)}</p>
                {c.resumen.porValidar ? <p className="text-sm text-tinta/70">{c.resumen.porValidar} comprobante(s) por validar</p> : null}
                {gestiona ? (
                  <div className="flex flex-wrap gap-3">
                    <Boton variante="secundario" onClick={() => setAbierta({ cuentaId: c.id, tipo: "pago" })}>
                      Registrar pago
                    </Boton>
                    {c.resumen.sentido === "A_FAVOR" ? (
                      <Boton variante="secundario" onClick={() => setAbierta({ cuentaId: c.id, tipo: "devolucion" })}>
                        Devolver saldo a favor
                      </Boton>
                    ) : null}
                  </div>
                ) : null}
                {abierta?.cuentaId === c.id && abierta.tipo === "pago" ? (
                  <PagoManualCuenta
                    cuentaId={c.id}
                    obraId={c.obra.id}
                    moneda={c.moneda}
                    sugerido={deudaSugerida(c.resumen)}
                    alCancelar={() => setAbierta(null)}
                    alRegistrar={hecho}
                  />
                ) : null}
                {abierta?.cuentaId === c.id && abierta.tipo === "devolucion" ? (
                  <DevolverSaldo
                    cuentaId={c.id}
                    obraId={c.obra.id}
                    moneda={c.moneda}
                    saldo={c.resumen.saldo}
                    alCancelar={() => setAbierta(null)}
                    alRegistrar={hecho}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <EstadoVacio compacto titulo="Todavía no hay cuentas de clientes" pista="La Arquitecta configura la cuenta desde los gastos de cada obra." />
        )}
      </section>
    </div>
  );
}
