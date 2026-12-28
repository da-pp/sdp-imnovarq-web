// Tipos del contrato de la API, generados desde openapi.json (schema.d.ts).
// Acá solo se les da un nombre corto; no se escriben a mano.
import type { components, paths } from "./schema";

type Esquemas = components["schemas"];

export type Perfil = Esquemas["Perfil"];
export type EstadoUsuario = Esquemas["EstadoUsuario"];
export type MetodoDosFa = Esquemas["MetodoDosFa"];
export type Accion = Esquemas["AccionPermiso"];
export type EstadoSolicitud = Esquemas["EstadoSolicitudSoporte"];

export type SesionApi = Esquemas["Sesion"];
export type UsuarioDeSesion = SesionApi["usuario"];
export type Usuario = Esquemas["Usuario"];

export type ConfiguracionTotp = Esquemas["ConfiguracionTotp"];
export type ConfiguracionEmail = Esquemas["CodigoEnviado"];

export type PreferenciaNotificacion =
  Esquemas["PreferenciasNotificacion"][number];
export type FilaPermiso = Esquemas["FilaPermiso"];
export type RegistroAuditoria = Esquemas["RegistroAuditoria"];
export type SolicitudSoporte = Esquemas["SolicitudSoporte"];

/** Página con cursor (PaginaUsuarios, PaginaAuditoria, PaginaSolicitudesSoporte). */
export type Pagina<T> = { items: T[]; siguienteCursor: string | null };

/** Extensión `tareas` del error CONTRATISTA_CON_TAREAS. */
// Spec 004: cobros, cuotas y recibos.
export type EstadoCuota = Esquemas["EstadoCuota"];
export type EstadoComprobante = Esquemas["EstadoComprobante"];
export type CuotaCobro = Esquemas["Cuota"];
export type DatosTransferencia = Esquemas["DatosTransferencia"];
export type Comprobante = Esquemas["Comprobante"];
export type ComprobanteParaRevisar = Esquemas["ComprobanteParaRevisar"];
export type Pago = Esquemas["Pago"];
export type Recibo = Esquemas["Recibo"];
export type PagoRegistrado = Esquemas["PagoRegistrado"];
export type EstadoDeCuenta = Esquemas["EstadoDeCuenta"];
export type ClienteDeCuenta = Esquemas["ClientesDeCuenta"][number];
export type CuotaDeCuenta = EstadoDeCuenta["presupuestos"][number]["cuotas"][number];
export type Moroso = Esquemas["Morosos"][number];
export type PlanEnCurso = Esquemas["PlanEnCurso"];
export type HistorialPlan = Esquemas["HistorialPlan"];
export type EjecutadoVsPagado = Esquemas["EjecutadoVsPagado"];
export type CuentaBancariaEstudio = Esquemas["CuentaBancariaEstudio"];

export type TareaAbierta = { id: string; titulo: string; estado: string };

// ─── Spec 002: clientes, agenda y relevamiento ──────────────────────────────
export type Cliente = Esquemas["Cliente"];
export type EstadoCliente = Esquemas["EstadoCliente"];
export type FichaCliente = Esquemas["FichaCliente"];
export type ContactoAdicional = Esquemas["ContactoAdicional"];
export type ContactoExterno = Esquemas["ContactoExterno"];
export type EventoLineaDeTiempo = Esquemas["LineaDeTiempoCliente"]["eventos"][number];
export type Duplicado = Esquemas["ClientesDuplicados"]["duplicados"][number];
export type Cita = Esquemas["Cita"];
export type CitaAgendada = Esquemas["CitaAgendada"];
export type Superposicion = CitaAgendada["superposiciones"][number];
export type MotivoCita = Cita["motivo"];
export type EstadoCita = Cita["estado"];
export type Agenda = Esquemas["Agenda"];
export type Bloque = Agenda["ocupados"][number];
export type ConexionGoogleCalendar = Esquemas["ConexionGoogleCalendar"];
export type Relevamiento = Esquemas["Relevamiento"];
export type AmbienteRelevado = Esquemas["AmbienteRelevado"];
export type TipoAmbiente = AmbienteRelevado["tipo"];
export type TipoInmueble = NonNullable<Relevamiento["tipoInmueble"]>;
export type Archivo = Esquemas["Archivo"];
export type Prellenado = Esquemas["PrellenadoRegistroCliente"];
export type CambiosRelevamiento = NonNullable<paths["/relevamientos/{id}"]["patch"]["requestBody"]>["content"]["application/json"];

