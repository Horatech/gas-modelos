/**
 * Símbolo de la biblioteca del unifilar: el dibujo de un código de la guía de
 * simbología de Camuzzi (`ERP-MED`, `GEO-IND`…) para un cliente. Los unifilares
 * lo nombran con `data-tipo` y el visor lo dibuja con `<use>`; el dibujo que
 * trae el SVG queda como respaldo.
 *
 * Diseño: `gas-insideht-doc/docs/superpowers/specs/2026-10-06-simbolos-unifilar-design.md`.
 */
import { z } from "zod";

/** Segmentos en mayúscula unidos por guión. Los tipos de fila del tablero (`PE`, `QI`) no califican. */
export const CODIGO_SIMBOLO = /^[A-Z0-9]+(?:-[A-Z0-9]+)+$/;

/** Una caja en la grilla del símbolo (56×36). */
export const CajaSimboloSchema = z.object({
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
});
export type ICajaSimbolo = z.infer<typeof CajaSimboloSchema>;

/**
 * Dónde se conecta un caño, en la grilla 56×36: un punto (`x`, `y`) o un tramo hasta (`x2`, `y2`) por donde
 * puede entrar en cualquier lado (el techo de un recipiente). `id` la nombra (`serpentin-1`, `quemador`).
 */
export const TomaSimboloSchema = z.object({
  id: z.string().optional(),
  x: z.number(),
  y: z.number(),
  x2: z.number().optional(),
  y2: z.number().optional(),
});
export type ITomaSimbolo = z.infer<typeof TomaSimboloSchema>;

/**
 * Dónde termina de verdad el caño que se engancha al símbolo, en la grilla 56×36 sin transformar. `id` nombra el lado
 * (`izq`, `der`, `arriba`, `abajo`) o la toma, si la hay. Las usa el editor para atar los caños al símbolo.
 */
export const EmpalmeSimboloSchema = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
  /** Con `x2`/`y2` es un tramo de (`x`, `y`) a (`x2`, `y2`): la punta del caño puede caer en cualquier lado. */
  x2: z.number().optional(),
  y2: z.number().optional(),
});
export type IEmpalmeSimbolo = z.infer<typeof EmpalmeSimboloSchema>;

export const SimboloSchema = z
  .object({
    _id: z.string().optional(),
    idCliente: z
      .string()
      .meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
    /** Único por cliente; el mismo valor que el `data-tipo` del SVG. */
    codigo: z.string().regex(CODIGO_SIMBOLO),
    nombre: z.string(),
    /** La de la guía: `INST · ESTACIONES`. */
    categoria: z.string().optional(),
    /** El dibujo en la grilla 56×36, sin `<svg>` alrededor. Colores en atributos, sin clases. */
    svg: z.string(),
    /** La parte del dibujo que toca los caños: con ella se encaja el símbolo en el diagrama. */
    cuerpo: CajaSimboloSchema.meta({ "x-bson": "mixed" }),
    /** Las tomas del símbolo; sin ellas, un caño llega al borde del cuerpo. Las usan el conversor y el editor. */
    tomas: z.array(TomaSimboloSchema).optional().meta({ "x-bson": "mixed" }),
    /** Dónde se engancha un caño al símbolo (la punta real del caño, no la toma). Sin empalmes, el símbolo no recibe caños. */
    empalmes: z
      .array(EmpalmeSimboloSchema)
      .optional()
      .meta({ "x-bson": "mixed" }),
    /** Código del símbolo que lo reemplaza: el editor lo oculta de la paleta, pero los unifilares viejos lo siguen dibujando. */
    reemplazadoPor: z.string().regex(CODIGO_SIMBOLO).optional(),
  })
  .meta({ "x-collection": "simbolos" });
export type ISimbolo = z.infer<typeof SimboloSchema>;

export const CreateSimboloSchema = SimboloSchema.omit({ _id: true });
export type ICreateSimbolo = z.infer<typeof CreateSimboloSchema>;

export const UpdateSimboloSchema = SimboloSchema.omit({
  _id: true,
  idCliente: true,
  codigo: true,
}).partial();
export type IUpdateSimbolo = z.infer<typeof UpdateSimboloSchema>;
