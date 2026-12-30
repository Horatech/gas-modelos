import { z } from "zod";
import { GeoJSONSchema, GeoJSON, CoordenadasSchema, ICoordenadas } from "../auxiliares/coordenadas";
import { DivisionSchema } from "../tenant/usuario/permiso";
import { ClienteSchema } from "../tenant/cliente.model";
import { AgrupacionSchema } from "../gas/agrupacion/schema";
import { CentroOperativoSchema } from "../gas/centroOperativo/schema";
import { UnidadNegocioSchema } from "../gas/unidadNegocio/schema";
import { EstadoCorrectoraSchema } from "./estado";
import { TipoAlertaSchema } from "./alerta";
import { LocalidadSchema } from "./localidad";
import { GrupoSchema } from "./grupo";
import { SubzonaTarifariaSchema } from "./subzona-tarifaria";
import { CuencaSchema } from "./cuenca";
import type { ICorrectora } from "./correctora";
import type { IUnidadPresion } from "./unidad-presion";
import type { IMedidorResidencial } from "./medidor-residencial";
import type { IMedidorResidencialAgua } from "./medidor-residencial-agua";
import type { IMedidorElectrico } from "./medidor-electrico";
import type { IScada } from "./scada";
import type { ICuentaCliente } from "./cuenta-cliente";
import type { IDispositivoExternoNuc } from "./dispositivo-externo-nuc";
import { ClasificacionPuntoSchema } from "./clasificacion-punto";
import { ZonaBalanceSchema } from "./zona-balance";
import { OrigenSistemaPuntoSchema } from "./sistema";
import { ConfigTablaPuntoSchema } from "./config-tabla-punto";

export const LimitesNotificacionSchema = z.object({
  sms: z.number().optional(),
  whatsapp: z.number().optional(),
  llamada: z.number().optional(),
  email: z.number().optional(),
  push: z.number().optional(),
});
export interface ILimitesNotificacion {
  sms?: number;
  whatsapp?: number;
  llamada?: number;
  email?: number;
  push?: number;
}

// Estado del Factor de Carga: "Parcial" si el punto tiene menos de 365 días de
// reportes; "Completo" si tiene 365 días o más.
export const FactorCargaEstadoSchema = z.enum(["Parcial", "Completo"]);
export type FactorCargaEstado = z.infer<typeof FactorCargaEstadoSchema>;

// Completitud de la serie de un medidor residencial SML/WRC: últimos 7 días gas
// (el más reciente primero). La calcula gas-cron cada 3 h y de ella sale el
// estado 'Incompleto'. Ver gas-insideht-doc,
// docs/superpowers/specs/2026-10-15-incompleto-sml-wrc-design.md.
export const TipoFaltanteSchema = z.enum([
  "Alta",
  "Pendiente",
  "A/F",
  "B",
  "Sin clasificar",
]);
export type TipoFaltante = z.infer<typeof TipoFaltanteSchema>;

export const CompletitudDiaSchema = z.object({
  dia: z.string(), // día gas, 'YYYY-MM-DD'
  esperadas: z.number(), // 24 o 1
  recibidas: z.number(),
  tipo: TipoFaltanteSchema.optional(), // sólo si recibidas < esperadas
  sinAvance: z.boolean().optional(), // completo y con el odómetro quieto
});
export type ICompletitudDia = z.infer<typeof CompletitudDiaSchema>;

// Acumulado desde la instalación. `historico` cubre los días anteriores a la
// ventana de `dias` (hasta `hasta` inclusive); `resumen` suma la ventana.
// `completoDesde`: primer día de la racha de días completos que llega al último
// contado, o null si ese día está incompleto.
export const CompletitudAcumuladoSchema = z.object({
  completos: z.number(),
  contados: z.number(),
  completoDesde: z.string().nullable(),
});
export type ICompletitudAcumulado = z.infer<typeof CompletitudAcumuladoSchema>;

export const CompletitudSchema = z.object({
  incompleto: z.boolean(),
  diaEvaluado: z.string().optional(),
  dias: z.array(CompletitudDiaSchema),
  fechaCalculo: z.string(),
  historico: CompletitudAcumuladoSchema.extend({ hasta: z.string() }).optional(),
  // Sin `historico` todavía, el resumen es sólo de la ventana: "al menos".
  resumen: CompletitudAcumuladoSchema.extend({
    desdeInstalacion: z.boolean(),
  }).optional(),
});
export type ICompletitud = z.infer<typeof CompletitudSchema>;

