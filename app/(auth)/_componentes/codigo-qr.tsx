"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** QR del otpauth:// para escanear con la app autenticadora. */
export function CodigoQr({ texto }: { texto: string }) {
  const [imagen, setImagen] = useState<string | null>(null);
  useEffect(() => {
    let vigente = true;
    QRCode.toDataURL(texto, { margin: 1, width: 192, color: { dark: "#111110", light: "#ffffff" } })
      .then((url) => vigente && setImagen(url))
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [texto]);
  if (!imagen) return <div className="size-48 bg-tinta/5" aria-hidden />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={imagen} alt="Código QR para la app autenticadora" width={192} height={192} />;
}
