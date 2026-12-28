import { describe, expect, it } from "vitest";
import { ErrorApi, mensajeDeError } from "@/lib/api/errores";
import {
  armarEdicionProducto,
  armarPagoManualVenta,
  armarPagoVenta,
  armarProducto,
  armarValidacionVenta,
  cambioDeEstado,
  filtrarProductos,
  type FormularioProducto,
  formularioDe,
  margen,
  margenDeFormulario,
  margenParaMostrar,
  NOMBRE_CATEGORIA,
  textoVentaParaCliente,
} from "@/lib/catalogo-estudio";
import { PERFILES_CATALOGO_ESTUDIO, PERFILES_TERMINACIONES } from "@/lib/perfiles";
import { admitidoEn, soloImagenes } from "@/lib/subidas";

const ID = "0190a0b0-0000-7000-8000-000000000001";
const ARCH = "0190a0b0-0000-7000-8000-000000000002";
const HOY = "2026-12-28";

const form = (cambios: Partial<FormularioProducto> = {}): FormularioProducto => ({
  nombre: "Grifería monocomando",
  descripcion: "",
  categoria: "BANO",
  medidas: "",
  precioVenta: "100000",
  costo: "60000",
  proveedor: "FV",
  ...cambios,
});

describe("margen (CA-3.2)", () => {
  it("monto y porcentaje exactos sobre el precio", () => {
    expect(margen("1000.00", "600.00")).toEqual({ monto: "400.00", porcentaje: "40.00" });
    expect(margen("0.30", "0.10")).toEqual({ monto: "0.20", porcentaje: "66.67" });
  });
  it("con costo mayor que el precio es negativo", () => {
    expect(margen("100.00", "150.00")).toEqual({ monto: "-50.00", porcentaje: "-50.00" });
  });
  it("con precio 0 no hay porcentaje", () => {
    expect(margen("0.00", "10.00")).toEqual({ monto: "-10.00", porcentaje: null });
  });
  it("redondea el porcentaje a la mitad hacia arriba", () => {
    // 1/3 = 33,333… y 2/3 = 66,666…
    expect(margen("3.00", "2.00").porcentaje).toBe("33.33");
    expect(margen("3.00", "1.00").porcentaje).toBe("66.67");
  });
  it("se muestra con monto y porcentaje", () => {
    expect(margenParaMostrar({ monto: "400.00", porcentaje: "40.00" })).toBe("$ 400,00 · 40 %");
    expect(margenParaMostrar({ monto: "-10.00", porcentaje: null })).toBe("−$ 10,00");
  });
  it("es una pista del formulario solo con montos válidos", () => {
    expect(margenDeFormulario("100.000,00", "60.000,50")).toEqual({ monto: "39999.50", porcentaje: "40.00" });
    expect(margenDeFormulario("", "60")).toBeNull();
    expect(margenDeFormulario("abc", "60")).toBeNull();
  });
});

describe("producto (CA-3.1)", () => {
  it("arma el alta con montos exactos y opcionales en null", () => {
    expect(armarProducto(ID, form({ medidas: " 30 x 20 cm " }))).toEqual({
      cuerpo: {
        id: ID,
        nombre: "Grifería monocomando",
        descripcion: null,
        categoria: "BANO",
        medidas: "30 x 20 cm",
        precioVenta: "100000.00",
        costo: "60000.00",
        proveedor: "FV",
      },
    });
  });
  it("acepta costo cero pero no precio cero", () => {
    expect("cuerpo" in armarProducto(ID, form({ costo: "0" }))).toBe(true);
    expect(armarProducto(ID, form({ precioVenta: "0" }))).toEqual({ errores: { precioVenta: "Tiene que ser mayor a cero." } });
  });
  it("marca lo que falta", () => {
    const r = armarProducto(ID, form({ nombre: " ", proveedor: "", costo: "" }));
    expect(r).toEqual({
      errores: {
        nombre: "Escribí el nombre del producto.",
        costo: "Escribí el costo, por ejemplo 60.000,00 (0 si no tiene).",
        proveedor: "Escribí el proveedor.",
      },
    });
  });
  it("edita con la versión y vuelve a llenar el formulario desde el producto", () => {
    const p = {
      id: ID,
      nombre: "Lámpara",
      descripcion: null,
      categoria: "ILUMINACION" as const,
      medidas: "Ø 30 cm",
      precioVenta: "1500.50",
      costo: "900.00",
      margen: { monto: "600.50", porcentaje: "40.02" },
      proveedor: "Luz SA",
      estado: "ACTIVO" as const,
      fotos: [],
      version: 3,
    };
    const f = formularioDe(p);
    expect(f.precioVenta).toBe("1500,50");
    const r = armarEdicionProducto(p.version, f);
    expect(r).toEqual({
      cuerpo: { version: 3, nombre: "Lámpara", descripcion: null, categoria: "ILUMINACION", medidas: "Ø 30 cm", precioVenta: "1500.50", costo: "900.00", proveedor: "Luz SA" },
    });
    expect(cambioDeEstado(p)).toEqual({ version: 3, estado: "INACTIVO" });
    expect(cambioDeEstado({ ...p, estado: "INACTIVO" })).toEqual({ version: 3, estado: "ACTIVO" });
  });
  it("filtra por nombre o proveedor sin tildes ni mayúsculas", () => {
    const ps = [
      { nombre: "Grifería", proveedor: "FV" },
      { nombre: "Lámpara", proveedor: "Luz" },
    ];
    expect(filtrarProductos(ps, "griferia").map((p) => p.nombre)).toEqual(["Grifería"]);
    expect(filtrarProductos(ps, "LUZ").map((p) => p.nombre)).toEqual(["Lámpara"]);
    expect(filtrarProductos(ps, " ")).toHaveLength(2);
  });
  it("nombra las cinco categorías", () => {
    expect(Object.values(NOMBRE_CATEGORIA)).toEqual(["Baño", "Cocina", "Iluminación", "Accesorios", "Revestimientos"]);
  });
});