// Populates intra-SCC (ICorrectora, IUnidadPresion, IMedidorResidencial,
// IMedidorResidencialAgua, IMedidorElectrico, IScada, ICuentaCliente,
// IDispositivoExternoNuc) como z.custom: ver CLAUDE.md, "De solo tipos a
// schemas Zod".
export const PuntoMedicionSchema = z.object({
  _id: z.string().optional(),
  // GPS
  geojson: GeoJSONSchema.optional().meta({ "x-bson": "mixed" }),
  ubicacion: CoordenadasSchema.optional().meta({ "x-bson": "mixed" }),
  direccion: z.string().optional(),
  localidad: z.string().optional(),
  // Detalles
  nombre: z.string().optional(),
  descripcion: z.string().optional(),
  codigoSimec: z.string().optional(), // Para exportacion de datos a Simec
  numeroSuministro: z.string().optional(), // Identificador Numero de Suministro para facturacion
  // Cuenta / agrupador de facturación (integración externa, p. ej. Manantial).
  idCuenta: z.string().nullable().optional().meta({ "x-bson": "objectId", "x-ref": "CuentaClienteSchema" }),
  codigoExternoConexion: z.string().optional(),
  codigoExternoInmueble: z.string().optional(),
  // Payload de la conexión tal como lo entrega el sistema externo, para lo que
  // no tiene semántica propia en INSIDEht. Espejo del bag que ya tiene
  // ICuentaCliente para el inmueble.
  //
  // Lo que lo hace necesario: el transmisor de una conexión puede venir
  // declarado en el padrón y NO estar provisionado todavía (el device lo carga
  // la app móvil, aparte). Hasta ahora ese `trans_mac` no se guardaba en
  // ninguna parte —el punto quedaba sin medidor y el dato sólo existía en un
  // log— así que no había forma de vincularlo después ni de decirle al cliente
  // qué equipo le falta dar de alta. En PROD se perdieron 3 conexiones así.
  datosExternos: z.record(z.string(), z.any()).optional().meta({ "x-bson": "mixed" }),
  diametroConexion: z.number().optional(),
  materialConexion: z.string().optional(),
  facturable: z.boolean().optional(),
  // Dispositivo externo NUC
  idsDipositivosExternosNuc: z.array(z.string()).nullable().optional().meta({ "x-bson": "objectId", "x-ref": "DispositivoExternoNucSchema" }),
  fechaAsignacionDispositivoExternoNuc: z.string().nullable().optional().meta({ "x-bson": "date" }),
  // Correctora
  idCorrectora: z.string().nullable().optional().meta({ "x-bson": "objectId", "x-ref": "CorrectoraSchema" }),
  fechaAsignacionCorrectora: z.string().nullable().optional().meta({ "x-bson": "date" }),
  desfaseHorario: z.number().nullable().optional(),
  // Unidad de Presion
  idUnidadPresion: z.string().nullable().optional().meta({ "x-bson": "objectId", "x-ref": "UnidadPresionSchema" }),
  fechaAsignacionUnidadPresion: z.string().nullable().optional().meta({ "x-bson": "date" }),
  // Medidor Residencial
  idMedidorResidencial: z.string().nullable().optional().meta({ "x-bson": "objectId", "x-ref": "MedidorResidencialSchema" }),
  fechaAsignacionMedidorResidencial: z.string().nullable().optional().meta({ "x-bson": "date" }),
  // Medidor Residencial Agua
  idMedidorResidencialAgua: z.string().nullable().optional().meta({ "x-bson": "objectId", "x-ref": "MedidorResidencialAguaSchema" }),
  fechaAsignacionMedidorResidencialAgua: z.string().nullable().optional().meta({ "x-bson": "date" }),
  // Medidor Electrico
  idMedidorElectrico: z.string().nullable().optional().meta({ "x-bson": "objectId", "x-ref": "MedidorElectricoSchema" }),
  fechaAsignacionMedidorElectrico: z.string().nullable().optional().meta({ "x-bson": "date" }),
  // Estación de bombeo (saneamiento)
  idEstacionBombeo: z.string().nullable().optional().meta({ "x-bson": "objectId" }),
  fechaAsignacionEstacionBombeo: z.string().nullable().optional().meta({ "x-bson": "date" }),
  // SCADA
  idsScada: z.array(z.string()).nullable().optional().meta({ "x-bson": "objectId", "x-ref": "ScadaSchema" }),
  fechaAsignacionScada: z.string().nullable().optional().meta({ "x-bson": "date" }),
  posicion: z.number().optional(),
  // Variable de cada columna y del círculo en las tablas. Ausente = regla general.
  configTabla: ConfigTablaPuntoSchema.nullable().optional().meta({ "x-bson": "mixed" }),
  // Calculado por el backend
  estado: EstadoCorrectoraSchema.optional(),
  timestampUltimoReporte: z.string().nullable().optional().meta({ "x-bson": "date" }),
  tiposAlertaActivos: z.array(TipoAlertaSchema).optional(),
  // Factor de Carga
  factorCarga: z.number().nullable().optional(),
  factorCargaEstado: FactorCargaEstadoSchema.nullable().optional(),
  fechaConsumoMaximo: z.string().nullable().optional(),
  fechaCalculoFactorCarga: z.string().nullable().optional().meta({ "x-bson": "date" }),
  // Los términos del FC (m³ y días gas `YYYY-MM-DD`), para explicar el número.
  consumoMaximo: z.number().nullable().optional(),
  consumoPromedio: z.number().nullable().optional(),
  diasComputados: z.number().nullable().optional(),
  primerDiaFactorCarga: z.string().nullable().optional(),
  ultimoDiaFactorCarga: z.string().nullable().optional(),
  // Completitud de la serie (SML/WRC). Calculada por gas-cron.
  completitud: CompletitudSchema.nullable().optional().meta({ "x-bson": "mixed" }),
  // Tenancy
  idCliente: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
  idUnidadNegocio: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "UnidadNegocioSchema" }),
  idCentroOperativo: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "CentroOperativoSchema" }),
  idLocalidad: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "LocalidadSchema" }),
  idSubzonaTarifaria: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "SubzonaTarifariaSchema" }),
  idsGrupos: z.array(z.string()).optional().meta({ "x-bson": "objectId", "x-ref": "GrupoSchema" }),
  idsAgrupaciones: z.array(z.string()).optional().meta({ "x-bson": "objectId", "x-ref": "GrupoSchema" }),
  idCuenca: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "CuencaSchema" }),
  division: DivisionSchema.optional(),
  // Clasificación del punto — qué ES el punto (instalación, rol en la red, nivel,
  // categoría tarifaria). Ortogonal a `division`, que sigue siendo tipo de equipo
  // + permiso. Objeto embebido: no agrega ninguna referencia al SCC.
  // Ver clasificacion-punto.ts y /PLAN-MODELO-CANONICO-MULTIVERTICAL.md.
  clasificacion: ClasificacionPuntoSchema.optional().meta({ "x-bson": "mixed" }),
  // Zonas de balance a las que pertenece el punto. N a N: un punto puede estar en
  // la zona de su transformador y en la del alimentador que la alimenta.
  //
  // **Campo DERIVADO**: lo escribe el recálculo de membresías a partir del grafo
  // de `EnlaceRed` —descendientes del punto frontera de cada zona, cortando en la
  // frontera de la zona hija—, no se carga a mano. El endpoint que lo permitía
  // (`PATCH /puntosDeMedicion/:id/zonasBalance`) se eliminó: dos fuentes de verdad
  // para lo mismo dejan al balance sin saber a cuál creerle.
  //
  // Ver enlace-red.ts y docs/11-tablero-operaciones/16-topologia-red.md.
  idsZonasBalance: z.array(z.string()).optional().meta({ "x-bson": "objectId", "x-ref": "ZonaBalanceSchema" }),
  // Sistema de red al que pertenece el punto: **uno solo** (decisión del
  // 26-oct-2026), en el nivel más bajo que se conozca —el subsistema—, igual que
  // `TramoRed.idSistema`. Cruza unidades de negocio: no reemplaza a UN/CO/Localidad.
  //
  // **Campo DERIVADO**, como `idsZonasBalance`: lo escribe el recálculo nocturno de
  // gas-datos desde la red (`NodoRed`, y más adelante la traza). `origenSistema`
  // dice de dónde salió; lo `manual` el recálculo no lo pisa. Sin populate: el
  // sistema se resuelve aparte (`sistema.ts` no entra al SCC de IDispositivo).
  idSistema: z.string().nullable().optional().meta({ "x-bson": "objectId", "x-ref": "SistemaSchema" }),
  origenSistema: OrigenSistemaPuntoSchema.optional(),
  // PM virtual: nodo de la red que no tiene equipo (lo calcula el proveedor, ver `ValorVirtual`).
  // Los `*Proveedor` son lo que el proveedor declara del nodo; `null` = no lo dijo.
  virtual: z.boolean().optional(),
  codigoProveedor: z.string().nullable().optional(),
  supuestoProveedor: z.boolean().nullable().optional(),
  confianzaProveedor: z.string().nullable().optional(),
  comentarioProveedor: z.string().nullable().optional(),
  // Notificaciones
  limitesNotificacion: LimitesNotificacionSchema.optional().meta({ "x-bson": "mixed" }),
  // Virtuals
  correctora: z.custom<ICorrectora>().optional().meta({ "x-populate": { ref: "CorrectoraSchema", localField: "idCorrectora", foreignField: "_id", justOne: true } }),
  unidadPresion: z.custom<IUnidadPresion>().optional().meta({ "x-populate": { ref: "UnidadPresionSchema", localField: "idUnidadPresion", foreignField: "_id", justOne: true } }),
  medidorResidencial: z.custom<IMedidorResidencial>().optional().meta({ "x-populate": { ref: "MedidorResidencialSchema", localField: "idMedidorResidencial", foreignField: "_id", justOne: true } }),
  medidorResidencialAgua: z.custom<IMedidorResidencialAgua>().optional().meta({ "x-populate": { ref: "MedidorResidencialAguaSchema", localField: "idMedidorResidencialAgua", foreignField: "_id", justOne: true } }),
  medidorElectrico: z.custom<IMedidorElectrico>().optional().meta({ "x-populate": { ref: "MedidorElectricoSchema", localField: "idMedidorElectrico", foreignField: "_id", justOne: true } }),
  scadas: z.array(z.custom<IScada>()).optional().meta({ "x-populate": { ref: "ScadaSchema", localField: "idsScada", foreignField: "_id", justOne: false } }),
  dispositivosExternosNuc: z.array(z.custom<IDispositivoExternoNuc>()).optional().meta({ "x-populate": { ref: "DispositivoExternoNucSchema", localField: "idsDipositivosExternosNuc", foreignField: "_id", justOne: false } }),
  cliente: ClienteSchema.optional().meta({ "x-populate": { ref: "ClienteSchema", localField: "idCliente", foreignField: "_id", justOne: true } }),
  unidadNegocio: UnidadNegocioSchema.optional().meta({ "x-populate": { ref: "UnidadNegocioSchema", localField: "idUnidadNegocio", foreignField: "_id", justOne: true } }),
  centroOperativo: CentroOperativoSchema.optional().meta({ "x-populate": { ref: "CentroOperativoSchema", localField: "idCentroOperativo", foreignField: "_id", justOne: true } }),
  localidad2: LocalidadSchema.optional().meta({ "x-populate": { ref: "LocalidadSchema", localField: "idLocalidad", foreignField: "_id", justOne: true } }),
  subzonaTarifaria: SubzonaTarifariaSchema.optional().meta({ "x-populate": { ref: "SubzonaTarifariaSchema", localField: "idSubzonaTarifaria", foreignField: "_id", justOne: true } }),
  grupos: z.array(GrupoSchema).optional().meta({ "x-populate": { ref: "GrupoSchema", localField: "idsGrupos", foreignField: "_id", justOne: false } }),
  agrupaciones: z.array(AgrupacionSchema).optional().meta({ "x-populate": { ref: "AgrupacionSchema", localField: "idsAgrupaciones", foreignField: "_id", justOne: false } }),
  cuenca: CuencaSchema.optional().meta({ "x-populate": { ref: "CuencaSchema", localField: "idCuenca", foreignField: "_id", justOne: true } }),
  cuenta: z.custom<ICuentaCliente>().optional().meta({ "x-populate": { ref: "CuentaClienteSchema", localField: "idCuenta", foreignField: "_id", justOne: true } }),
  // `IZonaBalance` está FUERA del SCC de IDispositivo (no popula al punto: su
  // `idPuntoFrontera` es un string sin populate, justamente para no cerrar el
  // ciclo), así que acá se puede usar el schema real y no `z.custom`.
  zonasBalance: z.array(ZonaBalanceSchema).optional().meta({ "x-populate": { ref: "ZonaBalanceSchema", localField: "idsZonasBalance", foreignField: "_id", justOne: false } }),
}).meta({ "x-collection": "puntomedicions" });

