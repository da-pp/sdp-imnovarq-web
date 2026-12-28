import { describe, expect, it } from "vitest";
import {
  accionCliente,
  armarComentario,
  armarCompra,
  armarEdicionVisita,
  armarMotivo,
  armarProrroga,
  armarSeleccion,
  armarVisita,
  type BorradorOpcion,
  comprasPosibles,
  diasEntre,
  enlaceDeItem,
  estadoVisita,
  fechaLimiteParaCliente,
  fechaLimiteParaEstudio,
  filtrarLista,
  listaDeTexto,
  listaPrecargada,
  marcarRecomendada,
  opcionElegida,
  opcionVacia,
  paraElegir,
  totalOpcion,
  validarOpciones,
  viaRequerida,
} from "@/lib/terminaciones";

const ID = "0190a0b0-0000-7000-8000-000000000001";
const FOTO = "0190a0b0-0000-7000-8000-000000000002";
const PROD = "0190a0b0-0000-7000-8000-000000000003";
const HOY = "2026-12-28";

const libre = (id: string, cambios: Partial<BorradorOpcion> = {}): BorradorOpcion => ({ ...opcionVacia(id), titulo: `Opción ${id}`, link: "https://ejemplo.com/a", ...cambios });
const catalogo = (id: string, cambios: Partial<BorradorOpcion> = {}): BorradorOpcion => ({ ...opcionVacia(id, "CATALOGO"), productoId: PROD, ...cambios });

describe("fecha límite (CA-2.2, H4)", () => {
  const abierta = (fechaLimite: string) => ({ estado: "ABIERTA" as const, fechaLimite });
  it("cuenta días entre fechas del calendario", () => {
    expect(diasEntre("2026-12-28", "2027-01-02")).toBe(5);
    expect(diasEntre("2026-12-28", "2026-12-27")).toBe(-1);
  });
  it("al cliente, en lenguaje llano; vencida todavía puede elegir", () => {
    expect(fechaLimiteParaCliente(abierta("2027-01-15"), HOY)).toBe("Elegí hasta el 15/1.");
    expect(fechaLimiteParaCliente(abierta("2026-12-29"), HOY)).toBe("Elegí hasta mañana.");
    expect(fechaLimiteParaCliente(abierta(HOY), HOY)).toBe("Elegí hoy: es el último día.");
    expect(fechaLimiteParaCliente(abierta("2026-12-20"), HOY)).toBe("La fecha para elegir era el 20/12: todavía podés elegir.");
    expect(fechaLimiteParaCliente({ estado: "ELEGIDA", fechaLimite: HOY }, HOY)).toBeNull();
  });
  it("al estudio, con los días que faltan o vencida", () => {
    expect(fechaLimiteParaEstudio(abierta("2026-12-31"), HOY)).toBe("Vence en 3 días (31/12)");
    expect(fechaLimiteParaEstudio(abierta(HOY), HOY)).toBe("Vence hoy");
    expect(fechaLimiteParaEstudio(abierta("2026-12-29"), HOY)).toBe("Vence mañana");
    expect(fechaLimiteParaEstudio(abierta("2026-12-27"), HOY)).toBe("Vencida el 27/12");
    expect(fechaLimiteParaEstudio({ estado: "CANCELADA", fechaLimite: HOY }, HOY)).toBeNull();
  });
});

