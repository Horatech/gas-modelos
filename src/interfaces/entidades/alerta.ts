import { z } from "zod";
import { LimiteScadaSchema } from "./rechazo-limite-scada";
import { SentidoTramoLinepackSchema } from "./config-tramo-linepack";
import { LocalidadSchema } from "./localidad";
import { GatewayLorawanSchema } from "./gateway-lorawan";
import { DivisionSchema } from "../tenant/usuario/permiso";
import { ClienteSchema } from "../tenant/cliente.model";
import { CentroOperativoSchema } from "../gas/centroOperativo/schema";
import { UnidadNegocioSchema } from "../gas/unidadNegocio/schema";
import type { ICorrectora } from "./correctora";
import type { IScada } from "./scada";
import type { IPuntoMedicion } from "./punto-medicion";
import type { IUnidadPresion } from "./unidad-presion";
import type { IMedidorResidencial } from "./medidor-residencial";
import type { IMedidorResidencialAgua } from "./medidor-residencial-agua";
import type { IMedidorElectrico } from "./medidor-electrico";

export const EstadoAlertaSchema = z.enum(["Cerrado", "Activo"]);
export type IEstadoAlerta = z.infer<typeof EstadoAlertaSchema>;

// Los cinco últimos son alarmas que el firmware del SML/WRC ya reporta en cada
// uplink y que hasta ahora no tenían dónde expresarse:
//   Flujo inverso     <- alarm.reverse_flow_alarm
//   Falla de medición <- meter_info.metering_error_status (bitfield: bit 1 =
//                        metering data error, bit 4 = metering fault). Se lee por
//                        máscara, NUNCA comparando el entero.
//   Medidor detenido  <- alarm.meter_stop_alarm
//   Fuga              <- alarm.leakage_alarm
//   Sobrecaudal       <- alarm.over_flow_alarm
// El criterio de "medidor detenido" y "fuga" lo fija la configuración del equipo
// (/82/0 keys 14/15/16), así que el mismo flag no significa lo mismo en dos equipos
// con distinta configuración.
export const TipoAlertaSchema = z.enum([
  "Sin Reportar",
  "Valor Alto",
  "Valor Bajo",
  "Fuera de rango",
  "Error de comunicación",
  "Sensor desconectado",
  "Batería baja",
  "Ataque magnético",
  "Alerta de Entrada Digital",
  "Alarma Correctora",
  "Flujo inverso",
  "Falla de medición",
  "Medidor detenido",
  "Fuga",
  "Sobrecaudal",
  // Único tipo a nivel infraestructura, no a nivel dispositivo: el gateway
  // LoRaWAN dejó de reportar al network server. No lleva deveui ni punto de
  // medición, sí `idGatewayLorawan`. La abre gas-cron con histéresis (un
  // backhaul caído se veía sólo como N puntos "Sin Reportar").
  "Gateway sin reportar",
  // Integración on-premise (enlace del tailnet + adaptador OPC-UA). Van sin punto,
  // sin deveui y sin división: sólo `idCliente`. Las abre y cierra gas-cron según
  // `IEstadoOnPremise`, y sólo con `config.onPremise.modo === 'activo'`. Visibles
  // únicamente para Administrador + nivel Global.
  "Enlace desconectado",
  "Integración SCADA sin señal",
  "Integración SCADA sin conexión",
  "Integración SCADA sin datos",
  "Integración SCADA con errores",
  // Conector Historian (lector del historiador en la VM del cliente). Mismas reglas que las
  // anteriores: sin punto ni división, sólo admin global, sólo en modo `activo`.
  "Conector Historian sin señal",
  "Conector Historian sin credencial",
  "Conector Historian sin conexión",
  "Conector Historian con errores",
  // Rechazo de la escritura de un límite por configuración (ej. BadOutOfRange: el valor de
  // INSIDEht está fuera del rango del tag en iFix). Una por tag SCADA y por límite
  // (`valores.limite`). Va con `idScada` y SIN `tag`: con `tag`, el cron no abriría "Sin
  // Reportar" en ese tag y reportesOPC la cerraría como si fuera la "Fuera de rango".
  "Error de configuración de límite",
  // Estación de bombeo: el variador de una bomba informa falla activa (lectura
  // fresca del RTU). Va con `idEstacionBombeo` e `idBomba`. La abre y cierra gas-api-rtu.
  "Falla de variador",
  // Linepack: el sentido real de un tramo pasa a ir contra el configurado, y su
  // vuelta. Van sin punto ni deveui, con `codigoTramoLinepack`. No confundir con
  // "Flujo inverso", que es la alarma de un medidor.
  "Inversión de flujo en tramo",
  "Vuelta al sentido configurado en tramo",
]);
export type ITipoAlerta = z.infer<typeof TipoAlertaSchema>;

