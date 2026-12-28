import { describe, expect, it } from "vitest";
import { ErrorApi, mensajeDeError } from "@/lib/api/errores";
import {
  accionesGasto,
  accionesSolicitud,
  aprobacionPrevia,
  armarCuenta,
  armarDevolucion,
  armarGastoCliente,
  armarPagoCliente,
  armarPagoManualCuenta,
  armarRechazo,
  armarSolicitud,
  armarValidacion,
  cuentaSinConfigurar,
  deudaSugerida,
  LIQUIDADO_EN_CANCELACION,
  liquidadoEnCancelacion,
  NOMBRE_ESTADO_GASTO_CLIENTE,
  NOMBRE_MODALIDAD,
  paraRevisar,
  saldoAbsoluto,
  saldoNoCero,
  saldoParaCliente,
  saldoParaEstudio,
  solicitudesDisponibles,
  superaUmbral,
  textoCambio,
  textoPagar,
} from "@/lib/gastos-cliente";
import { admitidoEn, soloImagenes } from "@/lib/subidas";

const ID = "0190a0b0-0000-7000-8000-000000000001";
const ARCH = "0190a0b0-0000-7000-8000-000000000004";
const SOL = "0190a0b0-0000-7000-8000-000000000005";
const HOY = "2026-12-28";

const resumen = (saldo: string, sentido: "A_FAVOR" | "EN_CONTRA" | "CERO") => ({ saldo, sentido });

describe("saldo con su sentido (CA-4.1)", () => {
  it("valor absoluto exacto", () => {
    expect(saldoAbsoluto("-1500.50")).toBe("1500.50");
    expect(saldoAbsoluto("0.00")).toBe("0.00");
  });
  it.each([
    ["-1500.50", "EN_CONTRA", "ARS", "Debe el cliente: $ 1.500,50"],
    ["200.00", "A_FAVOR", "USD", "A favor del cliente: US$ 200,00"],
    ["0.00", "CERO", "ARS", "Saldo en cero"],
  ] as const)("estudio: %s %s", (saldo, sentido, moneda, texto) => {
    expect(saldoParaEstudio(resumen(saldo, sentido), moneda)).toBe(texto);
  });
  it.each([
    ["-1500.50", "EN_CONTRA", "ARS", "Para pagar: $ 1.500,50"],
    ["200.00", "A_FAVOR", "USD", "Tenés US$ 200,00 a tu favor"],
    ["0.00", "CERO", "ARS", "Estás al día"],
  ] as const)("cliente: %s %s", (saldo, sentido, moneda, texto) => {
    expect(saldoParaCliente(resumen(saldo, sentido), moneda)).toBe(texto);
  });
  it("obra cancelada: la leyenda de la liquidación en lugar del saldo, sin acciones de pago (H16, T019)", () => {
    expect(liquidadoEnCancelacion("CANCELADA")).toBe(true);
    for (const e of ["PENDIENTE_DE_INICIO", "EN_CURSO", "SUSPENDIDA", "FINALIZADA"]) expect(liquidadoEnCancelacion(e)).toBe(false);
    const deuda = resumen("-1500.00", "EN_CONTRA");
    expect(saldoParaCliente(deuda, "ARS", "CANCELADA")).toBe(LIQUIDADO_EN_CANCELACION);
    expect(saldoParaEstudio(deuda, "ARS", "CANCELADA")).toBe(LIQUIDADO_EN_CANCELACION);
    expect(LIQUIDADO_EN_CANCELACION).toBe("El saldo se liquidó en la cancelación de la obra.");
    expect(saldoParaCliente(deuda, "ARS", "EN_CURSO")).toBe("Para pagar: $ 1.500,00");
    expect(saldoParaEstudio(deuda, "ARS", "EN_CURSO")).toBe("Debe el cliente: $ 1.500,00");
  });
  it("monto sugerido para pagar = deuda; sin deuda, vacío", () => {
    expect(deudaSugerida(resumen("-1500.50", "EN_CONTRA"))).toBe("1500,50");
    expect(deudaSugerida(resumen("10.00", "A_FAVOR"))).toBe("");
    expect(deudaSugerida(resumen("0.00", "CERO"))).toBe("");
  });
  it("pagar en cuenta corriente, depositar en fondo", () => {
    expect(textoPagar("CUENTA_CORRIENTE")).toBe("Pagar");
    expect(textoPagar("FONDO_ANTICIPADO")).toBe("Depositar");
  });
});

