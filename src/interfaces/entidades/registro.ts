import { z } from "zod";
import { ClienteSchema } from "../tenant/cliente.model";
import { CentroOperativoSchema } from "../gas/centroOperativo/schema";
import { UnidadNegocioSchema } from "../gas/unidadNegocio/schema";
import { LocalidadSchema } from "./localidad";
import { GrupoSchema } from "./grupo";
import { CuencaSchema } from "./cuenca";
import { AgrupacionSchema } from "../gas/agrupacion/schema";
import type { ICorrectora } from "./correctora";
import type { IPuntoMedicion } from "./punto-medicion";

// Populates intra-SCC (ICorrectora, IPuntoMedicion) como z.custom: ver
// CLAUDE.md, "De solo tipos a schemas Zod".
export const RegistroSchema = z
  .object({
    _id: z.string().optional(),
    timestamp: z.string().optional().meta({ "x-bson": "date" }),
    corrected: z.number().optional(),
    uncorrected: z.number().optional(),
    presion: z.number().optional(),
    temperatura: z.number().optional(),
    contador: z.number().optional(),
    bateria: z.number().optional(),
    bateriaNUC: z.number().optional(),
    // Valores firmware nuevo
    correctedTotalizado: z.number().optional(),
    uncorrectedTotalizado: z.number().optional(),
    correctedParcializado: z.number().optional(),
    uncorrectedParcializado: z.number().optional(),
    caudalPromedio: z.number().optional(),
    caudalPico: z.number().optional(),
    fpv: z.number().optional(), // Factor de compresibilidad
    horaTruncada: z.boolean().optional().meta({ "x-computed": true }),
    /**
     * El `timestamp` de este registro está corrido +1 h respecto de la etiqueta que
     * reportó el equipo. Sólo lo llevan los registros de correctoras American Meter,
     * que etiquetan la lectura con el INICIO de la hora mientras el resto de los
     * modelos la etiqueta con el CIERRE (por eso el día gas 7:00-6:00 les daba mal).
     *
     * Es el discriminante de convención: un registro sin la marca está en la
     * convención vieja (histórico previo al backfill). Lo usa `/externo` de
     * gas-api-cliente para devolver la etiqueta original en los datos anteriores a
     * la fecha de implementación.
     */
    tsCorrido: z.boolean().optional(),
    //
    numeroSerieCorrectora: z.string().nullable().optional(),
    deveui: z.string().optional(),
    deviceName: z.string().optional(),
    modelo: z.string().optional(),
    //
    idCorrectora: z.string().optional(),
    idPuntoMedicion: z.string().optional(),
    //
    idCliente: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    idUnidadNegocio: z.string().optional(),
    idCentroOperativo: z.string().optional(),
    idLocalidad: z.string().optional(),
    idCuenca: z.string().optional(),
    idsGrupos: z.array(z.string()).optional(),
    idsAgrupaciones: z.array(z.string()).optional(),
    //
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
    localidad: LocalidadSchema.optional().meta({
      "x-populate": {
        ref: "LocalidadSchema",
        localField: "idLocalidad",
        foreignField: "_id",
        justOne: true,
      },
    }),
    cuenca: CuencaSchema.optional().meta({
      "x-populate": {
        ref: "CuencaSchema",
        localField: "idCuenca",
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
    grupos: z
      .array(GrupoSchema)
      .optional()
      .meta({
        "x-populate": {
          ref: "GrupoSchema",
          localField: "idsGrupos",
          foreignField: "_id",
          justOne: false,
        },
      }),
    agrupaciones: z
      .array(AgrupacionSchema)
      .optional()
      .meta({
        "x-populate": {
          ref: "AgrupacionSchema",
          localField: "idsAgrupaciones",
          foreignField: "_id",
          justOne: false,
        },
      }),
  })
  .meta({ "x-collection": "registros" });

/**
 * Interface hand-written (mismo shape que el schema): parte del SCC de
 * IDispositivo, no usa z.infer.
 */
export interface IRegistro {
  _id?: string;
  timestamp?: string;
  corrected?: number;
  uncorrected?: number;
  presion?: number;
  temperatura?: number;
  contador?: number;
  bateria?: number;
  bateriaNUC?: number;
  // Valores firmware nuevo
  correctedTotalizado?: number;
  uncorrectedTotalizado?: number;
  correctedParcializado?: number;
  uncorrectedParcializado?: number;
  caudalPromedio?: number;
  caudalPico?: number;
  fpv?: number; // Factor de compresibilidad
  horaTruncada?: boolean;
  /** Ver `RegistroSchema.tsCorrido`. */
  tsCorrido?: boolean;
  //
  numeroSerieCorrectora?: string | null;
  deveui?: string;
  deviceName?: string;
  modelo?: string;
  //
  idCorrectora?: string;
  idPuntoMedicion?: string;
  //
  idCliente?: string;
  idUnidadNegocio?: string;
  idCentroOperativo?: string;
  idLocalidad?: string;
  idCuenca?: string;
  idsGrupos?: string[];
  idsAgrupaciones?: string[];
  //
  fechaCreacion?: string;

  // Virtuals
  cliente?: import("../tenant/cliente.model").ICliente;
  unidadNegocio?: import("../gas/unidadNegocio/schema").IUnidadNegocio;
  centroOperativo?: import("../gas/centroOperativo/schema").ICentroOperativo;
  localidad?: import("./localidad").ILocalidad;
  cuenca?: import("./cuenca").ICuenca;
  correctora?: ICorrectora;
  puntoMedicion?: IPuntoMedicion;
  grupos?: import("./grupo").IGrupo[];
  agrupaciones?: import("../gas/agrupacion/schema").IAgrupacion[];
}

////// CREATE
export const CreateRegistroSchema = RegistroSchema.omit({
  _id: true,
  cliente: true,
  unidadNegocio: true,
  centroOperativo: true,
  localidad: true,
  cuenca: true,
  correctora: true,
  puntoMedicion: true,
  grupos: true,
  agrupaciones: true,
});
type OmitirCreate =
  | "_id"
  | "cliente"
  | "unidadNegocio"
  | "centroOperativo"
  | "localidad"
  | "cuenca"
  | "correctora"
  | "puntoMedicion"
  | "grupos"
  | "agrupaciones";
export interface ICreateRegistro extends Omit<
  Partial<IRegistro>,
  OmitirCreate
> {}

////// UPDATE
export const UpdateRegistroSchema = CreateRegistroSchema;
type OmitirUpdate =
  | "_id"
  | "cliente"
  | "unidadNegocio"
  | "centroOperativo"
  | "localidad"
  | "cuenca"
  | "correctora"
  | "puntoMedicion"
  | "grupos"
  | "agrupaciones";
export interface IUpdateRegistro extends Omit<
  Partial<IRegistro>,
  OmitirUpdate
> {}
