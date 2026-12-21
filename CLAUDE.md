# gas-modelos

Este archivo es corto a propósito: sólo lo que no se ve en el código. La documentación de dominio está en `docs/dispositivos.md` y el historial de cambios hasta 2.65.0 en `docs/historial-de-cambios.md`. Uso y convenciones Zod para consumidores: `README.md`. Quién consume el paquete: `CONSUMIDORES.md`.

## Antes de un PR

Todo tiene que pasar:

```bash
npm run build
node -e "const m = require('./dist/index.js'); if (!Object.keys(m).length) throw new Error('barrel vacío')"
npm run gen:json-schema -- --verbose
npx madge --circular --extensions js dist/interfaces   # 0 esperado
npm test                                               # runner nativo de Node, corre contra dist/
```

Un cambio de contrato también se prueba con el build del consumidor antes de mergear: lo consumen unos 30 servicios de gas como git-dependency y `dist/` lo genera el `prepare` en su `npm install`.

Si `gen:json-schema --verbose` avisa que un schema no serializa, se agrega a `SKIP_SCHEMAS` en `scripts/gen-json-schema.mjs` con el motivo. No se ignora el error.

## Imports

- El uso runtime de un `*Schema` (`.parse()`, `.safeParse()`, `.shape`, `.options`, `createZodDto`) en un backend NestJS se importa desde `'modelos'` (dist), nunca desde `'modelos/src'`. Ya hubo un incidente en prod con ese patrón (`windChillC`, ver el historial, 2026-07-27). `modelos/src` queda para imports sólo de tipos.
- Dentro del paquete, un import de barrel (`from "."`, `from "../entidades"`) que sólo necesita un tipo va como `import type`. Un import de valor evalúa todo el barrel en runtime y puede cerrar un `require` circular real. Por eso los imports internos apuntan directo al archivo.

## De solo tipos a schemas Zod

Desde jul 2026 el paquete compila a JS y exporta valores a propósito (los `*Schema`, `TIPOS_DISPOSITIVOS = TipoDispositivoGasSchema.options`). Los comentarios del código que dicen "ver CLAUDE.md, De solo tipos a schemas Zod" apuntan acá.

Cluster de `IDispositivo`: estos 19 archivos se referencian entre sí: `dispositivo.ts`, `registro.ts`, `punto-medicion.ts`, `dispositivo-externo-nuc.ts`, `correctora.ts`, `cuenta-cliente.ts`, `reporte.ts`, `medidor-residencial.ts`, `medidor-residencial-agua.ts`, `medidor-electrico.ts`, `registro-medidor-electrico.ts`, `unidad-presion.ts`, `valores-reporte/valoresReporte.ts`, `valores-reporte/reporte-inputs-nuc.ts`, `alerta.ts`, `scada.ts`, `config-dispositivo.ts`, `tenant/cliente.model.ts`, `tenant/cliente.dto.ts`.

Entre ellos, el campo populate va como `z.custom<IOtraEntidad>().optional()`, con una interface `IX` escrita a mano en paralelo a `XSchema` y sin `z.infer`. Así el ciclo no llega al declaration emit. Si el populate apunta fuera del cluster, se usa el schema real.

Antes de agregar un populate a uno de estos archivos, hay que confirmar si cierra un ciclo con `npx madge --circular --extensions js dist/interfaces`. Sobre los `.ts` fuente madge da falsos positivos, porque no distingue `import type`.

## Convenciones que el código no dice

- Al tocar un schema, el tipo mantiene su nombre de siempre (`IX = z.infer<typeof XSchema>`), sin casts a mano.
- `z.discriminatedUnion` sólo cuando cada opción tiene un literal propio, como `BloqueAsistenteSchema`. Las demás uniones son heterogéneas y van con `z.union`.
- Los tipos genéricos (`auxiliares/exactly.ts`, `listado.ts`, `queryParams.ts`, `responses.ts`) son interfaces puras, sin schema: no se fuerza un `z.object` genérico.
- `test/predicados.test.mjs` fija los errores que la capa semántica impide (netear energía importada con exportada, sumar Vm con Vb, sumar un odómetro, etc.). Un perfil nuevo en el catálogo de canales queda cubierto por los tests de invariantes.
- Para sumar una división se replica la cadena de "Residencial": dispositivo, entidad medidor por `deveui` y `IPuntoMedicion` con `idMedidor*` + `fechaAsignacionMedidor*` y `division`. El catálogo es `Division` en `src/interfaces/tenant/usuario/permiso.ts`.
