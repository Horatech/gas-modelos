import { z } from "zod";
import { UsuarioSchema } from "../tenant/usuario/schema";
import { MetodoEmisionSchema } from "./token.dto";
import { ClientSchema } from "./client.model";

export const TokenSchema = z
  .object({
    accessToken: z.string().optional(),
    accessTokenExpiresAt: z.string().optional().meta({ "x-bson": "date" }),
    refreshToken: z.string().optional(),
    refreshTokenExpiresAt: z.string().optional().meta({ "x-bson": "date" }),
    scope: z.union([z.string(), z.array(z.string())]).optional(),
    client: ClientSchema.optional(),
    user: UsuarioSchema.optional().meta({ "x-bson": "mixed" }),
    /** `sid` de la sesión de Entra (front-channel logout). Sólo en tokens emitidos con `entra`. */
    sid: z.string().optional(),
    metodoEmision: MetodoEmisionSchema.optional(),
  })
  .meta({ "x-collection": "tokens" });
export type IToken = z.infer<typeof TokenSchema>;