// ─── Spec 003: catálogo y presupuestos ──────────────────────────────────────
export type Rubro = Esquemas["Rubro"];
export type ItemCatalogo = Esquemas["ItemCatalogo"];
export type VistaPreviaAumento = Esquemas["VistaPreviaAumento"];
export type AumentoMasivo = Esquemas["AumentoMasivo"];
export type CampoAumento = VistaPreviaAumento["ejemplos"][number]["campo"];
export type Clausula = Esquemas["Clausula"];
export type Plantilla = Esquemas["Plantilla"];
export type Presupuesto = Esquemas["Presupuesto"];
export type EstadoPresupuesto = Presupuesto["estado"];
export type TipoPresupuesto = Presupuesto["tipo"];
export type Moneda = Presupuesto["moneda"];
export type AmbientePresupuestoVista = Presupuesto["ambientes"][number];
export type ItemPresupuestoVista = AmbientePresupuestoVista["items"][number];
export type Partida = Esquemas["Partida"];
export type CuotaPlan = Esquemas["CuotaPlan"];
export type DisparadorTipo = CuotaPlan["disparadorTipo"];
export type ClausulaPresupuesto = Presupuesto["clausulas"][number];
export type ResumenPresupuesto = Esquemas["ResumenPresupuesto"];
export type PresupuestoCliente = Esquemas["PresupuestoCliente"];
export type PresupuestoPublico = Esquemas["PresupuestoPublico"];
export type PresupuestoAceptado = Esquemas["PresupuestoAceptado"];
export type EnvioPresupuesto = Esquemas["EnvioPresupuesto"];
export type ComparacionVersiones = Esquemas["ComparacionVersiones"];
export type AltaPresupuesto = NonNullable<paths["/presupuestos"]["post"]["requestBody"]>["content"]["application/json"];
export type OrigenPresupuesto = AltaPresupuesto["origen"];
export type AltaItemPresupuesto = NonNullable<
  paths["/presupuestos/{id}/ambientes/{ambienteId}/items"]["post"]["requestBody"]
>["content"]["application/json"];
export type CambiosItem = NonNullable<paths["/presupuestos/{id}/items/{itemId}"]["patch"]["requestBody"]>["content"]["application/json"];
export type CambiosPresupuesto = NonNullable<paths["/presupuestos/{id}"]["patch"]["requestBody"]>["content"]["application/json"];
export type CuotaEditable = NonNullable<paths["/presupuestos/{id}/cuotas"]["put"]["requestBody"]>["content"]["application/json"]["cuotas"][number];
// Spec 005
export type Obra = Esquemas["Obra"];
export type EstadoObra = Esquemas["EstadoObra"];
export type ObraDeLista = Esquemas["ListaObras"][number];
export type CarpetaObra = Esquemas["CarpetaObra"];
export type DashboardObras = Esquemas["DashboardObras"];
export type FichaTecnica = Esquemas["FichaTecnica"];
export type HistorialFicha = Esquemas["HistorialFicha"];
export type ItemChecklist = Esquemas["ItemChecklist"];
export type CondicionesInicio = Esquemas["CondicionesInicio"];
export type LiquidacionCancelacion = Esquemas["LiquidacionCancelacion"];
export type EdicionFicha = NonNullable<paths["/obras/{id}/ficha-tecnica"]["patch"]["requestBody"]>["content"]["application/json"];
export type CambioEstadoObra = Esquemas["CambiosEstadoObra"][number];
// Spec 006
export type Cronograma = Esquemas["Cronograma"];
export type TareaGantt = Cronograma["tareas"][number];
export type EtapaGantt = Cronograma["etapas"][number];
export type ConflictoGantt = Cronograma["conflictos"][number];
export type Modalidad = TareaGantt["modalidad"];
export type Turno = TareaGantt["turnos"][number]["turno"];
export type LoteCronograma = NonNullable<
  paths["/obras/{id}/cronograma/cambios"]["post"]["requestBody"]
