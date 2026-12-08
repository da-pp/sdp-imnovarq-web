// T027 · RF-4: lógica de la agenda (rangos de las vistas, ubicación de citas, avisos).
import { beforeAll, describe, expect, it } from "vitest";
import {
  aIso,
  claveDia,
  deDia,
  hora,
  diasDe,
  moverFecha,
  rangoDeVista,
  textoSuperposiciones,
} from "@/lib/agenda";

beforeAll(() => {
  process.env.TZ = "America/Argentina/Buenos_Aires";
});

const local = (s: string) => new Date(s); // sin zona: hora local

describe("rangoDeVista", () => {
  it("día: de 00:00 a 00:00 del día siguiente", () => {
    const r = rangoDeVista("dia", local("2031-03-12T15:30"));
    expect(r.desde).toEqual(local("2031-03-12T00:00"));
    expect(r.hasta).toEqual(local("2031-03-13T00:00"));
  });

  it("semana: de lunes a lunes", () => {
    // 12/03/2031 es miércoles.
    const r = rangoDeVista("semana", local("2031-03-12T10:00"));
    expect(r.desde).toEqual(local("2031-03-10T00:00"));
    expect(r.hasta).toEqual(local("2031-03-17T00:00"));
    // Un domingo pertenece a la semana que empezó el lunes anterior.
    expect(rangoDeVista("semana", local("2031-03-16T23:00")).desde).toEqual(local("2031-03-10T00:00"));
  });

  it("mes: semanas completas que cubren el mes", () => {
    // Marzo 2031: el 1 es sábado y el 31, lunes.
    const r = rangoDeVista("mes", local("2031-03-20T10:00"));
    expect(r.desde).toEqual(local("2031-02-24T00:00"));
    expect(r.hasta).toEqual(local("2031-04-07T00:00"));
    expect(diasDe(r)).toHaveLength(42);
  });
});

describe("moverFecha", () => {
  it("avanza y retrocede según la vista", () => {
    const f = local("2031-01-31T10:00");
    expect(claveDia(moverFecha("dia", f, 1))).toBe("2031-02-01");
    expect(claveDia(moverFecha("semana", f, -1))).toBe("2031-01-24");
    // De enero 31 a febrero: se queda en el mes siguiente, no salta a marzo.
    expect(claveDia(moverFecha("mes", f, 1))).toBe("2031-02-28");
  });
});

describe("deDia", () => {
  const items = [
    { id: "b", inicio: "2031-03-12T15:00:00.000Z", fin: "2031-03-12T16:00:00.000Z" },
    { id: "a", inicio: "2031-03-12T12:00:00.000Z", fin: "2031-03-12T13:00:00.000Z" },
    // 23:30 a 00:30 local: aparece en los dos días.
    { id: "c", inicio: "2031-03-13T02:30:00.000Z", fin: "2031-03-13T03:30:00.000Z" },
  ];

  it("filtra por día local y ordena por inicio", () => {
    expect(deDia(items, local("2031-03-12T00:00")).map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(deDia(items, local("2031-03-13T00:00")).map((x) => x.id)).toEqual(["c"]);
  });
});

describe("hora", () => {
  it("muestra la hora local en 24 h", () => {
    expect(hora("2031-03-12T18:30:00.000Z")).toBe("15:30");
  });
});

describe("aIso", () => {
  it("convierte fecha y hora locales del formulario a ISO UTC", () => {
    expect(aIso("2031-03-12", "10:30")).toBe("2031-03-12T13:30:00.000Z");
  });
});

describe("textoSuperposiciones (CA-4.2)", () => {
  it("sin superposiciones no avisa", () => {
    expect(textoSuperposiciones([])).toBeNull();
  });

  it("cuenta citas y horarios ocupados de Google", () => {
    const s = (tipo: "CITA" | "OCUPADO") => ({ tipo, inicio: "2031-03-12T13:00:00.000Z", fin: "2031-03-12T14:00:00.000Z" });
    expect(textoSuperposiciones([s("CITA")])).toBe("Se superpone con 1 cita agendada. La guardamos igual.");
    expect(textoSuperposiciones([s("CITA"), s("CITA"), s("OCUPADO")])).toBe(
      "Se superpone con 2 citas agendadas y 1 horario ocupado en Google Calendar. La guardamos igual.",
    );
  });
});