/** Tipos de alerta de la integración on-premise: sólo los ve el admin global. */
export const TIPOS_ALERTA_ONPREMISE = [
  "Enlace desconectado",
  "Integración SCADA sin señal",
  "Integración SCADA sin conexión",
  "Integración SCADA sin datos",
  "Integración SCADA con errores",
  "Conector Historian sin señal",
  "Conector Historian sin credencial",
  "Conector Historian sin conexión",
  "Conector Historian con errores",
] as const satisfies readonly ITipoAlerta[];

export const AlertaInputsNucv2Schema = z.object({
  input: z.union([z.literal(1), z.literal(2)]).optional(),
  smsEnviado: z.boolean().optional(),
  fechaEnvioSms: z.string().optional(),
  errorSms: z.string().optional(),
});
export type IAlertaInputsNucv2 = z.infer<typeof AlertaInputsNucv2Schema>;

export const ValoresAlertaSchema = AlertaInputsNucv2Schema.extend({
  // "Error de configuración de límite": qué límite se rechazó, con qué valor y qué código.
  limite: LimiteScadaSchema.optional(),
  valorRechazado: z.number().optional(),
  codigoOpc: z.string().optional(),
  // Linepack (inversión y vuelta). La hora es el `timestamp` de la alerta y los
  // sentidos son respecto de `origen → destino` del tramo.
  sentidoAnterior: SentidoTramoLinepackSchema.optional(),
  sentidoNuevo: SentidoTramoLinepackSchema.optional(),
  /** Diferencia de presión entre los extremos al avisar, en bar y sin signo. */
  diferenciaPresionBar: z.number().nonnegative().optional(),
}).nullable();
export type IValoresAlerta = z.infer<typeof ValoresAlertaSchema>;

