// Spec 007, T044 (CA-5.1): la huella para retomar sale de la foto original.
import { describe, expect, it } from "vitest";
import { huellaFoto } from "@/app/(estudio)/mis-tareas/[id]/fotos";

describe("huellaFoto", () => {
  const f = { name: "frente.jpg", size: 123_456, lastModified: 1_700_000_000_000 };

  it("es la misma para la misma foto en la misma tarea, aunque se recargue la página", () => {
    expect(huellaFoto("t1", f)).toBe(huellaFoto("t1", { ...f }));
  });

  it("cambia con la tarea o con otra foto", () => {
    expect(huellaFoto("t2", f)).not.toBe(huellaFoto("t1", f));
    expect(huellaFoto("t1", { ...f, size: 1 })).not.toBe(huellaFoto("t1", f));
    expect(huellaFoto("t1", { ...f, lastModified: 1 })).not.toBe(huellaFoto("t1", f));
  });
});
