"use client";

// Spec 013 en el portal (RF-2, RF-4, RF-5; plan §6.10): las terminaciones de la
// obra, primero para el celular y en lenguaje llano. Cada selección es un
// muestrario de fichas con la recomendada destacada y la fecha límite; se
// elige deslizando y se comenta. Si se eligió un producto del catálogo, "Para
// pagar" con el comprobante y después el recibo. Las visitas de compras con
// fecha, lugar y lista. Las acciones salen de `puedo`: el contacto Solo
// lectura mira.
import Link from "next/link";
import { useCallback, useState } from "react";
import { VerArchivo } from "@/components/caja-chica/ver-archivo";
import { Comentarios } from "@/components/terminaciones/comentarios";
import { FichaOpcion } from "@/components/terminaciones/ficha-opcion";
import { PagarVenta } from "@/components/terminaciones/pagar-venta";
import { TarjetaVisita } from "@/components/terminaciones/visitas";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Deslizar } from "@/components/ui/deslizar";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { ObraDeLista, SeleccionVista, TerminacionesObra } from "@/lib/api/tipos";
import { textoVentaParaCliente } from "@/lib/catalogo-estudio";
import { hoyIso } from "@/lib/cobros";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaLimiteParaCliente, NOMBRE_ESTADO_COMPRA, opcionElegida, paraElegir } from "@/lib/terminaciones";
import { useCarga } from "@/lib/use-carga";

