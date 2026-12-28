/** Error RFC 9457 de la API, con su código de negocio. */
export type Problema = {
  status: number;
  codigo?: string;
  title?: string;
  detail?: string;
  errores?: { campo: string; mensaje: string }[];
  [extra: string]: unknown;
};

export class ErrorApi extends Error {
  constructor(readonly problema: Problema) {
    super(problema.detail ?? problema.title ?? `Error ${problema.status}`);
  }
  get status() {
    return this.problema.status;
  }
  get codigo() {
    return this.problema.codigo;
  }
}

/** Mensajes para la persona usuaria, por código (plan §6 y §6.1). */
const MENSAJES: Record<string, string> = {
  DISENO_MODIFICADO: "Alguien cambió este diseño mientras lo mirabas. Recargá y volvé a intentar.",
  CHECKLIST_INCOMPLETO: "Faltan datos del checklist de este ambiente.",
  AMBIENTE_CERRADO: "El diseño de este ambiente ya está aprobado.",
  VERSION_EN_CURSO: "Ya hay una versión en preparación para este ambiente.",
  VERSION_SIN_ARCHIVOS: "Subí al menos un archivo antes de publicar.",
  CREDENCIALES_INVALIDAS: "El email o la contraseña no son correctos.",
  CUENTA_BLOQUEADA: "Demasiados intentos. Probá de nuevo en unos minutos.",
  CUENTA_INHABILITADA: "Tu cuenta está inhabilitada. Contactá al estudio.",
  CODIGO_INVALIDO: "El código no es válido o venció.",
  TOKEN_INVALIDO: "El link no es válido o venció. Pedí uno nuevo.",
  EMAIL_DUPLICADO: "Ya existe una cuenta con ese email.",
  CUENTA_EXISTENTE: "Ya tenés una cuenta con ese email: iniciá sesión para vincular el presupuesto.",
  ULTIMA_ARQUITECTA: "Debe quedar al menos una Arquitecta activa.",
  CONTRATISTA_CON_TAREAS: "El contratista tiene tareas abiertas: reasignalas o cerralas primero.",
  TRANSICION_INVALIDA: "Esa acción no está disponible en el estado actual.",
  PERMISO_NO_EDITABLE: "Ese permiso es una restricción fija y no se puede cambiar. No se aplicó ningún cambio.",
  METODO_INGRESO_UNICO: "No podés quitar tu único método de ingreso. Elegí una contraseña primero.",
  NOTIFICACION_OBLIGATORIA: "Esa notificación es obligatoria y no se puede desactivar.",
  SOPORTE_SOLO_LECTURA: "El modo soporte es de solo lectura.",
  SIN_PERMISO: "No tenés permiso para esta acción.",
  NO_AUTENTICADO: "Tu sesión terminó. Volvé a iniciar sesión.",
  NO_ENCONTRADO: "No encontramos lo que buscabas.",
  VALIDACION: "Revisá los datos marcados.",
  CLIENTE_DUPLICADO: "Ya hay un cliente con ese email o teléfono.",
  CLIENTE_NO_ACTIVO: "El cliente todavía no tiene una cuenta activa: los contactos adicionales se suman cuando la crea.",
  CONFLICTO: "Eso choca con datos que ya existen.",
  ID_EN_USO: "Esto ya se guardó con otros datos. Recargá la página para ver cómo quedó.",
  // Spec 003
  RUBRO_DUPLICADO: "Ya hay un rubro con ese nombre.",
  ITEM_INACTIVO: "Ese ítem del catálogo está inactivo: reactivalo o elegí otro.",
  PRESUPUESTO_NO_EDITABLE: "El presupuesto ya se envió: para cambiarlo, generá una versión nueva.",
  PRESUPUESTO_MODIFICADO: "El presupuesto cambió mientras lo editabas. Recargá para ver la última versión.",
  VARIABLE_DESCONOCIDA: "El texto usa una variable que no existe. Las disponibles son {N}, {plan}, {dias_entrega} y {meses_garantia}.",
  VARIABLES_SIN_VALOR: "Faltan valores para las variables de las cláusulas.",
  PLANTILLA_INCOMPATIBLE: "Esa plantilla es de otro tipo de presupuesto.",
  RELEVAMIENTO_DE_OTRO_CLIENTE: "Ese relevamiento es de otro cliente.",
  TIPO_INCOMPATIBLE: "Eso no corresponde a este tipo de presupuesto.",
  SENA_REQUERIDA: "La cuota 1 tiene que ser la seña, al aceptar.",
  PLAN_NO_SUMA_TOTAL: "Las cuotas no suman el total del presupuesto.",
  PRESUPUESTO_VACIO: "El presupuesto no tiene ítems ni partidas.",
  PRESUPUESTO_VENCIDO: "El presupuesto venció. Podés pedir que lo actualicen.",
  PRESUPUESTO_ANULADO: "El presupuesto fue anulado.",
  VERSION_REEMPLAZADA: "Hay una versión más nueva de este presupuesto.",
  VERSION_ANTERIOR_ACEPTADA: "El cliente ya aceptó la versión anterior: esta versión no se puede enviar.",
  NO_SON_VERSIONES: "Solo se comparan versiones del mismo presupuesto.",
  TERMINOS_REQUERIDOS: "Para aceptar tenés que aceptar los términos.",
  SIN_PARTIDAS_ACEPTADAS: "Elegí al menos una partida.",
  PARTIDA_VENCIDA: "Esa partida venció. Pedile al estudio que la actualice.",
  SESION_REQUERIDA: "Iniciá sesión para responder este presupuesto.",
  PERMISO_INSUFICIENTE: "Tu usuario no puede responder este presupuesto.",
  CLIENTE_INACTIVO: "El cliente está inactivo: reactivalo primero.",
  // Spec 004
  CUOTA_NO_HABILITADA: "Esa cuota todavía no se puede pagar.",
  MONTO_INSUFICIENTE: "Lo recibido no cubre el total de la cuota: no hay pagos parciales.",
  CUOTA_PAGADA_NO_EDITABLE: "Una cuota pagada o en validación no se cambia.",
  RECIBO_ANULADO: "Ese recibo ya está anulado.",
  CUOTA_MODIFICADA: "Alguien cambió esto mientras lo mirabas. Recargá y volvé a intentar.",
  COMPROBANTE_YA_REVISADO: "Ese comprobante ya fue validado o rechazado.",
  ARCHIVO_INVALIDO: "El archivo tiene que ser una imagen o un PDF de hasta 10 MB.",
  // Spec 005
  OBRA_MODIFICADA: "Alguien cambió la obra mientras la mirabas. Recargá y volvé a intentar.",
  CONDICIONES_INICIO_INCUMPLIDAS: "Todavía faltan condiciones para iniciar la obra.",
  // Spec 009
  MATERIALES_NO_ENTREGADOS: "Faltan materiales: la tarea se inicia cuando llegue lo pedido.",
  PEDIDO_MODIFICADO: "Alguien cambió este pedido mientras lo mirabas. Recargá y volvé a intentar.",
  ENTREGA_MODIFICADA: "Alguien cambió esta entrega mientras la mirabas. Recargá y volvé a intentar.",
  PEDIDOS_DE_OTRA_OBRA: "Una compra es de una sola obra.",
  FRANJA_FUERA_DE_REGLAMENTO: "La franja queda fuera de los horarios permitidos de la obra: contá el motivo.",
  // 009 y 010: el archivo subido es de otra obra, otro legajo u otro contratista.
  COMPROBANTE_INVALIDO: "El archivo no corresponde a esta carga. Subilo de nuevo.",
  FOTO_REQUERIDA: "Sacá al menos una foto de lo que llegó.",
  // Spec 010
  CONTRATISTA_NO_HABILITADO: "El contratista no está habilitado: tiene el legajo incompleto o documentación vencida.",
  LEGAJO_MODIFICADO: "Alguien cambió este legajo mientras lo mirabas. Recargá y volvé a intentar.",
  AYUDANTE_MODIFICADO: "Alguien cambió este ayudante mientras lo mirabas. Recargá y volvé a intentar.",
  CAMBIO_CBU_PENDIENTE: "Ya hay un cambio de CBU esperando la confirmación de Administración.",
  TAREAS_DE_OTRO_CONTRATISTA: "Un pago junta tareas de un solo contratista.",
  DESCUENTO_INVALIDO: "El descuento supera el saldo del anticipo o el total de las tareas.",
  COMPROBANTE_REQUERIDO: "Subí el comprobante de la transferencia o el recibo firmado.",
  // Spec 011
  FONDO_EXISTENTE: "Esta obra ya tiene un fondo; podés ampliarlo.",
  FONDO_MODIFICADO: "Alguien cambió este fondo mientras lo mirabas. Recargá y volvé a intentar.",
  GASTO_MODIFICADO: "Alguien revisó este gasto mientras lo mirabas. Recargá y volvé a intentar.",
  RESPONSABLE_INVALIDO: "El responsable tiene que ser Arquitecta, Administración o Diseñador con cuenta activa.",
  GASTOS_DE_OTRO_FONDO: "Un reintegro junta gastos de un solo fondo.",
  // Spec 012
  SALDO_NO_CERO: "Para cambiar la modalidad, el saldo tiene que estar en cero y sin comprobantes por validar.",
  CUENTA_CLIENTE_SIN_CONFIGURAR: "Configurá la cuenta del cliente en esa moneda antes de cargar gastos o compras que paga el cliente.",
  APROBACION_PREVIA_REQUERIDA: "Supera el umbral: hace falta la aprobación previa del cliente.",
  SOLICITUD_GASTO_INVALIDA: "La solicitud tiene que ser de esta cuenta, estar aprobada y sin usar.",
  CUENTA_MODIFICADA: "Alguien cambió esta cuenta mientras la mirabas. Recargá y volvé a intentar.",
  SOLICITUD_MODIFICADA: "Alguien respondió esta solicitud mientras la mirabas. Recargá y volvé a intentar.",
  MOVIMIENTO_MODIFICADO: "Alguien revisó este movimiento mientras lo mirabas. Recargá y volvé a intentar.",
  DEVOLUCION_SUPERA_SALDO: "La devolución no puede superar el saldo a favor del cliente.",
  // Spec 013
  SELECCION_MODIFICADA: "Alguien cambió esta selección mientras la mirabas. Recargá y volvé a intentar.",
  PRODUCTO_MODIFICADO: "Alguien cambió este producto mientras lo mirabas. Recargá y volvé a intentar.",
  PAGO_VENTA_MODIFICADO: "Alguien revisó este pago mientras lo mirabas. Recargá y volvé a intentar.",
  VISITA_MODIFICADA: "Alguien cambió esta visita mientras la mirabas. Recargá y volvé a intentar.",
  OPCION_INVALIDA: "La opción no es de esta selección.",
  PRODUCTO_INACTIVO: "Ese producto no está disponible en el catálogo: activalo o elegí otro.",
  PAGO_VENTA_EN_CURSO: "Ya hay un pago de esta compra en revisión o validado.",
  VENTA_CON_COBRO: "No se puede reabrir: la compra del catálogo ya tiene un pago.",
  // Spec 014
  PROVEEDOR_MODIFICADO: "Alguien cambió este proveedor mientras lo mirabas. Recargá y volvé a intentar.",
  ENCARGO_MODIFICADO: "Alguien cambió este encargo mientras lo mirabas. Recargá y volvé a intentar.",
  PAGO_PROVEEDOR_MODIFICADO: "Alguien cambió este pago mientras lo mirabas. Recargá y volvé a intentar.",
  PROVEEDOR_DUPLICADO: "Ya hay un proveedor con ese CUIT.",
  PROVEEDOR_EN_USO: "Ya se usó en un encargo: inactivalo.",
  PROVEEDOR_INACTIVO: "Ese proveedor está inactivo: activalo o elegí otro.",
  ENCARGO_SIN_PROVEEDOR: "Elegí el proveedor del encargo antes de registrar pagos.",
  INSTALACION_INVALIDA: "La tarea no es de esta obra o está cancelada.",
  INSTALACION_EN_OTRO_ENCARGO: "La tarea ya es la instalación de otro encargo.",
  // Spec 015 (RESPONSABLE_INVALIDO, FOTO_REQUERIDA y ARCHIVO_INVALIDO se reutilizan: lib/incidencias los adapta)
  INCIDENCIA_MODIFICADA: "La incidencia cambió mientras la mirabas. Recargá y volvé a intentar.",
  TIPO_INCIDENCIA_NO_PERMITIDO: "No podés abrir una incidencia de ese tipo.",
  TAREA_INVALIDA: "La tarea no es de esta obra o todavía no se asignó.",
};