describe("superaUmbral (H3, estricto)", () => {
  it.each([
    ["100000.00", "100000.00", false],
    ["100000.01", "100000.00", true],
    ["99999.99", "100000.00", false],
  ])("%s contra %s: %s", (monto, umbral, supera) => {
    expect(superaUmbral(monto, umbral)).toBe(supera);
  });
});

describe("textos", () => {
  it("modalidad y estados en lenguaje llano", () => {
    expect(NOMBRE_MODALIDAD.CUENTA_CORRIENTE).toBe("Cuenta corriente");
    expect(NOMBRE_MODALIDAD.FONDO_ANTICIPADO).toBe("Fondo anticipado");
    expect(NOMBRE_ESTADO_GASTO_CLIENTE.PENDIENTE_ACEPTACION).toBe("Pendiente de aceptación");
  });
  it("cambio del historial", () => {
    expect(textoCambio({ modalidad: { de: null, a: "CUENTA_CORRIENTE" } }, "ARS")).toBe("Modalidad: Cuenta corriente");
    expect(
      textoCambio({ modalidad: { de: "CUENTA_CORRIENTE", a: "FONDO_ANTICIPADO" }, umbral: { de: null, a: "5000.00" } }, "ARS"),
    ).toBe("Modalidad: Cuenta corriente → Fondo anticipado · Umbral: por defecto → $ 5.000,00");
  });
});

describe("acciones según estado y permisos (puedo)", () => {
  const puedo = { decidir: true };
  it("solo se decide un gasto pendiente de aceptación", () => {
    expect(accionesGasto({ estado: "PENDIENTE_ACEPTACION" }, puedo)).toEqual({ decidir: true });
    expect(accionesGasto({ estado: "CARGADO" }, puedo)).toEqual({ decidir: false });
    expect(accionesGasto({ estado: "PENDIENTE_ACEPTACION" }, { decidir: false })).toEqual({ decidir: false });
  });
  it("solo se decide una solicitud por aprobar", () => {
    expect(accionesSolicitud({ estado: "POR_APROBAR" }, puedo)).toEqual({ decidir: true });
    expect(accionesSolicitud({ estado: "APROBADA" }, puedo)).toEqual({ decidir: false });
  });
  it("para revisar: solicitudes por aprobar y gastos sin ticket", () => {
    const v = {
      solicitudes: [{ estado: "POR_APROBAR" as const }, { estado: "APROBADA" as const }],
      gastos: [{ estado: "PENDIENTE_ACEPTACION" as const }, { estado: "CARGADO" as const }, { estado: "PENDIENTE_ACEPTACION" as const }],
    };
    expect(paraRevisar(v)).toBe(3);
  });
  it("solicitudes aprobadas sin usar de la cuenta", () => {
    const s = [
      { id: "a", cuentaId: "c1", estado: "APROBADA" as const, gastoId: null },
      { id: "b", cuentaId: "c1", estado: "APROBADA" as const, gastoId: "g" },
      { id: "c", cuentaId: "c2", estado: "APROBADA" as const, gastoId: null },
      { id: "d", cuentaId: "c1", estado: "POR_APROBAR" as const, gastoId: null },
    ];
    expect(solicitudesDisponibles(s, "c1").map((x) => x.id)).toEqual(["a"]);
  });
});

