"use client";

// Spec 014 en el estudio (plan §6.10, H17: página aparte, sin pestaña nueva).
// Tarjetas por encargo con estado, moneda, proveedor y "Llega el …"; al
// elegir una se abre el detalle (entrega, partidas, cuotas, instalación,
// documentos, pagos al proveedor y margen). Arquitecta y Administración operan
// según `puedo`; el Diseñador mira sin montos. `?encargo=<id>` abre uno.
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { DetalleEncargoDisenador, DetalleEncargoEstudio } from "@/components/encargos/detalle-estudio";
import { Aviso } from "@/components/ui/aviso";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { EncargosDeObra, EstadoObra } from "@/lib/api/tipos";
import { esVistaDisenador, esVistaEstudio, montosPorMoneda, NOMBRE_ESTADO_ENCARGO, textoEntrega } from "@/lib/encargos";
import { NOMBRE_ESTADO_OBRA } from "@/lib/obras";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

export function EncargosObra() {
  const { id } = useParams<{ id: string }>();
  const { api } = useSesion();
  const router = useRouter();
  const pedido = useSearchParams().get("encargo");
  const cargar = useCallback(() => pedir<EncargosDeObra>(api.GET("/obras/{obraId}/encargos", { params: { path: { obraId: id } } })), [api, id]);
  const { datos: v, error, recargar } = useCarga(cargar);
  const [aviso, setAviso] = useState<string | null>(null);

  async function hecho(texto: string) {
    setAviso(texto);
    await recargar();
  }

  if (error) return <Aviso>{error}</Aviso>;
  if (!v) return <p role="status">Cargando…</p>;

  const abierto = v.encargos.find((e) => e.id === pedido) ?? (v.encargos.length === 1 ? v.encargos[0] : null);
  const abrir = (encargoId: string | null) => {
    setAviso(null);
    router.replace(encargoId ? `/obras/${id}/encargos?encargo=${encargoId}` : `/obras/${id}/encargos`, { scroll: false });
  };

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <Link href={`/obras/${id}`} className="etiqueta text-tinta/60 hover:underline">
          ← Carpeta de la obra
        </Link>
        <p className="etiqueta text-salvia">Encargos a terceros</p>
        <h1 className="font-serif text-4xl">{v.obra.nombre}</h1>
        <p className="text-sm text-tinta/70">{NOMBRE_ESTADO_OBRA[v.obra.estado as EstadoObra] ?? v.obra.estado}</p>
      </header>

      {aviso ? <Aviso tipo="exito">{aviso}</Aviso> : null}

      {!v.encargos.length ? (
        <EstadoVacio
          titulo="Esta obra no tiene encargos"
          pista="Un encargo (muebles, mesada, mampara) nace cuando el cliente paga el anticipo de su presupuesto de tipo Encargo."
        />
      ) : (
        <ul aria-label="Encargos" className="grid gap-4 sm:grid-cols-2">
          {v.encargos.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                data-testid="tarjeta-encargo"
                aria-pressed={abierto?.id === e.id}
                onClick={() => abrir(abierto?.id === e.id ? null : e.id)}
                className="flex w-full flex-col gap-1 border p-4 text-left hover:border-salvia aria-pressed:border-tinta"
              >
                <span className="etiqueta text-tinta/60">
                  {NOMBRE_ESTADO_ENCARGO[e.estado]}
                  {"moneda" in e ? ` · ${e.moneda === "USD" ? "Dólares" : "Pesos"}` : ""}
                </span>
                <span className="text-xl">{e.titulo}</span>
                {esVistaEstudio(e) ? <span className="text-sm text-tinta/70">Proveedor: {e.proveedor?.nombre ?? "sin elegir"}</span> : null}
                <span className="text-sm">{textoEntrega(e)}</span>
                {esVistaEstudio(e) ? (
                  <span className="text-xs text-tinta/60">
                    Cobrado {montosPorMoneda(e.totales.cobrado, e.moneda)} · Saldo {montosPorMoneda(e.totales.saldo, e.moneda)}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      )}

      {abierto ? (
        esVistaEstudio(abierto) ? (
          <DetalleEncargoEstudio key={abierto.id} e={abierto} obraId={id} alCambiar={hecho} />
        ) : esVistaDisenador(abierto) ? (
          <DetalleEncargoDisenador key={abierto.id} e={abierto} />
        ) : null
      ) : v.encargos.length > 1 ? (
        <p className="text-sm text-tinta/60">Elegí un encargo para ver el detalle.</p>
      ) : null}
    </div>
  );
}