>["content"]["application/json"];
export type CambioCronograma = LoteCronograma["cambios"][number];
export type LineaBase = Esquemas["LineasBase"][number];
export type Feriado = Esquemas["Feriado"];
export type HitoDeCobro = Esquemas["HitosDeCobro"][number];
export type LineaDeTiempo = Esquemas["LineaDeTiempo"];
export type SemanaObras = Esquemas["SemanaObras"];
export type AgendaContratista = Esquemas["AgendaContratista"];

// Spec 007
export type DetalleTarea = Esquemas["DetalleDeTarea"];
export type EstadoTarea = DetalleTarea["estado"];
export type TareaMia = Esquemas["MisTareas"][number];
export type FotosDeTarea = Esquemas["FotosDeTarea"];
export type CandidatosDeTarea = Esquemas["CandidatosDeTarea"];
export type ResultadoEnvio = Esquemas["ResultadoEnvioAsignaciones"];
export type FotoGaleria = Esquemas["GaleriaDeObra"][number];
export type EtapaDeGaleria = Esquemas["EtapasDeGaleria"][number];
export type TareaAPagar = Esquemas["TareasAPagar"][number];
export type TareaDeObra = Esquemas["TareasDeObra"][number];
export type PlanoTarea = Esquemas["PlanoDeTarea"];
export type TransicionTarea = Esquemas["TransicionDeTarea"];

// Spec 008
export type ResumenDiseno = Esquemas["ResumenDiseno"];
export type AmbienteDeResumen = ResumenDiseno["ambientes"][number];
export type VersionDiseno = Esquemas["VersionDiseno"];
export type DetalleVersionDiseno = Esquemas["DetalleVersionDiseno"];
export type ArchivoVersionDiseno = DetalleVersionDiseno["archivos"][number];
export type MarcadorDiseno = Esquemas["MarcadorDiseno"];
export type MensajeMarcador = Esquemas["MensajeMarcador"];
export type AmbienteDiseno = Esquemas["AmbienteDiseno"];
export type EstadoVersionDiseno = VersionDiseno["estado"];
export type EstadoObservacion = MarcadorDiseno["estado"];

// Spec 009: materiales y entregas.
export type PedidoMaterial = Esquemas["PedidoMaterial"];
export type EstadoPedidoMaterial = PedidoMaterial["estado"];
export type SugerenciaMaterial = Esquemas["SugerenciasMaterial"][number];
export type PendientesMateriales = Esquemas["PendientesMateriales"][number];
export type MaterialesDeObraApi = Esquemas["MaterialesDeObra"];
export type EntregaMaterialApi = Esquemas["EntregaMaterial"];
export type EstadoEntrega = EntregaMaterialApi["estado"];
export type ReceptorEntrega = EntregaMaterialApi["recibe"];
export type CompraMaterial = Esquemas["ComprasMaterial"][number];
export type CompraConEntrega = Esquemas["CompraMaterialConEntrega"];
export type ContactoEntrega = Esquemas["ContactosEntrega"][number];

// Spec 010: legajos, credenciales y pagos a contratistas.
export type ResumenLegajo = Esquemas["ResumenesLegajo"][number];
export type Legajo = Esquemas["Legajo"];
export type LegajoCompleto = Esquemas["LegajoCompleto"];
export type LegajoParaArquitecta = Esquemas["LegajoParaArquitecta"];
export type MotivoNoHabilitado = ResumenLegajo["motivos"][number];
export type TipoDocumentoLegajo = ResumenLegajo["documentos"][number]["tipo"];
export type CondicionIvaLegajo = NonNullable<LegajoCompleto["condicionIva"]>;
export type AyudanteLegajo = Esquemas["Ayudante"];
export type CambioCbu = Esquemas["CambioCbu"];
export type CambioCbuConTitular = Esquemas["CambiosCbu"][number];
export type Credencial = Esquemas["Credencial"];
export type MiCredencial = Esquemas["MiCredencial"];
export type CredencialPublica = Esquemas["CredencialPublica"];
export type EdicionLegajo = NonNullable<paths["/legajos/{id}"]["patch"]["requestBody"]>["content"]["application/json"];
export type AltaDocumentoLegajo = NonNullable<
  paths["/legajos/{id}/documentos"]["post"]["requestBody"]
