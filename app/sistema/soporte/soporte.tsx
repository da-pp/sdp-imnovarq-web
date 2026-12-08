"use client";

import { type FormEvent, useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { crearClienteApi } from "@/lib/api/cliente";
import { erroresPorCampo, mensajeDeError, pedir } from "@/lib/api/errores";
import type { Pagina, SolicitudSoporte, Usuario } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora, NOMBRE_ESTADO, NOMBRE_ESTADO_SOLICITUD, NOMBRE_PERFIL } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

/** RF-11: pedido de acceso con motivo y vista de solo lectura con consentimiento. */
export function Soporte() {
  const { api } = useSesion();
  const cargarSolicitudes = useCallback(
    () => pedir<Pagina<SolicitudSoporte>>(api.GET("/soporte/solicitudes", { params: { query: { limit: 50 } } })),
    [api],
  );
  const cargarUsuarios = useCallback(
    () => pedir<Pagina<Usuario>>(api.GET("/usuarios", { params: { query: { limit: 100, estado: "ACTIVA" } } })),
    [api],
  );
  const solicitudes = useCarga(cargarSolicitudes);
  const usuarios = useCarga(cargarUsuarios);
  const [vista, setVista] = useState<{ solicitud: SolicitudSoporte; usuario: Usuario } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function abrir(s: SolicitudSoporte) {
    setError(null);
    try {
      const { token } = await pedir<{ token: string }>(
        api.POST("/soporte/solicitudes/{id}/token", { params: { path: { id: s.id } } }),
      );
      // Cliente aparte: cada request con este token queda auditado como acceso de soporte.
      const comoUsuario = crearClienteApi({ obtenerToken: () => token });
      setVista({ solicitud: s, usuario: await pedir<Usuario>(comoUsuario.GET("/yo")) });
    } catch (e) {
      setError(mensajeDeError(e));
      void solicitudes.recargar();
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-4xl">Soporte</h1>
        <p className="text-sm text-tinta/60">
          El usuario tiene que aceptar el pedido. El acceso dura 60 minutos, es de solo lectura y cada pantalla queda en
          la auditoría.
        </p>
      </header>

      <NuevaSolicitud usuarios={usuarios.datos?.items ?? []} alCrear={() => void solicitudes.recargar()} />

      <Aviso>{error ?? solicitudes.error}</Aviso>

      {vista ? (
        <section aria-label="Vista de soporte" className="flex flex-col gap-3 border border-salvia p-6">
          <span className="etiqueta text-salvia">Solo lectura · vence {fechaHora(vista.solicitud.fin)}</span>
          <h2 className="text-2xl">
            {vista.usuario.nombre} {vista.usuario.apellido}
          </h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-tinta/55">Email</dt>
            <dd>{vista.usuario.email}</dd>
            <dt className="text-tinta/55">Perfil</dt>
            <dd>{NOMBRE_PERFIL[vista.usuario.perfil]}</dd>
            <dt className="text-tinta/55">Estado</dt>
            <dd>{NOMBRE_ESTADO[vista.usuario.estado]}</dd>
            <dt className="text-tinta/55">Teléfono</dt>
            <dd>{vista.usuario.telefono ?? "—"}</dd>
            <dt className="text-tinta/55">2FA</dt>
            <dd>{vista.usuario.dosfaConfigurado ? vista.usuario.dosfaMetodo : "No configurado"}</dd>
          </dl>
          <Boton variante="texto" onClick={() => setVista(null)} className="self-start">
            Cerrar vista
          </Boton>
        </section>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="etiqueta text-left text-tinta/55">
              <th className="py-2 font-normal">Fecha</th>
              <th className="py-2 font-normal">Usuario</th>
              <th className="py-2 font-normal">Motivo</th>
              <th className="py-2 font-normal">Estado</th>
              <th className="py-2 font-normal">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {solicitudes.datos?.items.map((s) => (
              <tr key={s.id} className="border-t align-top">
                <td className="whitespace-nowrap py-3 pr-4">{fechaHora(s.createdAt)}</td>
                <td className="py-3 pr-4">{s.usuario ? `${s.usuario.nombre} ${s.usuario.apellido}` : s.usuarioId}</td>
                <td className="py-3 pr-4">{s.motivo}</td>
                <td className="py-3 pr-4">
                  {NOMBRE_ESTADO_SOLICITUD[s.estado]}
                  {s.estado === "ACEPTADA" ? (
                    <span className="block text-xs text-tinta/55">hasta {fechaHora(s.fin)}</span>
                  ) : null}
                </td>
                <td className="py-3">
                  {s.estado === "ACEPTADA" ? (
                    <Boton variante="texto" onClick={() => void abrir(s)}>
                      Abrir vista
                    </Boton>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {solicitudes.datos?.items.length === 0 ? (
          <p className="py-4 text-sm text-tinta/55">Todavía no hay pedidos.</p>
        ) : null}
      </div>
    </div>
  );
}

function NuevaSolicitud({ usuarios, alCrear }: { usuarios: Usuario[]; alCrear: () => void }) {
  const { api } = useSesion();
  const [usuarioId, setUsuarioId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [mensaje, setMensaje] = useState<{ tipo: "error" | "exito"; texto: string } | null>(null);
  const [cargando, setCargando] = useState(false);

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    setMensaje(null);
    setErrores({});
    setCargando(true);
    try {
      await pedir(api.POST("/soporte/solicitudes", { body: { usuarioId, motivo } }));
      setMotivo("");
      setMensaje({ tipo: "exito", texto: "Enviamos el pedido. El usuario lo recibe por email y en Mi perfil." });
      alCrear();
    } catch (e) {
      setErrores(erroresPorCampo(e));
      setMensaje({ tipo: "error", texto: mensajeDeError(e) });
    } finally {
      setCargando(false);
    }
  }

  const opciones = usuarios
    .filter((u) => u.perfil !== "SISTEMA")
    .map((u) => ({ valor: u.id, texto: `${u.nombre} ${u.apellido} · ${u.email}` }));

  return (
    <form aria-label="Pedir acceso" onSubmit={enviar} className="flex flex-col gap-6 border p-6" noValidate>
      <h2 className="text-2xl">Pedir acceso</h2>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <Selector
          etiqueta="Usuario"
          value={usuarioId}
          onChange={(e) => setUsuarioId(e.target.value)}
          opciones={[{ valor: "", texto: "Elegí una cuenta activa" }, ...opciones]}
        />
        <Campo
          etiqueta="Motivo"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          error={errores.motivo}
          maxLength={500}
          required
        />
      </div>
      {mensaje ? <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso> : null}
      <Boton type="submit" cargando={cargando} disabled={!usuarioId || !motivo.trim()} className="self-start">
        Enviar pedido
      </Boton>
    </form>
  );
}
