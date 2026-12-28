import { z } from "zod";
import { EstadoCorrectoraSchema } from "./estado";
import type { IEstado } from "./estado";
import { UnidadNegocioSchema } from "../gas/unidadNegocio/schema";
import { CentroOperativoSchema } from "../gas/centroOperativo/schema";
import { LocalidadSchema } from "./localidad";
import type { IReporte } from "./reporte";
import type { IAlerta } from "./alerta";
import type { IDispositivo } from "./dispositivo";

// Populates intra-SCC (IReporte, IAlerta, IDispositivo) como z.custom: ver
// CLAUDE.md, "De solo tipos a schemas Zod".
export const UnidadPresionSchema = z.object({
  _id: z.string().optional(),
  fechaCreacion: z.string().optional().meta({ "x-bson": "date" }),
  modelo: z.string().optional(),
  numeroSerie: z.string().nullable().optional(),
  deveui: z.string().nullable().optional(),
  fechaAsignacionDispositivo: z.string().nullable().optional().meta({ "x-bson": "date" }),
  ultimoRegistro: z.custom<IReporte>().optional().meta({ "x-bson": "mixed" }),
  ultimaAlerta: z.custom<IAlerta>().optional().meta({ "x-bson": "mixed" }),
  estadoActual: EstadoCorrectoraSchema.optional(),
  idCliente: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
  idUnidadNegocio: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "UnidadNegocioSchema" }),
  idCentroOperativo: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "CentroOperativoSchema" }),
  idLocalidad: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "LocalidadSchema" }),
  // Populate
  unidadNegocio: UnidadNegocioSchema.optional().meta({ "x-populate": { ref: "UnidadNegocioSchema", localField: "idUnidadNegocio", foreignField: "_id", justOne: true } }),
  centroOperativo: CentroOperativoSchema.optional().meta({ "x-populate": { ref: "CentroOperativoSchema", localField: "idCentroOperativo", foreignField: "_id", justOne: true } }),
  localidad: LocalidadSchema.optional().meta({ "x-populate": { ref: "LocalidadSchema", localField: "idLocalidad", foreignField: "_id", justOne: true } }),
  dispositivo: z.custom<IDispositivo>().optional().meta({ "x-populate": { ref: "DispositivoSchema", localField: "deveui", foreignField: "deveui", justOne: true } }),
}).meta({ "x-collection": "unidadpresions" });

/**
 * Interface hand-written (mismo shape que el schema): parte del SCC de
 * IDispositivo, no usa z.infer.
 */
export interface IUnidadPresion {
  _id?: string;
  fechaCreacion?: string;
  modelo?: string;
  numeroSerie?: string | null;
  deveui?: string | null;
  fechaAsignacionDispositivo?: string | null;
  ultimoRegistro?: IReporte;
  ultimaAlerta?: IAlerta;
  estadoActual?: IEstado;
  idCliente?: string;
  idUnidadNegocio?: string;
  idCentroOperativo?: string;
  idLocalidad?: string;
  unidadNegocio?: import("../gas/unidadNegocio/schema").IUnidadNegocio;
  centroOperativo?: import("../gas/centroOperativo/schema").ICentroOperativo;
  localidad?: import("./localidad").ILocalidad;
  dispositivo?: IDispositivo;
}

////// CREATE
export const CreateUnidadPresionSchema = UnidadPresionSchema.omit({
  _id: true,
  centroOperativo: true,
  localidad: true,
  dispositivo: true,
});
type OmitirCreate =
  | "_id"
  | "unidadDeNegocio"
  | "centroOperativo"
  | "localidad"
  | "dispositivo";
export interface ICreateUnidadPresion
  extends Omit<Partial<IUnidadPresion>, OmitirCreate> {}

////// UPDATE
export const UpdateUnidadPresionSchema = CreateUnidadPresionSchema;
type OmitirUpdate =
  | "_id"
  | "unidadDeNegocio"
  | "centroOperativo"
  | "localidad"
  | "dispositivo";
export interface IUpdateUnidadPresion
  extends Omit<Partial<IUnidadPresion>, OmitirUpdate> {}

/**
 * Unidades que ya usan un número de serie en una unidad de negocio. Sirve para
 * avisar al crear o editar: no impide guardar.
 */
export const NumeroSerieRepetidoSchema = z.object({
  /** Cuántas son, incluidas las que el usuario no puede ver. */
  total: z.number(),
  /** Las que el usuario puede ver. */
  unidades: z.array(
    z.object({
      _id: z.string(),
      numeroSerie: z.string(),
      modelo: z.string().optional(),
      deveui: z.string().nullable().optional(),
    }),
  ),
});
export type INumeroSerieRepetido = z.infer<typeof NumeroSerieRepetidoSchema>;