>["content"]["application/json"];
export type APagarContratista = Esquemas["APagarPorContratista"][number];
export type PropuestaPagoContratista = Esquemas["PropuestaPagoContratista"];
export type PagoContratista = Esquemas["PagoContratista"];
export type AltaPagoContratista = NonNullable<paths["/pagos-contratistas"]["post"]["requestBody"]>["content"]["application/json"];
export type MedioPagoContratista = AltaPagoContratista["medio"];
export type AnticipoContratista = Esquemas["Anticipo"];
export type AltaAnticipo = NonNullable<paths["/anticipos"]["post"]["requestBody"]>["content"]["application/json"];
export type MisCobros = Esquemas["MisCobros"];
export type GremioLegajo = Esquemas["GremiosLegajo"][number];

// Spec 011: caja chica.
export type ResumenFondoCajaChica = Esquemas["ResumenFondoCajaChica"];
export type FondoCajaChica = Esquemas["FondosCajaChica"][number];
export type RendicionCajaChica = Esquemas["RendicionCajaChica"];
export type GastoCajaChica = Esquemas["GastoCajaChica"];
export type EstadoGastoCajaChica = GastoCajaChica["estado"];
export type AmpliacionCajaChica = RendicionCajaChica["ampliaciones"][number];
export type ReintegroCajaChica = RendicionCajaChica["reintegros"][number];
export type PendientesCajaChica = Esquemas["PendientesCajaChica"][number];
export type ResponsableCajaChica = Esquemas["ResponsablesCajaChica"][number];
export type GastoCajaChicaCargado = Esquemas["GastoCajaChicaCargado"];
export type AmpliacionCajaChicaRegistrada = Esquemas["AmpliacionCajaChicaRegistrada"];
export type ReintegroCajaChicaRegistrado = Esquemas["ReintegroCajaChicaRegistrado"];
export type AltaFondoCajaChica = NonNullable<paths["/caja-chica/fondos"]["post"]["requestBody"]>["content"]["application/json"];
export type AltaAmpliacionCajaChica = NonNullable<
  paths["/caja-chica/fondos/{id}/ampliaciones"]["post"]["requestBody"]
>["content"]["application/json"];
export type AltaGastoCajaChica = NonNullable<paths["/caja-chica/fondos/{id}/gastos"]["post"]["requestBody"]>["content"]["application/json"];
export type AltaReintegroCajaChica = NonNullable<
  paths["/caja-chica/fondos/{id}/reintegros"]["post"]["requestBody"]
>["content"]["application/json"];
export type MedioReintegroCajaChica = AltaReintegroCajaChica["medio"];

// Spec 012: gastos del cliente.
export type ResumenCuentaCliente = Esquemas["ResumenCuentaCliente"];
export type CuentaCliente = Esquemas["CuentaCliente"];
export type VistaCuentaCliente = Esquemas["VistaCuentaCliente"];
export type ModalidadCuentaCliente = CuentaCliente["modalidad"];
export type SolicitudGastoCliente = VistaCuentaCliente["solicitudes"][number];
export type EstadoSolicitudGastoCliente = SolicitudGastoCliente["estado"];
export type GastoCliente = VistaCuentaCliente["gastos"][number];
export type EstadoGastoCliente = GastoCliente["estado"];
export type ANombreDeGasto = NonNullable<GastoCliente["aNombreDe"]>;
export type MovimientoCuentaCliente = VistaCuentaCliente["movimientos"][number];
export type TipoMovimientoCuenta = MovimientoCuentaCliente["tipo"];
export type EstadoMovimientoCuenta = MovimientoCuentaCliente["estado"];
export type MedioMovimientoCuenta = MovimientoCuentaCliente["medio"];
export type CambioCuentaCliente = VistaCuentaCliente["historial"][number];
export type PuedoCuentaCliente = VistaCuentaCliente["puedo"];
export type CuentaClienteEstudio = Esquemas["CuentasClienteEstudio"][number];
export type ComprobanteCuentaCliente = Esquemas["ComprobantesCuentaCliente"][number];
export type GastoClienteConResumen = Esquemas["GastoClienteConResumen"];
export type SolicitudGastoClienteConResumen = Esquemas["SolicitudGastoClienteConResumen"];
export type MovimientoCuentaClienteConResumen = Esquemas["MovimientoCuentaClienteConResumen"];
export type ConfiguracionCuentaCliente = NonNullable<
  paths["/obras/{obraId}/cuenta-cliente/{moneda}"]["put"]["requestBody"]
