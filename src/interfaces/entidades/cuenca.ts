import { z } from "zod";
import { UnidadNegocioSchema } from "../gas/unidadNegocio/schema";

export const CuencaSchema = z
  .object({
    _id: z.string().optional(),
    nombre: z.string().optional(),
    idUnidadNegocio: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "UnidadNegocioSchema" }),
    idCliente: z
      .string()
      .optional()
      .meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    // Virtual
    unidadNegocio: UnidadNegocioSchema.optional().meta({
      "x-populate": {
        ref: "UnidadNegocioSchema",
        localField: "idUnidadNegocio",
        foreignField: "_id",
        justOne: true,
      },
    }),
  })
  .meta({ "x-collection": "cuencas" });
export type ICuenca = z.infer<typeof CuencaSchema>;

const omitir = { _id: true, unidadNegocio: true } as const;

export const CreateCuencaSchema = CuencaSchema.omit(omitir);
export type ICreateCuenca = z.infer<typeof CreateCuencaSchema>;

export const UpdateCuencaSchema = CuencaSchema.omit(omitir);
export type IUpdateCuenca = z.infer<typeof UpdateCuencaSchema>;
