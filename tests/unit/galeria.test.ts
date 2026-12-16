import { describe, expect, it } from "vitest";
import { hayMasFotos, juntarPaginas } from "@/lib/galeria";

const f = (id: string) => ({ id });

describe("galería paginada (CA-10.1)", () => {
  it("junta las páginas en orden y sin repetir fotos", () => {
    expect(juntarPaginas([f("a"), f("b")], [f("b"), f("c")]).map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(juntarPaginas([], [])).toEqual([]);
  });

  it("ofrece «Ver más fotos» solo si la última página vino llena", () => {
    expect(hayMasFotos(60, false)).toBe(true);
    expect(hayMasFotos(59, false)).toBe(false);
    expect(hayMasFotos(0, false)).toBe(false);
    expect(hayMasFotos(60, true)).toBe(false);
    expect(hayMasFotos(2, false, 2)).toBe(true);
  });
});
