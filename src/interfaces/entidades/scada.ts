import { z } from "zod";
import { CentroOperativoSchema } from "../gas/centroOperativo/schema";
import { UnidadNegocioSchema } from "../gas/unidadNegocio/schema";
import { LocalidadSchema } from "./localidad";
import { EstadoCorrectoraSchema } from "./estado";
import type { IEstado } from "./estado";
import { ClienteSchema } from "../tenant/cliente.model";
import type { IAlerta } from "./alerta";
import type { IConfigDispositivoScada } from "./config-dispositivo";
import type { IReporte } from "./reporte";

export const TipoScadaSchema = z.enum([
  "Presión en bar",
  "Presión en mbar",
  "Temperatura en C",
  "Porcentaje",
  "Booleano",
  "mg sobre m3",
  "Voltaje en V",
  "Corriente en A",
  "Caudal en m3/h",
  "Potencial en mV",
  "Fecha y hora",
  "Volumen en m3",
  "Poder calorífico en kcal/m3",
  "Composición en %",
  "Ruido en dB",
  "Densidad en kg/dm3",
  "Numérico",
]);
export type TipoScada = z.infer<typeof TipoScadaSchema>;

export const DivisionScadaSchema = z.enum(["Unifilar", "Medición"]);
export type DivisionScada = z.infer<typeof DivisionScadaSchema>;

// Populates intra-SCC (IReporte, IAlerta, IConfigDispositivoScada — este
// último vive en config-dispositivo.ts, parte del mismo SCC) como z.custom:
// ver CLAUDE.md, "De solo tipos a schemas Zod".
export const ScadaSchema = z.object({
  _id: z.string().optional(),
  fechaCreacion: z.string().optional().meta({ "x-bson": "date" }),
  nombre: z.string().optional(),
  tag: z.string().optional(),
  tipo: TipoScadaSchema.optional(),
  division: DivisionScadaSchema.optional(),
  unidad: z.string().optional(),
  booleano: z.boolean().optional(),
  booleanoValorAlarma: z.boolean().optional(),
  ultimoRegistro: z.custom<IReporte>().optional().meta({ "x-bson": "mixed" }),
  ultimaAlerta: z.custom<IAlerta>().optional().meta({ "x-bson": "mixed" }),
  /**
   * Fecha (ISO 8601) del último cambio real de valor: el `valores.timestamp` de la muestra que lo trajo. Es otro
   * dato que `ultimoRegistro.valores.timestamp`, que se renueva con cada muestra con valor, haya cambiado o no.
   * La escribe la ingesta. Ausente o `null` = no se sabe cuándo cambió; no se completa con otra fecha.
   *
   * Avanza sólo si la muestra es Good y su valor es distinto del último valor Good guardado. No avanza con:
   * - reinicio del adaptador o reconexión que traen el mismo valor;
   * - muestras que no son Good: no cuentan, y al volver se compara contra el último valor Good;
   * - lotes `RESUSCRIPCION`, aunque el valor sea distinto: no se sabe cuándo cambió;
   * - la primera muestra de una variable (p. ej. recién dada de alta): no hay contra qué comparar;
   * - la variable `_INT_EST`: la genera el SCADA al perder el equipo, así que no cuenta.
   *
   * Paso por 0, `false` o −1,01: es una muestra Good, así que la fecha avanza cuando llega. Si el valor vuelve
   * enseguida al anterior, o vuelve a él en un lote `RESUSCRIPCION`, se restaura la fecha que tenía antes de ese
   * paso (`null` si no había). Por eso la fecha puede retroceder.
   *
   * Un valor constante no la mueve aunque el equipo siga reportando.
   */
  fechaUltimoCambio: z.string().nullable().optional().meta({ "x-bson": "date" }),
  /**
   * Fecha (ISO 8601) desde la que la variable está fuera de servicio según el SCADA. La escribe la ingesta cuando
   * llega una muestra del valor con calidad OPC `BadOutOfService`, y la pone en `null` con la siguiente muestra del
   * valor que traiga otra calidad. Ausente o `null` = sin aviso de fuera de servicio.
   *
   * Es la hora del primer aviso recibido de la racha (`tsServidor`, o `timestamp` si falta), no necesariamente
   * cuándo salió de servicio. No modifica `ultimoRegistro`, que conserva el último valor recibido.
   *
   * - Las muestras de límites (`limiteHH`, `limiteH`, `limiteL`, `limiteLL`) no cuentan, aunque traigan calidad.
   * - Las demás calidades Bad o Uncertain no la prenden, y sí la limpian: manda el último aviso.
   * - La re-suscripción cuenta: sus valores iniciales traen la calidad actual.
   */
  fueraDeServicioDesde: z.string().nullable().optional().meta({ "x-bson": "date" }),
  habilitado: z.boolean().optional(),
  /**
   * La variable se evalúa contra límites (HH/H/L/LL). Ausente = `true` (las variables anteriores a este campo se
   * comportan como siempre); el alta desde el ABM la crea en `false`. `false`: no hay fuera de rango ni se adoptan
   * límites de iFix. No afecta a las booleanas (alarman por `booleanoValorAlarma`).
   */
  conLimites: z.boolean().optional(),
  /**
   * Los límites de la variable se escriben en iFix (y la plataforma reconcilia si iFix cambia). Ausente = `true`
   * (como siempre); el alta desde el ABM la crea en `false`. `false`: los límites quedan sólo en INSIDEht. Como
   * mucho una variable por tag con réplica (iFix tiene un solo juego de límites por tag).
   */
  replicarEnIfix: z.boolean().optional(),
  estadoActual: EstadoCorrectoraSchema.optional(),
  config: z.custom<IConfigDispositivoScada>().optional().meta({ "x-bson": "mixed" }),
  idCliente: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
  idUnidadNegocio: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "UnidadNegocioSchema" }),
  idCentroOperativo: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "CentroOperativoSchema" }),
  idLocalidad: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "LocalidadSchema" }),
  // Populate
  cliente: ClienteSchema.optional().meta({ "x-populate": { ref: "ClienteSchema", localField: "idCliente", foreignField: "_id", justOne: true } }),
  unidadNegocio: UnidadNegocioSchema.optional().meta({ "x-populate": { ref: "UnidadNegocioSchema", localField: "idUnidadNegocio", foreignField: "_id", justOne: true } }),
  centroOperativo: CentroOperativoSchema.optional().meta({ "x-populate": { ref: "CentroOperativoSchema", localField: "idCentroOperativo", foreignField: "_id", justOne: true } }),
  localidad: LocalidadSchema.optional().meta({ "x-populate": { ref: "LocalidadSchema", localField: "idLocalidad", foreignField: "_id", justOne: true } }),
}).meta({ "x-collection": "scadas" });

