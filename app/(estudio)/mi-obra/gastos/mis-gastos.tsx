"use client";

// Spec 012 en el portal (RF-4, RF-5, RF-6; plan §6.10): los gastos de la obra
// que paga el cliente, primero para el celular y en lenguaje llano. Saldo por
// moneda con su sentido, lo que espera su respuesta (aprobar o aceptar
// deslizando, rechazar con motivo), los gastos con su ticket, los pagos con su
// recibo, y pagar o depositar con comprobante. Las acciones salen de `puedo`:
// el contacto Solo lectura mira.
import Link from "next/link";
import { useCallback, useState } from "react";
import { ListaGastos, ListaMovimientos, ListaSolicitudes } from "@/components/gastos-cliente/listas";
import { PagarCuenta } from "@/components/gastos-cliente/pagar";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { Moneda, ObraDeLista, VistaCuentaCliente } from "@/lib/api/tipos";
import { liquidadoEnCancelacion, NOMBRE_MODALIDAD, NOMBRE_MONEDA, paraRevisar, saldoParaCliente, textoPagar } from "@/lib/gastos-cliente";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

export function MisGastos() {
  const { api } = useSesion();
  const cargar = useCallback(async (): Promise<VistaCuentaCliente[]> => {
    const obras = await pedir<ObraDeLista[]>(api.GET("/obras", { params: { query: {} } }));
    const vistas = await Promise.all(
      obras.map((o) => pedir<VistaCuentaCliente>(api.GET("/obras/{obraId}/cuenta-cliente", { params: { path: { obraId: o.id } } })).catch(() => null)),
    );
    return vistas.filter((v): v is VistaCuentaCliente => !!v && v.cuentas.length > 0);
  }, [api]);
  const { datos, error, cargando, recargar } = useCarga(cargar);
  const [aviso, setAviso] = useState<string | null>(null);

  async function hecho(texto: string) {
    setAviso(texto);
    await recargar();
  }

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
        <h1 className="font-serif text-4xl">Gastos de la obra</h1>
        <p className="text-sm text-tinta/60">Lo que se compra para tu obra por fuera del presupuesto: materiales, volquetes y compras puntuales.</p>
      </header>

      {aviso ? <Aviso tipo="exito">{aviso}</Aviso> : null}

      {!datos.length ? (
        <EstadoVacio titulo="Todavía no hay gastos" pista="Cuando el estudio abra la cuenta de gastos de tu obra, vas a ver acá cada compra con su ticket." />
      ) : (
        datos.map((v) => <GastosDeObra key={v.obra.id} v={v} conTitulo={datos.length > 1} alHacer={hecho} />)
      )}

      <p className="text-sm">
        ¿Compraste algo vos?{" "}
        <Link href="/mi-obra/entregas" className="underline underline-offset-4">
          Avisanos cuándo llega
        </Link>
      </p>
    </div>
  );
}