/**
 * Interface hand-written (mismo shape que el schema): parte del SCC de
 * IDispositivo, no usa z.infer.
 */
export interface IPuntoMedicion {
  _id?: string;
  geojson?: GeoJSON;
  ubicacion?: ICoordenadas;
  direccion?: string;
  localidad?: string;
  nombre?: string;
  descripcion?: string;
  codigoSimec?: string;
  numeroSuministro?: string;
  idCuenta?: string | null;
  codigoExternoConexion?: string;
  codigoExternoInmueble?: string;
  datosExternos?: Record<string, any>;
  diametroConexion?: number;
  materialConexion?: string;
  facturable?: boolean;
  idsDipositivosExternosNuc?: string[] | null;
  fechaAsignacionDispositivoExternoNuc?: string | null;
  idCorrectora?: string | null;
  fechaAsignacionCorrectora?: string | null;
  desfaseHorario?: number | null;
  idUnidadPresion?: string | null;
  fechaAsignacionUnidadPresion?: string | null;
  idMedidorResidencial?: string | null;
  fechaAsignacionMedidorResidencial?: string | null;
  idMedidorResidencialAgua?: string | null;
  fechaAsignacionMedidorResidencialAgua?: string | null;
  idMedidorElectrico?: string | null;
  fechaAsignacionMedidorElectrico?: string | null;
  idEstacionBombeo?: string | null;
  fechaAsignacionEstacionBombeo?: string | null;
  idsScada?: string[] | null;
  fechaAsignacionScada?: string | null;
  posicion?: number;
  configTabla?: import("./config-tabla-punto").IConfigTablaPunto | null;
  estado?: import("./estado").IEstado;
  timestampUltimoReporte?: string | null;
  tiposAlertaActivos?: import("./alerta").ITipoAlerta[];
  factorCarga?: number | null;
  factorCargaEstado?: FactorCargaEstado | null;
  fechaConsumoMaximo?: string | null;
  fechaCalculoFactorCarga?: string | null;
  consumoMaximo?: number | null;
  consumoPromedio?: number | null;
  diasComputados?: number | null;
  primerDiaFactorCarga?: string | null;
  ultimoDiaFactorCarga?: string | null;
  completitud?: ICompletitud | null;
  idCliente?: string;
  idUnidadNegocio?: string;
  idCentroOperativo?: string;
  idLocalidad?: string;
  idSubzonaTarifaria?: string;
  idsGrupos?: string[];
  idsAgrupaciones?: string[];
  idCuenca?: string;
  division?: import("../tenant/usuario/permiso").Division;
  clasificacion?: import("./clasificacion-punto").IClasificacionPunto;
  idsZonasBalance?: string[];
  idSistema?: string | null;
  origenSistema?: import("./sistema").OrigenSistemaPunto;
  virtual?: boolean;
  codigoProveedor?: string | null;
  supuestoProveedor?: boolean | null;
  confianzaProveedor?: string | null;
  comentarioProveedor?: string | null;
  limitesNotificacion?: ILimitesNotificacion;
  // Virtuals
  correctora?: ICorrectora;
  unidadPresion?: IUnidadPresion;
  medidorResidencial?: IMedidorResidencial;
  medidorResidencialAgua?: IMedidorResidencialAgua;
  medidorElectrico?: IMedidorElectrico;
  scadas?: IScada[];
  dispositivosExternosNuc?: IDispositivoExternoNuc[];
  cliente?: import("../tenant/cliente.model").ICliente;
  unidadNegocio?: import("../gas/unidadNegocio/schema").IUnidadNegocio;
  centroOperativo?: import("../gas/centroOperativo/schema").ICentroOperativo;
  localidad2?: import("./localidad").ILocalidad;
  subzonaTarifaria?: import("./subzona-tarifaria").ISubzonaTarifaria;
  grupos?: import("./grupo").IGrupo[];
  agrupaciones?: import("../gas/agrupacion/schema").IAgrupacion[];
  cuenca?: import("./cuenca").ICuenca;
  cuenta?: ICuentaCliente;
  zonasBalance?: import("./zona-balance").IZonaBalance[];
}