describe("errores con detalle", () => {
  it("SALDO_NO_CERO trae el saldo", () => {
    const e = new ErrorApi({ status: 409, codigo: "SALDO_NO_CERO", detalle: { saldo: "-10.00", moneda: "ARS" } });
    expect(saldoNoCero(e)).toBe("Para cambiar la modalidad, el saldo tiene que estar en cero. Hoy es de −$ 10,00.");
    expect(saldoNoCero(new ErrorApi({ status: 409, codigo: "OTRO" }))).toBeNull();
  });
  it("SALDO_NO_CERO con comprobantes por validar (T019)", () => {
    const e = new ErrorApi({ status: 409, codigo: "SALDO_NO_CERO", detalle: { saldo: "0.00", moneda: "ARS", porValidar: 1 } });
    expect(saldoNoCero(e)).toBe("Para cambiar la modalidad, no tiene que haber comprobantes por validar. Hay 1 por validar: validalo o rechazalo antes.");
    const dos = new ErrorApi({ status: 409, codigo: "SALDO_NO_CERO", detalle: { saldo: "0.00", moneda: "ARS", porValidar: 2 } });
    expect(saldoNoCero(dos)).toBe("Para cambiar la modalidad, no tiene que haber comprobantes por validar. Hay 2 por validar: validalos o rechazalos antes.");
  });
  it("APROBACION_PREVIA_REQUERIDA trae el umbral", () => {
    const e = new ErrorApi({ status: 409, codigo: "APROBACION_PREVIA_REQUERIDA", detalle: { umbral: "100000.00", moneda: "ARS" } });
    expect(aprobacionPrevia(e)).toBe(
      "Supera el umbral de $ 100.000,00: hace falta la aprobación previa del cliente. Pedila y, cuando la apruebe, elegila acá.",
    );
    expect(aprobacionPrevia(new Error("x"))).toBeNull();
  });
  it("CUENTA_CLIENTE_SIN_CONFIGURAR", () => {
    expect(cuentaSinConfigurar(new ErrorApi({ status: 422, codigo: "CUENTA_CLIENTE_SIN_CONFIGURAR" }))).toBe(true);
    expect(cuentaSinConfigurar(new ErrorApi({ status: 422, codigo: "OTRO" }))).toBe(false);
  });
  it.each([
    "SALDO_NO_CERO",
    "CUENTA_CLIENTE_SIN_CONFIGURAR",
    "APROBACION_PREVIA_REQUERIDA",
    "SOLICITUD_GASTO_INVALIDA",
    "CUENTA_MODIFICADA",
    "SOLICITUD_MODIFICADA",
    "MOVIMIENTO_MODIFICADO",
    "DEVOLUCION_SUPERA_SALDO",
  ])("%s tiene mensaje propio", (codigo) => {
    const m = mensajeDeError(new ErrorApi({ status: 409, codigo, detail: "crudo" }));
    expect(m).not.toBe("crudo");
  });
});

describe("armarCuenta (CA-1.1, H7)", () => {
  it("por defecto manda null", () => {
    expect(armarCuenta({ modalidad: "CUENTA_CORRIENTE", umbral: "", minimo: "", version: undefined })).toEqual({
      cuerpo: { modalidad: "CUENTA_CORRIENTE", umbral: null, minimoReposicion: null },
    });
  });
  it("valores propios y versión", () => {
    expect(armarCuenta({ modalidad: "FONDO_ANTICIPADO", umbral: "50000", minimo: "0", version: 2 })).toEqual({
      cuerpo: { modalidad: "FONDO_ANTICIPADO", umbral: "50000.00", minimoReposicion: "0.00", version: 2 },
    });
  });
  it("umbral mayor a cero; mínimo válido", () => {
    expect(armarCuenta({ modalidad: "CUENTA_CORRIENTE", umbral: "0", minimo: "abc", version: undefined })).toEqual({
      errores: { umbral: "Tiene que ser mayor a cero.", minimo: "Escribí un monto, por ejemplo 20.000." },
    });
  });
});

describe("armarGastoCliente (CA-2.1, H2)", () => {
  const base = {
    id: ID,
    concepto: " Volquete ",
    proveedor: " Corralón ",
    monto: "1.234,5",
    fecha: HOY,
    aNombreDe: "CLIENTE" as const,
    ticketId: ARCH,
    solicitudId: "",
    hoy: HOY,
  };
  it("con ticket", () => {
    expect(armarGastoCliente(base)).toEqual({
      cuerpo: { id: ID, concepto: "Volquete", proveedor: "Corralón", monto: "1234.50", fecha: HOY, aNombreDe: "CLIENTE", ticketId: ARCH },
    });
  });
  it("sin ticket y con solicitud", () => {
    const r = armarGastoCliente({ ...base, ticketId: null, solicitudId: SOL });
    expect(r).toEqual({
      cuerpo: { id: ID, concepto: "Volquete", proveedor: "Corralón", monto: "1234.50", fecha: HOY, aNombreDe: "CLIENTE", solicitudId: SOL },
    });
  });
  it("pide concepto, proveedor, monto y fecha no futura", () => {
    const r = armarGastoCliente({ ...base, concepto: "", proveedor: "", monto: "0", fecha: "2026-12-29" });
    expect("errores" in r && Object.keys(r.errores)).toEqual(["concepto", "proveedor", "monto", "fecha"]);
  });
});

