"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { ErrorApi, erroresPorCampo, mensajeDeError, pedir } from "@/lib/api/errores";
import type { EstadoUsuario, Pagina, Perfil, TareaAbierta, Usuario } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { puedeRecibirRolArquitecta } from "@/lib/perfiles";
import { NOMBRE_ESTADO, NOMBRE_PERFIL } from "@/lib/textos";

const PERFILES_ALTA: Perfil[] = ["ARQUITECTA", "ADMINISTRACION", "DISENADOR", "CONTRATISTA"];
type AccionEstado = "bloquear" | "desbloquear" | "baja" | "resetear-2fa";

const ACCIONES: { accion: AccionEstado; texto: string; desde: EstadoUsuario[]; confirmar: string }[] = [
  { accion: "bloquear", texto: "Bloquear", desde: ["ACTIVA", "INVITADA"], confirmar: "Se cerrarán todas sus sesiones." },
  { accion: "desbloquear", texto: "Desbloquear", desde: ["BLOQUEADA"], confirmar: "Podrá volver a ingresar." },
  {
    accion: "resetear-2fa",
    texto: "Resetear 2FA",
    desde: ["ACTIVA"],
    confirmar: "Deberá configurarlo de nuevo y le avisaremos por email.",
  },
  {
    accion: "baja",
    texto: "Dar de baja",
    desde: ["ACTIVA", "INVITADA", "BLOQUEADA"],
    confirmar: "No podrá ingresar más; sus datos se conservan.",
  },
];