describe("pago de la venta (CA-4.2, H7)", () => {
  it("el cliente paga con fecha no futura y comprobante", () => {
    expect(armarPagoVenta({ id: ID, fecha: HOY, comprobanteId: ARCH, hoy: HOY })).toEqual({ cuerpo: { id: ID, fecha: HOY, comprobanteId: ARCH } });
    expect(armarPagoVenta({ id: ID, fecha: "2026-12-29", comprobanteId: null, hoy: HOY })).toEqual({
      errores: { fecha: "La fecha no puede ser futura.", comprobante: "Subí el comprobante de la transferencia." },
    });
  });
  it("Administración valida con la fecha de acreditación", () => {
    expect(armarValidacionVenta({ version: 0, fecha: HOY, hoy: HOY })).toEqual({ cuerpo: { version: 0, fechaAcreditacion: HOY } });
    expect(armarValidacionVenta({ version: 0, fecha: "", hoy: HOY })).toEqual({ error: "Elegí la fecha de acreditación." });
  });
  it("el pago manual pide el recibo firmado", () => {
    expect(armarPagoManualVenta({ id: ID, medio: "EFECTIVO", fecha: HOY, adjuntoId: ARCH, hoy: HOY })).toEqual({
      cuerpo: { id: ID, medio: "EFECTIVO", fechaAcreditacion: HOY, adjuntoId: ARCH },
    });
    expect(armarPagoManualVenta({ id: ID, medio: "EFECTIVO", fecha: HOY, adjuntoId: null, hoy: HOY })).toEqual({
      errores: { comprobante: "Subí el recibo firmado o el comprobante." },
    });
  });
  it("cuenta el estado de la venta al cliente en lenguaje llano", () => {
    const v = { total: "240000.00", estado: "POR_COBRAR" as const, pago: null };
    expect(textoVentaParaCliente(v)).toBe("Para pagar: $ 240.000,00");
    expect(textoVentaParaCliente({ ...v, pago: { estado: "SUBIDO", motivo: null, recibo: null } })).toMatch(/revisando/);
    expect(textoVentaParaCliente({ ...v, pago: { estado: "RECHAZADO", motivo: "Ilegible", recibo: null } })).toBe(
      "Para pagar: $ 240.000,00. Rechazamos el comprobante: Ilegible. Subí otro.",
    );
    expect(textoVentaParaCliente({ ...v, estado: "COBRADA", pago: { estado: "VALIDADO", motivo: null, recibo: { numero: "REC-2026-0007" } } })).toBe(
      "Pagado: $ 240.000,00 · Recibo REC-2026-0007",
    );
    expect(textoVentaParaCliente({ ...v, estado: "ANULADA" })).toBe("La compra se anuló.");
  });
});

describe("destinos tus, errores y perfiles de la 013", () => {
  it("las fotos de producto y de opción son solo imágenes; el comprobante admite PDF", () => {
    expect(soloImagenes("catalogo-producto-foto")).toBe(true);
    expect(soloImagenes("terminaciones-opcion-foto")).toBe(true);
    expect(admitidoEn("terminaciones-opcion-foto", "application/pdf")).toBe(false);
    expect(admitidoEn("catalogo-venta-comprobante", "application/pdf")).toBe(true);
    expect(admitidoEn("catalogo-venta-comprobante", "image/png")).toBe(true);
  });
  it("traduce los códigos nuevos", () => {
    const e = (codigo: string) => new ErrorApi({ status: 409, codigo });
    expect(mensajeDeError(e("PAGO_VENTA_EN_CURSO"))).toBe("Ya hay un pago de esta compra en revisión o validado.");
    expect(mensajeDeError(e("VENTA_CON_COBRO"))).toMatch(/ya tiene un pago/);
    expect(mensajeDeError(e("PRODUCTO_INACTIVO"))).toMatch(/no está disponible/);
    expect(mensajeDeError(e("SELECCION_MODIFICADA"))).toMatch(/Recargá/);
  });
  it("el catálogo del estudio es de la Arquitecta; las terminaciones, también del Diseñador", () => {
    expect(PERFILES_CATALOGO_ESTUDIO).toEqual(["ARQUITECTA"]);
    expect(PERFILES_TERMINACIONES).toEqual(["ARQUITECTA", "DISENADOR"]);
  });
});