>["content"]["application/json"];
export type AltaGastoCliente = NonNullable<paths["/cuentas-cliente/{cuentaId}/gastos"]["post"]["requestBody"]>["content"]["application/json"];
export type AltaSolicitudGastoCliente = NonNullable<
  paths["/cuentas-cliente/{cuentaId}/solicitudes"]["post"]["requestBody"]
>["content"]["application/json"];
export type AltaPagoCuentaCliente = NonNullable<paths["/cuentas-cliente/{cuentaId}/pagos"]["post"]["requestBody"]>["content"]["application/json"];
export type AltaPagoManualCuentaCliente = NonNullable<
  paths["/cuentas-cliente/{cuentaId}/pagos-manuales"]["post"]["requestBody"]
>["content"]["application/json"];
export type AltaDevolucionCuentaCliente = NonNullable<
  paths["/cuentas-cliente/{cuentaId}/devoluciones"]["post"]["requestBody"]
>["content"]["application/json"];
export type ValidacionMovimientoCuenta = NonNullable<
  paths["/movimientos-cuenta/{id}/validar"]["post"]["requestBody"]
>["content"]["application/json"];

// Spec 013: catálogo del estudio y ventas.
export type ProductoCatalogoEstudio = Esquemas["ProductoCatalogoEstudio"];
export type CategoriaProducto = ProductoCatalogoEstudio["categoria"];
export type EstadoProducto = ProductoCatalogoEstudio["estado"];
export type MargenProducto = ProductoCatalogoEstudio["margen"];
export type AltaProductoCatalogo = NonNullable<paths["/catalogo-estudio/productos"]["post"]["requestBody"]>["content"]["application/json"];
export type EdicionProductoCatalogo = NonNullable<
  paths["/catalogo-estudio/productos/{id}"]["patch"]["requestBody"]
>["content"]["application/json"];
export type VentasCatalogoEstudio = Esquemas["VentasCatalogoEstudio"];
export type VentaCatalogoDeLista = VentasCatalogoEstudio["ventas"][number];
export type VentaCatalogoEstudio = Esquemas["VentaCatalogoEstudio"];
export type VentaCatalogoCliente = Esquemas["VentaCatalogoCliente"];
export type EstadoVenta = VentaCatalogoDeLista["estado"];
export type PagoVentaCatalogo = Esquemas["PagoVentaCatalogo"];
export type PagoVenta = PagoVentaCatalogo["pago"];
export type EstadoPagoVenta = PagoVenta["estado"];
export type MedioPagoVenta = PagoVenta["medio"];
export type PagoVentaParaRevisar = Esquemas["PagosVentaCatalogo"][number];
export type AltaPagoVenta = NonNullable<paths["/catalogo-estudio/ventas/{id}/pagos"]["post"]["requestBody"]>["content"]["application/json"];
export type AltaPagoManualVenta = NonNullable<
  paths["/catalogo-estudio/ventas/{id}/pagos-manuales"]["post"]["requestBody"]
>["content"]["application/json"];
export type ValidacionPagoVenta = NonNullable<
  paths["/catalogo-estudio/pagos/{id}/validar"]["post"]["requestBody"]
>["content"]["application/json"];

