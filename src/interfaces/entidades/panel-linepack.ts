/**
 * Panel de linepack: el orden y el agrupamiento con que se muestran los tramos,
 * como el widget del Operation Hub de Camuzzi (Sistema → Gasoducto TGS /
 * Subsistemas → tramos y derivaciones).
 *
 * Un documento por cliente. **El orden es el del array**: no hay campo `orden`
 * en `Sistema` ni en `TramoLinepack` porque el OH tiene filas que no existen en
 * la base (sistemas sin modelo, tramos que Aquiom no publica), grupos que no
 * están en ningún modelo, y títulos y `asset` que no siempre coinciden con el
 * código de Aquiom. Sale del `config.json` del widget (importado desde
 * gas-api-cliente) y se reordena a mano desde gas-web-cliente.
 */

import { z } from "zod";

/** Un extremo de la fila, como lo nombra el OH. */
export const ExtremoPanelLinepackSchema = z.object({
  /** `PM122 Cab. Gasoducto Cordillerano`. */
  nombre: z.string(),
  /** `presion-inicial` / `presion-final` del config del OH. */
  tag: z.string().optional(),
});
export type IExtremoPanelLinepack = z.infer<typeof ExtremoPanelLinepackSchema>;

/** Una fila del panel: un tramo del OH. */
export const FilaPanelLinepackSchema = z.object({
  /** `Tramo CORD-001`. */
  titulo: z.string(),
  /** `PM122 Cab. Gasoducto Cordillerano - PM267 GNC Huincul`. */
  nombre: z.string(),
  /** El tramo de Aquiom (`assetId`). Sin él, Aquiom no lo publica y la fila va con S/D. */
  asset: z.string().optional(),
  /** Partir el `nombre` del OH en ` - `. */
  inicio: ExtremoPanelLinepackSchema.optional(),
  fin: ExtremoPanelLinepackSchema.optional(),
  /** El OH tiene el inicio y el fin al revés que Aquiom. Se calcula al importar. */
  invertido: z.boolean().optional(),
});
export type IFilaPanelLinepack = z.infer<typeof FilaPanelLinepackSchema>;

export const DerivacionPanelLinepackSchema = z.object({
  nombre: z.string(),
  tramos: z.array(FilaPanelLinepackSchema),
});
export type IDerivacionPanelLinepack = z.infer<
  typeof DerivacionPanelLinepackSchema
>;

export const SubsistemaPanelLinepackSchema = z.object({
  nombre: z.string(),
  tramos: z.array(FilaPanelLinepackSchema),
  derivaciones: z.array(DerivacionPanelLinepackSchema),
});
export type ISubsistemaPanelLinepack = z.infer<
  typeof SubsistemaPanelLinepackSchema
>;

export const SistemaPanelLinepackSchema = z.object({
  nombre: z.string(),
  /** El `id` del sistema en la red de Aquiom; sin él, el OH no tiene modelo. */
  id: z.string().optional(),
  /** El gasoducto troncal de TGS. */
  troncal: z.array(FilaPanelLinepackSchema),
  subsistemas: z.array(SubsistemaPanelLinepackSchema),
});
export type ISistemaPanelLinepack = z.infer<typeof SistemaPanelLinepackSchema>;

export const OrigenPanelLinepackSchema = z.enum(["oh", "manual"]);
export type OrigenPanelLinepack = z.infer<typeof OrigenPanelLinepackSchema>;

export const PanelLinepackSchema = z.object({
  _id: z.string().optional(),
  /** Clave única. */
  idCliente: z.string().meta({ "x-bson": "objectId", "x-ref": "ClienteSchema" }),
  sistemas: z.array(SistemaPanelLinepackSchema).meta({ "x-bson": "mixed" }),
  /** `oh` mientras sea lo importado; `manual` desde el primer reordenamiento a mano. */
  origen: OrigenPanelLinepackSchema,
  /** De qué `config.json` del OH salió. */
  fuenteOh: z
    .object({ version: z.string().optional(), fecha: z.string().optional() })
    .optional().meta({ "x-bson": "mixed" }),
  idUsuario: z.string().optional().meta({ "x-bson": "objectId", "x-ref": "UsuarioSchema" }),
  fechaActualizacion: z.string().optional(),
}).meta({ "x-collection": "panellinepacks" });
export type IPanelLinepack = z.infer<typeof PanelLinepackSchema>;

export const CreatePanelLinepackSchema = PanelLinepackSchema.omit({
  _id: true,
});
export type ICreatePanelLinepack = z.infer<typeof CreatePanelLinepackSchema>;