function GastosDeObra({ v, conTitulo, alHacer }: { v: VistaCuentaCliente; conTitulo: boolean; alHacer: (texto: string) => Promise<void> }) {
  const { puedo } = v;
  const [pagando, setPagando] = useState<string | null>(null);
  const monedaDe = (cuentaId: string): Moneda => v.cuentas.find((c) => c.id === cuentaId)?.moneda ?? "ARS";
  const solicitudesPendientes = v.solicitudes.filter((s) => s.estado === "POR_APROBAR");
  const gastosPendientes = v.gastos.filter((g) => g.estado === "PENDIENTE_ACEPTACION");
  const pendientes = paraRevisar(v);
  // H16 (T019): con la obra cancelada el saldo ya se liquidó; no se paga desde acá.
  const cancelada = liquidadoEnCancelacion(v.obra.estado);

  async function hecho(texto: string) {
    setPagando(null);
    await alHacer(texto);
  }

  return (
    <section aria-label={v.obra.nombre} className="flex flex-col gap-6">
      {conTitulo ? <h2 className="font-serif text-2xl">{v.obra.nombre}</h2> : null}

      <div className="flex flex-col gap-3">
        {v.cuentas.map((c) => (
          <article key={c.id} aria-label={`Saldo en ${NOMBRE_MONEDA[c.moneda].toLowerCase()}`} className="flex flex-col gap-3 border p-4">
            <p className="etiqueta text-tinta/60">
              {NOMBRE_MONEDA[c.moneda]} · {NOMBRE_MODALIDAD[c.modalidad]}
            </p>
            <p className="font-serif text-2xl" data-testid={`saldo-${c.moneda}`} data-sentido={c.resumen.sentido}>
              {saldoParaCliente(c.resumen, c.moneda, v.obra.estado)}
            </p>
            {c.resumen.porValidar ? <p className="text-sm text-tinta/60">Tenés un comprobante en revisión.</p> : null}
            {c.bajoMinimo && !cancelada ? (
              <Aviso>
                Tu fondo bajó del mínimo de {montoParaMostrar(c.minimoReposicion, c.moneda)}: conviene reponerlo para que podamos seguir comprando.
              </Aviso>
            ) : null}
            {puedo.pagar && !cancelada ? (
              pagando === c.id ? (
                <PagarCuenta cuenta={c} obraId={v.obra.id} alCancelar={() => setPagando(null)} alPagar={hecho} />
              ) : (
                <Boton
                  variante={c.resumen.sentido === "EN_CONTRA" || c.bajoMinimo ? "principal" : "secundario"}
                  className="self-start"
                  onClick={() => setPagando(c.id)}
                >
                  {textoPagar(c.modalidad)}
                </Boton>
              )
            ) : null}
          </article>
        ))}
      </div>

      <section aria-label="Para revisar" className="flex flex-col gap-3">
        <h3 className="text-2xl">Para revisar{pendientes ? ` (${pendientes})` : ""}</h3>
        {pendientes ? (
          <>
            {!puedo.decidir ? <p className="text-sm text-tinta/60">Solo el titular o un contacto con acceso completo puede responder.</p> : null}
            {solicitudesPendientes.length ? (
              <>
                <p className="text-sm text-tinta/70">El estudio necesita tu aprobación antes de comprar:</p>
                <ListaSolicitudes solicitudes={solicitudesPendientes} monedaDe={monedaDe} decidir={puedo.decidir} alHacer={alHacer} />
              </>
            ) : null}
            {gastosPendientes.length ? (
              <>
                <p className="text-sm text-tinta/70">Gastos sin ticket: no suman hasta que los aceptes.</p>
                <ListaGastos gastos={gastosPendientes} monedaDe={monedaDe} decidir={puedo.decidir} alHacer={alHacer} />
              </>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-tinta/60">No hay nada esperando tu respuesta.</p>
        )}
      </section>

      <section aria-label="Tus gastos" className="flex flex-col gap-3">
        <h3 className="text-2xl">Gastos</h3>
        <ListaGastos
          gastos={v.gastos.filter((g) => g.estado !== "PENDIENTE_ACEPTACION")}
          monedaDe={monedaDe}
          decidir={false}
          alHacer={alHacer}
          vacio="Todavía no hay gastos cargados."
        />
      </section>

      {v.solicitudes.some((s) => s.estado !== "POR_APROBAR") ? (
        <section aria-label="Aprobaciones respondidas" className="flex flex-col gap-3">
          <h3 className="text-2xl">Aprobaciones respondidas</h3>
          <ListaSolicitudes solicitudes={v.solicitudes.filter((s) => s.estado !== "POR_APROBAR")} monedaDe={monedaDe} decidir={false} alHacer={alHacer} />
        </section>
      ) : null}

      <section aria-label="Pagos y recibos" className="flex flex-col gap-3">
        <h3 className="text-2xl">Pagos y recibos</h3>
        <ListaMovimientos movimientos={v.movimientos} monedaDe={monedaDe} vacio="Todavía no hiciste pagos ni depósitos." />
      </section>
    </section>
  );
}