////// CREATE/UPDATE
export const CreatePuntoMedicionSchema = PuntoMedicionSchema.omit({
  _id: true,
  correctora: true,
  unidadPresion: true,
  medidorResidencial: true,
  medidorResidencialAgua: true,
  medidorElectrico: true,
  scadas: true,
  cliente: true,
  unidadNegocio: true,
  centroOperativo: true,
  localidad2: true,
  subzonaTarifaria: true,
  grupos: true,
  agrupaciones: true,
  cuenca: true,
  cuenta: true,
  zonasBalance: true,
});
export const UpdatePuntoMedicionSchema = CreatePuntoMedicionSchema;
type Omitir =
  | "_id"
  | "correctora"
  | "unidadPresion"
  | "medidorResidencial"
  | "medidorResidencialAgua"
  | "medidorElectrico"
  | "scadas"
  | "cliente"
  | "unidadNegocio"
  | "centroOperativo"
  | "localidad2"
  | "subzonaTarifaria"
  | "grupos"
  | "agrupaciones"
  | "cuenca"
  | "cuenta"
  | "zonasBalance";
export interface ICreatePuntoMedicion extends Omit<
  Partial<IPuntoMedicion>,
  Omitir
> {}

export interface IUpdatePuntoMedicion extends Omit<
  Partial<IPuntoMedicion>,
  Omitir
> {}
