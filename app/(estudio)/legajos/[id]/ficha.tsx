"use client";

// Spec 010 RF-1, RF-2, RF-4, RF-5: ficha del legajo por secciones. Los campos
// los decide la API según quién mira (plan §6.5): la Arquitecta lo recibe sin
// datos sensibles y con la calificación. Solo Administración edita.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback } from "react";
import { SeccionAyudantes } from "@/components/legajos/ayudantes";
import { SeccionCambioCbu } from "@/components/legajos/cambio-cbu";
import { SeccionCredenciales } from "@/components/legajos/credenciales";
import { SeccionFiscal, SeccionGremios, SeccionHistorial, SeccionIdentidad } from "@/components/legajos/datos";
import { SeccionDocumentos } from "@/components/legajos/documentos";
import { Aviso } from "@/components/ui/aviso";
import { pedir } from "@/lib/api/errores";
import type { Legajo, LegajoCompleto, ResumenLegajo, Rubro } from "@/lib/api/tipos";
import { editaLegajos, esLegajoCompleto, textoFaltantes, textoHabilitacion } from "@/lib/legajos";
import { useSesion } from "@/lib/sesion/sesion";
import { NOMBRE_PERFIL } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

export function FichaLegajo() {
  const { id } = useParams<{ id: string }>();
  const { api, usuario } = useSesion();
  const editable = editaLegajos(usuario?.perfil ?? "");
  const cargar = useCallback(() => pedir<Legajo>(api.GET("/legajos/{id}", { params: { path: { id } } })), [api, id]);
  const { datos: l, setDatos, error, recargar } = useCarga(cargar);

  // Gremios para elegir (H3: rubros del catálogo). Si el perfil no lee el
  // catálogo, se ofrecen los gremios que ya usan los legajos.
  const cargarGremios = useCallback(async (): Promise<{ id: string; nombre: string }[]> => {
    if (!editable) return [];
    const rubros = await api.GET("/rubros");
    if (rubros.response.ok && rubros.data) return (rubros.data as Rubro[]).map((r) => ({ id: r.id, nombre: r.nombre }));
    const todos = await pedir<ResumenLegajo[]>(api.GET("/legajos", { params: { query: { pendientes: "false", perfil: "CONTRATISTA" } } }));
    return [...new Map(todos.flatMap((x) => x.gremios).map((g) => [g.id, g])).values()];
  }, [api, editable]);
  const { datos: gremios } = useCarga(cargarGremios);

  if (error) return <Aviso>{error}</Aviso>;
  if (!l)
    return (
      <p role="status" className="text-sm text-tinta/50">
        Cargando…
      </p>
    );

  const guardar = (nuevo: LegajoCompleto) => setDatos(nuevo);
  const habilitacion = textoHabilitacion(l);
  const faltan = textoFaltantes(l.faltantes);
  const contratista = l.usuario.perfil === "CONTRATISTA";
  const pendienteCbu = esLegajoCompleto(l) ? l.cambioCbuPendiente : null;

  return (
    <div className="flex flex-col gap-2">
      <Link href="/legajos" className="etiqueta inline-flex min-h-11 items-center text-tinta/55 hover:text-tinta">
        ← Legajos
      </Link>
      <header className="flex flex-col gap-2 pb-4">
        <p className="etiqueta text-salvia">
          Legajo · {NOMBRE_PERFIL[l.usuario.perfil]}
          {l.usuario.estado !== "ACTIVA" ? " · cuenta dada de baja o inactiva" : ""}
        </p>
        <h1 className="font-serif text-4xl">
          {l.usuario.nombre} {l.usuario.apellido}
        </h1>
        {habilitacion ? <p className={l.habilitado ? "text-salvia" : "font-medium"}>{habilitacion}</p> : null}
        {faltan ? <p className="text-sm text-tinta/70">{faltan}</p> : null}
        {!editable ? <p className="text-sm text-tinta/60">Lo completa Administración.</p> : null}
      </header>

      {editable && pendienteCbu ? <SeccionCambioCbu c={pendienteCbu} alResolver={recargar} /> : null}
      <SeccionIdentidad l={l} editable={editable} alGuardar={guardar} />
      <SeccionFiscal
        l={l}
        editable={editable && !pendienteCbu}
        alGuardar={guardar}
        extra={editable && pendienteCbu ? <p className="text-sm text-tinta/60">Para editar estos datos, primero resolvé el cambio de CBU pendiente.</p> : null}
      />
      {contratista ? (
        <>
          <SeccionGremios l={l} editable={editable} alGuardar={guardar} gremios={gremios ?? []} />
          <SeccionDocumentos l={l} editable={editable} alCargar={guardar} />
          <SeccionAyudantes l={l} editable={editable} alCambiar={async (nuevo) => (nuevo ? setDatos(nuevo) : recargar())} />
          <SeccionCredenciales l={l} editable={editable} />
          <SeccionHistorial l={l} />
        </>
      ) : null}
    </div>
  );
}
