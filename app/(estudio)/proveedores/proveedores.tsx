"use client";

// Spec 014 (RF-6, plan §6.10): proveedores del estudio para la Arquitecta y
// Administración. Lista con buscador y estado; alta y edición (nombre, CUIT
// validado, teléfono, email y notas); Inactivar o Activar, y Borrar solo si
// nunca se usó (CA-6.2). El contacto externo de la 002 se muestra si lo tiene.
import { useCallback, useMemo, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { ProveedorEstudio } from "@/lib/api/tipos";
import { nuevoId } from "@/lib/ids";
import {
  accionesProveedor,
  armarCambioEstado,
  armarEdicionProveedor,
  armarProveedor,
  cuitParaMostrar,
  type ErroresProveedor,
  type FiltroEstadoProveedor,
  filtrarProveedores,
  type FormularioProveedor,
  formularioDeProveedor,
  formularioVacio,
  NOMBRE_ESTADO_PROVEEDOR,
} from "@/lib/proveedores";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

export function Proveedores() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<ProveedorEstudio[]>(api.GET("/proveedores", { params: { query: {} } })), [api]);
  const { datos, error, recargar } = useCarga(cargar);
  const [q, setQ] = useState("");
  const [estado, setEstado] = useState<FiltroEstadoProveedor>("ACTIVO");
  // null: nuevo; id: edición; undefined: cerrado.
  const [editando, setEditando] = useState<string | null | undefined>(undefined);
  const [aviso, setAviso] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  const visibles = useMemo(() => filtrarProveedores(datos ?? [], q, estado), [datos, q, estado]);
  const enEdicion = editando ? (datos?.find((p) => p.id === editando) ?? null) : null;

  async function accion(hacer: () => Promise<unknown>, texto: string) {
    setErrorAccion(null);
    setAviso(null);
    try {
      await hacer();
      setAviso(texto);
      await recargar();
    } catch (e) {
      setErrorAccion(mensajeDeError(e));
    }
  }

  const cambiarEstado = (p: ProveedorEstudio) =>
    accion(
      () => pedir(api.PATCH("/proveedores/{id}", { params: { path: { id: p.id } }, body: armarCambioEstado(p) })),
      p.estado === "ACTIVO" ? `${p.nombre} quedó inactivo: ya no se puede elegir en encargos nuevos.` : `${p.nombre} volvió a estar activo.`,
    );

  const borrar = (p: ProveedorEstudio) => {
    if (!confirm(`¿Borrar a ${p.nombre}?`)) return;
    void accion(() => pedir(api.DELETE("/proveedores/{id}", { params: { path: { id: p.id } } })), `${p.nombre} quedó borrado.`);
  };

  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return <p role="status">Cargando…</p>;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="etiqueta text-salvia">Estudio</p>
          <h1 className="font-serif text-4xl">Proveedores</h1>
          <p className="mt-1 max-w-prose text-sm text-tinta/60">
            Talleres y fábricas de los encargos a terceros (muebles, mesadas, mamparas). Se eligen en el presupuesto del encargo; el cliente no los ve.
          </p>
        </div>
        {editando === undefined ? <Boton onClick={() => setEditando(null)}>Nuevo proveedor</Boton> : null}
      </header>

      {aviso ? <Aviso tipo="exito">{aviso}</Aviso> : null}
      {errorAccion ? <Aviso>{errorAccion}</Aviso> : null}

      {editando !== undefined && (editando === null || enEdicion) ? (
        <FormularioProveedorEstudio
          key={editando ?? "nuevo"}
          proveedor={enEdicion}
          alGuardar={async (texto) => {
            setAviso(texto);
            setErrorAccion(null);
            setEditando(undefined);
            await recargar();
          }}
          alCancelar={() => setEditando(undefined)}
        />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Buscar" type="search" placeholder="Nombre, CUIT o email" value={q} onChange={(e) => setQ(e.target.value)} />
        <Selector
          etiqueta="Estado"
          value={estado}
          onChange={(e) => setEstado(e.target.value as FiltroEstadoProveedor)}
          opciones={[
            { valor: "ACTIVO", texto: "Activos" },
            { valor: "INACTIVO", texto: "Inactivos" },
            { valor: "TODOS", texto: "Todos" },
          ]}
        />
      </div>

      {!datos.length ? (
        <EstadoVacio titulo="Todavía no hay proveedores" pista="Cargá los talleres que fabrican los encargos para elegirlos en los presupuestos." />
      ) : !visibles.length ? (
        <EstadoVacio compacto titulo="No hay proveedores con ese filtro" pista="Probá con otro estado u otra búsqueda." />
      ) : (
        <ul aria-label="Proveedores" className="grid gap-4 sm:grid-cols-2">
          {visibles.map((p) => {
            const a = accionesProveedor(p);
            return (
              <li key={p.id} aria-label={p.nombre} data-testid="proveedor" className="flex flex-col gap-1 border p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-lg">{p.nombre}</h2>
                  <span className="etiqueta border px-2 py-0.5">{NOMBRE_ESTADO_PROVEEDOR[p.estado]}</span>
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-sm">
                  <dt className="text-tinta/60">CUIT</dt>
                  <dd className="tabular-nums">{cuitParaMostrar(p.cuit)}</dd>
                  {p.telefono ? (
                    <>
                      <dt className="text-tinta/60">Teléfono</dt>
                      <dd>{p.telefono}</dd>
                    </>
                  ) : null}
                  {p.email ? (
                    <>
                      <dt className="text-tinta/60">Email</dt>
                      <dd className="break-all">{p.email}</dd>
                    </>
                  ) : null}
                  {p.contactoExterno ? (
                    <>
                      <dt className="text-tinta/60">Contacto</dt>
                      <dd>
                        {p.contactoExterno.nombre}
                        {p.contactoExterno.telefono ? ` · ${p.contactoExterno.telefono}` : ""}
                      </dd>
                    </>
                  ) : null}
                </dl>
                {p.notas ? <p className="text-sm text-tinta/70">{p.notas}</p> : null}
                {p.enUso ? <p className="text-xs text-tinta/55">Usado en un encargo: no se borra, se inactiva.</p> : null}
                <div className="flex flex-wrap gap-x-4">
                  <Boton variante="texto" onClick={() => setEditando(p.id)}>
                    Editar
                  </Boton>
                  {a.inactivar || a.activar ? (
                    <Boton variante="texto" onClick={() => void cambiarEstado(p)}>
                      {a.inactivar ? "Inactivar" : "Activar"}
                    </Boton>
                  ) : null}
                  {a.borrar ? (
                    <Boton variante="texto" onClick={() => borrar(p)}>
                      Borrar
                    </Boton>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function FormularioProveedorEstudio({
  proveedor,
  alGuardar,
  alCancelar,
}: {
  proveedor: ProveedorEstudio | null;
  alGuardar: (texto: string) => Promise<void>;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [f, setF] = useState<FormularioProveedor>(() => (proveedor ? formularioDeProveedor(proveedor) : formularioVacio()));
  const [errores, setErrores] = useState<ErroresProveedor>({});
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cambiar = (campo: keyof FormularioProveedor) => (e: { target: { value: string } }) => setF({ ...f, [campo]: e.target.value });

  async function guardar() {
    const edicion = proveedor ? armarEdicionProveedor(proveedor, f) : null;
    const alta = proveedor ? null : armarProveedor(id, f);
    const r = edicion ?? alta!;
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setError(null);
    setOcupado(true);
    try {
      if (proveedor && edicion && "cuerpo" in edicion) {
        await pedir(api.PATCH("/proveedores/{id}", { params: { path: { id: proveedor.id } }, body: edicion.cuerpo }));
      } else if (alta && "cuerpo" in alta) {
        await pedir(api.POST("/proveedores", { body: alta.cuerpo }));
      }
      await alGuardar(proveedor ? "Proveedor actualizado." : `${f.nombre.trim()} quedó en la lista de proveedores.`);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section aria-label={proveedor ? `Editar ${proveedor.nombre}` : "Nuevo proveedor"} className="flex flex-col gap-4 border p-4">
      <h2 className="text-2xl">{proveedor ? "Editar proveedor" : "Nuevo proveedor"}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Nombre" value={f.nombre} maxLength={200} onChange={cambiar("nombre")} error={errores.nombre} />
        <Campo etiqueta="CUIT" inputMode="numeric" value={f.cuit} maxLength={20} onChange={cambiar("cuit")} error={errores.cuit} ayuda="Opcional, con o sin guiones" />
        <Campo etiqueta="Teléfono" type="tel" value={f.telefono} maxLength={40} onChange={cambiar("telefono")} error={errores.telefono} ayuda="Opcional" />
        <Campo etiqueta="Email" type="email" value={f.email} maxLength={200} onChange={cambiar("email")} error={errores.email} ayuda="Opcional" />
      </div>
      <AreaTexto etiqueta="Notas (opcional)" value={f.notas} maxLength={1000} onChange={cambiar("notas")} error={errores.notas} />
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-4">
        <Boton cargando={ocupado} onClick={() => void guardar()}>
          {proveedor ? "Guardar cambios" : "Guardar proveedor"}
        </Boton>
        <Boton variante="texto" type="button" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}
