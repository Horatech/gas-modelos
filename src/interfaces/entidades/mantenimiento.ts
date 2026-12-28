import { z } from "zod";
import { ClienteSchema } from "../tenant/cliente.model";
import { UsuarioSchema } from "../tenant/usuario/schema";
import { AgrupacionSchema } from "../gas/agrupacion/schema";
import { CentroOperativoSchema } from "../gas/centroOperativo/schema";
import { UnidadNegocioSchema } from "../gas/unidadNegocio/schema";
import { CorrectoraSchema } from "./correctora";
import { DispositivoSchema } from "./dispositivo";
import { LocalidadSchema } from "./localidad";

export const MantenimientoSchema = z
  .object({
    _id: z.string().optional(),
    // Generado
    fechaCreacion: z.string().optional().meta({ "x-bson": "date" }),
    // Input
    fecha: z.string().optional().meta({ "x-bson": "date" }),
    descripcion: z.string().optional(),
    tipo: z.string().optional(),
    idAsignado: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "CorrectoraSchema" }),
    // Tenancy
    idCliente: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    idUsuario: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "UsuarioSchema" }),
    idUnidadDeNegocio: z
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
    idAgrupacion: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "AgrupacionSchema" }),

    // Virtuals
    correctora: CorrectoraSchema.optional().meta({
      "x-populate": {
        ref: "CorrectoraSchema",
        localField: "idAsignado",
        foreignField: "_id",
        justOne: true,
      },
    }),
    dispositivo: DispositivoSchema.optional().meta({
      "x-populate": {
        ref: "DispositivoSchema",
        localField: "idAsignado",
        foreignField: "_id",
        justOne: true,
      },
    }),
    cliente: ClienteSchema.optional().meta({
      "x-populate": {
        ref: "ClienteSchema",
        localField: "idCliente",
        foreignField: "_id",
        justOne: true,
      },
    }),
    usuario: UsuarioSchema.optional().meta({
      "x-populate": {
        ref: "UsuarioSchema",
        localField: "idCliente",
        foreignField: "_id",
        justOne: true,
      },
    }),
    unidadDeNegocio: UnidadNegocioSchema.optional().meta({
      "x-populate": {
        ref: "UnidadNegocioSchema",
        localField: "idUnidadDeNegocio",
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
    agrupacion: AgrupacionSchema.optional().meta({
      "x-populate": {
        ref: "AgrupacionSchema",
        localField: "idAgrupacion",
        foreignField: "_id",
        justOne: true,
      },
    }),
  })
  .meta({ "x-collection": "mantenimientos" });
export type IMantenimiento = z.infer<typeof MantenimientoSchema>;

// CREATE
export const CreateMantenimientoSchema = MantenimientoSchema.omit({
  _id: true,
  correctora: true,
  dispositivo: true,
  cliente: true,
  usuario: true,
  unidadDeNegocio: true,
  centroOperativo: true,
  localidad: true,
  agrupacion: true,
  fechaCreacion: true,
}).extend({
  tipoAsignado: z.enum(["Correctora", "Dispositivo"]).optional(),
});
export type ICreateMantenimiento = z.infer<typeof CreateMantenimientoSchema>;

// UPDATE
export const UpdateMantenimientoSchema = MantenimientoSchema.omit({
  _id: true,
  fechaCreacion: true,
  correctora: true,
  dispositivo: true,
  cliente: true,
  usuario: true,
  unidadDeNegocio: true,
  centroOperativo: true,
  localidad: true,
  agrupacion: true,
}).extend({
  tipoAsignado: z.enum(["Correctora", "Dispositivo"]).optional(),
});
export type IUpdateMantenimiento = z.infer<typeof UpdateMantenimientoSchema>;
