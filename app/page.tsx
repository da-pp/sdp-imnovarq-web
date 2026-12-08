"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { inicioPorPerfil } from "@/lib/perfiles";
import { useSesion } from "@/lib/sesion/sesion";

/** Entrada: con sesión va al inicio del perfil; sin sesión, al login. */
export default function Inicio() {
  const { estado, usuario } = useSesion();
  const router = useRouter();
  useEffect(() => {
    if (estado === "autenticado" && usuario) router.replace(inicioPorPerfil(usuario.perfil));
    if (estado === "anonimo") router.replace("/login");
  }, [estado, usuario, router]);
  return (
    <main className="flex flex-1 items-center justify-center bg-tinta text-marfil">
      <p className="etiqueta text-salvia" role="status">
        Innovarq Studio
      </p>
    </main>
  );
}
