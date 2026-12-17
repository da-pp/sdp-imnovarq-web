// Spec 007, CA-5.3: lector EXIF mínimo para JPEG. La compresión en el
// celular borra el EXIF, así que la web lo lee del original antes de
// comprimir y manda la fecha y la ubicación como metadatos tus. Solo lo
// necesario: fecha de toma (con su zona si viene) y GPS.

export type Exif = {
  /** ISO 8601 con zona; sin zona en el EXIF, se asume Argentina (-03:00). */
  tomadaEn: string | null;
  latitud: number | null;
  longitud: number | null;
};

const VACIO: Exif = { tomadaEn: null, latitud: null, longitud: null };

const TAG = {
  exifIfd: 0x8769,
  gpsIfd: 0x8825,
  fechaOriginal: 0x9003,
  zonaOriginal: 0x9011,
  fecha: 0x0132,
  latRef: 0x0001,
  lat: 0x0002,
  lonRef: 0x0003,
  lon: 0x0004,
} as const;

type Entrada = { tipo: number; cuenta: number; valor: number };

/** Lee un JPEG (los primeros 128 KB alcanzan) y devuelve fecha y GPS, o todo null. */
export function leerExif(datos: ArrayBuffer | Uint8Array): Exif {
  try {
    const b = datos instanceof Uint8Array ? datos : new Uint8Array(datos);
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (v.getUint16(0) !== 0xffd8) return VACIO;
    let p = 2;
    while (p + 4 <= v.byteLength) {
      const marca = v.getUint16(p);
      const largo = v.getUint16(p + 2);
      if (marca === 0xffe1 && v.getUint32(p + 4) === 0x45786966 /* "Exif" */) return tiff(v, p + 10);
      if (marca === 0xffda || (marca & 0xff00) !== 0xff00) break; // empieza la imagen
      p += 2 + largo;
    }
  } catch {
    // Un EXIF roto no impide subir la foto.
  }
  return VACIO;
}

function tiff(v: DataView, base: number): Exif {
  const le = v.getUint16(base) === 0x4949; // "II": little endian
  const u16 = (o: number) => v.getUint16(base + o, le);
  const u32 = (o: number) => v.getUint32(base + o, le);
  if (u16(2) !== 42) return VACIO;

  const ifd = (o: number) => {
    const m = new Map<number, Entrada>();
    const n = u16(o);
    for (let i = 0; i < n; i++) {
      const e = o + 2 + i * 12;
      m.set(u16(e), { tipo: u16(e + 2), cuenta: u32(e + 4), valor: e + 8 });
    }
    return m;
  };
  // Donde está el dato: en la entrada si entra en 4 bytes; si no, en el offset.
  const tam: Record<number, number> = {
    1: 1,
    2: 1,
    3: 2,
    4: 4,
    5: 8,
    7: 1,
    9: 4,
    10: 8,
  };
  const datos = (e: Entrada) => (e.cuenta * (tam[e.tipo] ?? 1) > 4 ? u32(e.valor) : e.valor);
  const ascii = (e?: Entrada) => {
    if (!e || e.tipo !== 2) return null;
    const o = datos(e);
    let s = "";
    for (let i = 0; i < e.cuenta; i++) {
      const c = v.getUint8(base + o + i);
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s;
  };
  const racionales = (e?: Entrada) => {
    if (!e || e.tipo !== 5) return null;
    const o = datos(e);
    return Array.from({ length: e.cuenta }, (_, i) => {
      const den = u32(o + i * 8 + 4);
      return den === 0 ? NaN : u32(o + i * 8) / den;
    });
  };

  const cero = ifd(u32(4));
  const exif = cero.has(TAG.exifIfd) ? ifd(u32(cero.get(TAG.exifIfd)!.valor)) : new Map<number, Entrada>();
  const gps = cero.has(TAG.gpsIfd) ? ifd(u32(cero.get(TAG.gpsIfd)!.valor)) : new Map<number, Entrada>();

  const grados = (valor?: Entrada, ref?: Entrada, negativo?: string) => {
    const r = racionales(valor);
    if (!r || r.length < 3 || r.some((x) => !Number.isFinite(x))) return null;
    const g = r[0] + r[1] / 60 + r[2] / 3600;
    return Math.round((ascii(ref) === negativo ? -g : g) * 1e6) / 1e6;
  };
  const latitud = grados(gps.get(TAG.lat), gps.get(TAG.latRef), "S");
  const longitud = grados(gps.get(TAG.lon), gps.get(TAG.lonRef), "W");
  const gpsValido =
    latitud !== null &&
    longitud !== null &&
    Math.abs(latitud) <= 90 &&
    Math.abs(longitud) <= 180 &&
    !(latitud === 0 && longitud === 0);

  return {
    tomadaEn: fechaIso(
      ascii(exif.get(TAG.fechaOriginal)) ?? ascii(cero.get(TAG.fecha)),
      ascii(exif.get(TAG.zonaOriginal)),
    ),
    latitud: gpsValido ? latitud : null,
    longitud: gpsValido ? longitud : null,
  };
}

/** "2027:03:01 10:15:00" (+ "-03:00") → "2027-03-01T10:15:00-03:00". */
export function fechaIso(fecha: string | null, zona: string | null): string | null {
  const m = fecha?.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
  if (!m || m[1] === "0000") return null;
  const z = zona && /^[+-]\d{2}:\d{2}$/.test(zona) ? zona : "-03:00";
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${z}`;
  return Number.isNaN(new Date(iso).getTime()) ? null : iso;
}