// Populates intra-SCC (IPuntoMedicion, IUnidadPresion, ICorrectora, IScada,
// IMedidorResidencial, IMedidorResidencialAgua, IMedidorElectrico) como
// z.custom: ver CLAUDE.md, "De solo tipos a schemas Zod".
export const AlertaSchema = z
  .object({
    _id: z.string().optional(),
    deveui: z.string().optional(),
    tag: z.string().optional(),
    deviceName: z.string().optional(),
    firmwareNuc: z.string().optional(),
    apiVersion: z.string().optional(),
    numeroAlerta: z.number().optional(),
    timestamp: z.string().optional().meta({ "x-bson": "date" }),
    mensaje: z.string().optional(),
    estado: EstadoAlertaSchema.optional(),
    tipo: TipoAlertaSchema.optional(),
    fechaCierre: z.string().optional().meta({ "x-bson": "date" }),
    division: DivisionSchema.optional(),
    valores: ValoresAlertaSchema.optional().meta({ "x-bson": "mixed" }),
    idCliente: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    idUnidadNegocio: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "UnidadNegocioSchema" }),
    idCentroOperativo: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "CentroOperativoSchema" }),
    idLocalidad: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "LocalidadSchema" }),
    idPuntoMedicion: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "PuntoMedicionSchema" }),
    idUnidadPresion: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "UnidadPresionSchema" }),
    idCorrectora: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "CorrectoraSchema" }),
    idMedidorResidencial: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "MedidorResidencialSchema" }),
    idMedidorResidencialAgua: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "MedidorResidencialAguaSchema" }),
    idMedidorElectrico: z.string().optional().meta({ "x-computed": true }),
    idScada: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "ScadaSchema" }),
    idDispositivoExternoNuc: z.string().optional().meta({ "x-computed": true }),
    idEstacionBombeo: z.string().optional().meta({ "x-bson": "objectId" }),
    /** Bomba de la estación (`IBomba._id`) a la que se refiere la alerta, si aplica. */
    idBomba: z.string().optional().meta({ "x-bson": "objectId" }),
    /** `_id` del GatewayLorawan, sólo en alertas de tipo "Gateway sin reportar" */
    idGatewayLorawan: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "GatewayLorawanSchema" }),
    /** `codigo` del `TramoLinepack` (con `idCliente`), sólo en alertas de linepack. */
    codigoTramoLinepack: z.string().optional().meta({ "x-computed": true }),
    numeroSerieCorrectora: z.string().nullable().optional(),
    fechaCreacion: z.string().optional().meta({ "x-bson": "date" }),
    // Virtuals
    cliente: ClienteSchema.optional().meta({
      "x-populate": {
        ref: "ClienteSchema",
        localField: "idCliente",
        foreignField: "_id",
        justOne: true,
      },
    }),
    gatewayLorawan: GatewayLorawanSchema.optional().meta({
      "x-populate": {
        ref: "GatewayLorawanSchema",
        localField: "idGatewayLorawan",
        foreignField: "_id",
        justOne: true,
      },
    }),
    unidadNegocio: UnidadNegocioSchema.optional().meta({
      "x-populate": {
        ref: "UnidadNegocioSchema",
        localField: "idUnidadNegocio",
        foreignField: "_id",
        justOne: true,
      },
    }),
    centroOperativo: CentroOperativoSchema.optional().meta({
      "x-populate": {
        ref: "CentroOperativoSchema",
        localField: "idCentroOperativo",
        foreignField: "_id",
        justOne: true,
      },
    }),
    localidad: LocalidadSchema.optional().meta({ "x-computed": true }),
    puntoMedicion: z
      .custom<IPuntoMedicion>()
      .optional()
      .meta({
        "x-populate": {
          ref: "PuntoMedicionSchema",
          localField: "idPuntoMedicion",
          foreignField: "_id",
          justOne: true,
        },
      }),
    unidadPresion: z
      .custom<IUnidadPresion>()
      .optional()
      .meta({
        "x-populate": {
          ref: "UnidadPresionSchema",
          localField: "idUnidadPresion",
          foreignField: "_id",
          justOne: true,
        },
      }),
    correctora: z
      .custom<ICorrectora>()
      .optional()
      .meta({
        "x-populate": {
          ref: "CorrectoraSchema",
          localField: "idCorrectora",
          foreignField: "_id",
          justOne: true,
        },
      }),
    scada: z
      .custom<IScada>()
      .optional()
      .meta({
        "x-populate": {
          ref: "ScadaSchema",
          localField: "idScada",
          foreignField: "_id",
          justOne: true,
        },
      }),
    medidorResidencial: z
      .custom<IMedidorResidencial>()
      .optional()
      .meta({
        "x-populate": {
          ref: "MedidorResidencialSchema",
          localField: "idMedidorResidencial",
          foreignField: "_id",
          justOne: true,
        },
      }),
    medidorResidencialAgua: z
      .custom<IMedidorResidencialAgua>()
      .optional()
      .meta({
        "x-populate": {
          ref: "MedidorResidencialAguaSchema",
          localField: "idMedidorResidencialAgua",
          foreignField: "_id",
          justOne: true,
        },
      }),
    medidorElectrico: z
      .custom<IMedidorElectrico>()
      .optional()
      .meta({ "x-computed": true }),
  })
  .meta({ "x-collection": "alertas" });

