"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { type FormEvent, useCallback, useRef, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Seccion } from "@/components/ui/seccion";
import { nuevoId } from "@/lib/ids";
import { erroresPorCampo, mensajeDeError, pedir } from "@/lib/api/errores";
import type { AmbienteRelevado, Archivo, CambiosRelevamiento, Relevamiento, TipoAmbiente, TipoInmueble } from "@/lib/api/tipos";
import { aDecimal, decimalParaMostrar, medidas, NOMBRE_AMBIENTE, NOMBRE_INMUEBLE } from "@/lib/relevamientos";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";
import { vacioAdjuntos, vacioAmbientes } from "@/lib/vacios";
import { FotoProtegida, useAbrirArchivo } from "./foto";
import { ColaVisible, useSubidor } from "./subidas";

const INMUEBLES = [{ valor: "", texto: "Sin definir" }, ...Object.entries(NOMBRE_INMUEBLE).map(([valor, texto]) => ({ valor, texto }))];
const AMBIENTES = Object.entries(NOMBRE_AMBIENTE).map(([valor, texto]) => ({ valor, texto }));

type Cambios = CambiosRelevamiento;

/** RF-5: relevamiento en el lugar, pensado para el celular (Constitución VI). */
export function DetalleRelevamiento() {
  const { id } = useParams<{ id: string }>();
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<Relevamiento>(api.GET("/relevamientos/{id}", { params: { path: { id } } })), [api, id]);
  const { datos: r, setDatos, error, recargar } = useCarga(cargar);

  // Al terminar varias subidas seguidas, una sola recarga.
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const recargarPronto = useCallback(() => {
    clearTimeout(espera.current);
    espera.current = setTimeout(() => void recargar(), 600);
  }, [recargar]);

  if (error) return <Aviso>{error}</Aviso>;
  if (!r)
    return (
      <p role="status" className="text-sm text-tinta/50">
        Cargando…
      </p>
    );

  async function guardar(cambios: Cambios) {
    const actualizado = await pedir<Relevamiento>(api.PATCH("/relevamientos/{id}", { params: { path: { id } }, body: cambios }));
    setDatos(actualizado);
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-2 pb-48">
      <Link href={`/clientes/${r.clienteId}`} className="etiqueta text-tinta/55 hover:text-tinta">
        ← Ficha del cliente
      </Link>
      <header className="pb-2">
        <h1 className="text-3xl sm:text-4xl">{r.direccion}</h1>
        <p className="mt-1 text-sm text-tinta/55">Relevamiento del {fechaHora(r.createdAt)}</p>
        <Link
          href={`/presupuestos/nuevo?cliente=${r.clienteId}&relevamiento=${r.id}`}
          className="etiqueta mt-3 inline-flex min-h-11 items-center border border-tinta px-5 py-3 hover:border-salvia hover:text-salvia"
        >
          Presupuestar este relevamiento
        </Link>
      </header>

      <Inmueble r={r} alGuardar={guardar} />
      <Ambientes r={r} alCambiar={() => void recargar()} alSubir={recargarPronto} />
      <FichaTecnica r={r} alGuardar={guardar} />
      <Adjuntos r={r} alSubir={recargarPronto} />
      <ColaVisible />
    </div>
  );
}

/** Guarda una sección y muestra el resultado junto a ella. */
function useGuardado(alGuardar: (c: Cambios) => Promise<void>) {
  const [estado, setEstado] = useState<{ error?: string; errores?: Record<string, string>; ok?: boolean; cargando?: boolean }>({});
  async function enviar(cambios: Cambios) {
    setEstado({ cargando: true });
    try {
      await alGuardar(cambios);
      setEstado({ ok: true });
    } catch (e) {
      setEstado({ error: mensajeDeError(e), errores: erroresPorCampo(e) });
    }
  }
  return { estado, enviar };
}