/** RF-1 y RF-6: cuentas. Solo Sis da de alta y cambia estados; la Arquitecta las ve. */
export function Usuarios() {
  const { api, usuario } = useSesion();
  const esSis = usuario?.perfil === "SISTEMA";
  const [items, setItems] = useState<Usuario[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [filtros, setFiltros] = useState({ perfil: "", estado: "" });
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [tareas, setTareas] = useState<TareaAbierta[] | null>(null);
  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [receptora, setReceptora] = useState<Usuario | null>(null);

  const cargar = useCallback(
    async (desde?: string) => {
      setError(null);
      try {
        const query = {
          limit: 50,
          cursor: desde,
          perfil: (filtros.perfil || undefined) as Perfil | undefined,
          estado: (filtros.estado || undefined) as EstadoUsuario | undefined,
        };
        const pagina = await pedir<Pagina<Usuario>>(api.GET("/usuarios", { params: { query } }));
        setItems((previos) => (desde ? [...(previos ?? []), ...pagina.items] : pagina.items));
        setCursor(pagina.siguienteCursor);
      } catch (e) {
        setError(mensajeDeError(e));
      }
    },
    [api, filtros],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void cargar();
  }, [cargar]);

  async function cambiarEstado(u: Usuario, accion: (typeof ACCIONES)[number]) {
    if (!window.confirm(`${accion.texto}: ${u.nombre} ${u.apellido}. ${accion.confirmar}`)) return;
    setError(null);
    setAviso(null);
    setTareas(null);
    try {
      const params = { path: { id: u.id } };
      const llamadas = {
        bloquear: () => api.POST("/usuarios/{id}/bloquear", { params }),
        desbloquear: () => api.POST("/usuarios/{id}/desbloquear", { params }),
        baja: () => api.POST("/usuarios/{id}/baja", { params }),
        "resetear-2fa": () => api.POST("/usuarios/{id}/resetear-2fa", { params }),
      };
      const actualizado = await pedir<Usuario>(llamadas[accion.accion]());
      setItems((lista) => lista?.map((x) => (x.id === u.id ? actualizado : x)) ?? null);
      setAviso(`${accion.texto}: listo para ${u.email}.`);
    } catch (e) {
      if (e instanceof ErrorApi && e.codigo === "CONTRATISTA_CON_TAREAS") {
        setTareas(e.problema.tareas as TareaAbierta[]);
      }
      setError(mensajeDeError(e));
    }
  }

  async function transferir(nueva: Usuario, saliente: "BLOQUEADA" | "BAJA") {
    setError(null);
    setAviso(null);
    try {
      const r = await pedir<{ anterior: Usuario; nueva: Usuario }>(
        api.POST("/usuarios/transferir-arquitecta", { body: { nuevaId: nueva.id, saliente } }),
      );
      setItems((lista) => lista?.map((x) => (x.id === r.nueva.id ? r.nueva : x.id === r.anterior.id ? r.anterior : x)) ?? null);
      setReceptora(null);
      setAviso(`${nueva.nombre} ${nueva.apellido} ahora es la Arquitecta. Les avisamos a las dos por email.`);
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-4xl">Usuarios</h1>
        {esSis && !formularioAbierto ? (
          <Boton
            onClick={() => {
              setAviso(null);
              setFormularioAbierto(true);
            }}
          >
            Nueva cuenta
          </Boton>
        ) : null}
      </header>

      {formularioAbierto ? (
        <FormularioAlta
          alCrear={(u) => {
            setFormularioAbierto(false);
            setItems((lista) => [u, ...(lista ?? [])]);
            setAviso(`Creamos la cuenta de ${u.email} y le enviamos el link de activación (vence en 72 horas).`);
          }}
          alCancelar={() => setFormularioAbierto(false)}
        />
      ) : null}

      {receptora ? (
        <TransferirArquitecta
          receptora={receptora}
          alConfirmar={(saliente) => void transferir(receptora, saliente)}
          alCancelar={() => setReceptora(null)}
        />
      ) : null}

      {aviso ? <Aviso tipo="exito">{aviso}</Aviso> : null}
      {error ? (
        <Aviso>
          {error}
          {tareas?.length ? (
            <ul className="mt-2 list-disc pl-5">
              {tareas.map((t) => (
                <li key={t.id}>
                  {t.titulo} ({t.estado.toLowerCase().replace(/_/g, " ")})
                </li>
              ))}
            </ul>
          ) : null}
        </Aviso>
      ) : null}

      <div className="grid grid-cols-2 gap-4 sm:max-w-md">
        <Selector
          etiqueta="Filtrar por perfil"
          value={filtros.perfil}
          onChange={(e) => setFiltros((f) => ({ ...f, perfil: e.target.value }))}
          opciones={[
            { valor: "", texto: "Todos" },
            ...Object.entries(NOMBRE_PERFIL).map(([valor, texto]) => ({ valor, texto })),
          ]}
        />
        <Selector
          etiqueta="Filtrar por estado"
          value={filtros.estado}
          onChange={(e) => setFiltros((f) => ({ ...f, estado: e.target.value }))}
          opciones={[
            { valor: "", texto: "Todos" },
            ...Object.entries(NOMBRE_ESTADO).map(([valor, texto]) => ({ valor, texto })),
          ]}
        />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="etiqueta text-left text-tinta/55">
              <th className="py-2 font-normal">Nombre</th>
              <th className="py-2 font-normal">Email</th>
              <th className="py-2 font-normal">Perfil</th>
              <th className="py-2 font-normal">Estado</th>
              {esSis ? <th className="py-2 font-normal">Acciones</th> : null}
            </tr>
          </thead>
          <tbody>
            {items?.map((u) => (
              <tr key={u.id} className="border-t align-top">
                <td className="py-3 pr-4">
                  {u.nombre} {u.apellido}
                </td>
                <td className="py-3 pr-4 break-all">{u.email}</td>
                <td className="py-3 pr-4">{NOMBRE_PERFIL[u.perfil]}</td>
                <td className="py-3 pr-4">{NOMBRE_ESTADO[u.estado]}</td>
                {esSis ? (
                  <td className="py-3">
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {ACCIONES.filter(
                        (a) => a.desde.includes(u.estado) && (a.accion !== "resetear-2fa" || u.dosfaConfigurado),
                      ).map((a) => (
                        <Boton key={a.accion} variante="texto" onClick={() => void cambiarEstado(u, a)}>
                          {a.texto}
                        </Boton>
                      ))}
                      {puedeRecibirRolArquitecta(u) ? (
                        <Boton
                          variante="texto"
                          onClick={() => {
                            setAviso(null);
                            setReceptora(u);
                          }}
                        >
                          Pasar a Arquitecta
                        </Boton>
                      ) : null}
                    </div>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
        {items === null && !error ? <p className="py-4 text-sm text-tinta/50">Cargando…</p> : null}
        {items?.length === 0 ? <p className="py-4 text-sm text-tinta/55">No hay cuentas con esos filtros.</p> : null}
      </div>
      {cursor ? (
        <Boton variante="secundario" onClick={() => void cargar(cursor)} className="self-start">
          Cargar más
        </Boton>
      ) : null}
    </div>
  );
}

/** CA-6.5: confirma la transferencia y qué pasa con la Arquitecta actual. */
function TransferirArquitecta({
  receptora,
  alConfirmar,
  alCancelar,
}: {
  receptora: Usuario;
  alConfirmar: (saliente: "BLOQUEADA" | "BAJA") => void;
  alCancelar: () => void;
}) {
  const [saliente, setSaliente] = useState<"BLOQUEADA" | "BAJA">("BLOQUEADA");
  return (
    <section aria-labelledby="titulo-transferir" className="flex flex-col gap-4 border border-tinta/15 p-6">
      <h2 id="titulo-transferir" className="text-2xl">
        Transferir rol de Arquitecta
      </h2>
      <p className="text-sm text-tinta/70">
        {receptora.nombre} {receptora.apellido} pasa a ser la Arquitecta. Se cierran las sesiones de las dos y la nueva
        configura el doble factor al entrar.
      </p>
      <Selector
        etiqueta="La Arquitecta actual queda"
        value={saliente}
        onChange={(e) => setSaliente(e.target.value as "BLOQUEADA" | "BAJA")}
        opciones={[
          { valor: "BLOQUEADA", texto: "Bloqueada (se puede desbloquear)" },
          { valor: "BAJA", texto: "De baja (definitivo)" },
        ]}
      />
      <div className="flex flex-wrap gap-4">
        <Boton onClick={() => alConfirmar(saliente)}>Transferir</Boton>
        <Boton variante="secundario" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}

function FormularioAlta({ alCrear, alCancelar }: { alCrear: (u: Usuario) => void; alCancelar: () => void }) {
  const { api } = useSesion();
  const [datos, setDatos] = useState({ nombre: "", apellido: "", email: "", perfil: "DISENADOR" as Perfil });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    setErrores({});
    setCargando(true);
    try {
      alCrear(await pedir<Usuario>(api.POST("/usuarios", { body: datos as never })));
    } catch (e) {
      setErrores(erroresPorCampo(e));
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <form aria-label="Nueva cuenta" onSubmit={enviar} className="flex flex-col gap-6 border p-6" noValidate>
      <p className="text-sm text-tinta/60">
        La persona recibe un email para elegir su contraseña. Clientes y contactos se crean desde el presupuesto.
      </p>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <Campo
          etiqueta="Nombre"
          value={datos.nombre}
          onChange={(e) => setDatos((d) => ({ ...d, nombre: e.target.value }))}
          error={errores.nombre}
          required
        />
        <Campo
          etiqueta="Apellido"
          value={datos.apellido}
          onChange={(e) => setDatos((d) => ({ ...d, apellido: e.target.value }))}
          error={errores.apellido}
          required
        />
        <Campo
          etiqueta="Email"
          type="email"
          value={datos.email}
          onChange={(e) => setDatos((d) => ({ ...d, email: e.target.value }))}
          error={errores.email}
          required
        />
        <Selector
          etiqueta="Perfil"
          value={datos.perfil}
          onChange={(e) => setDatos((d) => ({ ...d, perfil: e.target.value as Perfil }))}
          opciones={PERFILES_ALTA.map((p) => ({ valor: p, texto: NOMBRE_PERFIL[p] }))}
        />
      </div>
      <Aviso>{error}</Aviso>
      <div className="flex gap-4">
        <Boton type="submit" cargando={cargando}>
          Crear cuenta
        </Boton>
        <Boton type="button" variante="texto" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}
