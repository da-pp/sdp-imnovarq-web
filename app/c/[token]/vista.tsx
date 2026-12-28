"use client";

// Spec 010 RF-7 (CA-7.1, CA-7.2): lo que ve cualquiera que escanea el QR, sin
// sesión. Solo foto, nombre, gremio y si está habilitado hoy. Token con otro
// formato, desconocido o revocado: "Credencial no válida".
import { useParams } from "next/navigation";
import { useCallback } from "react";
import { FotoCredencial } from "@/components/legajos/credencial";
import { crearClienteApi } from "@/lib/api/cliente";
import { ErrorApi, pedir } from "@/lib/api/errores";
import type { CredencialPublica } from "@/lib/api/tipos";
import { tokenConFormato } from "@/lib/legajos";
import { useCarga } from "@/lib/use-carga";

/** Sin sesión: no se manda el access token aunque haya uno. */
const api = crearClienteApi();

type Resultado = { tipo: "ok"; c: CredencialPublica } | { tipo: "no-valida" };

export function VerificarCredencial() {
  const { token } = useParams<{ token: string }>();
  const cargar = useCallback(async (): Promise<Resultado> => {
    if (!tokenConFormato(token)) return { tipo: "no-valida" };
    try {
      const c = await pedir<CredencialPublica>(api.GET("/publico/credenciales/{token}", { params: { path: { token } } }));
      return { tipo: "ok", c };
    } catch (e) {
      if (e instanceof ErrorApi && (e.status === 404 || e.status === 400)) return { tipo: "no-valida" };
      throw e;
    }
  }, [token]);
  const { datos, error } = useCarga(cargar);

  if (error)
    return (
      <p role="alert" className="text-sm">
        {error}
      </p>
    );
  if (!datos)
    return (
      <p role="status" className="text-sm text-tinta/50">
        Verificando…
      </p>
    );
  if (datos.tipo === "no-valida")
    return (
      <section className="flex flex-col items-center gap-3 border border-tinta p-8 text-center">
        <h1 className="font-serif text-3xl">Credencial no válida</h1>
        <p className="text-sm text-tinta/70">Este código no corresponde a una credencial activa de Innovarq Studio.</p>
      </section>
    );

  const c = datos.c;
  return (
    <section aria-label="Credencial" className="flex flex-col items-center gap-5 border border-tinta p-6 text-center">
      <FotoCredencial token={token} nombre={c.nombre} tieneFoto={c.tieneFoto} className="size-36" />
      <div className="flex flex-col gap-1">
        <h1 className="font-serif text-3xl">{c.nombre}</h1>
        {c.gremios.length ? <p className="text-tinta/70">{c.gremios.join(" · ")}</p> : null}
      </div>
      <p role="status" className={`etiqueta w-full py-4 text-lg ${c.habilitadoHoy ? "bg-salvia text-blanco" : "bg-tinta text-marfil"}`}>
        Habilitado hoy: {c.habilitadoHoy ? "Sí" : "No"}
      </p>
    </section>
  );
}