function Inmueble({ r, alGuardar }: { r: Relevamiento; alGuardar: (c: Cambios) => Promise<void> }) {
  const [d, setD] = useState({
    direccion: r.direccion,
    tipoInmueble: r.tipoInmueble ?? "",
    piso: r.piso ?? "",
    ascensor: r.ascensor ?? false,
    superficieTotal: decimalParaMostrar(r.superficieTotal),
    superficieIntervenir: decimalParaMostrar(r.superficieIntervenir),
  });
  const [locales, setLocales] = useState<Record<string, string>>({});
  const { estado, enviar } = useGuardado(alGuardar);

  function guardar(ev: FormEvent) {
    ev.preventDefault();
    const total = aDecimal(d.superficieTotal);
    const intervenir = aDecimal(d.superficieIntervenir);
    const mal: Record<string, string> = {};
    if (total === undefined) mal.superficieTotal = "Número positivo con hasta 2 decimales.";
    if (intervenir === undefined) mal.superficieIntervenir = "Número positivo con hasta 2 decimales.";
    setLocales(mal);
    if (Object.keys(mal).length) return;
    void enviar({
      direccion: d.direccion.trim(),
      tipoInmueble: (d.tipoInmueble || null) as TipoInmueble | null,
      piso: d.piso.trim() || null,
      ascensor: d.ascensor,
      ...(total !== null ? { superficieTotal: total } : {}),
      ...(intervenir !== null ? { superficieIntervenir: intervenir } : {}),
    });
  }

  const errores = { ...estado.errores, ...locales };
  return (
    <Seccion titulo="Inmueble">
      <form aria-label="Inmueble" onSubmit={guardar} noValidate className="flex flex-col gap-4">
        <Campo etiqueta="Dirección" value={d.direccion} onChange={(e) => setD({ ...d, direccion: e.target.value })} error={errores.direccion} />
        <div className="grid grid-cols-2 gap-4">
          <Selector etiqueta="Tipo de inmueble" opciones={INMUEBLES} value={d.tipoInmueble} onChange={(e) => setD({ ...d, tipoInmueble: e.target.value })} />
          <Campo etiqueta="Piso / depto" value={d.piso} onChange={(e) => setD({ ...d, piso: e.target.value })} />
          <Campo
            etiqueta="Superficie total (m²)"
            inputMode="decimal"
            value={d.superficieTotal}
            onChange={(e) => setD({ ...d, superficieTotal: e.target.value })}
            error={errores.superficieTotal}
          />
          <Campo
            etiqueta="A intervenir (m²)"
            inputMode="decimal"
            value={d.superficieIntervenir}
            onChange={(e) => setD({ ...d, superficieIntervenir: e.target.value })}
            error={errores.superficieIntervenir}
          />
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={d.ascensor} onChange={(e) => setD({ ...d, ascensor: e.target.checked })} className="size-5 accent-tinta" />
          Tiene ascensor
        </label>
        <Pie estado={estado} />
      </form>
    </Seccion>
  );
}

function Pie({ estado, texto = "Guardar" }: { estado: { error?: string; ok?: boolean; cargando?: boolean }; texto?: string }) {
  return (
    <>
      <Aviso>{estado.error}</Aviso>
      <div className="flex items-center gap-4">
        <Boton type="submit" variante="secundario" cargando={estado.cargando}>
          {texto}
        </Boton>
        {estado.ok ? (
          <span role="status" className="text-xs text-salvia">
            Guardado
          </span>
        ) : null}
      </div>
    </>
  );
}

/** CA-5.4: estado previo y datos de ficha técnica que ya se conocen. */
function FichaTecnica({ r, alGuardar }: { r: Relevamiento; alGuardar: (c: Cambios) => Promise<void> }) {
  const servicios = (r.servicios ?? {}) as Record<string, boolean>;
  const reglamento = (r.reglamento ?? {}) as Record<string, string>;
  const [d, setD] = useState({
    estructura: r.estructura ?? "",
    estadoPrevio: r.estadoPrevio ?? "",
    acopio: r.acopio ?? "",
    agua: servicios.agua ?? false,
    luz: servicios.luz ?? false,
    gas: servicios.gas ?? false,
    horariosRuido: reglamento.horariosRuido ?? "",
    cargaDescarga: reglamento.cargaDescarga ?? "",
    usoAscensor: reglamento.usoAscensor ?? "",
  });
  const { estado, enviar } = useGuardado(alGuardar);
  const texto = (v: string) => v.trim() || null;

  function guardar(ev: FormEvent) {
    ev.preventDefault();
    const reglas = Object.fromEntries(
      (["horariosRuido", "cargaDescarga", "usoAscensor"] as const).filter((k) => d[k].trim()).map((k) => [k, d[k].trim()]),
    );
    void enviar({
      estructura: texto(d.estructura),
      estadoPrevio: texto(d.estadoPrevio),
      acopio: texto(d.acopio),
      servicios: { agua: d.agua, luz: d.luz, gas: d.gas },
      reglamento: Object.keys(reglas).length ? reglas : null,
    });
  }

  return (
    <Seccion titulo="Estado previo y ficha técnica" descripcion="Lo que ya sepas; se completa después en la obra.">
      <form aria-label="Ficha técnica" onSubmit={guardar} noValidate className="flex flex-col gap-4">
        <AreaTexto etiqueta="Estado previo" value={d.estadoPrevio} onChange={(e) => setD({ ...d, estadoPrevio: e.target.value })} />
        <Campo etiqueta="Tipo de estructura" value={d.estructura} onChange={(e) => setD({ ...d, estructura: e.target.value })} />
        <fieldset>
          <legend className="etiqueta mb-2 text-tinta/60">Servicios disponibles</legend>
          <div className="flex gap-6 text-sm">
            {(["agua", "luz", "gas"] as const).map((s) => (
              <label key={s} className="flex items-center gap-2 capitalize">
                <input type="checkbox" checked={d[s]} onChange={(e) => setD({ ...d, [s]: e.target.checked })} className="size-5 accent-tinta" />
                {s}
              </label>
            ))}
          </div>
        </fieldset>
        <Campo etiqueta="Zonas de acopio y descarga" value={d.acopio} onChange={(e) => setD({ ...d, acopio: e.target.value })} />
        <fieldset className="flex flex-col gap-4">
          <legend className="etiqueta mb-2 text-tinta/60">Reglamento del edificio</legend>
          <Campo etiqueta="Horarios de ruido" value={d.horariosRuido} onChange={(e) => setD({ ...d, horariosRuido: e.target.value })} />
          <Campo etiqueta="Carga y descarga" value={d.cargaDescarga} onChange={(e) => setD({ ...d, cargaDescarga: e.target.value })} />
          <Campo etiqueta="Uso del ascensor" value={d.usoAscensor} onChange={(e) => setD({ ...d, usoAscensor: e.target.value })} />
        </fieldset>
        <Pie estado={estado} />
      </form>
    </Seccion>
  );
}

