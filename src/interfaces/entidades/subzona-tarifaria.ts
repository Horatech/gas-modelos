import { z } from "zod";
import { CentroOperativoSchema } from "../gas/centroOperativo/schema";
import { UnidadNegocioSchema } from "../gas/unidadNegocio/schema";
import { DivisionSchema } from "../tenant/usuario/permiso";
import { LocalidadSchema } from "./localidad";

export const SubzonaTarifariaSchema = z
  .object({
    _id: z.string().optional(),
    nombre: z.string().optional(),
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
    // Una SZT agrupa varias Localidades; cada Localidad pertenece a lo sumo a
    // una SZT (unicidad enforced en backend).
    idsLocalidades: z
      .array(z.string())
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "LocalidadSchema" }),
    posicion: z.number().optional(), // para ordenar en las pantallas
    division: DivisionSchema.optional(), // siempre 'Residencial'
    // Populate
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
    localidades: z
      .array(LocalidadSchema)
      .optional()
      .meta({
        "x-populate": {
          ref: "LocalidadSchema",
          localField: "idsLocalidades",
          foreignField: "_id",
          justOne: false,
        },
      }),
  })
  .meta({ "x-collection": "subzonatarifarias" });
export type ISubzonaTarifaria = z.infer<typeof SubzonaTarifariaSchema>;

// CREATE
export const CreateSubzonaTarifariaSchema = SubzonaTarifariaSchema.omit({
  _id: true,
  unidadNegocio: true,
  centroOperativo: true,
  localidades: true,
});
export type ICreateSubzonaTarifaria = z.infer<
  typeof CreateSubzonaTarifariaSchema
>;

// UPDATE
export const UpdateSubzonaTarifariaSchema = SubzonaTarifariaSchema.omit({
  _id: true,
  unidadNegocio: true,
  centroOperativo: true,
  localidades: true,
});
export type IUpdateSubzonaTarifaria = z.infer<
  typeof UpdateSubzonaTarifariaSchema
>;
