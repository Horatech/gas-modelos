import { z } from "zod";
import { ClienteSchema } from "../tenant/cliente.model";
import { DispositivoSchema } from "./dispositivo";
import {
  FirmwareSchema,
  TipoDispositivoFirmwareSchema,
  VersionHardwareSchema,
} from "./firmware";

export const FirmwarePorEntidadSchema = z.object({
  _id: z.string().optional(),
  idCliente: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
  idDispositivo: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "DispositivoSchema" }),
  idFirmware: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "FirmwareSchema" }),
  tipo: TipoDispositivoFirmwareSchema.optional(),
  versionHardware: VersionHardwareSchema.optional(),
  fechaCreacion: z.string().optional().meta({ "x-bson": "date" }),
  version: z.string().optional(),
  // Populate
  cliente: ClienteSchema.optional().meta({ "x-populate": { ref: "ClienteSchema", localField: "idCliente", foreignField: "_id", justOne: true } }),
  dispositivo: DispositivoSchema.optional().meta({ "x-populate": { ref: "DispositivoSchema", localField: "idDispositivo", foreignField: "_id", justOne: true } }),
  firmware: FirmwareSchema.optional().meta({ "x-populate": { ref: "FirmwareSchema", localField: "idFirmware", foreignField: "_id", justOne: true } }),
}).meta({ "x-collection": "firmwareporentidads" });
export type IFirmwarePorEntidad = z.infer<typeof FirmwarePorEntidadSchema>;

// CREATE / UPDATE
const omitir = {
  _id: true,
  cliente: true,
  dispositivo: true,
  firmware: true,
  fechaCreacion: true,
} as const;

export const CreateFirmwarePorEntidadSchema = FirmwarePorEntidadSchema.omit(omitir);
export type ICreateFirmwarePorEntidad = z.infer<typeof CreateFirmwarePorEntidadSchema>;

export const UpdateFirmwarePorEntidadSchema = FirmwarePorEntidadSchema.omit(omitir);
export type IUpdateFirmwarePorEntidad = z.infer<typeof UpdateFirmwarePorEntidadSchema>;