describe("estados y acciones según puedo", () => {
  it("cuenta las selecciones para elegir", () => {
    expect(paraElegir([{ estado: "ABIERTA" }, { estado: "ELEGIDA" }, { estado: "ABIERTA" }, { estado: "CANCELADA" }])).toBe(2);
  });
  it("encuentra la opción elegida", () => {
    const opciones = [{ id: "a" }, { id: "b" }];
    expect(opcionElegida({ opcionElegidaId: "b", opciones })).toEqual({ id: "b" });
    expect(opcionElegida({ opcionElegidaId: null, opciones })).toBeNull();
  });
  it("la acción principal del cliente sale de puedo: elegir, después pagar; Solo lectura, ninguna", () => {
    expect(accionCliente({ puedo: { elegir: true, pagar: false } })).toBe("ELEGIR");
    expect(accionCliente({ puedo: { elegir: false, pagar: true } })).toBe("PAGAR");
    expect(accionCliente({ puedo: { elegir: false, pagar: false } })).toBeNull();
  });
  it("la visita pasada se muestra como realizada (H13)", () => {
    expect(estadoVisita({ estado: "AGENDADA", pasada: false })).toBe("Agendada");
    expect(estadoVisita({ estado: "AGENDADA", pasada: true })).toBe("Realizada");
    expect(estadoVisita({ estado: "CANCELADA", pasada: true })).toBe("Cancelada");
  });
});

describe("total de una opción del catálogo (H6)", () => {
  it("cantidad × precio al centavo, mitad hacia arriba", () => {
    expect(totalOpcion("2.00", "120000.00")).toBe("240000.00");
    expect(totalOpcion("1.50", "0.33")).toBe("0.50");
    expect(totalOpcion("0.10", "0.20")).toBe("0.02");
    expect(totalOpcion("3", "33.33")).toBe("99.99");
  });
});

describe("opciones (CA-1.1, H2)", () => {
  it("de 2 a 4 opciones", () => {
    expect(validarOpciones([libre("1")]).general).toBe("Una selección lleva de 2 a 4 opciones.");
    expect(validarOpciones(["1", "2", "3", "4", "5"].map((i) => libre(i))).general).toBe("Una selección lleva de 2 a 4 opciones.");
    expect(validarOpciones([libre("1"), libre("2")])).toEqual({ porOpcion: {} });
  });
  it("a lo sumo una recomendada; marcar otra desmarca la anterior", () => {
    expect(validarOpciones([libre("1", { recomendada: true }), libre("2", { recomendada: true })]).general).toBe(
      "Solo una opción puede ser la recomendada.",
    );
    const ops = marcarRecomendada(marcarRecomendada([libre("1"), libre("2")], "1"), "2");
    expect(ops.map((o) => o.recomendada)).toEqual([false, true]);
    expect(marcarRecomendada(ops, "2").map((o) => o.recomendada)).toEqual([false, false]);
  });
  it("la libre necesita título y foto o link", () => {
    const r = validarOpciones([libre("1", { titulo: "" }), libre("2", { link: "" }), libre("3", { link: "", fotoId: FOTO })]);
    expect(r.porOpcion).toEqual({ "1": "Poné un título a la opción.", "2": "Subí una foto o pegá un link." });
  });
  it("el link es una URL y el precio de referencia, positivo", () => {
    expect(validarOpciones([libre("1", { link: "ejemplo" }), libre("2", { precioOrientativo: "0" })]).porOpcion).toEqual({
      "1": "El link tiene que empezar con http:// o https://.",
      "2": "Precio de referencia: Tiene que ser mayor a cero.",
    });
  });
  it("la del catálogo necesita producto y cantidad mayor que cero", () => {
    expect(validarOpciones([catalogo("1", { productoId: null }), catalogo("2", { cantidad: "0" })]).porOpcion).toEqual({
      "1": "Elegí un producto del catálogo.",
      "2": "La cantidad tiene que ser mayor que cero.",
    });
  });
});