describe("armarSolicitud (CA-3.1)", () => {
  it("opcionales recortados", () => {
    expect(armarSolicitud({ id: ID, concepto: " Cerámicos ", montoEstimado: "250000", proveedor: " ", nota: " urgente " })).toEqual({
      cuerpo: { id: ID, concepto: "Cerámicos", montoEstimado: "250000.00", nota: "urgente" },
    });
  });
  it("concepto y monto obligatorios", () => {
    expect(armarSolicitud({ id: ID, concepto: "", montoEstimado: "", proveedor: "", nota: "" })).toEqual({
      errores: { concepto: "Contá qué hay que comprar.", monto: "Escribí un monto, por ejemplo 150.000,50." },
    });
  });
});

describe("armarPagoCliente (CA-4.3, CA-5.1, H4)", () => {
  it("cualquier monto positivo con comprobante", () => {
    expect(armarPagoCliente({ id: ID, monto: "10", fecha: HOY, comprobanteId: ARCH, hoy: HOY })).toEqual({
      cuerpo: { id: ID, monto: "10.00", fecha: HOY, comprobanteId: ARCH },
    });
  });
  it("sin comprobante no se paga", () => {
    expect(armarPagoCliente({ id: ID, monto: "10", fecha: HOY, comprobanteId: null, hoy: HOY })).toEqual({
      errores: { comprobante: "Subí el comprobante de la transferencia." },
    });
  });
});

describe("Administración", () => {
  it("validar con monto y fecha", () => {
    expect(armarValidacion({ version: 1, monto: "1.000,00", fecha: HOY, hoy: HOY })).toEqual({
      cuerpo: { version: 1, montoAcreditado: "1000.00", fechaAcreditacion: HOY },
    });
    expect(armarValidacion({ version: 1, monto: "", fecha: "2027-01-01", hoy: HOY })).toEqual({
      errores: { monto: "Escribí un monto, por ejemplo 150.000,50.", fecha: "La fecha no puede ser futura." },
    });
  });
  it("rechazar exige motivo", () => {
    expect(armarRechazo(3, " ")).toEqual({ error: "Contá por qué lo rechazás." });
    expect(armarRechazo(3, " no llegó ")).toEqual({ cuerpo: { version: 3, motivo: "no llegó" } });
  });
  it("pago manual con adjunto", () => {
    expect(armarPagoManualCuenta({ id: ID, monto: "500", medio: "EFECTIVO", fecha: HOY, adjuntoId: ARCH, hoy: HOY })).toEqual({
      cuerpo: { id: ID, monto: "500.00", medio: "EFECTIVO", fechaAcreditacion: HOY, adjuntoId: ARCH },
    });
    const r = armarPagoManualCuenta({ id: ID, monto: "500", medio: "EFECTIVO", fecha: HOY, adjuntoId: null, hoy: HOY });
    expect("errores" in r && r.errores.comprobante).toBe("Subí el recibo firmado o el comprobante.");
  });
  it("devolución hasta el saldo a favor (H8)", () => {
    const base = { id: ID, monto: "200", medio: "TRANSFERENCIA" as const, fecha: HOY, comprobanteId: ARCH, hoy: HOY };
    expect(armarDevolucion({ ...base, saldo: "200.00" })).toEqual({
      cuerpo: { id: ID, monto: "200.00", medio: "TRANSFERENCIA", fecha: HOY, comprobanteId: ARCH },
    });
    expect(armarDevolucion({ ...base, saldo: "199.99" })).toEqual({
      errores: { monto: "No puede superar el saldo a favor ($ 199,99)." },
    });
  });
});

describe("destinos tus de la 012 (H12)", () => {
  it.each(["gastos-cliente-ticket", "gastos-cliente-comprobante"] as const)("%s admite foto o PDF", (entidad) => {
    expect(soloImagenes(entidad)).toBe(false);
    expect(admitidoEn(entidad, "image/jpeg")).toBe(true);
    expect(admitidoEn(entidad, "application/pdf")).toBe(true);
    expect(admitidoEn(entidad, "text/plain")).toBe(false);
  });
});
