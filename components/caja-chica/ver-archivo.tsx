"use client";

import { useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { mensajeDeError } from "@/lib/api/errores";

/** Abre un comprobante o recibo que la API sirve con sesión. */
export function VerArchivo({
  pedido,
  texto = "Ver comprobante",
}: {
  pedido: () => Promise<{ data?: unknown; response: Response }>;
  texto?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col">
      <button type="button" className="min-h-11 text-xs underline underline-offset-4" onClick={() => void abrirArchivo(pedido).catch((e) => setError(mensajeDeError(e)))}>
        {texto}
      </button>
      {error ? (
        <span role="alert" className="text-xs">
          {error}
        </span>
      ) : null}
    </span>
  );
}
