import { z } from 'zod';
import { CoordenadasSchema, ICoordenadas } from '../auxiliares/coordenadas';
import { CentroOperativoSchema } from '../gas/centroOperativo/schema';
import { UnidadNegocioSchema } from '../gas/unidadNegocio/schema';
import { EstadoCorrectoraSchema } from './estado';
import type { IEstado } from './estado';
import { CuencaSchema } from './cuenca';
import { GrupoSchema } from './grupo';
import { LocalidadSchema } from './localidad';
import type { IDispositivo } from './dispositivo';
import type { IRegistroMedidorElectrico } from './registro-medidor-electrico';

// Populates intra-SCC (IDispositivo, IRegistroMedidorElectrico) como
// z.custom: ver CLAUDE.md, "De solo tipos a schemas Zod".
export const MedidorElectricoSchema = z.object({
  _id: z.string().optional(),
  deveui: z.string().optional().meta({ "x-setter": "lowercase" }),
  fechaAsignacionDispositivo: z.string().nullable().optional().meta({ "x-bson": "date" }),
  deviceName: z.string().optional(),
  fechaCreacion: z.string().optional().meta({ "x-bson": "date" }),
  serial: z.string().optional(),
  identificacion: z.string().optional(),
  modelo: z.string().optional(),
  ultimoReporte: z.custom<IRegistroMedidorElectrico>().optional().meta({ "x-bson": "mixed" }),
  estadoActual: EstadoCorrectoraSchema.optional(),
  energiaExterna: z.boolean().optional(),
  lecturasOk: z.number().optional(),
  lecturasFail: z.number().optional(),
  ubicacionGps: CoordenadasSchema.optional().meta({ "x-bson": "mixed" }),
  direccion: z.string().optional(),
  idLocalidad: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "LocalidadSchema" }),
  nombre: z.string().optional(),
  descripcion: z.string().optional(),
  idCliente: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
  idUnidadNegocio: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "UnidadNegocioSchema" }),
  idCentroOperativo: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "CentroOperativoSchema" }),
  idCuenca: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "CuencaSchema" }),
  idsGrupos: z.array(z.string()).optional().meta({ "x-bson": "objectId", "x-ref": "GrupoSchema" }),
  // Populate
  unidadNegocio: UnidadNegocioSchema.optional().meta({ "x-populate": { ref: "UnidadNegocioSchema", localField: "idUnidadNegocio", foreignField: "_id", justOne: true } }),
  centroOperativo: CentroOperativoSchema.optional().meta({ "x-populate": { ref: "CentroOperativoSchema", localField: "idCentroOperativo", foreignField: "_id", justOne: true } }),
  localidad: LocalidadSchema.optional().meta({ "x-populate": { ref: "LocalidadSchema", localField: "idLocalidad", foreignField: "_id", justOne: true } }),
  cuenca: CuencaSchema.optional().meta({ "x-populate": { ref: "CuencaSchema", localField: "idCuenca", foreignField: "_id", justOne: true } }),
  grupos: z.array(GrupoSchema).optional().meta({ "x-populate": { ref: "GrupoSchema", localField: "idsGrupos", foreignField: "_id", justOne: false } }),
  dispositivo: z.custom<IDispositivo>().optional().meta({ "x-populate": { ref: "DispositivoSchema", localField: "deveui", foreignField: "deveui", justOne: true } }),
}).meta({ "x-collection": "medidorelectricos" });

/**
 * Interface hand-written (mismo shape que el schema): parte del SCC de
 * IDispositivo, no usa z.infer.
 */
export interface IMedidorElectrico {
  _id?: string;
  deveui?: string;
  fechaAsignacionDispositivo?: string | null;
  deviceName?: string;
  fechaCreacion?: string;
  serial?: string;
  identificacion?: string;
  modelo?: string;
  ultimoReporte?: IRegistroMedidorElectrico;
  estadoActual?: IEstado;
  energiaExterna?: boolean;
  lecturasOk?: number;
  lecturasFail?: number;
  ubicacionGps?: ICoordenadas;
  direccion?: string;
  idLocalidad?: string;
  nombre?: string;
  descripcion?: string;
  idCliente?: string;
  idUnidadNegocio?: string;
  idCentroOperativo?: string;
  idCuenca?: string;
  idsGrupos?: string[];
  unidadNegocio?: import('../gas/unidadNegocio/schema').IUnidadNegocio;
  centroOperativo?: import('../gas/centroOperativo/schema').ICentroOperativo;
  localidad?: import('./localidad').ILocalidad;
  cuenca?: import('./cuenca').ICuenca;
  grupos?: import('./grupo').IGrupo[];
  dispositivo?: IDispositivo;
}

////// CREATE
export const CreateMedidorElectricoSchema = MedidorElectricoSchema.omit({
  _id: true,
  unidadNegocio: true,
  centroOperativo: true,
  localidad: true,
  cuenca: true,
  grupos: true,
  dispositivo: true,
});
type OmitirCreate =
  | '_id'
  | 'unidadNegocio'
  | 'centroOperativo'
  | 'localidad'
  | 'cuenca'
  | 'grupos'
  | 'dispositivo';
export interface ICreateMedidorElectrico extends Omit<
  Partial<IMedidorElectrico>,
  OmitirCreate
> {}

////// UPDATE
export const UpdateMedidorElectricoSchema = CreateMedidorElectricoSchema;
type OmitirUpdate =
  | '_id'
  | 'unidadNegocio'
  | 'centroOperativo'
  | 'localidad'
  | 'cuenca'
  | 'grupos'
  | 'dispositivo';
export interface IUpdateMedidorElectrico extends Omit<
  Partial<IMedidorElectrico>,
  OmitirUpdate
> {}
