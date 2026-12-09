// T028: estados vacíos y pistas de primer uso en clientes, agenda y relevamientos.
import { describe, expect, it } from "vitest";
import { vacioAdjuntos, vacioAgenda, vacioAmbientes, vacioClientes, vacioLineaDeTiempo } from "@/lib/vacios";

describe("vacioClientes", () => {
  it("primer uso de la Arquitecta: explica el primer paso y ofrece crear", () => {
    const v = vacioClientes({ busqueda: "", estado: "", puedeCrear: true });
    expect(v.titulo).toBe("Todavía no hay clientes");
    expect(v.pista).toMatch(/Nuevo cliente/);
    expect(v.pista).toMatch(/cita/);
    expect(v.accion).toBe("crear");
  });

  it("primer uso sin permiso de alta: sin acción", () => {
    const v = vacioClientes({ busqueda: "", estado: "", puedeCrear: false });
    expect(v.titulo).toBe("Todavía no hay clientes");
    expect(v.accion).toBeUndefined();
  });

  it("búsqueda sin resultados: nombra lo buscado y sugiere probar otra cosa", () => {
    const v = vacioClientes({ busqueda: "ruiz", estado: "", puedeCrear: true });
    expect(v.titulo).toBe("Nada coincide con «ruiz»");
    expect(v.pista).toMatch(/nombre, email, teléfono o dirección/);
    expect(v.accion).toBe("limpiar");
  });

  it("filtro por estado sin resultados: nombra el estado", () => {
    expect(vacioClientes({ busqueda: "", estado: "INACTIVO", puedeCrear: true }).titulo).toBe("No hay clientes inactivos");
    expect(vacioClientes({ busqueda: "", estado: "POTENCIAL", puedeCrear: true }).titulo).toBe("No hay clientes potenciales");
    expect(vacioClientes({ busqueda: "", estado: "ACTIVO", puedeCrear: true }).accion).toBe("limpiar");
  });
});

describe("vacioAgenda", () => {
  it("sin citas en el período: nombra la vista y explica cómo agendar", () => {
    const v = vacioAgenda({ vista: "semana", googleConectada: true });
    expect(v.titulo).toBe("Sin citas esta semana");
    expect(v.pista).toMatch(/Nueva cita/);
    expect(v.pista).not.toMatch(/Google/);
  });

  it("día y mes usan su propio texto", () => {
    expect(vacioAgenda({ vista: "dia", googleConectada: true }).titulo).toBe("Sin citas este día");
    expect(vacioAgenda({ vista: "mes", googleConectada: true }).titulo).toBe("Sin citas este mes");
  });

  it("sin Google conectado, la pista lo menciona", () => {
    expect(vacioAgenda({ vista: "semana", googleConectada: false }).pista).toMatch(/Google Calendar/);
  });
});

describe("relevamiento", () => {
  it("ambientes: explica qué cargar en cada uno", () => {
    const v = vacioAmbientes();
    expect(v.titulo).toBe("Todavía no hay ambientes");
    expect(v.pista).toMatch(/medidas/);
    expect(v.pista).toMatch(/fotos/);
  });

  it("adjuntos: sugiere planos y reglamento", () => {
    expect(vacioAdjuntos().pista).toMatch(/planos/i);
    expect(vacioAdjuntos().pista).toMatch(/reglamento/);
  });
});

describe("vacioLineaDeTiempo", () => {
  it("explica qué aparece y cuál es el primer paso", () => {
    const v = vacioLineaDeTiempo();
    expect(v.titulo).toBe("Sin actividad todavía");
    expect(v.pista).toMatch(/Agendar cita/);
  });
});