describe("armarSeleccion", () => {
  const base = { id: ID, ubicacion: "Baño principal", titulo: "Grifería", descripcion: "", fechaLimite: "2027-01-15", hoy: HOY };
  it("arma la libre sin vacíos y la del catálogo solo con producto y cantidad", () => {
    const r = armarSeleccion({
      ...base,
      opciones: [
        libre("a", { titulo: " Monocomando ", fotoId: FOTO, link: "", precioOrientativo: "85.000,5", medidas: "20 cm", recomendada: true }),
        catalogo("b", { cantidad: "2", titulo: "ignorado" }),
      ],
    });
    expect(r).toEqual({
      cuerpo: {
        id: ID,
        ubicacion: "Baño principal",
        titulo: "Grifería",
        fechaLimite: "2027-01-15",
        opciones: [
          { id: "a", titulo: "Monocomando", fotoId: FOTO, precioOrientativo: "85000.50", medidas: "20 cm", recomendada: true },
          { id: "b", recomendada: false, productoId: PROD, cantidad: "2.00" },
        ],
      },
    });
  });
  it("rechaza fecha pasada, campos vacíos y opciones incompletas", () => {
    const r = armarSeleccion({ ...base, ubicacion: "", titulo: "", fechaLimite: "2026-12-27", opciones: [libre("a", { link: "" })] });
    expect(r).toEqual({
      errores: {
        ubicacion: "Escribí el ítem o ambiente, por ejemplo Baño principal.",
        titulo: "Escribí qué hay que elegir, por ejemplo Grifería.",
        fechaLimite: "La fecha límite tiene que ser hoy o después.",
        opciones: "Una selección lleva de 2 a 4 opciones.",
        porOpcion: { a: "Subí una foto o pegá un link." },
      },
    });
  });
});

describe("prórroga, motivo y comentario", () => {
  it("prorroga a hoy o después", () => {
    expect(armarProrroga(2, "2027-01-20", HOY)).toEqual({ cuerpo: { version: 2, fechaLimite: "2027-01-20" } });
    expect(armarProrroga(2, "2026-12-01", HOY)).toEqual({ error: "La fecha límite tiene que ser hoy o después." });
  });
  it("cancelar y reabrir piden motivo", () => {
    expect(armarMotivo(1, "  ", "Contá por qué la cancelás.")).toEqual({ error: "Contá por qué la cancelás." });
    expect(armarMotivo(1, " Cambió el diseño ", "x")).toEqual({ cuerpo: { version: 1, motivo: "Cambió el diseño" } });
  });
  it("el comentario no va vacío ni pasa de 1000", () => {
    expect(armarComentario(ID, " Me gusta la 2 ")).toEqual({ cuerpo: { id: ID, texto: "Me gusta la 2" } });
    expect(armarComentario(ID, "")).toEqual({ error: "Escribí tu comentario." });
    expect(armarComentario(ID, "x".repeat(1001))).toEqual({ error: "Hasta 1000 caracteres." });
  });
});

describe("compra de la elección (CA-2.3, CA-2.4)", () => {
  it("solo avanza, con salto permitido", () => {
    expect(comprasPosibles("POR_COMPRAR")).toEqual(["COMPRADO", "ENTREGADO"]);
    expect(comprasPosibles("COMPRADO")).toEqual(["ENTREGADO"]);
    expect(comprasPosibles("ENTREGADO")).toEqual([]);
    expect(comprasPosibles(null)).toEqual([]);
  });
  it("la libre pide la vía al salir de Por comprar; la del catálogo, no", () => {
    expect(viaRequerida("POR_COMPRAR", false)).toBe(true);
    expect(viaRequerida("POR_COMPRAR", true)).toBe(false);
    expect(viaRequerida("COMPRADO", false)).toBe(false);
    const libre = { version: 4, estadoActual: "POR_COMPRAR" as const, delCatalogo: false };
    expect(armarCompra({ ...libre, estado: "COMPRADO", via: "" })).toEqual({ error: "Elegí por qué vía se compró." });
    expect(armarCompra({ ...libre, estado: "COMPRADO", via: "CATALOGO" })).toEqual({ error: "Elegí por qué vía se compró." });
    expect(armarCompra({ ...libre, estado: "COMPRADO", via: "CUENTA_CLIENTE" })).toEqual({ cuerpo: { version: 4, estado: "COMPRADO", via: "CUENTA_CLIENTE" } });
    expect(armarCompra({ ...libre, delCatalogo: true, estado: "ENTREGADO", via: "" })).toEqual({ cuerpo: { version: 4, estado: "ENTREGADO" } });
    expect(armarCompra({ ...libre, estadoActual: "COMPRADO", estado: "ENTREGADO", via: "" })).toEqual({ cuerpo: { version: 4, estado: "ENTREGADO" } });
    expect(armarCompra({ ...libre, estadoActual: "COMPRADO", estado: "COMPRADO", via: "" })).toEqual({
      error: "La compra solo avanza: por comprar, comprado, entregado.",
    });
  });
});

