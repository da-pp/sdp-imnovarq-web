import type { Metadata } from "next";
import { Suspense } from "react";
import { Cabecera } from "@/components/cabecera";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { RespuestaSoporte } from "./respuesta-soporte";

export const metadata: Metadata = { title: "Pedido de soporte" };

/** Destino del link del email de soporte (CA-11.1). */
export default function PaginaSoporte() {
  return (
    <RequiereSesion>
      <Cabecera />
      <main className="mx-auto w-full max-w-xl px-6 py-10">
        <h1 className="mb-6 text-4xl">Pedido de soporte</h1>
        <Suspense>
          <RespuestaSoporte />
        </Suspense>
      </main>
    </RequiereSesion>
  );
}
