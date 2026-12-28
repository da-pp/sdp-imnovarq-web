"use client";

// Spec 010 RF-6 (CA-6.1, CA-6.2): la credencial que el contratista muestra en
// el celular, con el QR armado desde `url`. Revocada, sin QR. La foto se pide
// a la ruta pública de la credencial (la misma que ve quien escanea).
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { BASE_URL_POR_DEFECTO } from "@/lib/api/cliente";
import type { Credencial } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { tokenDeUrl } from "@/lib/legajos";
import { Iniciales } from "./foto";

/** URL de la foto pública (miniatura) de una credencial activa. */
export const urlFotoCredencial = (token: string) => `${BASE_URL_POR_DEFECTO}/publico/credenciales/${encodeURIComponent(token)}/foto`;

/** Foto de la credencial; sin foto o si no carga, las iniciales. */
export function FotoCredencial({ token, nombre, tieneFoto = true, className = "size-28" }: { token: string | null; nombre: string; tieneFoto?: boolean; className?: string }) {
  const [fallo, setFallo] = useState(false);
  if (!token || !tieneFoto || fallo) return <Iniciales nombre={nombre} className={className} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- la sirve la API, sin optimizar
    <img src={urlFotoCredencial(token)} alt={`Foto de ${nombre}`} className={`shrink-0 object-cover ${className}`} onError={() => setFallo(true)} />
  );
}

/** QR de la URL pública de la credencial (como codigo-qr.tsx de la 001). */
export function QrCredencial({ url, nombre }: { url: string; nombre: string }) {
  const [imagen, setImagen] = useState<string | null>(null);
  useEffect(() => {
    let vigente = true;
    QRCode.toDataURL(url, { margin: 1, width: 240, color: { dark: "#111110", light: "#ffffff" } })
      .then((u) => vigente && setImagen(u))
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [url]);
  if (!imagen) return <div className="size-60 bg-tinta/5" aria-hidden />;
  // eslint-disable-next-line @next/next/no-img-element -- data URL local
  return <img src={imagen} alt={`Código QR de la credencial de ${nombre}`} width={240} height={240} className="size-60" />;
}

export function TarjetaCredencial({ c }: { c: Credencial }) {
  const token = tokenDeUrl(c.url);
  const revocada = c.estado === "REVOCADA";
  return (
    <article aria-label={`Credencial de ${c.nombre}`} className="flex flex-col items-center gap-5 border border-tinta p-5 text-center">
      <p className="etiqueta self-stretch bg-tinta py-2 text-salvia">Innovarq Studio · {c.persona === "AYUDANTE" ? "Ayudante" : "Contratista"}</p>
      <FotoCredencial token={revocada ? null : token} nombre={c.nombre} />
      <div className="flex flex-col gap-1">
        <h2 className="font-serif text-3xl">{c.nombre}</h2>
        {c.dni ? <p className="text-sm">DNI {c.dni}</p> : null}
        {c.gremios.length ? <p className="text-tinta/70">{c.gremios.join(" · ")}</p> : null}
      </div>
      <dl className="grid w-full gap-3 text-left text-sm">
        <div>
          <dt className="etiqueta text-tinta/55">Obra de hoy</dt>
          <dd>{c.obrasHoy.length ? c.obrasHoy.map((o) => o.nombre).join(", ") : "Sin turno hoy"}</dd>
        </div>
        <div>
          <dt className="etiqueta text-tinta/55">ART</dt>
          <dd>{c.artVence ? `Vence el ${diaParaMostrar(c.artVence)}` : "Sin cargar"}</dd>
        </div>
        <div>
          <dt className="etiqueta text-tinta/55">Habilitado hoy</dt>
          <dd className="font-medium">{c.habilitadoHoy ? "Sí" : "No"}</dd>
        </div>
      </dl>
      {revocada ? (
        <p role="status" className="self-stretch border border-dashed border-tinta/40 p-4 text-sm">
          Esta credencial fue revocada. Pedile una nueva a Administración.
        </p>
      ) : c.url ? (
        <div className="flex flex-col items-center gap-2">
          <QrCredencial url={c.url} nombre={c.nombre} />
          <p className="text-xs text-tinta/60">Mostralo en la obra: quien lo escanea ve tu foto, tu nombre, tu gremio y si estás habilitado hoy.</p>
        </div>
      ) : null}
    </article>
  );
}