// Spec 013: selecciones de terminaciones, visitas de compras y lista de compras.
export type TerminacionesObra = Esquemas["TerminacionesObra"];
export type SeleccionArquitecta = Esquemas["SeleccionArquitecta"];
export type SeleccionCliente = Esquemas["SeleccionCliente"];
export type SeleccionDisenador = Esquemas["SeleccionDisenador"];
export type Seleccion = SeleccionArquitecta | SeleccionCliente | SeleccionDisenador;
export type OpcionSeleccionArquitecta = SeleccionArquitecta["opciones"][number];
export type OpcionSeleccionCliente = SeleccionCliente["opciones"][number];
export type OpcionSeleccion = SeleccionDisenador["opciones"][number] & Partial<Omit<OpcionSeleccionArquitecta, keyof SeleccionDisenador["opciones"][number]>>;
export type EstadoSeleccion = SeleccionArquitecta["estado"];
export type EstadoCompraEleccion = NonNullable<SeleccionArquitecta["estadoCompra"]>;
export type ViaCompraEleccion = NonNullable<SeleccionArquitecta["via"]>;
export type PuedoSeleccion = SeleccionArquitecta["puedo"];
export type VentaDeSeleccion = NonNullable<SeleccionArquitecta["venta"]>;
export type ComentarioSeleccion = Esquemas["ComentarioSeleccion"];
export type AltaSeleccion = NonNullable<paths["/obras/{obraId}/selecciones"]["post"]["requestBody"]>["content"]["application/json"];
export type AltaOpcionSeleccion = AltaSeleccion["opciones"][number];
export type CompraEleccion = NonNullable<paths["/selecciones/{id}/compra"]["post"]["requestBody"]>["content"]["application/json"];
export type VisitaCompras = Esquemas["VisitaCompras"];
export type VisitaComprasAgenda = Esquemas["VisitasComprasAgenda"][number];
export type AltaVisitaCompras = NonNullable<paths["/obras/{obraId}/visitas-compras"]["post"]["requestBody"]>["content"]["application/json"];
export type EdicionVisitaCompras = NonNullable<paths["/visitas-compras/{id}"]["patch"]["requestBody"]>["content"]["application/json"];
export type ListaComprasObra = Esquemas["ListaComprasObra"];
export type ItemListaCompras = ListaComprasObra["items"][number];
export type OrigenListaCompras = ItemListaCompras["origen"];
/** Selección con las claves comunes a los tres roles; lo demás (precios, venta, comentarios) puede faltar (Diseñador). */
export type SeleccionVista = Omit<SeleccionDisenador, "opciones"> &
  Partial<Pick<SeleccionArquitecta, "via" | "venta" | "comentarios">> & { opciones: OpcionSeleccion[] };

// Spec 014: proveedores del estudio y encargos a terceros.
export type ProveedorEstudio = Esquemas["ProveedorEstudio"];
export type EstadoProveedor = ProveedorEstudio["estado"];
export type AltaProveedor = NonNullable<paths["/proveedores"]["post"]["requestBody"]>["content"]["application/json"];
export type EdicionProveedor = NonNullable<paths["/proveedores/{id}"]["patch"]["requestBody"]>["content"]["application/json"];
/** Arquitecta: con costo y margen. */
export type EncargoArquitecta = Esquemas["EncargoEstudio"];
/** Administración: sin costo ni margen. */
export type EncargoAdministracion = Esquemas["EncargoAdministracion"];
/** La vista del estudio: la Arquitecta o Administración (`margen` solo en la primera). */
export type EncargoEstudio = EncargoArquitecta | (EncargoAdministracion & { margen?: undefined });
export type EncargoCliente = Esquemas["EncargoCliente"];
export type EncargoDisenador = Esquemas["EncargoDisenador"];
export type EncargoSegunRol = Esquemas["EncargoSegunRol"];
export type EncargosDeObra = Esquemas["EncargosDeObra"];
export type EstadoEncargo = EncargoEstudio["estado"];
export type PuedoEncargo = EncargoEstudio["puedo"];
export type CuotaEncargo = EncargoEstudio["cuotas"][number];
export type PartidaEncargo = EncargoEstudio["partidas"][number];
export type InstalacionEncargo = EncargoEstudio["instalaciones"][number];
export type OrigenInstalacion = InstalacionEncargo["origen"];
export type CambioEncargo = EncargoEstudio["historial"][number];
export type MontoPorMoneda = EncargoEstudio["pagado"][number];
export type MargenEncargo = EncargoArquitecta["margen"];
export type DocumentoEncargo = Esquemas["DocumentoEncargo"];
export type TipoDocumentoEncargo = DocumentoEncargo["tipo"];
export type PagoProveedorEncargo = Esquemas["PagoProveedorEncargo"];
export type EstadoPagoProveedor = PagoProveedorEncargo["estado"];
export type MedioPagoProveedor = PagoProveedorEncargo["medio"];
export type PagoProveedorConResumen = Esquemas["PagoProveedorConResumen"];
export type PlanosEncargoTarea = Esquemas["PlanosEncargoTarea"];
export type ReprogramacionEntrega = NonNullable<paths["/encargos/{id}/entrega"]["patch"]["requestBody"]>["content"]["application/json"];
export type RecepcionEncargo = NonNullable<paths["/encargos/{id}/recibir"]["post"]["requestBody"]>["content"]["application/json"];
export type InstalacionesEncargo = NonNullable<paths["/encargos/{id}/instalaciones"]["put"]["requestBody"]>["content"]["application/json"];
export type AltaDocumentoEncargo = NonNullable<paths["/encargos/{id}/documentos"]["post"]["requestBody"]>["content"]["application/json"];
export type AltaPagoProveedor = NonNullable<paths["/encargos/{id}/pagos-proveedor"]["post"]["requestBody"]>["content"]["application/json"];
export type AnulacionPagoProveedor = NonNullable<paths["/pagos-proveedor/{id}/anular"]["post"]["requestBody"]>["content"]["application/json"];
export type EntregaEncargoGantt = Esquemas["Cronograma"]["entregasEncargo"][number];
export type EntregaEncargoSemana = Esquemas["SemanaObras"]["entregasEncargo"][number];

