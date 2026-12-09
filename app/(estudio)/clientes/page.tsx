import type { Metadata } from "next";
import { PERFILES_CLIENTES } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { ListaClientes } from "./lista-clientes";

export const metadata: Metadata = { title: "Clientes" };

export default function PaginaClientes() {
  return (
    <RequiereSesion perfiles={PERFILES_CLIENTES}>
      <ListaClientes />
    </RequiereSesion>
  );
}
