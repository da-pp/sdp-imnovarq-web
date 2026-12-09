"use client";

import { useCallback, useEffect, useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Cliente, CuotaDeCuenta, EstadoDeCuenta, Moneda, Pagina } from "@/lib/api/tipos";
import { nombreCliente } from "@/lib/clientes";
import { admiteHitoCumplido, admitePagoManual, diaParaMostrar, NOMBRE_ESTADO_CUOTA } from "@/lib/cobros";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { PagoManual } from "./pago-manual";

/** RF-4, RF-5, RF-6: la cuenta de un cliente, con el pago manual, el hito de evento y los recibos. */
export function CuentaDeCliente({ gestiona }: { gestiona: boolean }) {
  const { api } = useSesion();
  const [q, setQ] = useState("");
  const [encontrados, setEncontrados] = useState<Cliente[]>([]);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [cuenta, setCuenta] = useState<EstadoDeCuenta | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => {
      pedir<Pagina<Cliente>>(api.GET("/clientes", { params: { query: { q: q.trim(), limit: 10 } } }))
        .then((p) => setEncontrados(p.items))
        .catch((e) => setError(mensajeDeError(e)));
    }, 250);
    return () => clearTimeout(t);
  }, [api, q]);

  const cargarCuenta = useCallback(
    async (id: string) => {
      try {
        setCuenta(await pedir<EstadoDeCuenta>(api.GET("/estado-de-cuenta", { params: { query: { clienteId: id } } })));
        setError(null);
      } catch (e) {
        setError(mensajeDeError(e));
      }
    },
    [api],
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Campo etiqueta="Buscar cliente" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, email o teléfono" />
        {q.trim().length >= 2 && encontrados.length ? (
          <ul aria-label="Clientes encontrados" className="divide-y border-y">
            {encontrados.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className="min-h-11 w-full py-2 text-left hover:text-salvia"
                  onClick={() => {
                    setCliente(c);
                    setQ("");
                    setEncontrados([]);
                    void cargarCuenta(c.id);
                  }}
                >
                  {nombreCliente(c)}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <Aviso>{error}</Aviso>
      {cliente && cuenta ? (
        <section aria-label={`Cuenta de ${nombreCliente(cliente)}`} className="flex flex-col gap-6">
          <h2 className="text-2xl">{nombreCliente(cliente)}</h2>
          <dl className="flex flex-wrap gap-6 text-sm">
            {cuenta.saldos.map((s) => (
              <div key={s.moneda}>
                <dt className="etiqueta text-tinta/60">Pendiente {s.moneda === "USD" ? "en dólares" : "en pesos"}</dt>
                <dd className="tabular-nums">
                  {montoParaMostrar(s.pendiente, s.moneda)} de {montoParaMostrar(s.total, s.moneda)}
                </dd>
              </div>
            ))}
          </dl>
          {cuenta.presupuestos.length ? null : <p className="text-sm text-tinta/55">Este cliente no tiene cuotas.</p>}
          {cuenta.presupuestos.map((p) => (
            <div key={p.id} className="flex flex-col gap-2">
              <h3 className="text-lg">
                {p.codigo} · {p.objeto}
              </h3>
              <ol className="divide-y border-y">
                {p.cuotas.map((c) => (
                  <FilaCuota key={c.id} c={c} moneda={p.moneda} gestiona={gestiona} alCambiar={() => cargarCuenta(cliente.id)} />
                ))}
              </ol>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}

function FilaCuota({
  c,
  moneda,
  gestiona,
  alCambiar,
}: {
  c: CuotaDeCuenta;
  moneda: Moneda;
  gestiona: boolean;
  alCambiar: () => Promise<void>;
}) {
  const { api } = useSesion();
  const [pagando, setPagando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "error" | "exito"; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function hitoCumplido() {
    setOcupado(true);
    try {
      await pedir(api.POST("/cuotas/{id}/hito-cumplido", { params: { path: { id: c.id } } }));
      await alCambiar();
    } catch (e) {
      setAviso({ tipo: "error", texto: mensajeDeError(e) });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <li className="flex flex-col gap-3 py-3" aria-label={c.esSena ? "Seña" : `Cuota ${c.numero}`}>
      <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm sm:grid-cols-[6rem_1fr_9rem_8rem]">
        <span className="text-tinta/60">{c.esSena ? "Seña" : `Cuota ${c.numero}`}</span>
        <span>
          {c.concepto}
          {c.fechaPrevista ? <span className="text-tinta/55"> · vence {diaParaMostrar(c.fechaPrevista)}</span> : null}
        </span>
        <span className="text-right tabular-nums">{montoParaMostrar(c.monto, moneda)}</span>
        <span className="etiqueta text-right">{NOMBRE_ESTADO_CUOTA[c.estado]}</span>
      </div>
      {c.recibos.length ? (
        <ul aria-label="Recibos" className="flex flex-col gap-2 sm:ml-24">
          {c.recibos.map((r) => (
            <FilaRecibo key={r.id} r={r} gestiona={gestiona} alAnular={alCambiar} />
          ))}
        </ul>
      ) : null}
      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}
      <div className="flex flex-wrap gap-3 sm:ml-24">
        {gestiona && admitePagoManual(c.estado) && !pagando ? (
          <Boton variante="secundario" onClick={() => setPagando(true)}>
            Registrar pago
          </Boton>
        ) : null}
        {gestiona && admiteHitoCumplido(c) ? (
          <Boton variante="secundario" cargando={ocupado} onClick={() => void hitoCumplido()}>
            Marcar hito cumplido
          </Boton>
        ) : null}
      </div>
      {pagando ? (
        <PagoManual
          cuota={c}
          moneda={moneda}
          alCerrar={() => setPagando(false)}
          alRegistrar={async (recibo) => {
            setPagando(false);
            setAviso({ tipo: "exito", texto: `Pago registrado. Emitimos el recibo ${recibo}.` });
            await alCambiar();
          }}
        />
      ) : null}
    </li>
  );
}

function FilaRecibo({
  r,
  gestiona,
  alAnular,
}: {
  r: CuotaDeCuenta["recibos"][number];
  gestiona: boolean;
  alAnular: () => Promise<void>;
}) {
  const { api } = useSesion();
  const [anulando, setAnulando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function anular() {
    if (!motivo.trim()) return setError("Escribí el motivo de la anulación.");
    setOcupado(true);
    setError(null);
    try {
      await pedir(api.POST("/recibos/{id}/anular", { params: { path: { id: r.id } }, body: { motivo: motivo.trim() } }));
      await alAnular();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <li className="flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-4">
        <span className={r.estado === "ANULADO" ? "text-tinta/50 line-through" : ""}>Recibo {r.numero}</span>
        {r.estado === "ANULADO" ? <span className="text-tinta/55">Anulado: {r.motivoAnulacion}</span> : null}
        <Boton
          variante="texto"
          onClick={() =>
            void abrirArchivo(() => api.GET("/recibos/{id}/pdf", { params: { path: { id: r.id } }, parseAs: "blob" })).catch((e) =>
              setError(mensajeDeError(e)),
            )
          }
        >
          PDF
        </Boton>
        {gestiona && r.estado === "EMITIDO" ? (
          <Boton variante="texto" onClick={() => setAnulando(!anulando)}>
            Anular y reemitir
          </Boton>
        ) : null}
      </div>
      {anulando && r.estado === "EMITIDO" ? (
        <div className="flex flex-col gap-3">
          <AreaTexto etiqueta="Motivo de la anulación" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <Boton variante="secundario" className="self-start" cargando={ocupado} onClick={() => void anular()}>
            Anular y emitir uno nuevo
          </Boton>
        </div>
      ) : null}
      <Aviso>{error}</Aviso>
    </li>
  );
}
