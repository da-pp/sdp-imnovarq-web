"use client";

import { useSearchParams } from "next/navigation";
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import { type FiltrosAuditoria, filtrosDeUrl } from "@/lib/auditoria/filtros";
import type { Pagina, RegistroAuditoria } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";

type Filtros = FiltrosAuditoria;

/** "2026-12-07" del input date → inicio o fin del día local, en ISO. */
const isoDelDia = (fecha: string, fin: boolean) =>
  fecha ? new Date(`${fecha}T${fin ? "23:59:59.999" : "00:00:00"}`).toISOString() : undefined;

/** RF-10: consulta con filtros (CA-10.2). La Arquitecta ve solo los cambios de permisos. */
export function Auditoria() {
  const { api, usuario } = useSesion();
  const esArquitecta = usuario?.perfil === "ARQUITECTA";
  const params = useSearchParams();
  const [filtros, setFiltros] = useState<Filtros>(() => filtrosDeUrl(params));
  const [aplicados, setAplicados] = useState<Filtros>(() => filtrosDeUrl(params));
  const [items, setItems] = useState<RegistroAuditoria[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(
    async (f: Filtros, desde?: string) => {
      setError(null);
      try {
        const query = {
          limit: 50,
          cursor: desde,
          accion: f.accion.trim() || undefined,
          usuarioId: f.usuarioId.trim() || undefined,
          obraId: f.obraId.trim() || undefined,
          desde: isoDelDia(f.desde, false),
          hasta: isoDelDia(f.hasta, true),
        };
        const pagina = await pedir<Pagina<RegistroAuditoria>>(api.GET("/auditoria", { params: { query } }));
        setItems((previos) => (desde ? [...(previos ?? []), ...pagina.items] : pagina.items));
        setCursor(pagina.siguienteCursor);
      } catch (e) {
        setError(mensajeDeError(e));
      }
    },
    [api],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void cargar(aplicados);
  }, [cargar, aplicados]);

  function buscar(ev: FormEvent) {
    ev.preventDefault();
    setAplicados(filtros);
  }

  const campo = (k: keyof Filtros) => ({
    value: filtros[k],
    onChange: (e: ChangeEvent<HTMLInputElement>) => setFiltros((f) => ({ ...f, [k]: e.target.value })),
  });

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-4xl">Auditoría</h1>
        <p className="text-sm text-tinta/60">
          {esArquitecta
            ? "Cambios de permisos hechos por el administrador del sistema."
            : "Registro inmutable de accesos y acciones."}
        </p>
      </header>

      <form onSubmit={buscar} className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-6" aria-label="Filtros">
        {!esArquitecta ? <Campo etiqueta="Acción" placeholder="LOGIN" {...campo("accion")} /> : null}
        {!esArquitecta ? <Campo etiqueta="Usuario (id)" {...campo("usuarioId")} /> : null}
        {!esArquitecta ? <Campo etiqueta="Obra (id)" {...campo("obraId")} /> : null}
        <Campo etiqueta="Desde" type="date" {...campo("desde")} />
        <Campo etiqueta="Hasta" type="date" {...campo("hasta")} />
        <Boton type="submit" variante="secundario" className="self-end">
          Buscar
        </Boton>
      </form>

      <Aviso>{error}</Aviso>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[48rem] text-sm">
          <thead>
            <tr className="etiqueta text-left text-tinta/55">
              <th className="py-2 font-normal">Fecha</th>
              <th className="py-2 font-normal">Acción</th>
              <th className="py-2 font-normal">Usuario</th>
              <th className="py-2 font-normal">IP</th>
              <th className="py-2 font-normal">Detalle</th>
            </tr>
          </thead>
          <tbody>
            {items?.map((r) => (
              <tr key={r.id} className="border-t align-top">
                <td className="whitespace-nowrap py-3 pr-4">{fechaHora(r.fecha)}</td>
                <td className="py-3 pr-4 font-mono text-xs">{r.accion}</td>
                <td className="py-3 pr-4 font-mono text-xs" title={r.usuarioId ?? undefined}>
                  {r.usuarioId ? `${r.usuarioId.slice(0, 8)}…` : "—"}
                </td>
                <td className="py-3 pr-4 font-mono text-xs">{r.ip ?? "—"}</td>
                <td className="max-w-md py-3 font-mono text-xs break-all text-tinta/70">
                  {r.detalle ? JSON.stringify(r.detalle) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {items === null && !error ? <p className="py-4 text-sm text-tinta/50">Cargando…</p> : null}
        {items?.length === 0 ? <p className="py-4 text-sm text-tinta/55">No hay registros con esos filtros.</p> : null}
      </div>
      {cursor ? (
        <Boton variante="secundario" onClick={() => void cargar(aplicados, cursor)} className="self-start">
          Cargar más
        </Boton>
      ) : null}
    </div>
  );
}