export function MisTerminaciones() {
  const { api } = useSesion();
  const cargar = useCallback(async (): Promise<TerminacionesObra[]> => {
    const obras = await pedir<ObraDeLista[]>(api.GET("/obras", { params: { query: {} } }));
    const vistas = await Promise.all(
      obras.map((o) => pedir<TerminacionesObra>(api.GET("/obras/{obraId}/terminaciones", { params: { path: { obraId: o.id } } })).catch(() => null)),
    );
    return vistas.filter((v): v is TerminacionesObra => !!v && (v.selecciones.length > 0 || ("visitas" in v && v.visitas.length > 0)));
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
        <h1 className="font-serif text-4xl">Terminaciones</h1>
        <p className="text-sm text-tinta/60">Las opciones que te preparamos para cada ambiente: elegí la que más te guste antes de la fecha.</p>
      </header>

      {aviso ? <Aviso tipo="exito">{aviso}</Aviso> : null}

      {!datos.length ? (
        <EstadoVacio titulo="Todavía no hay nada para elegir" pista="Cuando el estudio te prepare opciones de terminaciones, te avisamos por email y las vas a ver acá." />
      ) : (
        datos.map((v) => <TerminacionesDeObra key={v.obra.id} v={v} conTitulo={datos.length > 1} alHacer={hecho} />)
      )}
    </div>
  );
}

function TerminacionesDeObra({ v, conTitulo, alHacer }: { v: TerminacionesObra; conTitulo: boolean; alHacer: (texto: string) => Promise<void> }) {
  const selecciones = (v.selecciones as SeleccionVista[]).filter((s) => s.estado !== "CANCELADA");
  const abiertas = selecciones.filter((s) => s.estado === "ABIERTA");
  const elegidas = selecciones.filter((s) => s.estado === "ELEGIDA");
  const visitas = "visitas" in v ? v.visitas.filter((x) => x.estado === "AGENDADA") : [];

  return (
    <section aria-label={v.obra.nombre} className="flex flex-col gap-6">
      {conTitulo ? <h2 className="font-serif text-2xl">{v.obra.nombre}</h2> : null}

      <section aria-label="Para elegir" className="flex flex-col gap-4">
        <h3 className="text-2xl">Para elegir{abiertas.length ? ` (${paraElegir(abiertas)})` : ""}</h3>
        {abiertas.length ? (
          abiertas.map((s) => <SeleccionCliente key={`${s.id}-${s.version}`} obraId={v.obra.id} seleccion={s} alHacer={alHacer} />)
        ) : (
          <p className="text-sm text-tinta/60">No hay nada esperando tu elección.</p>
        )}
      </section>

      {elegidas.length ? (
        <section aria-label="Lo que elegiste" className="flex flex-col gap-4">
          <h3 className="text-2xl">Lo que elegiste</h3>
          {elegidas.map((s) => (
            <SeleccionCliente key={`${s.id}-${s.version}`} obraId={v.obra.id} seleccion={s} alHacer={alHacer} />
          ))}
        </section>
      ) : null}

      {visitas.length ? (
        <section aria-label="Tus visitas de compras" className="flex flex-col gap-3">
          <h3 className="text-2xl">Tus visitas de compras</h3>
          <ul className="flex flex-col gap-3">
            {visitas.map((vi) => (
              <TarjetaVisita key={vi.id} obraId={v.obra.id} visita={vi} gestiona={false} alCambiar={alHacer} />
            ))}
          </ul>
          <p className="text-sm">
            ¿Compraste algo en la visita?{" "}
            <Link href="/mi-obra/entregas" className="underline underline-offset-4">
              Registrar compra directa
            </Link>
          </p>
        </section>
      ) : null}
    </section>
  );
}

function SeleccionCliente({ obraId, seleccion: s, alHacer }: { obraId: string; seleccion: SeleccionVista; alHacer: (texto: string) => Promise<void> }) {
  const { api } = useSesion();
  const [candidata, setCandidata] = useState<string | null>(null);
  const [pagando, setPagando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const elegida = opcionElegida(s);
  const fecha = fechaLimiteParaCliente(s, hoyIso());
  const opcionCandidata = s.opciones.find((o) => o.id === candidata);

  async function elegir(opcionId: string) {
    setError(null);
    setOcupado(true);
    try {
      await pedir(api.POST("/selecciones/{id}/elegir", { params: { path: { id: s.id } }, body: { version: s.version, opcionId } }));
      const o = s.opciones.find((x) => x.id === opcionId);
      await alHacer(o?.delCatalogo ? `Elegiste ${o.titulo}. Ya podés pagarlo desde acá.` : `Elegiste ${o?.titulo ?? "la opción"}. ¡Gracias!`);
    } catch (e) {
      setError(mensajeDeError(e));
      setOcupado(false);
    }
  }

  return (
    <article aria-label={`${s.ubicacion}: ${s.titulo}`} className="flex flex-col gap-4 border p-4">
      <header className="flex flex-col gap-1">
        <p className="etiqueta text-tinta/60">{s.ubicacion}</p>
        <h4 className="text-2xl">{s.titulo}</h4>
        {fecha ? <p className="text-sm">{fecha}</p> : null}
        {s.descripcion ? <p className="text-sm text-tinta/70">{s.descripcion}</p> : null}
      </header>

      {elegida ? (
        <div className="flex flex-col gap-1 border-l-2 border-tinta bg-tinta/[0.03] px-3 py-2">
          <p>
            Elegiste: <strong>{elegida.titulo}</strong>
          </p>
          {s.estadoCompra ? <p className="text-sm text-tinta/70">Compra: {NOMBRE_ESTADO_COMPRA[s.estadoCompra].toLowerCase()}</p> : null}
        </div>
      ) : null}

      {s.venta ? (
        <div className="flex flex-col gap-3">
          <p className="font-serif text-xl" data-testid="venta" data-estado={s.venta.estado}>
            {textoVentaParaCliente(s.venta)}
          </p>
          {s.venta.pago?.recibo ? (
            <VerArchivo
              texto="Ver recibo"
              pedido={() => api.GET("/catalogo-estudio/pagos/{id}/recibo", { params: { path: { id: s.venta!.pago!.id } }, parseAs: "blob" })}
            />
          ) : null}
          {s.puedo.pagar ? (
            pagando ? (
              <PagarVenta
                ventaId={s.venta.id}
                obraId={obraId}
                total={s.venta.total}
                alCancelar={() => setPagando(false)}
                alPagar={async (texto) => {
                  setPagando(false);
                  await alHacer(texto);
                }}
              />
            ) : (
              <Boton className="self-start" onClick={() => setPagando(true)}>
                Pagar
              </Boton>
            )
          ) : null}
        </div>
      ) : null}

      {s.estado === "ABIERTA" && !s.puedo.elegir ? (
        <p className="text-sm text-tinta/60">Solo el titular o un contacto con acceso completo puede elegir.</p>
      ) : null}

      <div className="flex flex-col gap-3">
        {s.opciones.map((o) => (
          <FichaOpcion key={o.id} opcion={o} elegida={o.id === s.opcionElegidaId}>
            {s.puedo.elegir ? (
              <Boton
                variante={candidata === o.id ? "principal" : "secundario"}
                aria-pressed={candidata === o.id}
                onClick={() => setCandidata(candidata === o.id ? null : o.id)}
              >
                {candidata === o.id ? "La elegida" : `Elegir ${o.titulo}`}
              </Boton>
            ) : null}
          </FichaOpcion>
        ))}
      </div>

      {s.puedo.elegir && opcionCandidata ? (
        <div className="sticky bottom-4 flex flex-col gap-2 border bg-marfil p-3">
          <p className="text-sm">
            Vas a elegir <strong>{opcionCandidata.titulo}</strong>. Después no se puede cambiar desde acá.
          </p>
          <Deslizar etiqueta="Deslizá para elegir" cargando={ocupado} alConfirmar={() => void elegir(opcionCandidata.id)} />
        </div>
      ) : null}
      {error ? <Aviso>{error}</Aviso> : null}

      {s.comentarios ? <Comentarios seleccionId={s.id} comentarios={s.comentarios} puedeComentar={s.puedo.comentar} alComentar={alHacer} /> : null}
    </article>
  );
}
