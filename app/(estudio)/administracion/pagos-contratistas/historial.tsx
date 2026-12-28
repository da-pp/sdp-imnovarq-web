"use client";

// Spec 010 RF-8 y RF-9: historial de pagos y anticipos a contratistas, con sus
// comprobantes. Administración además registra anticipos; la Arquitecta lee
// (la API no le manda el CBU).
import Link from "next/link";
import { useCallback, useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { AnticipoContratista, PagoContratista } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { NOMBRE_MEDIO, nombreContratista } from "@/lib/pagos-contratistas";
import { registraPagosContratistas } from "@/lib/perfiles";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";
import { RegistrarAnticipo } from "./registrar-anticipo";

const TH = "etiqueta py-1 font-normal text-tinta/60";

export function HistorialPagosContratistas() {
  const { api, usuario } = useSesion();
  const registra = registraPagosContratistas(usuario?.perfil ?? "CLIENTE");
  const cargar = useCallback(
    async () => {
      const [pagos, anticipos] = await Promise.all([
        pedir<PagoContratista[]>(api.GET("/pagos-contratistas", { params: { query: {} } })),
        pedir<AnticipoContratista[]>(api.GET("/anticipos", { params: { query: {} } })),
      ]);
      return { pagos, anticipos };
    },
    [api],
  );
  const { datos, error, cargando, recargar } = useCarga(cargar);
  const [contratista, setContratista] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "error" | "exito"; texto: string } | null>(null);

  const descargar = (pedido: Parameters<typeof abrirArchivo>[0]) =>
    void abrirArchivo(pedido).catch((e) => setAviso({ tipo: "error", texto: mensajeDeError(e) }));

  const todos = [...(datos?.pagos ?? []).map((p) => p.contratista), ...(datos?.anticipos ?? []).map((a) => a.contratista)];
  const contratistas = [...new Map(todos.map((c) => [c.id, nombreContratista(c)])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const pagos = (datos?.pagos ?? []).filter((p) => !contratista || p.contratista.id === contratista);
  const anticipos = (datos?.anticipos ?? []).filter((a) => !contratista || a.contratista.id === contratista);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="etiqueta text-salvia">Administración</p>
          <h1 className="font-serif text-4xl">Pagos a contratistas</h1>
          <p className="text-sm text-tinta/70">
            Pagos y anticipos registrados, con sus comprobantes. Las tareas aprobadas para pagar están en{" "}
            <Link href="/administracion/a-pagar" className="underline underline-offset-4">
              A pagar
            </Link>
            .
          </p>
        </div>
        {registra && !abierto ? <Boton onClick={() => setAbierto(true)}>Registrar anticipo</Boton> : null}
      </header>
      {error ? <Aviso>{error}</Aviso> : null}
      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}
      {registra && abierto ? (
        <RegistrarAnticipo
          alCerrar={() => setAbierto(false)}
          alRegistrar={async (a) => {
            setAbierto(false);
            setAviso({ tipo: "exito", texto: `Anticipo a ${nombreContratista(a.contratista)} registrado por ${montoParaMostrar(a.monto)}.` });
            await recargar();
          }}
        />
      ) : null}
      {cargando && !datos ? <p role="status">Cargando…</p> : null}
      {contratistas.length > 1 ? (
        <Selector
          etiqueta="Contratista"
          value={contratista}
          onChange={(e) => setContratista(e.target.value)}
          opciones={[{ valor: "", texto: "Todos" }, ...contratistas.map(([valor, texto]) => ({ valor, texto }))]}
        />
      ) : null}

      {datos ? (
        <section aria-label="Pagos" className="flex flex-col gap-2">
          <h2 className="font-serif text-2xl">Pagos</h2>
          {!pagos.length ? (
            <EstadoVacio titulo="Sin pagos" pista="Los pagos se registran desde A pagar." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left">
                    <th className={TH}>Fecha</th>
                    <th className={TH}>Contratista</th>
                    <th className={TH}>Tareas</th>
                    <th className={TH}>Medio</th>
                    <th className={`${TH} text-right`}>Total</th>
                    <th className={`${TH} text-right`}>Anticipos</th>
                    <th className={`${TH} text-right`}>Pagado</th>
                    <th className={TH}>
                      <span className="sr-only">Comprobante</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pagos.map((p) => (
                    <tr key={p.id} className="border-t align-top">
                      <td className="py-2">{diaParaMostrar(p.fecha)}</td>
                      <td className="py-2">{nombreContratista(p.contratista)}</td>
                      <td className="py-2">
                        {p.tareas.map((t) => (
                          <span key={t.tareaId} className="block">
                            {t.titulo} <span className="text-xs text-tinta/60">· {t.obra.nombre}</span>
                          </span>
                        ))}
                      </td>
                      <td className="py-2">
                        {NOMBRE_MEDIO[p.medio]}
                        {p.cuentaDestino?.cbu || p.cuentaDestino?.alias ? (
                          <span className="block text-xs text-tinta/60">{p.cuentaDestino.cbu ?? p.cuentaDestino.alias}</span>
                        ) : null}
                      </td>
                      <td className="py-2 text-right tabular-nums">{montoParaMostrar(p.totalTareas)}</td>
                      <td className="py-2 text-right tabular-nums">{montoParaMostrar(p.totalDescontado)}</td>
                      <td className="py-2 text-right font-medium tabular-nums">{montoParaMostrar(p.monto)}</td>
                      <td className="py-2 text-right">
                        {p.tieneComprobante ? (
                          <Boton
                            variante="texto"
                            onClick={() =>
                              descargar(() => api.GET("/pagos-contratistas/{id}/comprobante", { params: { path: { id: p.id } }, parseAs: "blob" }))
                            }
                          >
                            Comprobante
                          </Boton>
                        ) : (
                          <span className="text-tinta/40">Sin comprobante</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {datos ? (
        <section aria-label="Anticipos" className="flex flex-col gap-2">
          <h2 className="font-serif text-2xl">Anticipos</h2>
          {!anticipos.length ? (
            <EstadoVacio titulo="Sin anticipos" pista={registra ? "Registrá un anticipo con el botón de arriba." : "Todavía no hay anticipos."} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left">
                    <th className={TH}>Fecha</th>
                    <th className={TH}>Contratista</th>
                    <th className={TH}>Obra o tarea</th>
                    <th className={TH}>Medio</th>
                    <th className={`${TH} text-right`}>Monto</th>
                    <th className={`${TH} text-right`}>Saldo</th>
                    <th className={TH}>
                      <span className="sr-only">Comprobante</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {anticipos.map((a) => (
                    <tr key={a.id} className="border-t align-top">
                      <td className="py-2">{diaParaMostrar(a.fecha)}</td>
                      <td className="py-2">{nombreContratista(a.contratista)}</td>
                      <td className="py-2">
                        {a.tarea ? a.tarea.titulo : a.obra.nombre}
                        {a.tarea ? <span className="block text-xs text-tinta/60">{a.obra.nombre}</span> : null}
                        {a.nota ? <span className="block text-xs text-tinta/60">{a.nota}</span> : null}
                      </td>
                      <td className="py-2">{NOMBRE_MEDIO[a.medio]}</td>
                      <td className="py-2 text-right tabular-nums">{montoParaMostrar(a.monto)}</td>
                      <td className="py-2 text-right tabular-nums">{montoParaMostrar(a.saldo)}</td>
                      <td className="py-2 text-right">
                        {a.tieneComprobante ? (
                          <Boton
                            variante="texto"
                            onClick={() => descargar(() => api.GET("/anticipos/{id}/comprobante", { params: { path: { id: a.id } }, parseAs: "blob" }))}
                          >
                            Comprobante
                          </Boton>
                        ) : (
                          <span className="text-tinta/40">Sin comprobante</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
