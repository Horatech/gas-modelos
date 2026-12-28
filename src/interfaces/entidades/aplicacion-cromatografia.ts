import { z } from "zod";
import { UnidadNegocioSchema } from "../gas/unidadNegocio/schema";
import { CorrectoraSchema } from "./correctora";
import { CromatografiaSchema } from "./cromatografia";
import { CuencaSchema } from "./cuenca";

export const AplicacionCromatografiaSchema = z.object({
  _id: z.string().optional(),
  aplicada: z.boolean().optional(),
  idCromatografia: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "CromatografiaSchema" }),
  idCorrectora: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "CorrectoraSchema" }),
  numeroSerieCorrectora: z.string().nullable().optional().meta({ "x-ref": "CorrectoraSchema" }),
  fechaCreacion: z.string().optional().meta({ "x-bson": "date" }),
  //
  idCliente: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
  idUnidadNegocio: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "UnidadNegocioSchema" }),
  idCuenca: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "CuencaSchema" }),
  // Virtual
  correctora: CorrectoraSchema.optional().meta({ "x-populate": { ref: "CorrectoraSchema", localField: "idCorrectora", foreignField: "_id", justOne: true } }),
  cromatografia: CromatografiaSchema.optional().meta({ "x-populate": { ref: "CromatografiaSchema", localField: "idCromatografia", foreignField: "_id", justOne: true } }),
  unidadNegocio: UnidadNegocioSchema.optional().meta({ "x-populate": { ref: "UnidadNegocioSchema", localField: "idUnidadNegocio", foreignField: "_id", justOne: true } }),
  cuenca: CuencaSchema.optional().meta({ "x-populate": { ref: "CuencaSchema", localField: "idCuenca", foreignField: "_id", justOne: true } }),
}).meta({ "x-collection": "aplicacioncromatografias" });
export type IAplicacionCromatografia = z.infer<typeof AplicacionCromatografiaSchema>;

const omitir = {
  _id: true,
  fechaCreacion: true,
  correctora: true,
  cromatografia: true,
  unidadNegocio: true,
  cuenca: true,
} as const;

export const CreateAplicacionCromatografiaSchema =
  AplicacionCromatografiaSchema.omit(omitir);
export type ICreateAplicacionCromatografia = z.infer<
  typeof CreateAplicacionCromatografiaSchema
>;

export const UpdateAplicacionCromatografiaSchema =
  AplicacionCromatografiaSchema.omit(omitir);
export type IUpdateAplicacionCromatografia = z.infer<
  typeof UpdateAplicacionCromatografiaSchema
>;
