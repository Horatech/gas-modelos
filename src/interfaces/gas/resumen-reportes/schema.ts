import { z } from "zod";
import type { IDeviceInfo } from "../../auxiliares/deviceInfo";
import type { ITenantInfo } from "../../auxiliares/tenentInfo";
import { ValoresResumenReporteSchema } from "./valores reporte/valoresReporte";

export const ResumenReporteSchema = z
  .object({
    _id: z.string().optional(),
    fechaCreacion: z.string().optional().meta({ "x-bson": "date" }),
    // Tentant
    tenant: z.custom<ITenantInfo>().optional().meta({ "x-bson": "mixed" }),
    // Datos del dispositivo
    device: z.custom<IDeviceInfo>().optional().meta({ "x-bson": "mixed" }),
    // Ids de otras entidades que tienen asignado el dispositivo
    idsAsignados: z.array(z.string()).optional(),
    // Datos especificos de acuerdo al tipo de dispositivo
    valores: ValoresResumenReporteSchema.optional().meta({ "x-bson": "mixed" }),
  })
  .meta({ "x-collection": "resumenreportes" });
export type IResumenReporte = z.infer<typeof ResumenReporteSchema>;