// Spec 015: incidencias (estudio y contratista) y reclamos del cliente.
export type IncidenciaResumen = Esquemas["IncidenciaResumen"];
export type IncidenciaArquitecta = Esquemas["IncidenciaArquitecta"];
/** Responsable o quien la abrió (contratista o Administración). */
export type IncidenciaInterna = Esquemas["IncidenciaInterna"];
export type IncidenciaSegunRol = Esquemas["IncidenciaSegunRol"];
export type IncidenciasDeObra = Esquemas["IncidenciasDeObra"];
export type BandejaIncidencias = Esquemas["BandejaIncidencias"];
export type ResponsableIncidencia = Esquemas["ResponsablesIncidencia"][number];
export type ReclamoCliente = Esquemas["ReclamoCliente"];
export type ReclamosDeObra = Esquemas["ReclamosDeObra"];
export type AdicionalIncidencia = Esquemas["AdicionalIncidencia"];
export type TipoIncidencia = IncidenciaResumen["tipo"];
export type CriticidadIncidencia = IncidenciaResumen["criticidad"];
export type EstadoIncidencia = IncidenciaResumen["estado"];
export type FotoIncidencia = IncidenciaArquitecta["fotos"][number];
export type EventoIncidencia = IncidenciaArquitecta["historial"][number];
export type AccionIncidencia = EventoIncidencia["accion"];
export type PuedoIncidencia = IncidenciaArquitecta["puedo"];
export type AltaIncidencia = NonNullable<paths["/obras/{obraId}/incidencias"]["post"]["requestBody"]>["content"]["application/json"];
export type AltaReclamo = NonNullable<paths["/obras/{obraId}/reclamos"]["post"]["requestBody"]>["content"]["application/json"];
export type EdicionIncidencia = NonNullable<paths["/incidencias/{id}"]["patch"]["requestBody"]>["content"]["application/json"];
export type AsignacionIncidencia = NonNullable<paths["/incidencias/{id}/asignar"]["post"]["requestBody"]>["content"]["application/json"];
export type ResolucionIncidencia = NonNullable<paths["/incidencias/{id}/resolver"]["post"]["requestBody"]>["content"]["application/json"];
export type CierreIncidencia = NonNullable<paths["/incidencias/{id}/cerrar"]["post"]["requestBody"]>["content"]["application/json"];
export type ReaperturaIncidencia = NonNullable<paths["/incidencias/{id}/reabrir"]["post"]["requestBody"]>["content"]["application/json"];