/**
 * Interface hand-written (mismo shape que el schema): parte del SCC de
 * IDispositivo, no usa z.infer.
 */
export interface IAlerta {
  _id?: string;
  deveui?: string;
  tag?: string;
  deviceName?: string;
  firmwareNuc?: string;
  apiVersion?: string;
  numeroAlerta?: number;
  timestamp?: string;
  mensaje?: string;
  estado?: IEstadoAlerta;
  tipo?: ITipoAlerta;
  fechaCierre?: string;
  division?: import("../tenant/usuario/permiso").Division;
  valores?: IValoresAlerta;
  idCliente?: string;
  idUnidadNegocio?: string;
  idCentroOperativo?: string;
  idLocalidad?: string;
  idPuntoMedicion?: string;
  idUnidadPresion?: string;
  idCorrectora?: string;
  idMedidorResidencial?: string;
  idMedidorResidencialAgua?: string;
  idMedidorElectrico?: string;
  idScada?: string;
  idDispositivoExternoNuc?: string;
  idEstacionBombeo?: string;
  idBomba?: string;
  idGatewayLorawan?: string;
  codigoTramoLinepack?: string;
  numeroSerieCorrectora?: string | null;
  fechaCreacion?: string;
  // Virtuals
  cliente?: import("../tenant/cliente.model").ICliente;
  gatewayLorawan?: import("./gateway-lorawan").IGatewayLorawan;
  unidadNegocio?: import("../gas/unidadNegocio/schema").IUnidadNegocio;
  centroOperativo?: import("../gas/centroOperativo/schema").ICentroOperativo;
  localidad?: import("./localidad").ILocalidad;
  puntoMedicion?: IPuntoMedicion;
  unidadPresion?: IUnidadPresion;
  correctora?: ICorrectora;
  scada?: IScada;
  medidorResidencial?: IMedidorResidencial;
  medidorResidencialAgua?: IMedidorResidencialAgua;
  medidorElectrico?: IMedidorElectrico;
}

////// CREATE
const CreateAlertaBaseSchema = AlertaSchema.omit({
  _id: true,
  cliente: true,
  gatewayLorawan: true,
  unidadNegocio: true,
  centroOperativo: true,
  localidad: true,
  puntoMedicion: true,
  unidadPresion: true,
  correctora: true,
  scada: true,
  medidorResidencial: true,
  medidorResidencialAgua: true,
  medidorElectrico: true,
});
// `_id` opcional: gas-notificaciones lo pasa para ligar el aviso a la alerta.
export const CreateAlertaSchema = CreateAlertaBaseSchema.extend({
  _id: z.string().optional(),
});
type OmitirCreate =
  | "cliente"
  | "gatewayLorawan"
  | "unidadNegocio"
  | "centroOperativo"
  | "localidad"
  | "puntoMedicion"
  | "unidadPresion"
  | "correctora"
  | "scada"
  | "medidorResidencial"
  | "medidorResidencialAgua"
  | "medidorElectrico";
export interface ICreateAlerta extends Omit<Partial<IAlerta>, OmitirCreate> {}

////// UPDATE
export const UpdateAlertaSchema = CreateAlertaBaseSchema;
type OmitirUpdate =
  | "_id"
  | "cliente"
  | "gatewayLorawan"
  | "unidadNegocio"
  | "centroOperativo"
  | "localidad"
  | "puntoMedicion"
  | "unidadPresion"
  | "correctora"
  | "scada"
  | "medidorResidencial"
  | "medidorResidencialAgua"
  | "medidorElectrico";
export interface IUpdateAlerta extends Omit<Partial<IAlerta>, OmitirUpdate> {}