describe("visitas de compras (CA-5.1, H13)", () => {
  const ahora = new Date(2026, 11, 28, 10, 0);
  const f = { fecha: "2026-12-30", hora: "15:30", duracionMin: "120", lugar: " Corralón Norte ", lista: "Grifería\n\n  Bacha  \n" };
  it("separa la lista por renglones", () => {
    expect(listaDeTexto("a\r\n\n b \n")).toEqual(["a", "b"]);
  });
  it("arma la visita con inicio en ISO desde la hora local", () => {
    expect(armarVisita(ID, f, ahora)).toEqual({
      cuerpo: { id: ID, inicio: new Date(2026, 11, 30, 15, 30).toISOString(), duracionMin: 120, lugar: "Corralón Norte", lista: ["Grifería", "Bacha"] },
    });
    expect(armarEdicionVisita(3, f, ahora)).toMatchObject({ cuerpo: { version: 3, lugar: "Corralón Norte" } });
  });
  it("pide inicio futuro, lugar, duración válida y de 1 a 30 renglones", () => {
    expect(armarVisita(ID, { fecha: "2026-12-28", hora: "09:00", duracionMin: "10", lugar: "", lista: "" }, ahora)).toEqual({
      errores: {
        fecha: "La visita tiene que ser en el futuro.",
        duracionMin: "La duración va de 15 a 480 minutos.",
        lugar: "Escribí el lugar.",
        lista: "Escribí al menos una cosa para comprar.",
      },
    });
    const muchas = Array.from({ length: 31 }, (_, i) => `Cosa ${i}`).join("\n");
    expect(armarVisita(ID, { ...f, lista: muchas }, ahora)).toEqual({ errores: { lista: "Hasta 30 renglones." } });
  });
  it("precarga la lista con las elecciones por comprar", () => {
    const s = (estado: "ABIERTA" | "ELEGIDA", estadoCompra: "POR_COMPRAR" | "COMPRADO" | null, ubicacion: string) => ({
      estado,
      ubicacion,
      titulo: "Grifería",
      estadoCompra,
      opcionElegidaId: estado === "ELEGIDA" ? "o2" : null,
      opciones: [
        { id: "o1", titulo: "Monocomando" },
        { id: "o2", titulo: "Bimando FV" },
      ],
    });
    expect(listaPrecargada([s("ELEGIDA", "POR_COMPRAR", "Baño"), s("ELEGIDA", "COMPRADO", "Cocina"), s("ABIERTA", null, "Toilette")])).toEqual([
      "Baño: Bimando FV",
    ]);
  });
});

describe("lista de compras (CA-6.1)", () => {
  const item = (estado: "POR_COMPRAR" | "COMPRADO" | "ENTREGADO", enlace: { pedidoId: string } | { seleccionId: string } | { entregaId: string }) => ({
    origen: "PEDIDO" as const,
    id: ID,
    descripcion: "x",
    detalle: null,
    estado,
    via: null,
    fecha: null,
    venta: null,
    enlace,
  });
  it("filtra por estado", () => {
    const items = [item("POR_COMPRAR", { pedidoId: "p" }), item("ENTREGADO", { entregaId: "e" })];
    expect(filtrarLista(items, "TODOS")).toHaveLength(2);
    expect(filtrarLista(items, "ENTREGADO")).toHaveLength(1);
  });
  it("enlaza la elección a su ficha y los pedidos y compras a Materiales", () => {
    expect(enlaceDeItem("o", item("POR_COMPRAR", { seleccionId: "s" }))).toBe("/obras/o/terminaciones#seleccion-s");
    expect(enlaceDeItem("o", item("POR_COMPRAR", { pedidoId: "p" }))).toBe("/obras/o?pestana=MATERIALES");
  });
});
