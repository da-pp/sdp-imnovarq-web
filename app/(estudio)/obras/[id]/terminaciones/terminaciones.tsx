"use client";

// Spec 013 en el estudio (plan §6.10, H19: página aparte, sin pestaña nueva).
// La Arquitecta crea selecciones con opciones libres o del catálogo, prorroga,
// cancela, reabre, comenta y marca la compra; agenda, modifica y cancela
// visitas de compras, y ve la lista de compras de la obra. El Diseñador ve las
// selecciones y la opción elegida, sin precios, comentarios ni visitas
// (CA-2.5). Todo sale de `puedo` y de la proyección que arma la API.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { ListaCompras } from "@/components/terminaciones/lista-compras";
import { NuevaSeleccion } from "@/components/terminaciones/nueva-seleccion";
import { SeleccionEstudio } from "@/components/terminaciones/seleccion-estudio";
import { FormularioVisitaCompras, TarjetaVisita } from "@/components/terminaciones/visitas";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { EstadoObra, SeleccionVista, TerminacionesObra as Vista, VisitaCompras } from "@/lib/api/tipos";
import { NOMBRE_ESTADO_OBRA } from "@/lib/obras";
import { useSesion } from "@/lib/sesion/sesion";
import { listaPrecargada } from "@/lib/terminaciones";
import { useCarga } from "@/lib/use-carga";

export function TerminacionesObra() {
  const { id } = useParams<{ id: string }>();
  const { api, usuario } = useSesion();
  const cargar = useCallback(() => pedir<Vista>(api.GET("/obras/{obraId}/terminaciones", { params: { path: { obraId: id } } })), [api, id]);
  const { datos: v, error, recargar } = useCarga(cargar);
  const [accion, setAccion] = useState<"seleccion" | "visita" | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [cambios, setCambios] = useState(0);
  const esArquitecta = usuario?.perfil === "ARQUITECTA";

  async function hecho(texto: string) {
    setAccion(null);
    setAviso(texto);
    setCambios((c) => c + 1);
    await recargar();
  }

  if (error) return <Aviso>{error}</Aviso>;
  if (!v) return <p role="status">Cargando…</p>;

  const selecciones = v.selecciones as SeleccionVista[];
  const visitas: VisitaCompras[] | null = "visitas" in v ? v.visitas : null;
  const abiertas = selecciones.filter((s) => s.estado !== "CANCELADA");
  const canceladas = selecciones.filter((s) => s.estado === "CANCELADA");

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <Link href={`/obras/${id}`} className="etiqueta text-tinta/60 hover:underline">
          ← Carpeta de la obra
        </Link>
        <p className="etiqueta text-salvia">Terminaciones</p>
        <h1 className="font-serif text-4xl">{v.obra.nombre}</h1>
        <p className="text-sm text-tinta/70">{NOMBRE_ESTADO_OBRA[v.obra.estado as EstadoObra] ?? v.obra.estado}</p>
      </header>

      {aviso ? <Aviso tipo="exito">{aviso}</Aviso> : null}

      {v.puedo.crear || v.puedo.agendar ? (
        <div className="flex flex-wrap gap-3">
          {v.puedo.crear ? (
            <Boton aria-expanded={accion === "seleccion"} onClick={() => setAccion(accion === "seleccion" ? null : "seleccion")}>
              Nueva selección
            </Boton>
          ) : null}
          {v.puedo.agendar ? (
            <Boton variante="secundario" aria-expanded={accion === "visita"} onClick={() => setAccion(accion === "visita" ? null : "visita")}>
              Agendar visita
            </Boton>
          ) : null}
        </div>
      ) : null}

      {accion === "seleccion" ? <NuevaSeleccion obraId={id} alCrear={hecho} alCancelar={() => setAccion(null)} /> : null}
      {accion === "visita" ? (
        <FormularioVisitaCompras obraId={id} listaInicial={listaPrecargada(selecciones)} alGuardar={hecho} alCancelar={() => setAccion(null)} />
      ) : null}

      <section aria-label="Selecciones" className="flex flex-col gap-4">
        <h2 className="text-2xl">Selecciones</h2>
        {abiertas.length ? (
          abiertas.map((s) => <SeleccionEstudio key={`${s.id}-${s.version}`} seleccion={s} alCambiar={hecho} />)
        ) : (
          <EstadoVacio
            compacto
            titulo="Todavía no hay selecciones"
            pista={
              v.puedo.crear
                ? "Creá una selección para que el cliente elija entre 2 y 4 opciones antes de una fecha límite."
                : "Cuando la Arquitecta le pida al cliente que elija terminaciones, aparecen acá."
            }
          />
        )}
      </section>

      {visitas ? (
        <section aria-label="Visitas de compras" className="flex flex-col gap-4">
          <h2 className="text-2xl">Visitas de compras</h2>
          {visitas.length ? (
            <ul className="flex flex-col gap-3">
              {visitas.map((vi) => (
                <TarjetaVisita
                  key={`${vi.id}-${vi.version}`}
                  obraId={id}
                  visita={vi}
                  gestiona={v.puedo.agendar}
                  alCambiar={hecho}
                  pie={
                    esArquitecta && vi.estado === "AGENDADA" ? (
                      <Link href={`/obras/${id}/gastos`} className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">
                        Cargar gasto del cliente
                      </Link>
                    ) : null
                  }
                />
              ))}
            </ul>
          ) : (
            <EstadoVacio compacto titulo="No hay visitas de compras" pista="Agendá una visita con el cliente para comprar lo que eligió." />
          )}
        </section>
      ) : null}

      {esArquitecta ? (
        <section aria-label="Lista de compras de la obra" className="flex flex-col gap-4">
          <h2 className="text-2xl">Lista de compras de la obra</h2>
          <ListaCompras key={cambios} obraId={id} />
        </section>
      ) : null}

      {canceladas.length ? (
        <details className="flex flex-col gap-4">
          <summary className="etiqueta min-h-11 cursor-pointer py-3 text-tinta/60">Selecciones canceladas ({canceladas.length})</summary>
          <div className="flex flex-col gap-4">
            {canceladas.map((s) => (
              <SeleccionEstudio key={`${s.id}-${s.version}`} seleccion={s} alCambiar={hecho} />
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