/** Botones de cámara y galería: inputs de archivo nativos (en el celular abren la cámara). */
function ElegirFotos({ alElegir, etiqueta }: { alElegir: (f: FileList) => void; etiqueta: string }) {
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const elegir = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) alElegir(e.target.files);
    e.target.value = "";
  };
  return (
    <div className="flex flex-wrap gap-3">
      <Boton type="button" variante="secundario" onClick={() => camara.current?.click()}>
        Sacar foto
      </Boton>
      <Boton type="button" variante="texto" onClick={() => galeria.current?.click()}>
        Elegir de la galería
      </Boton>
      <input ref={camara} type="file" accept="image/*" capture="environment" hidden aria-label={`Sacar foto de ${etiqueta}`} onChange={elegir} />
      <input ref={galeria} type="file" accept="image/*" multiple hidden aria-label={`Fotos de ${etiqueta}`} onChange={elegir} />
    </div>
  );
}

/** CA-5.2: ambientes con medidas, observaciones y fotos. */
function Ambientes({ r, alCambiar, alSubir }: { r: Relevamiento; alCambiar: () => void; alSubir: () => void }) {
  const { subir } = useSubidor();
  const [abierto, setAbierto] = useState(r.ambientes.length === 0);
  return (
    <Seccion titulo="Ambientes">
      {r.ambientes.length === 0 ? <EstadoVacio compacto titulo={vacioAmbientes().titulo} pista={vacioAmbientes().pista} /> : null}
      <ul className="flex flex-col gap-6">
        {r.ambientes.map((a) => (
          <li key={a.id}>
            <TarjetaAmbiente a={a} alElegir={(f) => subir(f, { entidad: "ambiente", entidadId: a.id }, a.nombre ?? NOMBRE_AMBIENTE[a.tipo], alSubir)} />
          </li>
        ))}
      </ul>
      {abierto ? (
        <NuevoAmbiente
          relevamientoId={r.id}
          alGuardar={() => {
            setAbierto(false);
            alCambiar();
          }}
          alCancelar={r.ambientes.length ? () => setAbierto(false) : undefined}
        />
      ) : (
        <Boton variante="secundario" className="self-start" onClick={() => setAbierto(true)}>
          Agregar ambiente
        </Boton>
      )}
    </Seccion>
  );
}

function TarjetaAmbiente({ a, alElegir }: { a: AmbienteRelevado; alElegir: (f: FileList) => void }) {
  const nombre = a.nombre ?? NOMBRE_AMBIENTE[a.tipo];
  return (
    <article aria-label={nombre} className="flex flex-col gap-3 border border-tinta/10 p-4">
      <div>
        <h3 className="text-xl">{nombre}</h3>
        <p className="text-sm text-tinta/60">
          {a.nombre ? `${NOMBRE_AMBIENTE[a.tipo]} · ` : ""}
          {medidas(a)}
        </p>
        {a.observaciones ? <p className="mt-1 text-sm">{a.observaciones}</p> : null}
      </div>
      {a.archivos.length ? (
        <ul aria-label={`Fotos de ${nombre}`} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {a.archivos.map((f) => (
            <li key={f.id}>
              <FotoProtegida archivo={f} className="aspect-square w-full" />
            </li>
          ))}
        </ul>
      ) : null}
      <ElegirFotos etiqueta={nombre} alElegir={alElegir} />
    </article>
  );
}

