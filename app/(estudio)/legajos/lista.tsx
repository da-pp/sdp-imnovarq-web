"use client";

// Spec 010 CA-1.6: legajos de contratistas y diseñadores con su habilitación
// de hoy. Administración arranca en "Pendientes" (incompletos, con
// documentación vencida o por vencer) para completarlos.
import Link from "next/link";
import { type FormEvent, useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { EstadoUsuario, ResumenLegajo } from "@/lib/api/tipos";
import { editaLegajos, textoDocumentoPendiente, textoFaltantes, textoHabilitacion } from "@/lib/legajos";
import { useSesion } from "@/lib/sesion/sesion";
import { NOMBRE_ESTADO, NOMBRE_PERFIL } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

type Perfil = "" | "CONTRATISTA" | "DISENADOR";

export function ListaLegajos() {
  const { api, usuario } = useSesion();
  const administra = editaLegajos(usuario?.perfil ?? "");
  const [pendientes, setPendientes] = useState(administra);
  const [perfil, setPerfil] = useState<Perfil>("");
  const [texto, setTexto] = useState("");
  const [q, setQ] = useState("");

  const cargar = useCallback(
    () =>
      pedir<ResumenLegajo[]>(
        api.GET("/legajos", {
          params: { query: { pendientes: pendientes ? "true" : "false", ...(perfil ? { perfil } : {}), ...(q ? { q } : {}) } },
        }),
      ),
    [api, pendientes, perfil, q],
  );
  const { datos, error, cargando } = useCarga(cargar);

  function buscar(ev: FormEvent) {
    ev.preventDefault();
    setQ(texto.trim());
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="etiqueta text-salvia">Contratistas y diseñadores</p>
        <h1 className="font-serif text-4xl">Legajos</h1>
        {!administra ? <p className="mt-1 text-sm text-tinta/60">En lectura y sin datos personales (DNI, CUIT, CBU, fecha de nacimiento).</p> : null}
      </header>

      <div className="flex flex-wrap items-end gap-4">
        <Selector
          etiqueta="Mostrar"
          value={pendientes ? "pendientes" : "todos"}
          onChange={(e) => setPendientes(e.target.value === "pendientes")}
          opciones={[
            { valor: "pendientes", texto: "Pendientes de completar" },
            { valor: "todos", texto: "Todos" },
          ]}
        />
        <Selector
          etiqueta="Perfil"
          value={perfil}
          onChange={(e) => setPerfil(e.target.value as Perfil)}
          opciones={[
            { valor: "", texto: "Todos" },
            { valor: "CONTRATISTA", texto: "Contratistas" },
            { valor: "DISENADOR", texto: "Diseño" },
          ]}
        />
        <form onSubmit={buscar} className="flex items-end gap-2">
          <Campo etiqueta="Buscar por nombre o email" type="search" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <Boton type="submit" variante="secundario">
            Buscar
          </Boton>
        </form>
      </div>

      <Aviso>{error}</Aviso>
      {cargando && !datos ? <p role="status">Cargando…</p> : null}
      {datos && !datos.length ? (
        pendientes ? (
          <EstadoVacio titulo="No hay legajos pendientes" pista="Todos los legajos están completos y con la documentación al día." />
        ) : (
          <EstadoVacio titulo="Sin legajos" pista="Cada cuenta de contratista o diseñador que da de alta el sistema tiene su legajo acá." />
        )
      ) : null}

      {datos?.length ? (
        <ul className="flex flex-col divide-y border-y">
          {datos.map((l) => (
            <FilaLegajo key={l.id} l={l} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function FilaLegajo({ l }: { l: ResumenLegajo }) {
  const habilitacion = textoHabilitacion(l);
  const faltan = textoFaltantes(l.faltantes);
  return (
    <li>
      <Link href={`/legajos/${l.id}`} className="flex min-h-11 flex-col gap-1 py-4 hover:bg-tinta/5 sm:px-2">
        <span className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-lg">
            {l.usuario.nombre} {l.usuario.apellido}
          </span>
          <span className="etiqueta text-tinta/55">
            {NOMBRE_PERFIL[l.usuario.perfil]}
            {l.usuario.estado !== "ACTIVA" ? ` · ${NOMBRE_ESTADO[l.usuario.estado as EstadoUsuario] ?? l.usuario.estado}` : ""}
          </span>
        </span>
        {l.gremios.length ? <span className="text-sm text-tinta/70">{l.gremios.map((g) => g.nombre).join(", ")}</span> : null}
        {habilitacion ? <span className={`text-sm ${l.habilitado ? "text-salvia" : "font-medium"}`}>{habilitacion}</span> : null}
        {faltan ? <span className="text-sm text-tinta/70">{faltan}</span> : null}
        {l.documentos.map((d) => (
          <span key={d.id} className="text-sm text-tinta/70">
            {textoDocumentoPendiente(d)}
          </span>
        ))}
      </Link>
    </li>
  );
}