/**
 * Interface hand-written (mismo shape que el schema): parte del SCC de
 * IDispositivo, no usa z.infer.
 */
export interface IScada {
  _id?: string;
  fechaCreacion?: string;
  nombre?: string;
  tag?: string;
  tipo?: TipoScada;
  division?: DivisionScada;
  unidad?: string;
  booleano?: boolean;
  booleanoValorAlarma?: boolean;
  ultimoRegistro?: IReporte;
  ultimaAlerta?: IAlerta;
  /** Ver `ScadaSchema.fechaUltimoCambio`. */
  fechaUltimoCambio?: string | null;
  /** Ver `ScadaSchema.fueraDeServicioDesde`. */
  fueraDeServicioDesde?: string | null;
  habilitado?: boolean;
  /** Ver `ScadaSchema.conLimites`. Ausente = `true`. */
  conLimites?: boolean;
  /** Ver `ScadaSchema.replicarEnIfix`. Ausente = `true`. */
  replicarEnIfix?: boolean;
  estadoActual?: IEstado;
  config?: IConfigDispositivoScada;
  idCliente?: string;
  idUnidadNegocio?: string;
  idCentroOperativo?: string;
  idLocalidad?: string;
  cliente?: import("../tenant/cliente.model").ICliente;
  unidadNegocio?: import("../gas/unidadNegocio/schema").IUnidadNegocio;
  centroOperativo?: import("../gas/centroOperativo/schema").ICentroOperativo;
  localidad?: import("./localidad").ILocalidad;
}

export const CreateScadaSchema = ScadaSchema.omit({
  _id: true,
  centroOperativo: true,
  localidad: true,
  cliente: true,
});
export const UpdateScadaSchema = CreateScadaSchema;
type Omitir =
  | "_id"
  | "unidadDeNegocio"
  | "centroOperativo"
  | "localidad"
  | "cliente";

export interface ICreateScada extends Omit<Partial<IScada>, Omitir> {}

export interface IUpdateScada extends Omit<Partial<IScada>, Omitir> {}

/** `conLimites` efectivo: ausente = `true` (comportamiento anterior al campo). */
export const usaLimites = (s: Pick<IScada, "conLimites">): boolean => s.conLimites !== false;

/** `replicarEnIfix` efectivo: ausente = `true`. Sin límites no hay nada que replicar. */
export const replicaEnIfix = (s: Pick<IScada, "conLimites" | "replicarEnIfix">): boolean =>
  usaLimites(s) && s.replicarEnIfix !== false;