export function mensajeDeError(e: unknown): string {
  if (e instanceof ErrorApi) {
    return (e.codigo && MENSAJES[e.codigo]) ?? e.problema.detail ?? e.problema.title ?? "Algo salió mal.";
  }
  return "No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.";
}

/**
 * T045 (H23): mensaje para el ingreso del cliente (registro, login, Google, 2FA). Ahí
 * CLIENTE_DUPLICADO quiere decir que la cuenta se creó pero no se pudo armar su ficha.
 */
export function mensajeDeIngreso(e: unknown): string {
  if (e instanceof ErrorApi && e.codigo === "CLIENTE_DUPLICADO")
    return "Tu cuenta quedó creada, pero ya hay otro cliente con ese email o teléfono. El estudio lo va a revisar; mientras tanto podés iniciar sesión sin el link del presupuesto.";
  return mensajeDeError(e);
}

/** Errores de validación por campo, para mostrarlos junto a cada input. */
export function erroresPorCampo(e: unknown): Record<string, string> {
  if (!(e instanceof ErrorApi) || !e.problema.errores) return {};
  return Object.fromEntries(e.problema.errores.filter((x) => x.campo).map((x) => [x.campo, x.mensaje]));
}

type Resultado = { data?: unknown; error?: unknown; response: Response };

/** Desenvuelve una llamada de openapi-fetch: devuelve el cuerpo o lanza ErrorApi. */
export async function pedir<T = void>(llamada: Promise<Resultado>): Promise<T> {
  const { data, error, response } = await llamada;
  if (!response.ok) {
    const cuerpo = (error ?? {}) as Partial<Problema>;
    throw new ErrorApi({ ...cuerpo, status: response.status });
  }
  return data as T;
}

/** El email ya tiene cuenta: el registro ofrece iniciar sesión (CA-2.2, T058). */
export const esCuentaExistente = (e: unknown): boolean => e instanceof ErrorApi && e.codigo === "CUENTA_EXISTENTE";
