import { z } from "zod";
import { CentroOperativoSchema } from "../gas/centroOperativo/schema";
import { UnidadNegocioSchema } from "../gas/unidadNegocio/schema";
import { ClienteSchema } from "../tenant/cliente.model";

export const KmzSchema = z
  .object({
    _id: z.string().optional(),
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
    nombre: z.string().optional(),
    urlKmz: z.string().optional(),
    // GeoJSON pre-convertido del KMZ, generado por la API al momento del
    // upload y subido a GCS igual que urlKmz. Opcional: KMZs anteriores a
    // esta feature no lo tienen y el frontend cae al parseo client-side.
    urlGeoJson: z.string().optional(),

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
  })
  .meta({ "x-collection": "kmzs" });
export type IKmz = z.infer<typeof KmzSchema>;

export const CreateKmzSchema = KmzSchema.omit({
  _id: true,
  cliente: true,
  unidadNegocio: true,
  centroOperativo: true,
});
export type ICreateKmz = z.infer<typeof CreateKmzSchema>;

export const UpdateKmzSchema = KmzSchema.omit({
  _id: true,
  cliente: true,
  unidadNegocio: true,
  centroOperativo: true,
  idCliente: true,
});
export type IUpdateKmz = z.infer<typeof UpdateKmzSchema>;
