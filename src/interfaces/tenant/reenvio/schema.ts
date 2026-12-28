import { z } from "zod";

export const ReenvioSchema = z
  .object({
    _id: z.string().optional(),
    fechaCreacion: z.string().optional().meta({ "x-bson": "date" }),
    // Info
    url: z.string().optional(),
    body: z.string().optional(),
    headers: z.string().optional(),
    params: z.string().optional().meta({ "x-computed": true }),
  })
  .meta({ "x-collection": "reenvios" });
export type IReenvio = z.infer<typeof ReenvioSchema>;