export const UpdatePanelLinepackSchema = PanelLinepackSchema.omit({
  _id: true,
  idCliente: true,
}).partial();
export type IUpdatePanelLinepack = z.infer<typeof UpdatePanelLinepackSchema>;

/** Vista previa de importar el `config.json` del OH (no guarda). */
export const VistaPreviaPanelLinepackSchema = z.object({
  panel: PanelLinepackSchema.omit({ _id: true, idCliente: true }),
  /** Filas sin `asset`: Aquiom no las publica o el mapeo no las encontró. */
  sinAsset: z.array(FilaPanelLinepackSchema),
  /** Filas en que el OH tiene inicio y fin al revés que Aquiom. */
  invertidas: z.array(FilaPanelLinepackSchema),
  /** Filas con un extremo que no se puede resolver (p. ej. nodo virtual sin PM). */
  sinDato: z.array(FilaPanelLinepackSchema),
  /** Tramos de Aquiom que el config no ubica (`asset`). */
  sinUbicar: z.array(z.string()),
});
export type IVistaPreviaPanelLinepack = z.infer<
  typeof VistaPreviaPanelLinepackSchema
>;

/** Lo mínimo que `ordenarRed` necesita de un tramo de la red de Aquiom. */
export interface ITramoParaOrdenar {
  asset_id: string;
  codigo?: string;
  origen?: string;
  destino?: string;
}
export interface IRedParaOrdenar {
  sistemas: {
    id: string;
    nombre: string;
    subsistemas: { nombre: string; tramos: ITramoParaOrdenar[] }[];
  }[];
}

/** Un sistema listo para mostrar: el del panel más los tramos «sin ubicar». */
export interface ISistemaOrdenadoLinepack extends ISistemaPanelLinepack {
  /** Tramos de Aquiom que el panel no ubica, en el orden de Aquiom. */
  otros: IFilaPanelLinepack[];
  /** `false` si el sistema no está en el panel (va con el orden de Aquiom). */
  enPanel: boolean;
}

const filaDeAquiom = (t: ITramoParaOrdenar): IFilaPanelLinepack => ({
  titulo: `Tramo ${t.codigo ?? t.asset_id}`,
  nombre:
    t.origen && t.destino ? `${t.origen} - ${t.destino}` : t.codigo ?? t.asset_id,
  asset: t.asset_id,
});

const assetsDe = (s: ISistemaPanelLinepack): Set<string> => {
  const filas = [
    ...s.troncal,
    ...s.subsistemas.flatMap((ss) => [
      ...ss.tramos,
      ...ss.derivaciones.flatMap((d) => d.tramos),
    ]),
  ];
  return new Set(filas.flatMap((f) => (f.asset ? [f.asset] : [])));
};

/**
 * El árbol a mostrar: el panel configurado, y lo que Aquiom publica y el panel
 * no ubica no se pierde.
 * - Sistema del panel: sus filas tal cual; los tramos de Aquiom que no están
 *   van a `otros`, en el orden de Aquiom.
 * - Sistema de Aquiom que no está en el panel: después de los configurados, en
 *   el orden de Aquiom (subsistemas → tramos), sin troncal.
 * - Sin panel: todo con el orden de Aquiom.
 * - Fila del panel sin tramo en Aquiom: queda (la vista la muestra con S/D).
 */
export function ordenarRed(
  panel: { sistemas: ISistemaPanelLinepack[] } | null | undefined,
  red: IRedParaOrdenar | null | undefined,
): ISistemaOrdenadoLinepack[] {
  const delPanel = panel?.sistemas ?? [];
  const sistemasRed = red?.sistemas ?? [];
  const enRed = new Map(sistemasRed.map((s) => [s.id, s]));
  const salida: ISistemaOrdenadoLinepack[] = delPanel.map((s) => {
    const r = s.id ? enRed.get(s.id) : undefined;
    const ubicados = assetsDe(s);
    const otros = (r?.subsistemas ?? [])
      .flatMap((ss) => ss.tramos)
      .filter((t) => !ubicados.has(t.asset_id))
      .map(filaDeAquiom);
    return { ...s, otros, enPanel: true };
  });
  const idsPanel = new Set(delPanel.flatMap((s) => (s.id ? [s.id] : [])));
  for (const r of sistemasRed) {
    if (idsPanel.has(r.id)) continue;
    salida.push({
      nombre: r.nombre,
      id: r.id,
      troncal: [],
      subsistemas: r.subsistemas.map((ss) => ({
        nombre: ss.nombre,
        tramos: ss.tramos.map(filaDeAquiom),
        derivaciones: [],
      })),
      otros: [],
      enPanel: false,
    });
  }
  return salida;
}
