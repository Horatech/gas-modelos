/**
 * Valor que el proveedor calcula de un PM virtual (colección `valoresVirtuales`).
 * Una fila por punto, señal y instante; gas-datos la upsertea al sincronizar.
 */

import { z } from "zod";

export const ValorVirtualSchema = z
  .object({
    _id: z.string().optional(),
    idCliente: z
      .string()
      .meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    idPuntoMedicion: z.string(),
    senal: z.enum(["P_ENTRADA", "P_SALIDA"]),
    ts: z.string().meta({ "x-bson": "date" }),
    valor: z.number().nullable().optional(),
    calidad: z.string().nullable().optional(),
  })
  .meta({ "x-collection": "valorvirtuals" });
export type IValorVirtual = z.infer<typeof ValorVirtualSchema>;

export const CreateValorVirtualSchema = ValorVirtualSchema.omit({ _id: true });
export type ICreateValorVirtual = z.infer<typeof CreateValorVirtualSchema>;
