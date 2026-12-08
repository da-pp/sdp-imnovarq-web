"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Cliente, EstadoCliente, Pagina } from "@/lib/api/tipos";
import { NOMBRE_ESTADO_CLIENTE, nombreCliente, telefonoParaMostrar } from "@/lib/clientes";
import { useSesion } from "@/lib/sesion/sesion";
import { type Vacio, vacioClientes } from "@/lib/vacios";
import { FormularioCliente } from "./formulario-cliente";

const ESTADOS = [
  { valor: "", texto: "Potenciales y activos" },
  { valor: "POTENCIAL", texto: "Potenciales" },
  { valor: "ACTIVO", texto: "Activos" },
  { valor: "INACTIVO", texto: "Inactivos" },
];

/** RF-2: búsqueda por nombre, email, teléfono o dirección de relevamiento. */
export function ListaClientes() {
  const { api, usuario } = useSesion();
  const router = useRouter();
  const esArquitecta = usuario?.perfil === "ARQUITECTA";
  const [q, setQ] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState("");
  const [items, setItems] = useState<Cliente[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [alta, setAlta] = useState(false);

  // Busca medio segundo después de dejar de escribir.
  useEffect(() => {
    const t = setTimeout(() => setBusqueda(q.trim()), 400);
    return () => clearTimeout(t);
  }, [q]);

  const cargar = useCallback(
    async (desde?: string) => {
      setError(null);
      try {
        const query = {
          q: busqueda || undefined,
          estado: (estado || undefined) as EstadoCliente | undefined,
          limit: 30,
          cursor: desde,
        };
        const p = await pedir<Pagina<Cliente>>(api.GET("/clientes", { params: { query } }));
        setItems((previos) => (desde ? [...(previos ?? []), ...p.items] : p.items));
        setCursor(p.siguienteCursor);
      } catch (e) {
        setError(mensajeDeError(e));
      }
    },
    [api, busqueda, estado],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void cargar();
  }, [cargar]);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-4xl">Clientes</h1>
        {esArquitecta && !alta ? <Boton onClick={() => setAlta(true)}>Nuevo cliente</Boton> : null}
      </header>

      {alta ? (
        <FormularioCliente alGuardar={(c) => router.push(`/clientes/${c.id}`)} alCancelar={() => setAlta(false)} />
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_16rem]">
        <Campo
          etiqueta="Buscar"
          type="search"
          placeholder="Nombre, email, teléfono o dirección"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Selector etiqueta="Estado" opciones={ESTADOS} value={estado} onChange={(e) => setEstado(e.target.value)} />
      </div>

      <Aviso>{error}</Aviso>

      {items === null ? (
        <p role="status" className="text-sm text-tinta/50">
          Cargando…
        </p>
      ) : items.length === 0 ? (
        <ListaVacia
          vacio={vacioClientes({ busqueda, estado: estado as EstadoCliente | "", puedeCrear: esArquitecta })}
          alCrear={alta ? undefined : () => setAlta(true)}
          alLimpiar={() => {
            setQ("");
            setBusqueda("");
            setEstado("");
          }}
        />
      ) : (
        <ul aria-label="Clientes" className="divide-y border-y">
          {items.map((c) => (
            <li key={c.id}>
              <Link
                href={`/clientes/${c.id}`}
                className="grid grid-cols-1 gap-1 py-4 hover:bg-tinta/[0.03] sm:grid-cols-[1fr_8rem_14rem_10rem] sm:items-center sm:gap-4 sm:px-2"
              >
                <span className="font-normal">{nombreCliente(c)}</span>
                <span className="etiqueta text-tinta/55">{NOMBRE_ESTADO_CLIENTE[c.estado]}</span>
                <span className="truncate text-sm text-tinta/70">{c.email ?? "—"}</span>
                <span className="text-sm text-tinta/70">{telefonoParaMostrar(c.telefono)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {cursor ? (
        <Boton variante="secundario" onClick={() => void cargar(cursor)} className="self-start">
          Ver más
        </Boton>
      ) : null}
    </div>
  );
}

function ListaVacia({ vacio, alCrear, alLimpiar }: { vacio: Vacio; alCrear?: () => void; alLimpiar: () => void }) {
  return (
    <EstadoVacio titulo={vacio.titulo} pista={vacio.pista}>
      {vacio.accion === "crear" && alCrear ? <Boton onClick={alCrear}>Nuevo cliente</Boton> : null}
      {vacio.accion === "limpiar" ? (
        <Boton variante="secundario" onClick={alLimpiar}>
          Ver todos
        </Boton>
      ) : null}
    </EstadoVacio>
  );
}
