// Spec 007 (T031): lector EXIF de JPEG, con y sin GPS (CA-5.3).
import { describe, expect, it } from "vitest";
import { fechaIso, leerExif } from "@/lib/exif";

type Opciones = {
  le?: boolean;
  fecha?: string;
  zona?: string;
  gps?: {
    lat: [number, number, number];
    latRef: string;
    lon: [number, number, number];
    lonRef: string;
  };
};

/** JPEG mínimo con un APP1 EXIF armado a mano. */
function jpeg({ le = false, fecha, zona, gps }: Opciones): Uint8Array {
  const t: number[] = [];
  const u16 = (n: number) => (le ? [n & 0xff, n >> 8] : [n >> 8, n & 0xff]);
  const u32 = (n: number) =>
    le
      ? [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, n >>> 24]
      : [n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0)).concat(0);
  const escribir = (o: number, bytes: number[]) => bytes.forEach((x, i) => (t[o + i] = x));

  // Diseño: cabecera (8) | IFD0 en 8 | IFD Exif en 50 | IFD GPS en 100 | datos desde 200.
  escribir(0, [...(le ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8)]);
  const entrada = (o: number, tag: number, tipo: number, cuenta: number, valor: number[]) =>
    escribir(o, [...u16(tag), ...u16(tipo), ...u32(cuenta), ...valor, 0, 0, 0, 0].slice(0, 12));
  const cero = [fecha ? 0x8769 : 0, gps ? 0x8825 : 0].filter(Boolean);
  escribir(8, u16(cero.length));
  cero.forEach((tag, i) => entrada(10 + i * 12, tag, 4, 1, u32(tag === 0x8769 ? 50 : 100)));
  escribir(10 + cero.length * 12, u32(0));

  let datos = 200;
  const aparte = (bytes: number[]) => {
    const o = datos;
    escribir(o, bytes);
    datos += bytes.length + (bytes.length % 2);
    return o;
  };
  if (fecha) {
    const e = [[0x9003, aparte(ascii(fecha)), fecha.length + 1]];
    if (zona) e.push([0x9011, aparte(ascii(zona)), zona.length + 1]);
    escribir(50, u16(e.length));
    e.forEach(([tag, o, n], i) => entrada(52 + i * 12, tag, 2, n, u32(o)));
    escribir(52 + e.length * 12, u32(0));
  }
  if (gps) {
    const rac = (g: number[]) => aparte(g.flatMap((x) => [...u32(Math.round(x * 100)), ...u32(100)]));
    escribir(100, u16(4));
    entrada(102, 1, 2, 2, ascii(gps.latRef));
    entrada(114, 2, 5, 3, u32(rac(gps.lat)));
    entrada(126, 3, 2, 2, ascii(gps.lonRef));
    entrada(138, 4, 5, 3, u32(rac(gps.lon)));
    escribir(150, u32(0));
  }
  const cuerpo = [...[0x45, 0x78, 0x69, 0x66, 0, 0], ...Array.from({ length: datos }, (_, i) => t[i] ?? 0)];
  const largo = cuerpo.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, largo >> 8, largo & 0xff, ...cuerpo, 0xff, 0xd9]);
}

const OBELISCO = {
  lat: [34, 36, 13.32] as [number, number, number],
  latRef: "S",
  lon: [58, 22, 53.76] as [number, number, number],
  lonRef: "W",
};

describe("leerExif", () => {
  it("fecha de toma y GPS (big endian), con el hemisferio sur y oeste en negativo", () => {
    expect(leerExif(jpeg({ fecha: "2027:03:01 10:15:00", gps: OBELISCO }))).toEqual({
      tomadaEn: "2027-03-01T10:15:00-03:00",
      latitud: -34.6037,
      longitud: -58.3816,
    });
  });

  it("little endian y zona horaria explícita", () => {
    expect(
      leerExif(
        jpeg({
          le: true,
          fecha: "2027:03:01 13:15:00",
          zona: "+00:00",
          gps: OBELISCO,
        }),
      ),
    ).toEqual({
      tomadaEn: "2027-03-01T13:15:00+00:00",
      latitud: -34.6037,
      longitud: -58.3816,
    });
  });

  it("sin GPS: solo la fecha", () => {
    expect(leerExif(jpeg({ fecha: "2027:03:01 10:15:00" }))).toEqual({
      tomadaEn: "2027-03-01T10:15:00-03:00",
      latitud: null,
      longitud: null,
    });
  });

  it("GPS en 0,0 se descarta (cámaras sin señal)", () => {
    const sinSenal = {
      lat: [0, 0, 0] as [number, number, number],
      latRef: "N",
      lon: [0, 0, 0] as [number, number, number],
      lonRef: "E",
    };
    expect(leerExif(jpeg({ fecha: "2027:03:01 10:15:00", gps: sinSenal })).latitud).toBeNull();
  });

  it("sin EXIF, PNG o datos rotos: todo null, sin lanzar", () => {
    const vacio = { tomadaEn: null, latitud: null, longitud: null };
    expect(leerExif(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toEqual(vacio);
    expect(leerExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toEqual(vacio);
    const roto = jpeg({ fecha: "2027:03:01 10:15:00", gps: OBELISCO }).slice(0, 40);
    expect(leerExif(roto)).toEqual(vacio);
  });
});

describe("fechaIso", () => {
  it("convierte el formato EXIF y rechaza fechas vacías o inválidas", () => {
    expect(fechaIso("2027:03:01 10:15:00", null)).toBe("2027-03-01T10:15:00-03:00");
    expect(fechaIso("0000:00:00 00:00:00", null)).toBeNull();
    expect(fechaIso("2027:13:45 10:15:00", null)).toBeNull();
    expect(fechaIso("ayer", null)).toBeNull();
    expect(fechaIso("2027:03:01 10:15:00", "garbage")).toBe("2027-03-01T10:15:00-03:00");
  });
});
