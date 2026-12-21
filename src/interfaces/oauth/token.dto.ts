import { z } from "zod";
import { UsuarioSchema } from "../tenant/usuario/schema";
import { CreateClientSchema } from "./client.dto";

/** Método con el que se emitió el token. Ausente = `password`. */
export const MetodoEmisionSchema = z.enum(["password", "entra"]);
export type IMetodoEmision = z.infer<typeof MetodoEmisionSchema>;

export const CreateTokenSchema = z.object({
  accessToken: z.string(),
  accessTokenExpiresAt: z.string().optional(),
  refreshToken: z.string().optional(),
  refreshTokenExpiresAt: z.string().optional(),
  scope: z.union([z.string(), z.array(z.string())]).optional(),
  client: CreateClientSchema,
  user: UsuarioSchema,
  /** `sid` de la sesión de Entra (front-channel logout). Sólo en tokens emitidos con `entra`. */
  sid: z.string().optional(),
  metodoEmision: MetodoEmisionSchema.optional(),
});
export type ICreateToken = z.infer<typeof CreateTokenSchema>;
