// Spec 006 (T030): reglas de pantalla del cronograma.
import { describe, expect, it } from "vitest";
import {
  desvioTexto,
  diaCorto,
  diaEnColumna,
  diasDelRango,
  diasEntre,
  horasAlEstirar,
  horasParaApi,
  horasTexto,
  jornadasTexto,
  lunesDe,
  porEtapa,
  rangoDelGantt,
  sumarDias,
  textoConflicto,
  validarHoras,
} from "@/lib/cronograma";

describe("fechas del cronograma", () => {
  it("suma y resta días sin zona horaria", () => {
    expect(sumarDias("2027-02-27", 2)).toBe("2027-03-01");
    expect(sumarDias("2027-03-01", -1)).toBe("2027-02-28");
    expect(diasEntre("2027-03-01", "2027-03-08")).toBe(7);
  });

  it("el lunes de la semana, también desde un domingo", () => {
    expect(lunesDe("2027-03-03")).toBe("2027-03-01");
    expect(lunesDe("2027-03-07")).toBe("2027-03-01");
    expect(lunesDe("2027-03-01")).toBe("2027-03-01");
  });

  it("nombres cortos y rangos", () => {
    expect(diaCorto("2027-03-06")).toBe("Sáb 06/03");
    expect(diasDelRango("2027-03-01", "2027-03-03")).toEqual(["2027-03-01", "2027-03-02", "2027-03-03"]);
  });

  it("el rango del Gantt arranca en lunes y deja margen", () => {
    expect(
      rangoDelGantt("2027-03-03", [
        { inicio: "2027-03-04", fin: "2027-03-10" },
        { inicio: null, fin: null },
      ]),
    ).toEqual({ desde: "2027-03-01", hasta: "2027-03-17" });
  });

  it("acota la columna al rango", () => {
    expect(diaEnColumna("2027-03-01", 2.4, 10)).toBe("2027-03-03");
    expect(diaEnColumna("2027-03-01", -3, 10)).toBe("2027-03-01");
    expect(diaEnColumna("2027-03-01", 40, 10)).toBe("2027-03-10");
  });
});

describe("duraciones", () => {
  it("horas y jornadas en texto", () => {
    expect(horasTexto("8.00")).toBe("8 h");
    expect(horasTexto("2.50")).toBe("2,5 h");
    expect(horasTexto(null)).toBe("Sin duración");
    expect(jornadasTexto("20.00")).toBe("2,5 jornadas");
    expect(jornadasTexto("8.00")).toBe("1 jornada");
  });

  it("valida y normaliza las horas", () => {
    expect(validarHoras("2,5")).toBeNull();
    expect(validarHoras("0")).not.toBeNull();
    expect(validarHoras("1.234")).not.toBeNull();
    expect(horasParaApi(" 2,5 ")).toBe("2.5");
  });

  it("estirar suma o quita jornadas según la modalidad, con un mínimo", () => {
    expect(horasAlEstirar("8.00", 2, "DIA_COMPLETO")).toBe("24.00");
    expect(horasAlEstirar("8.00", 1, "TURNO_MANANA")).toBe("12.00");
    expect(horasAlEstirar("16.00", -5, "DIA_COMPLETO")).toBe("8.00");
    expect(horasAlEstirar("8.00", 0, "DIA_COMPLETO")).toBeNull();
  });
});

describe("textos", () => {
  it("desvío contra la línea base", () => {
    expect(desvioTexto(null)).toBeNull();
    expect(desvioTexto(0)).toBe("En fecha");
    expect(desvioTexto(1)).toBe("1 día de atraso");
    expect(desvioTexto(-3)).toBe("3 días de adelanto");
  });

  it("conflicto de contratista", () => {
    expect(textoConflicto({ fecha: "2027-03-01", turno: "M", obra: "Casa Rojas", tareaAjena: "Pintura" })).toBe(
      "Lun 01/03, mañana: el contratista ya está en la obra «Casa Rojas» («Pintura»).",
    );
  });

  it("agrupa por etapa en su orden", () => {
    const g = porEtapa(
      [{ id: "e2" }, { id: "e1" }],
      [
        { id: "a", etapaId: "e1" },
        { id: "b", etapaId: "e2" },
      ],
    );
    expect(g.map((x) => [x.etapa.id, x.tareas.map((t) => t.id)])).toEqual([
      ["e2", ["b"]],
      ["e1", ["a"]],
    ]);
  });
});
