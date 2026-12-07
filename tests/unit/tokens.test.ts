import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Tokens de la Constitución X y D-014 (tomados del sitio innovarq-frontend).
const css = readFileSync(join(__dirname, "../../app/globals.css"), "utf8");

function token(nombre: string): string | undefined {
  const m = css.match(new RegExp(`${nombre}\\s*:\\s*([^;]+);`));
  return m?.[1].trim().toLowerCase();
}

describe("tokens del design system", () => {
  it.each([
    ["--color-tinta", "#111110"],
    ["--color-salvia", "#82866f"],
    ["--color-salvia-hover", "#a0a48c"],
    ["--color-marfil", "#f1ede4"],
    ["--color-blanco", "#ffffff"],
  ])("define %s = %s", (nombre, valor) => {
    expect(token(nombre)).toBe(valor);
  });

  it("no usa border-radius salvo avatares", () => {
    expect(token("--radius-base")).toBe("0");
  });

  it("asigna Cormorant Garamond a la serif e Inter a la sans", () => {
    expect(token("--font-serif")).toMatch(/var\(--fuente-cormorant\)/);
    expect(token("--font-sans")).toMatch(/var\(--fuente-inter\)/);
  });

  it("respeta reducir movimiento", () => {
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce/);
  });
});
