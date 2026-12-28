import { z } from "zod";
import { CentroOperativoSchema } from "../gas/centroOperativo/schema";
import { UnidadNegocioSchema } from "../gas/unidadNegocio/schema";
import { DivisionSchema } from "../tenant/usuario/permiso";

export const GrupoSchema = z
  .object({
    _id: z.string().optional(),
    nombre: z.string().optional(),
    idCliente: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    idUnidadNegocio: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "UnidadNegocioSchema" }),
    idCentroOperativo: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "CentroOperativoSchema" }),
    posicion: z.number().optional(), // para ordenar en las pantallas
    division: DivisionSchema.optional(),
    // Populate
    unidadNegocio: UnidadNegocioSchema.optional().meta({
      "x-populate": { ref: "UnidadNegocioSchema", localField: "idUnidadNegocio", foreignField: "_id", justOne: true },
    }),
    centroOperativo: CentroOperativoSchema.optional().meta({
      "x-populate": {
        ref: "CentroOperativoSchema",
        localField: "idCentroOperativo",
        foreignField: "_id",
        justOne: true,
      },
    }),
  })
  .meta({ "x-collection": "grupos" });
export type IGrupo = z.infer<typeof GrupoSchema>;

const omitir = { _id: true, unidadNegocio: true, centroOperativo: true } as const;

export const CreateGrupoSchema = GrupoSchema.omit(omitir);
export type ICreateGrupo = z.infer<typeof CreateGrupoSchema>;

export const UpdateGrupoSchema = GrupoSchema.omit(omitir);
export type IUpdateGrupo = z.infer<typeof UpdateGrupoSchema>;
