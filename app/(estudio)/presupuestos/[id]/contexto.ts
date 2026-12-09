"use client";

import { createContext, use } from "react";
import type { Presupuesto, Rubro } from "@/lib/api/tipos";

export type ContextoEditor = {
  p: Presupuesto;
  rubros: Rubro[];
  /** Solo en Borrador (CA-12.3). */
  editable: boolean;
  /** Vuelve a pedir el presupuesto: totales y margen los calcula la API. */
  recargar: () => Promise<void>;
  /** Corre una acción y recarga; devuelve el error ya traducido, o null. */
  ejecutar: (accion: () => Promise<unknown>) => Promise<string | null>;
};

export const Editor = createContext<ContextoEditor | null>(null);

export function useEditor(): ContextoEditor {
  const c = use(Editor);
  if (!c) throw new Error("useEditor fuera del editor");
  return c;
}
