// Spec 007 (T031): reglas de pantalla de las tareas.
import { describe, expect, it } from "vitest";
import {
  NOMBRE_ESTADO_TAREA,
  TONO_ESTADO_TAREA,
  accionesContratista,
  claseEstado,
  metadatosFoto,
  motivoNoEnviada,
  prioridad,
  reasignable,
} from "@/lib/tareas";

describe("estados de la tarea", () => {
  it("cada estado tiene nombre y tono", () => {
    for (const e of Object.keys(NOMBRE_ESTADO_TAREA) as (keyof typeof NOMBRE_ESTADO_TAREA)[]) {
      expect(TONO_ESTADO_TAREA[e]).toBeDefined();
      expect(claseEstado(e)).not.toBe("");
    }
    expect(NOMBRE_ESTADO_TAREA.EN_REVISION).toBe("En revisión");
  });

  it("acciones del contratista por estado (RF-3, RF-4, RF-5, RF-8)", () => {
    expect(accionesContratista("ASIGNADA")).toEqual(["aceptar", "rechazar"]);
    expect(accionesContratista("ACEPTADA")).toEqual(["iniciar"]);
    expect(accionesContratista("EN_CURSO")).toEqual(["entregar", "bloquear"]);
    expect(accionesContratista("CON_CORRECCIONES")).toEqual(["entregar"]);
    expect(accionesContratista("BLOQUEADA")).toEqual([]);
    expect(accionesContratista("APROBADA")).toEqual([]);
  });

  it("reasignable: enviada y sin aprobar (CA-9.1)", () => {
    expect(reasignable("BLOQUEADA")).toBe(true);
    expect(reasignable("RECHAZADA")).toBe(true);
    expect(reasignable("PLANIFICADA")).toBe(false);
    expect(reasignable("APROBADA")).toBe(false);
  });

  it("mis tareas: arriba las que esperan respuesta", () => {
    const orden = (["APROBADA", "EN_CURSO", "ASIGNADA", "CON_CORRECCIONES"] as const)
      .slice()
      .sort((a, b) => prioridad(a) - prioridad(b));
    expect(orden).toEqual(["ASIGNADA", "CON_CORRECCIONES", "EN_CURSO", "APROBADA"]);
  });

  it("motivos de no envío con texto, y uno genérico para los desconocidos", () => {
    expect(motivoNoEnviada("SIN_CONTRATISTA")).toBe("No tiene contratista previsto");
    expect(motivoNoEnviada("OTRO")).toBe("No se pudo enviar");
  });
});

describe("metadatosFoto (CA-5.3)", () => {
  const base = {
    tareaId: "t1",
    fotoId: "f1",
    nombre: "a.jpg",
    tipo: "image/jpeg",
  };

  it("el EXIF gana al dispositivo", () => {
    expect(
      metadatosFoto({
        ...base,
        exif: {
          tomadaEn: "2027-03-01T10:15:00-03:00",
          latitud: -34.6,
          longitud: -58.38,
        },
        tomadaDispositivo: new Date("2027-03-02T00:00:00Z"),
        ubicacion: { latitud: 1, longitud: 2, precisionM: 5 },
      }),
    ).toEqual({
      entidad: "tarea",
      entidadId: "t1",
      fotoId: "f1",
      nombre: "a.jpg",
      tipo: "image/jpeg",
      filetype: "image/jpeg",
      tomadaEn: "2027-03-01T10:15:00-03:00",
      origenFecha: "EXIF",
      latitud: "-34.6",
      longitud: "-58.38",
      origenUbicacion: "EXIF",
    });
  });

  it("sin EXIF usa el dispositivo; sin nada, no manda fecha ni ubicación", () => {
    const m = metadatosFoto({
      ...base,
      exif: null,
      tomadaDispositivo: new Date("2027-03-02T00:00:00Z"),
      ubicacion: { latitud: -34.6, longitud: -58.38, precisionM: 12.4 },
    });
    expect(m).toMatchObject({
      tomadaEn: "2027-03-02T00:00:00.000Z",
      origenFecha: "DISPOSITIVO",
      precisionM: "12",
      origenUbicacion: "DISPOSITIVO",
    });
    const nada = metadatosFoto({
      ...base,
      exif: null,
      tomadaDispositivo: null,
      ubicacion: null,
    });
    expect(Object.keys(nada).sort()).toEqual(["entidad", "entidadId", "filetype", "fotoId", "nombre", "tipo"]);
  });
});