function NuevoAmbiente({ relevamientoId, alGuardar, alCancelar }: { relevamientoId: string; alGuardar: () => void; alCancelar?: () => void }) {
  const { api } = useSesion();
  const [d, setD] = useState({ tipo: "COCINA", nombre: "", largo: "", ancho: "", alto: "", observaciones: "" });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  // Constitución VI: id generado en el cliente, uno por formulario. El reintento
  // con mala señal lo repite y el backend no duplica el ambiente (T033, H7).
  const [id] = useState(nuevoId);

  async function guardar(ev: FormEvent) {
    ev.preventDefault();
    const mal: Record<string, string> = {};
    const medida = (k: "largo" | "ancho" | "alto") => {
      const v = aDecimal(d[k]);
      if (v === undefined) mal[k] = "En metros, con hasta 2 decimales.";
      return v ?? undefined;
    };
    const cuerpo = {
      id,
      tipo: d.tipo as TipoAmbiente,
      nombre: d.nombre.trim() || undefined,
      largo: medida("largo"),
      ancho: medida("ancho"),
      alto: medida("alto"),
      observaciones: d.observaciones.trim() || undefined,
    };
    setErrores(mal);
    if (Object.keys(mal).length) return;
    setError(null);
    setCargando(true);
    try {
      await pedir(api.POST("/relevamientos/{id}/ambientes", { params: { path: { id: relevamientoId } }, body: cuerpo }));
      alGuardar();
    } catch (e) {
      setErrores(erroresPorCampo(e));
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <form aria-label="Nuevo ambiente" onSubmit={guardar} noValidate className="flex flex-col gap-4 border border-dashed border-tinta/20 p-4">
      <div className="grid grid-cols-2 gap-4">
        <Selector etiqueta="Ambiente" opciones={AMBIENTES} value={d.tipo} onChange={(e) => setD({ ...d, tipo: e.target.value })} />
        <Campo etiqueta="Nombre (opcional)" placeholder="Baño en suite" value={d.nombre} onChange={(e) => setD({ ...d, nombre: e.target.value })} />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Campo etiqueta="Largo (m)" inputMode="decimal" value={d.largo} onChange={(e) => setD({ ...d, largo: e.target.value })} error={errores.largo} />
        <Campo etiqueta="Ancho (m)" inputMode="decimal" value={d.ancho} onChange={(e) => setD({ ...d, ancho: e.target.value })} error={errores.ancho} />
        <Campo etiqueta="Alto (m)" inputMode="decimal" value={d.alto} onChange={(e) => setD({ ...d, alto: e.target.value })} error={errores.alto} />
      </div>
      <AreaTexto etiqueta="Observaciones" value={d.observaciones} onChange={(e) => setD({ ...d, observaciones: e.target.value })} />
      <Aviso>{error}</Aviso>
      <div className="flex gap-4">
        <Boton type="submit" cargando={cargando}>
          Guardar ambiente
        </Boton>
        {alCancelar ? (
          <Boton type="button" variante="secundario" onClick={alCancelar}>
            Cancelar
          </Boton>
        ) : null}
      </div>
    </form>
  );
}

/** CA-5.5: planos existentes, reglamento en PDF. */
function Adjuntos({ r, alSubir }: { r: Relevamiento; alSubir: () => void }) {
  const { subir } = useSubidor();
  const abrir = useAbrirArchivo();
  const entrada = useRef<HTMLInputElement>(null);
  const icono = (f: Archivo) => (f.mime === "application/pdf" ? "PDF" : "IMG");
  return (
    <Seccion titulo="Adjuntos" descripcion="Planos existentes, reglamento en PDF.">
      {r.archivos.length ? (
        <ul aria-label="Adjuntos" className="divide-y border-y">
          {r.archivos.map((f) => (
            <li key={f.id}>
              <button type="button" onClick={() => void abrir(f)} className="flex w-full items-center gap-3 py-3 text-left hover:text-salvia">
                <span className="etiqueta w-10 text-tinta/55">{icono(f)}</span>
                <span className="truncate">{f.nombre}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EstadoVacio compacto titulo={vacioAdjuntos().titulo} pista={vacioAdjuntos().pista} />
      )}
      <Boton type="button" variante="secundario" className="self-start" onClick={() => entrada.current?.click()}>
        Adjuntar archivo
      </Boton>
      <input
        ref={entrada}
        type="file"
        accept="application/pdf,image/*"
        multiple
        hidden
        aria-label="Adjuntar archivo"
        onChange={(e) => {
          if (e.target.files?.length) subir(e.target.files, { entidad: "relevamiento", entidadId: r.id }, "Adjuntos", alSubir);
          e.target.value = "";
        }}
      />
    </Seccion>
  );
}
