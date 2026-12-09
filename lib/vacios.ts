// T028: textos de los estados vacíos y pistas de primer uso (lenguaje sin jerga, Constitución X).
import type { Vista } from "./agenda";
import type { EstadoCliente } from "./api/tipos";

export type Vacio = {
  titulo: string;
  pista: string;
  /** Acción que la pantalla ofrece junto al mensaje. */
  accion?: "crear" | "limpiar";
};

const PLURAL_ESTADO: Record<EstadoCliente, string> = {
  POTENCIAL: "potenciales",
  ACTIVO: "activos",
  INACTIVO: "inactivos",
};

export function vacioClientes({
  busqueda,
  estado,
  puedeCrear,
}: {
  busqueda: string;
  estado: EstadoCliente | "";
  puedeCrear: boolean;
}): Vacio {
  if (busqueda) {
    return {
      titulo: `Nada coincide con «${busqueda}»`,
      pista: "Probá con otra parte del nombre, email, teléfono o dirección, o cambiá el filtro de estado.",
      accion: "limpiar",
    };
  }
  if (estado) {
    return {
      titulo: `No hay clientes ${PLURAL_ESTADO[estado]}`,
      pista: "Elegí otro estado para ver el resto de las fichas.",
      accion: "limpiar",
    };
  }
  return puedeCrear
    ? {
        titulo: "Todavía no hay clientes",
        pista: "Cargá el primero con «Nuevo cliente». Desde su ficha le agendás la primera cita y después hacés el relevamiento.",
        accion: "crear",
      }
    : { titulo: "Todavía no hay clientes", pista: "Cuando la Arquitecta cargue clientes, los vas a ver acá." };
}

const PERIODO: Record<Vista, string> = { dia: "este día", semana: "esta semana", mes: "este mes" };

export function vacioAgenda({ vista, googleConectada }: { vista: Vista; googleConectada: boolean }): Vacio {
  const pista = "Agendá con «Nueva cita» o desde la ficha del cliente con «Agendar cita».";
  return {
    titulo: `Sin citas ${PERIODO[vista]}`,
    pista: googleConectada ? pista : `${pista} Si conectás Google Calendar, también vas a ver acá tus horarios ocupados.`,
  };
}

export function vacioAmbientes(): Vacio {
  return {
    titulo: "Todavía no hay ambientes",
    pista: "Sumá cada ambiente que se va a intervenir con sus medidas, observaciones y fotos. Si se corta la señal, la subida de fotos se retoma sola.",
  };
}

export function vacioAdjuntos(): Vacio {
  return { titulo: "Sin adjuntos", pista: "Si el cliente tiene planos existentes o el reglamento del edificio, adjuntalos acá (PDF o imagen)." };
}

export function vacioLineaDeTiempo(): Vacio {
  return {
    titulo: "Sin actividad todavía",
    pista: "Acá vas a ver citas, relevamientos, presupuestos y obras. Empezá con «Agendar cita».",
  };
}
