// T033 · Constitución VI: el id de cada alta se genera en el cliente, también fuera de un contexto seguro.
import { afterEach, describe, expect, it, vi } from "vitest";
import { nuevoId } from "@/lib/ids";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => vi.unstubAllGlobals());

describe("nuevoId", () => {
  it("devuelve un UUID v4", () => {
    expect(nuevoId()).toMatch(UUID_V4);
  });

  it("no se repite", () => {
    const ids = new Set(Array.from({ length: 1000 }, nuevoId));
    expect(ids.size).toBe(1000);
  });

  it("funciona sin crypto.randomUUID (HTTP por la IP de la red local)", () => {
    vi.stubGlobal("crypto", { getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto) });
    expect(nuevoId()).toMatch(UUID_V4);
  });
});
