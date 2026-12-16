# gas-modelos

Repositorio de modelos TypeScript compartidos para el sistema INSIDEht.

## Descripción

Este paquete contiene las interfaces TypeScript que definen el modelo de datos centralizado del sistema. Se importa como paquete NPM en todos los componentes del sistema (backend y frontend).

## Estructura

```
src/
├── interfaces/
│   ├── entidades/
│   │   ├── config-dispositivo.ts      # Configuración de dispositivos (NUC, NSP, Veribox, SCADA)
│   │   ├── dispositivo.ts             # Entidad principal de dispositivo
│   │   ├── mensajes-nuc/
│   │   │   └── mensajes-nuc.ts        # Mensajes de comunicación con NUC (SET/GET)
│   │   └── ...
│   └── ...
```

## Uso

Este paquete es un repositorio de **solo interfaces TypeScript**. No tiene proceso de compilación ni build.

Los proyectos que lo consumen lo importan directamente:
- `gas-nuc4g` (Backend NestJS)
- `gas-datos` (Backend NestJS)
- `gas-web-cliente` (Frontend Angular)
- `gas-web-admin` (Frontend Angular)

## Importante para Claude Code

Este paquete **tiene build**: los schemas Zod son la fuente de verdad y los tipos TS se
infieren (`z.infer`). `dist/` no se versiona (`.gitignore`); se genera con
`npm run build` (`tsc`) — el hook `prepare` lo corre automático cuando un consumidor hace
`npm install`/`npm ci` sobre esta git-dependency.

### De "solo tipos" a schemas Zod (jul 2026)

Hasta jul 2026 este paquete era interfaces TS puras sin build ni runtime deps, y la
regla de oro era "nunca exportar un valor runtime" — ver el incidente de `windChillC`
más abajo. Esa regla **ya no aplica tal cual**: ahora el paquete SÍ compila a JS real y
SÍ tiene una dependencia runtime (`zod`), y exportar valores (`XSchema`, arrays como
`TIPOS_DISPOSITIVOS`) es intencional y seguro — `dist/index.js` existe y es resoluble
por `require`/`import` en los consumidores (verificado: `require('./dist/index.js')`
expone 445 exports reales sin `MODULE_NOT_FOUND`).

⚠️ **Regla más estricta que en el repo hermano `gestion-modelos`**: cualquier uso
runtime de un `*Schema` (`.parse()`, `.safeParse()`, `.shape`, `.options`,
`createZodDto(...)`) en un backend NestJS debe importarse desde el entrypoint
compilado **`'modelos'`** (dist), **nunca desde `'modelos/src'`**. `modelos/src` queda
reservado para imports que son y seguirán siendo solo-tipo. Motivo: este paquete ya
tuvo el incidente real de `windChillC` con exactamente ese patrón, y la infraestructura
de build de los ~30 consumidores de `gas` es esencialmente idéntica a la de
`gestion-modelos` (mismo `nest build`, mismo `tsconfig`) — no hay motivo para asumir que
acá `modelos/src` se comporte mejor para valores runtime.

Lo que sigue siendo delicado, y cambia de forma:

- **Imports de barrel (`from "."`, `from "../entidades"`, `from "../gas"`, etc.) que
  solo necesitan un tipo deben ser `import type`.** Antes esto era irrelevante porque TS
  borraba todo; ahora un import de valor sin `type` hacia un barrel fuerza la
  evaluación de TODO ese barrel en runtime, incluidos los archivos del SCC de
  `IDispositivo` (ver abajo), lo que puede generar `require` circulares reales. Todos
  los imports de barrel se reemplazaron por imports directos al archivo específico
  durante la migración de jul 2026 — mantener esa disciplina en cambios nuevos.
- **El cluster de `IDispositivo`** — `dispositivo.ts`, `registro.ts`,
  `punto-medicion.ts`, `dispositivo-externo-nuc.ts`, `correctora.ts`,
  `cuenta-cliente.ts`, `reporte.ts`, `medidor-residencial.ts`,
  `medidor-residencial-agua.ts`, `medidor-electrico.ts`, `registro-medidor-electrico.ts`,
  `unidad-presion.ts`, `valores-reporte/valoresReporte.ts`,
  `valores-reporte/reporte-inputs-nuc.ts`, `alerta.ts`, `scada.ts`,
  `config-dispositivo.ts`, `tenant/cliente.model.ts`, `tenant/cliente.dto.ts` (19
  archivos) — NO usan el schema real del otro lado cuando se referencian ENTRE SÍ:
  usan una interface hand-written en paralelo al schema (`IX`, mismo shape que
  `XSchema`, sin `z.infer` para no arrastrar el ciclo al declaration emit) y, en el
  campo populate, `z.custom<IOtraEntidad>().optional()` (solo type-level, sin
  validación runtime de ese campo). Si el populate apunta a algo FUERA del cluster (ej.
  `ICliente` si no formara parte, `IUnidadNegocio`, `ILocalidad`, `IGrupo`, `ICuenca`),
  usa el schema real. Antes de agregar un campo populate nuevo a cualquiera de estos 19
  archivos, confirmar con `npx madge --circular --extensions ts src/interfaces` (o,
  mejor, contra `dist/` compilado: `npx madge --circular --extensions js dist/interfaces`
  — el único chequeo 100% confiable, porque madge no distingue `import type` de imports
  reales y sobre el `.ts` fuente reporta falsos positivos) si el destino cierra un
  ciclo real; si lo hace, seguir el patrón `z.custom`, si no, usar el schema real.
- Al agregar/tocar un schema: mantener el nombre del tipo (`IX`) igual al de siempre vía
  `z.infer<typeof XSchema>`, no castear tipos a mano.
- `npm run build && npm run gen:json-schema` deben pasar sin error antes de mergear.
  `npm run gen:json-schema -- --verbose` avisa si algún schema nuevo no serializa
  (agregarlo a `SKIP_SCHEMAS` en `scripts/gen-json-schema.mjs` documentando el motivo,
  no ignorar el error).
- Convenciones Zod v4: `z.object`/`z.union`/`z.enum` (API canónica; casi todas las
  uniones son heterogéneas sin discriminante limpio. `z.discriminatedUnion` sólo cuando
  cada opción tiene un literal propio, como `BloqueAsistenteSchema`). NO usar `z.nativeEnum` ni `.passthrough()/.strict()/.strip()` deprecados.
  Modo `strip` por defecto (interop Mongoose). Ids/fechas como `z.string()` plano.
- `TIPOS_DISPOSITIVOS` (`auxiliares/tipoDispositivo.ts`) ahora es
  `TipoDispositivoGasSchema.options` — fuente única de verdad, ya sin la restricción
  histórica de "no puede tener consumidores".
- Tipos genéricos (`auxiliares/exactly.ts`, `listado.ts`, `queryParams.ts`,
  `responses.ts`) quedan como interfaces TS puras, sin schema asociado — no forzar un
  `z.object` genérico para "cualquier T".

Verificación previa a un PR (todas deben pasar):

```bash
npm run build
node -e "const m = require('./dist/index.js'); if (!Object.keys(m).length) throw new Error('barrel vacío')"
npm run gen:json-schema -- --verbose
npx madge --circular --extensions js dist/interfaces   # 0 esperado
npm test                                               # runner nativo de Node, sin deps
```

### Tests (`npm test`)

Runner **nativo de Node** (`node --test test/*.test.mjs`), a propósito **sin jest ni
ninguna dependencia nueva**. Corre contra `dist/`, que es el entrypoint que consumen
los servicios NestJS — no contra `src/`, así que `npm run build` va primero (el script
ya lo encadena).

`test/predicados.test.mjs` fija los seis errores que la capa semántica existe para
impedir (netear energía importada con exportada, sumar Vm con Vb, sumar un odómetro,
sumar la demanda máxima, sumar una banda tarifaria con su total, agregar puntos con rol
de red distinto) más los invariantes del catálogo de canales. Si se agrega un perfil al
catálogo, los tests de invariantes lo validan solos.

## Dispositivos soportados

### NUC4G (Network Unit Concentrator 4G)
- Versión original: NUC-04-R35
- Versión v2.0: NUC-2 con soporte GPIO (2 entradas digitales + 1 salida digital)

**Interfaces relevantes:**
- `IConfigDispositivoNUC4G` - Configuración del dispositivo
- `ISetConfiguracionV2` - Mensaje de configuración desde servidor
- `IGetConfiguracionV2` - Solicitud de configuración desde NUC
- `ISetReporteV3` - Reporte de registros
- `ISetReporteGpio` - Reporte de estados GPIO
- `ISetAlertaGpio` - Alerta de entrada digital

### NSP4G
Dispositivo de telemetría con soporte de 3 números de teléfono para alertas SMS.

### Veribox
Dispositivo de medición con configuración de APN y teléfono.

### SCADA
Tags de telemetría con límites configurables.

### NME (Medidor Eléctrico)
Medidor inteligente de energía sobre ESP32-S3 que lee un medidor HEXING HXE34K-S por
RS-485 y reporta por LoRaWAN (AU915, Clase C, OTAA con **JoinEUI = DevEUI**). Pertenece
a la división `"Medidores Eléctricos"`. Protocolo y formato de uplinks en
`/INTEGRACION_LORAWAN_NUBE.md` (raíz del sistema). Energías en Wh/varh **acumuladas**
(little-endian, epoch UTC); el backend calcula los deltas.

**Interfaces relevantes:**
- `IMedidorElectrico` (`medidor-electrico.ts`) - Entidad del medidor
- `IRegistroMedidorElectrico` (`registro-medidor-electrico.ts`) - Registro horario (serie
  temporal; colección propia, upsert por `deveui` + `timestamp`)
- `IDispositivoNme` (`configs-dispositivo/dispositivoNme.ts`) - Config del dispositivo
- `tipoDispositivo = "NME"` en `TipoDispositivoGas`

## Divisiones y modelo Punto de Medición

El catálogo de divisiones es el type `Division` en
`src/interfaces/tenant/usuario/permiso.ts`. Cada permiso de usuario pertenece a una
división y el filtrado por división se aplica en `gas-api-cliente`.

Patrón de cada división: un **dispositivo** (`IDispositivo`, distinguido por
`tipoDispositivo`) se vincula por `deveui` a una **entidad medidor** (p. ej.
`IMedidorResidencial`, `IMedidorElectrico`), que a su vez se asocia a un
`IPuntoMedicion` mediante un campo `idMedidor*` + `fechaAsignacionMedidor*`, y el punto
lleva el campo `division`. Para sumar una división nueva se replica esta cadena
(ver división "Residencial" como espejo).

## Convenciones

### Tipos de Entrada Digital (NUC v2.0)
```typescript
export type TipoEntradaDigital = "CONTADOR" | "FLAG" | "ALERTA" | "EN_DESUSO";
```

- **CONTADOR**: Cuenta pulsos (entero 32-bit)
- **FLAG**: Booleano que se activa con un pulso
- **ALERTA**: Genera alerta inmediata por 4G + SMS
- **EN_DESUSO**: Entrada deshabilitada

### Formatos de Teléfono
- Formato internacional: `+54XXXXXXXXXXX` (13 caracteres)
- Se valida en frontend con regex: `/^\+54\d{10}$/`
- En firmware: `SIZE_TEL_STANDARD = 13`

## Cambios recientes

### 2026-12-16 - Agua y electricidad graficables; capacidad `graficos` (2.65.0)

GPE-201, etapa 1 de la fase 2 de GPE-196 (matriz en Multica Docs: «Asistente: paridad de agua y electricidad con gas —
matriz»). Aditivo salvo la capacidad `graficos`, que ahora reciben más usuarios. Lo consumen gas-datos y
gas-api-cliente (etapa 2), gas-web-cliente, gas-mcp y gas-asistente (etapa 3).

- `PERFIL_RESIDENCIAL_AGUA` (`reportes/ResidencialAgua#…`), leído por el medidor asignado al punto y **todo en m³**:
  `consumoDiario` (`CANAL_CONSUMO_DIARIO_AGUA`, día calendario, el número de la vista "Por día" del detalle del
  medidor) y `consumoAcumulado` (`CANAL_CONSUMO_ACUMULADO_AGUA`, el odómetro). Ningún selector es un campo: lo resuelve
  gas-datos según el equipo.
- `PERFIL_NME` suma los canales que se grafican, con nombre propio en `descripcion`: `kwhExportada`, `kvarhImportada`
  (alias de los campos en Wh/varh), `demandaMaxImportadaKW` / `demandaMaxExportadaKW` (la demanda en kW: gas-datos
  divide el campo en W) y `kwhImportadaMes` (energía importada desde el inicio del mes calendario, `cumulative`). La
  `descripcion` de `kwhImportada` pasa a «Energía activa importada».
- `CANALES_GRAFICABLES` suma `Residencial Agua` (consumo diario) y `Medidores Eléctricos` (energía activa importada y
  exportada en kWh, reactiva en kvarh, demanda máxima importada y exportada en kW). El nombre corto del link a
  Gráficos (último tramo del selector) no se repite dentro de una división (lo fija el test).
- `CANALES_ULTIMO_VALOR`: el último valor de un punto donde no es el último dato de sus graficables. Agua: el
  acumulado en m³. Electricidad: la energía importada del mes en curso. Las divisiones que no están siguen igual.
- Conjunto (UN, CO, Localidad): `PERFIL_AMBITO_AGUA` (`consumoAgua`, m³; `cantidadMedidoresAgua`) y
  `PERFIL_AMBITO_ELECTRICO` (`kwhImportada`, `kwhExportada`, kWh; `cantidadMedidoresElectricos`), la suma diaria de
  los puntos del ámbito. Sin demanda: el pico de un conjunto no es la suma de los picos. Entran en `CANALES_AMBITO`
  (`POST /ambitos/series`). `CANALES_AMBITO_GRAFICABLES` **no cambia** (sigue sólo gas, que el árbol de Gráficos
  ofrece a todos); los graficables por división van en `CANALES_AMBITO_POR_DIVISION`.
- `PedidoSeriesPuntoSchema` y `PedidoSeriesAmbitoSchema` suman `agrupacion` (`AgrupacionSerieSchema`:
  `periodo-facturacion`, un valor por período del ciclo de facturación de la división). `PedidoSeriesAmbitoSchema`
  suma `desfaseMin` (corte del día de agua y electricidad; sin él, día gas como hasta ahora).
- `SeriesPuntoSchema` y `SeriesAmbitoSchema` suman `estimados` por serie (`EstimadosSerieSchema`): los baldes cuyo
  valor sale de repartir un parcial que cubre varios días (agua sin reporte, hueco del medidor eléctrico), con el mismo
  timestamp que en `serie.puntos`.
- Capacidad `graficos`: suma `Residencial`, `Residencial Agua` y `Medidores Eléctricos`.

⚠️ `graficos` cambia al subir el pin, aunque el backend todavía no sirva las series nuevas: gas-mcp registra `grafico`
e `historico` para usuarios sólo de Residencial, agua o electricidad, y el portal les muestra Gráficos. Subir el pin
de gas-mcp y gas-web-cliente recién con la etapa 2 desplegada.
⚠️ gas-datos con el pin nuevo y sin la etapa 2: `serie-ambito` lee los canales de ámbito de agua y electricidad del
resumen diario por Localidad, donde no existen, y devuelve series vacías. `/series-punto` descarta los eléctricos
(origen `registromedidorelectricos` sin lector) y busca los de agua como campo de `reportes`, sin resultado.
⚠️ gas-web-cliente: `arbol.ts` y `bloque-registros.component.ts` traducen unidades UCUM con su tabla; suman `kW`,
`kW.h` y `kvar.h`. gas-mcp (`UNIDADES_UCUM`), lo mismo.

### 2026-12-15 - Mando de la válvula Valtek: contrato, auditoría y permiso (2.64.0)

GPE-61, etapa 1 (diseño en Multica Docs: «Válvula Valtek: mando desde INSIDEht — diseño»). Primera escritura de un
valor de proceso en el iFIX; hasta acá el canal sólo escribía límites. Aditivo: todavía no lo consume nadie.

- `canal-scada.ts`:
  - `subjectsCanalScada(inst).mando` = `scada.v1.cmd.<inst>.mando` (petición/respuesta, fuera de stream).
  - `ComandoMandoScadaSchema`: `comandoId`, `tag`, `valor: boolean`, `emitidoTs`, `venceTs`, `origen: "USUARIO"`
    (literal: un mando no sale por la reconciliación) y `usuario` (`UsuarioMandoScadaSchema`: `id`, `nombre`).
  - `EstadoAceptacionScada` suma `TAG_NO_HABILITADO` (tag fuera de la lista blanca local del adaptador).
  - `ResultadoComandoScada.resultado` suma `MANDO_EN_CURSO` (el tag ya estaba en `true` al leerlo antes de escribir;
    no se escribió). En un mando, `valorLeido` es `1`/`0`.
- `entidades/comando-scada.ts` (hoja; importa sólo `canal-scada.ts`): `IComandoScada`, un documento por comando, es la
  auditoría del mando. `accion` (`ABRIR_10` | `CERRAR_10`), `aperturaPrevia`/`aperturaEsperada`/`aperturaFinal`,
  `estado` (`PENDIENTE`, `RECHAZADO`, `ERROR`, `APLICADO`, `CONFIRMADO`, `DESVIO`, `SIN_CONFIRMAR`), aceptación,
  resultado, `statusCode` y fecha de cada paso. Helpers: `aperturaEsperadaMando(previa, accion)` (± 10 entre 0 y 100)
  y `comandoScadaAbierto(estado)` (`PENDIENTE` o `APLICADO`: mientras haya uno, la válvula no acepta otro mando).
- `UsuarioSchema.operaValvulas`: ve y usa los botones de mando. Sin excepción para el administrador global.

⚠️ gas-datos al subir el pin: colección nueva de `IComandoScada` y `@Prop` de `operaValvulas` en `usuarios`.
⚠️ Quien tenga un `Record<EstadoAceptacionScada, …>` o un `switch` exhaustivo sobre `resultado` tiene que sumar los
valores nuevos.
⚠️ Orden de despliegue: gas-api-integraciones antes que gas-opcua-externo. Integraciones parsea la aceptación
(`comandos.service.ts`) y el resultado (`eventos.service.ts`) con estos schemas, y con el pin viejo rechazaría
`TAG_NO_HABILITADO` o `MANDO_EN_CURSO`.

### 2026-12-14 - El asistente propone el Excel del factor de carga (2.63.0)

P85 etapa E5. `PedidoExportacionSchema` (bloque `exportacion`) suma `factor-carga`: `factorCarga` es el pedido de
`POST /factor-carga/conjunto` con `desde` y `hasta` obligatorios; el front lo lanza por `POST /exportaciones`.
`describirExportacion` lo cuenta con su período en días gas.

### 2026-12-14 - Exportación del factor de carga por conjuntos (2.62.0)

P85 etapa E3. `TipoExportJobSchema` suma `factor-carga` y `CrearExportRequestSchema.factorCarga` lleva el pedido
(`PedidoFactorCargaConjuntoSchema`, el mismo de `POST /factor-carga/conjunto`). Debió entrar en 2.61.0 y quedó afuera.

### 2026-12-14 - Factor de carga por conjuntos: pedido y respuesta (2.61.0)

P85 etapa E3 (plan gas-insideht-doc `docs/superpowers/plans/2026-12-04-factor-carga-agregado.md` §5). Aditivo.

- `entidades/factor-carga-conjunto.ts` (hoja, sólo importa zod):
  - `NivelAmbitoFcSchema` (UN, CO, subzona, localidad, grupo, agrupación, sistema, cuenca) y `CAMPO_AMBITO_FC`, el
    campo del punto de cada nivel (`idsGrupos` e `idsAgrupaciones` son arrays).
  - `PedidoFactorCargaConjuntoSchema`: el de gas-api-cliente, con un `ambito` o `idsPuntos` (uno de los dos), período
    en días gas inclusive, `coberturaMinima`, `baseGradosDia` (10–24) y `desglose`.
    `PedidoFactorCargaConjuntoDatosSchema`: el de gas-datos, con los puntos ya recortados al alcance.
  - `IFactorCargaConjunto`: FC con pico coincidente, pico, medio por medidor, panel, diversidad, distribución de FC
    individuales, cobertura estacional, clima (grados-día vs normal y firma térmica), serie diaria, mensual e `hijos`
    (sin series).

### 2026-12-14 - Términos del FC en el punto y consumo diario por punto (2.60.0)

P85 etapas E1/E2. `IPuntoMedicion` suma `consumoMaximo`, `consumoPromedio`, `diasComputados`,
`primerDiaFactorCarga` y `ultimoDiaFactorCarga` (los escribe el cron del FC de gas-datos).
`entidades/consumo-diario-punto.ts`: `IConsumoDiarioPunto`, el documento de `consumodiariopuntos` (un día gas por
punto Residencial, `consumo` ≥ 0, `completo` = 24 registros o más, `origen` parcial u odómetro).

### 2026-12-11 - Ventana del resumen anual: null la borra (2.59.1)

`IConfigCliente.resumenAnual` acepta `null` (= sin resumen, como ausente). gas-admin hace merge shallow de `config`
(`{ ...guardada, ...body }`): una clave ausente conserva la ventana guardada, así que gas-web-admin manda `null` para
borrarla. `estadoVentanaResumenAnual(null)` ya daba `sin`.

### 2026-12-11 - Resumen anual del usuario en el asistente (2.59.0)

Paso A del plan gas-insideht-doc `docs/superpowers/plans/2026-12-11-resumen-anual-implementacion.md` (diseño:
`2026-12-11-resumen-anual-usuario.md`). Aditivo: todavía no lo consume nadie.

- `entidades/resumen-anual.ts` (hoja, sólo importa zod: la web lo importa por ruta):
  - `VentanaResumenAnualSchema` (`anio`, `desde`, `hasta` en días de Argentina, inclusive) y
    `estadoVentanaResumenAnual(ventana, ahora)` → `sin` | `antes` | `abierta` | `despues`. Abierta: el chat vacío
    sugiere `preguntaResumenAnual(anio)` («¿Cómo fue mi 2026?»). De `desde` en adelante el resumen sale si se pide.
  - `diaArgentina(ahora)` y `DiaArgentinaSchema` ('AAAA-MM-DD' que exista). UTC−3 fijo, como las tareas.
  - `ResumenAnualSchema` (`IResumenAnual`), la respuesta de `GET /asistente/resumen-anual` de gas-api-cliente:
    `{ disponible: false }` o `variante` (`personal` | `mixta` | `novedades`), `cuentaDesde`, `hasta` y `tarjetas`
    (`TarjetaResumenAnualSchema`: una sola forma para web, Android e iOS; la portada primero, sin repetir).
  - `MARCA_ASISTENTE` (`{asistente}`) y `conNombreAsistente(texto, nombre)`: los textos no llevan el nombre del
    asistente, que es de cada cliente. Uno genérico («Asistente») o vacío se escribe «el asistente»
    («El asistente» al empezar una oración).
- `IConfigCliente.resumenAnual`: la ventana por cliente. Ausente = sin resumen.
- `BloqueResumenAnualSchema` (`tipo: "resumen-anual"`, `anio`) en `BloqueAsistenteSchema` y
  `TIPOS_BLOQUE_ASISTENTE`. No trae cifras: el front las pide al endpoint.
- `IConsultaAsistente.mejora` (`MejoraValoracionAsistenteSchema`: `frase`, `fecha` del día en prod, `ref`): la mejora
  que respondió a un 👎. Va aparte de `valoracion` porque votar de nuevo la reemplaza entera (`$set` en gas-datos).
  `CreateConsultaAsistenteSchema` la omite.

⚠️ gas-datos al subir el pin: `ConsultaAsistente` implementa `Exactly<IConsultaAsistente>` y necesita
`@Prop({ type: Object }) mejora`, o no compila. `config` del cliente es `Object`: sin `@Prop()` nuevo.
⚠️ gas-web-cliente al subir el pin: `TIPOS: Record<TipoBloqueAsistente, string>` (`bloque-marco.component.ts`)
necesita la etiqueta de `resumen-anual`, o no compila.
⚠️ gas-web-admin arma `config` desde el form con claves fijas: `resumenAnual` tiene que ser control del form o guardar
un cliente lo borra.
⚠️ gas-asistente copia la lista de tipos de bloque (`contexto.mjs`, `TIPOS_BLOQUE`): sumar `resumen-anual`.

### 2026-12-04 - Espejo de Aquiom (2.57.0)

- `AquiomRespuestaSchema` y `AquiomValorSchema` (`entidades/aquiom.ts`): las respuestas de la API de Aquiom que guarda
  gas-api-cliente y los valores de cada señal de tramo. `ts` de `aquiomValores` es el comienzo de la hora, como lo
  rotula Aquiom (no el fin, como `valoresVirtuales`).

### 2026-12-04 - Editor de unifilares por usuario (2.56.0)

- `UsuarioSchema.editaUnifilares`: el editor de unifilares lo usa quien tenga la bandera (y el módulo `navegacion`),
  sea cual sea su rol; antes, sólo el administrador global. Se prende desde gas-web-admin.

⚠️ gas-datos al subir el pin: `usuarios` necesita el `@Prop` de `editaUnifilares`.

### 2026-11-24 - Próxima corrida de una tarea `consulta` (2.46.0)

- `proximaEjecucionConsultaTareaAsistente(consulta, despuesDe, anterior?)`: con `cadaMin`, la primera ya y después de a
  `cadaMin` desde la anterior, sin ráfaga si se atrasó; con `horas` ("HH:mm" de Argentina), la primera de esas horas
  después de `despuesDe`. Argentina en UTC−3 fijo (sin horario de verano desde 2009). La usan gas-api-cliente al
  crear y gas-cron después de cada corrida.

### 2026-11-20 - Bloque `tarea`: la propuesta de una tarea en la charla (2.45.0)

- `BloqueTareaSchema` (`tipo: "tarea"`) en `BloqueAsistenteSchema` y `TIPOS_BLOQUE_ASISTENTE`: `pedido` (la regla,
  sin `origen` ni `idConversacion`, que pone el front al confirmar), `descripcion` (de `describirTareaAsistente`) y
  `ultimoDato`. No ejecuta nada: el front muestra "Confirmar" y recién ahí hace el `POST /tareas-asistente`.
- `ReglaPedidoTareaAsistenteSchema`: el pedido sin `origen` ni `idConversacion`, con las mismas reglas por tipo.
- `CanalAsistenteSchema` pasa de `consulta-asistente.ts` a `tarea-asistente.ts` (mismo export desde el índice), para que
  `bloque-asistente.ts` use `tarea-asistente.ts` sin import circular.

### 2026-11-20 - Tareas programadas del asistente (`tarea-asistente.ts`, `consulta-asistente.ts`, cliente y usuario)

Plan: gas-insideht-doc `docs/superpowers/plans/2026-11-02-tareas-programadas.md` (§ 4). Aditivo: todavía no lo
consume nadie.

- `TareaAsistenteSchema` (`ITareaAsistente`): tipo `umbral` | `reporte` | `consulta`, estado (`activa`, `pausada`,
  `cumplida`, `vencida`, `cancelada`, `error`), `desde`/`hasta`, la variable (`scada`, `unidadPresion` o `correctora`),
  la regla del tipo, `idConversacion` (la charla donde caen los avisos), `origen` y lo del evaluador
  (`proximaEjecucion`, `umbralCumplido`, `ultimoDisparo`, `ultimaEvaluacion`). Sin refine, para poder hacer `omit`:
  las reglas por tipo están en `problemasTareaAsistente`.
- `PedidoTareaAsistenteSchema`: lo que manda el front al crear (con las reglas por tipo). `UpdateTareaAsistenteSchema`:
  sólo estado y lo del evaluador; la regla no se edita.
- Funciones compartidas: `describirTareaAsistente` (el texto que ve el usuario lo arma el código, nunca el LLM; hora
  de Argentina y coma decimal), `vigenciaTareaAsistenteValida` (≤ `MAX_VIGENCIA_TAREA_ASISTENTE_HORAS`, 48),
  `menorSeparacionHorasMin`, `intervaloConsultaEfectivoMin` (usuario → cliente → 60) y `consultaRespetaIntervalo`.
- `ultimoValorTareaAsistente(variable, doc)`: el último valor y la hora del dato según la fuente (forma del documento
  en Redis/gas-datos); `CAMPOS_CORRECTORA_TAREA_ASISTENTE` (presión absoluta, temperatura, caudales) con su unidad.
  Tope: `MAX_TAREAS_ASISTENTE_POR_USUARIO` (10, cuentan `ESTADOS_TAREA_ASISTENTE_VIGENTE`).
- `IConsultaAsistente.origen` (`usuario` | `tarea`; ausente = `usuario`) y `tarea` (`idTarea`, `evento`, `valores`):
  cada aviso de una tarea queda como consulta de su charla y es el registro de resultados.
- `AsistenteClienteSchema.intervaloConsultaMin`; `UsuarioSchema.intervaloConsultaMin` y `verTareasCliente`.

⚠️ gas-datos al subir el pin: colección nueva `tareasAsistente`; `consultasAsistente` necesita `@Prop` de `origen`
y `tarea` (y los inputs del POST tienen que aceptarlos, `forbidNonWhitelisted`); `usuarios` necesita los dos campos
nuevos.

### 2026-11-25 - Límites de linepack por nodo `ACTIVO.SEÑAL` y juego por defecto (`umbral-linepack.ts`, 2.49.0)

Plan: gas-insideht-doc `docs/superpowers/plans/2026-11-25-linepack-tercera-vuelta.md` (T2 y T3, decisiones 34, 36 y
37). **Cambio que rompe**: gas-datos implementa la interfaz con `Exactly`, así que su modelo y sus inputs cambian al
subir el pin.

- La clave pasa a ser `nodo` (`ACTIVO.SEÑAL`, el nodo de la red de linepack) con `idCliente`; `idPuntoMedicion`
  queda opcional, como dato del nodo. La entrada y la salida de una estación son dos nodos.
- `porDefecto` (`DefectoUmbralLinepackSchema`): `lo`/`lolo`/`hi`/`hihi` en bar, `origen` (`csv` o `proveedor`) y
  `fecha`. Los `lo`/`lolo`/`hi`/`hihi` de la fila son el juego propio; cada límite vale el propio si está y, si no, el
  por defecto. Con sólo el juego por defecto, los propios y `unidad` pueden faltar.
- `ValoresUmbralLinepackSchema` (el body del `PUT`) no cambia; un `null` ahí es "volver al valor por defecto".

### 2026-11-19 - Límites de linepack: vuelven HI y HIHI por nodo (`umbral-linepack.ts`)

Spec: gas-insideht-doc `docs/superpowers/specs/2026-11-19-linepack-limites-nodo-segmentos-design.md` (§ 6.1,
decisiones 3, 18 y 21). **Cambio que rompe**: gas-datos implementa la interfaz con `Exactly`, así que su modelo y sus
inputs suman los dos campos al subir el pin.

- `UmbralLinepackSchema` y `ValoresUmbralLinepackSchema` suman `hi` (máximo) y `hihi` (máximo crítico), por nodo,
  nullable como `lo` y `lolo`. Son opcionales: el cálculo completo sólo pide LO y LOLO.
- `umbralesEnOrden`: `lolo ≤ lo < hi ≤ hihi` entre los presentes (cada par que está, en ese orden; entre un inferior
  y un superior, estricto).
- Por arriba no hay linepack máximo: gas-api-cliente compara HI/HIHI con la presión de cada extremo del tramo.

### 2026-11-19 - Límites de linepack por nodo (`umbral-linepack.ts`)

Spec: gas-insideht-doc `docs/superpowers/specs/2026-11-19-linepack-limites-nodo-segmentos-design.md` (§ 2.1).
Reemplaza el diseño por extremo de tramo del 13-nov. **Cambio que rompe**: los consumidores que usan la forma vieja
(gas-datos, gas-api-cliente, gas-web-cliente) cambian en su PR al subir el pin.

- `UmbralLinepackSchema`: **una fila por punto de medición** (`idPuntoMedicion`), no por `codigoTramo` + `extremo`.
  Un nodo compartido por varios tramos tiene un solo límite. El de un nodo virtual no se guarda (lo calcula
  gas-api-cliente con la fórmula del nodo); la limitadora sí lleva fila, sobre su punto virtual.
- Sólo **LO y LOLO**: se van `hi` y `hihi`. `ValoresUmbralLinepackSchema` valida `lolo ≤ lo`, ninguno negativo.
- Se van `ExtremoLinepackSchema`, `evaluarExtremo` y `peorEstadoUmbral`: el color sale del linepack del tramo contra
  su mínimo y su crítico, y lo calcula gas-api-cliente. Quedan `EstadoUmbral` y `convertirPresion`.

⚠️ gas-datos: el modelo cambia de campos y el índice único pasa a `{ idCliente, idPuntoMedicion }`. El índice viejo
`idCliente_1_codigoTramo_1_extremo_1` (único) existe en `gas_production` y `gas_test` y choca con la clave nueva: se
borra a mano al desplegar, junto con la fila de TEST (prod tiene 0 filas, verificado el 19-nov).

### 2026-11-19 - Alertas ignoradas por equipo SML / WRC / MRA (`configs-dispositivo/dispositivoSml.ts`)

Equipos que en campo reportan una alarma de forma permanente aunque midan bien (típico: "Falla de medición" en
WRC/SML-4G). Desde gas-web-admin se marcan, uno por uno o en masa, los tipos a ignorar.

- `IDispositivoSml.alertasIgnoradas` (`config.alertasIgnoradas`): gas-sml cierra la abierta de esos tipos y no
  abre nuevas (Hac y WRC; SindCon no abre alertas).
- `TIPOS_ALERTA_IGNORABLES_SML` / `TipoAlertaIgnorableSmlSchema`: sólo lo que reporta el equipo. "Sin Reportar" no
  se ignora. Enum propio (`satisfies readonly ITipoAlerta[]`) y no un valor tomado de `alerta.ts`, que es del SCC.
- `ActualizarAlertasIgnoradasSchema` (`POST /dispositivos/alertas-ignoradas` de gas-datos, vía gas-admin): `ids`,
  `tipos`, `modo` (`reemplazar` | `agregar` | `quitar`). Además de la config, cierra en el momento las abiertas y
  corrige `tiposAlertaActivos`/`estado` del punto y `estadoActual` del medidor (cerrar una alerta no recalcula nada,
  y un WRC reporta una vez por día). → `ResultadoAlertasIgnoradasSchema`.

No requiere `@Prop()` en gas-datos: `config` es `@Prop({ type: Object })`.

### 2026-11-18 - Re-anclaje del acumulado residencial por lectura del dial (`medidor-residencial*.ts`, `vinculacion.ts`)

Una lectura del dial con fecha posterior a la instalación, sobre un medidor que ya tiene lectura inicial, dejaba
de ser "lectura de control" (no cambiaba nada) y pasa a **re-anclar** el acumulado desde su fecha: desde ahí
`consumoCorregido = lectura + (odómetro − odómetro del equipo en esa fecha)`; antes, nada cambia. Caso: equipo mal
instalado que perdió pulsos (medidor 7100470, ~15 m³ por debajo del dial).

- `IMedidorResidencial*.fechaAnclaje`: desde cuándo valen las anclas denormalizadas. Ausente = la instalación.
  La ingesta usa el camino rápido sólo si el bloque cae entero desde ahí, y confirma el baseline `provisorio` en
  ese instante.
- `cambio-lectura` con `fechaVigencia` posterior al inicio del tramo **parte el tramo** (gas-sml `armarTramos`);
  igual al inicio, corrige el ancla como antes. Los eventos viejos siguen leyéndose igual.
- `RecalcularAcumuladoMedidorSchema` (`POST /reportes/recalcular-acumulado-medidor` de gas-datos): reescribe
  `consumoCorregido` de los reportes del medidor desde el ancla. **Excepción explícita** a la regla de
  2026-09-08 de no reescribir el histórico, decidida el 18-nov.

⚠️ `fechaAnclaje` necesita `@Prop({ type: Date })` en los dos modelos de medidor de gas-datos.

### 2026-11-12 - Consumo residencial por ámbito como serie (`perfil-lectura.ts`, `serie-ambito.ts`, `grafico-personalizado.ts`)

Plan: gas-insideht-doc `docs/superpowers/plans/2026-11-12-consumo-por-ambito-en-graficos.md`. Aditivo: todavía no lo
consume nadie.

- `PERFIL_AMBITO` (origen `resumendiariolocalidads`, el rollup diario de gas-datos): `consumoResidencial` (`volumen`,
  `delta`, `m3`, diario) y `cantidadMedidoresResidenciales` (cuántos medidores entraron en la suma del día). No son de
  un punto: se piden por Localidad, Centro Operativo o Unidad de Negocio, y el de un ámbito mayor es la suma de sus
  Localidades. `CANAL_CONSUMO_RESIDENCIAL`, `CANAL_MEDIDORES_RESIDENCIALES`, `CANALES_AMBITO`, `esCanalAmbito`.
- **El consumo es una acumulación: los días se suman, nunca se promedian** (`aggDe` = `sum`; `grupoDePromedio` no le da
  grupo). `CANALES_AMBITO_GRAFICABLES` sólo trae el consumo: los medidores acompañan en una tabla, no en el gráfico.
- `serie-ambito.ts`: `PedidoSeriesAmbitoSchema` (`POST /ambitos/series`, 1 a 20 `{canal, ambito}`) →
  `SeriesAmbitoSchema` (misma serie que SCADA, un valor por día gas). `NivelAmbitoSerieSchema` suma `UnidadNegocio` a
  los dos niveles del clima.
- `SeriePresetSchema.ambito` pasa de `AmbitoClimaSchema` a `AmbitoSerieSchema` (acepta Unidad de Negocio); un canal de
  clima con Unidad de Negocio se rechaza, como antes.

No requiere `@Prop()` en gas-datos: `series` del preset es `[Object]`. gas-api-cliente necesita el pin nuevo para
aceptar un preset con el canal o con ámbito de Unidad de Negocio.

### 2026-11-12 - Canal de la consulta al asistente (`consulta-asistente.ts`)

`CanalAsistenteSchema` (`web` | `android` | `ios`) e `IConsultaAsistente.canal`, opcional: desde dónde se preguntó.
Fuera de la web el asistente responde con otro formato y otras herramientas. ⚠️ `consultasAsistente` en gas-datos lleva
su `@Prop()` y el alta lo acepta (gas-datos #296); gas-api-cliente lo registra (#298).

### 2026-11-12 - Promedio entre puntos (`clasificacion-punto.ts`, `perfil-lectura.ts`)

`grupoDePromedio(descriptor, clasificacion?, referenciaDeclarada?)` → `{ clave, faltaClasificacion }`: los valores de
puntos con la misma `clave` se promedian entre sí; `null` no entra en ningún promedio. Sólo instantáneos de proceso.
La **temperatura del gas** se promedia entre todos los puntos (`registros/NUC#temperatura` pasa a
`agregableEntreDispositivos: true`); la **presión**, con las de la misma referencia y el mismo nivel de red (sin nivel
no entra; la referencia es la declarada para el equipo o la por defecto del canal; los roles no se exigen).
`faltaClasificacion` avisa que faltó nivel, referencia declarada o roles. No reemplaza a `sumable()` ni a
`mismoGrupoDeAgregacion()`, que son para sumar. Primer consumidor: gas-mcp `historico_conjunto`.

### 2026-11-06 - Bombeo es saneamiento (`COMMODITY_POR_TIPO.UC300`, `COMMODITY_POR_DIVISION["Estaciones de Bombeo"]`)

Santa Bárbara vende agua **y saneamiento**: la estación de bombeo (UC300) es saneamiento, no agua potable. La
tabla decía `agua`. Efecto: un cliente que declara sólo `agua` no tiene la división Estaciones de Bombeo; con
`saneamiento` sí.

### 2026-11-06 - Capacidades por cliente y usuario: `commodities`, módulos normalizados y resolver (`tenant/capacidades.ts`)

Por qué: no existía "qué es el cliente". La vertical se infería de `tiposDispositivo` con
tablas copiadas en cada repo (portal, admin, MCP), y el MCP del asistente ni la miraba: un
administrador global de una distribuidora de gas veía herramientas de agua. Los módulos
vivían con dos nombres (`config.moduloClima` en el cliente, `modulos.clima` en el usuario)
y sumar uno tocaba cinco repos.

- **`ICliente.commodities: Commodity[]`** (`ClienteSchema`, `CreateClienteSchema`): qué vende
  el cliente, **declarado por el admin**. Sin declarar, `commoditiesDe` lo deriva de
  `tiposDispositivo` con `COMMODITY_POR_TIPO`; SCADA no deriva nada, hay que declararlo.
- **`ModuloSchema`** (`tenant/modulo.ts`, hoja): navegacion, linepack, clima, red,
  clasificacion, coberturaLorawan, topologia. **Sinóptico se retira** (`ModuloSinopticoSchema`
  y `config.moduloSinoptico` ya no existen: los diagramas viven en la vista operativa).
- **`IConfigCliente.modulos`** (`ModulosClienteSchema`, una llave por módulo con `{ activo,
  verMetricas? }`) reemplaza a `moduloNavegacion`…`moduloTopologia`, que **quedan** hasta que
  todos los consumidores lean el campo nuevo: `moduloActivoEnCliente` mira primero
  `modulos.<m>` y si no está, el campo viejo. El admin escribe el nuevo.
- **`IUsuario.modulos`** pasa a tener las llaves del enum (suma `coberturaLorawan` y
  `topologia`). Tanto este como `ModulosClienteSchema` son `z.object` con las llaves
  explícitas y no `z.partialRecord`: `partialRecord` con llaves de enum **rechaza** una llave
  desconocida, y acá hace falta strip (Mongoose). El test fija que las llaves sean las del enum.
- **`tenant/capacidades.ts`**: `TIPOS_POR_DIVISION` (la tabla del portal, más SCADA por nombre
  y Dispositivo Externo NUC con NUC), `COMMODITY_POR_TIPO`, `COMMODITY_POR_DIVISION`,
  `divisionesDelCliente`, `veDivision`, `tieneModulo`, `CATALOGO_CAPACIDADES` y el resolver
  **`capacidadesDe(usuario, cliente = usuario.cliente): Set<Capacidad>`**. Regla central: **un
  permiso sin división vale para las divisiones del cliente, no para todas las que existen**
  (es lo que el portal ya hacía y lo que casi todos los usuarios fuera de Camuzzi usan).
  Sólo importa valores de hojas; del cliente, el usuario y el permiso toma tipos.
- **División no se toca.** Sigue siendo el eje de permisos tal cual (los 9 valores, con lo
  desprolijo que tiene: commodity colada en Residencial Agua y Medidores Eléctricos, SCADA
  partida en dos). La commodity va en el cliente.

Consumidores previstos: gas-mcp (registro de tools por `capacidadesDe`), gas-api-cliente
(`ModuloGuard` → capacidades), gas-web-cliente y gas-web-admin (gates de menú y selector de
divisiones/módulos). Plan: `gas/ANALISIS-CAPACIDADES-CLIENTE-USUARIO.md`.

### 2026-11-05 - Nivel de red desde el GIS del cliente; presión absoluta de la correctora

`OrigenClasificacionSchema` suma **`gis-cliente`**: el nivel de red de una correctora que está en una estación del GIS
(`INodoRed`, a pocos metros) sale de `presionSuministro` / `presionRegulada` de esa estación, según el lado donde mide
la correctora. Aditivo.

`registros/NUC#presion` pasa de `referencia: "manometrica"` a **`"absoluta"`**: la correctora informa la presión
absoluta con la que corrige el volumen; SCADA, NSP y Veribox informan relativa. Medido en producción el 4-nov: del lado
regulado de las ERP del GIS, la correctora mide una mediana de +1,1 bar sobre la regulada (Proser, Corus, Dresser2) y
NSP/Veribox, 0. No es universal (hay correctoras con mínimos por debajo de 1 bar). Es metadato: ningún consumidor lee
`referencia` todavía, así que no cambia ningún número.

Por qué: con la presión medida y los umbrales NAG-100, una estación regulada a 4 bar (98 en el GIS de Camuzzi, el borde
MEDIA/ALTA) quedaba en ALTA. El nivel sale del GIS; la medición sólo decide el lado.

⚠️ gas-web-cliente tiene `Record<OrigenClasificacion, string>` (`modulos/clasificacion/etiquetas.ts`): al subir de
versión hay que darle nombre a `gis-cliente` o no compila. gas-datos guarda `clasificacion` como objeto: sin `@Prop()`
nuevo.

### 2026-11-05 - La presión promedio del linepack no es un canal (`perfil-lectura.ts`)

`PRESION_PROMEDIO` sale de `PERFIL_LINEPACK.campos`: es sólo el paso intermedio de `LINEPACK = k × (P. promedio + P
atm)` y no se muestra en ningún lado. `CANALES_LINEPACK` queda en `LINEPACK`, `P_INICIO` y `P_FIN`; el gráfico
personalizado ya no la ofrece y `PedidoSeriesLinepackSchema` / `SeriePresetSchema` la rechazan. Verificado el
5-nov: ningún preset guardado la usa (`graficospersonalizados` de `gas_production` y `gas_test`).

⚠️ gas-api-cliente la sigue calculando para el linepack, pero deja de devolverla en el histórico del tramo.

### 2026-11-05 - Valoración de las respuestas del asistente (`consulta-asistente.ts`)

Las manitos 👍/👎 al pie de cada respuesta del chat, para revisar después qué esperaba el usuario y qué recibió.
Aditivo: todavía no lo consume nadie.

- `IConsultaAsistente.valoracion` (`ValoracionAsistenteSchema`): `voto` (`positivo` | `negativo`), `comentario`
  opcional y `fecha` (la pone gas-datos). Una por consulta; la última vale (el usuario puede cambiar el voto).
- `PedidoValoracionAsistenteSchema`: lo que manda el chat. `voto: null` saca la valoración. El comentario («¿Qué
  esperabas?») va sólo con el voto negativo, hasta `MAX_COMENTARIO_VALORACION_ASISTENTE` (1000); vacío = ausente.
- `CreateConsultaAsistenteSchema` omite `valoracion`: no viaja al registrar la consulta, llega después por su pedido.

⚠️ `consultasAsistente` en gas-datos necesita `@Prop({ type: Object }) valoracion`. El alta no cambia: los inputs del
POST siguen sin el campo.

### 2026-11-05 - Conversaciones y sugerencias del asistente (`consulta-asistente.ts`)

Primer paso de la interfaz del asistente tipo escritorio (lista de conversaciones a la izquierda; cualquiera se puede
continuar). Aditivo: todavía no lo consume nadie.

- `ConversacionAsistenteSchema` (`IConversacionAsistente`): una fila de la lista. **No se guarda**: sale de agrupar
  las consultas `ok` del usuario por `idConversacion` (gas-datos). `titulo` = la primera pregunta recortada a
  `MAX_TITULO_CONVERSACION_ASISTENTE` (80); `inicio`/`ultima`; `turnos`; `conSeguimiento` (alguna respuesta con un
  bloque `seguimiento` `vivo`: al abrirla, el chat lo reanuda).
- `PedidoConversacionesAsistenteSchema`: página del listado, `limit` (de la query, hasta
  `MAX_CONVERSACIONES_ASISTENTE`, 100) y `antes` (la `ultima` de la última fila de la página anterior).
- `SugerenciasAsistenteSchema`: hasta `MAX_SUGERENCIAS_ASISTENTE` (3) pedidos de seguimiento que propone el asistente
  al final de una respuesta con datos, de 3 a 80 caracteres y sin repetir (sin distinguir mayúsculas). El chat los
  muestra como botones y el texto viaja como la pregunta siguiente. `IConsultaAsistente.sugerencias` los guarda.

⚠️ `consultasAsistente` en gas-datos necesita `@Prop({ type: [String], default: undefined }) sugerencias` y los inputs
tienen que aceptarlo (`forbidNonWhitelisted`: sin eso el POST da 400).

### 2026-11-04 - Volúmenes del NUC no negativos (`perfil-lectura.ts`)

`rangoPlausible: { min: 0 }` en `correctedParcializado`, `uncorrectedParcializado` y `correctedTotalizado` del perfil
NUC. gas-nuc4g crea cada registro con todos los campos en -1 ("no vino", `existeValor`), y un volumen no es negativo:
sin el rango, la tabla de registros del chat sumaba los -1 en el total del período. La temperatura queda como está
(-1 °C es una lectura posible). Hoy no cambia ninguna serie: `/puntos/series` de gas-datos grafica presión,
temperatura y caudal de las correctoras, que ya tenían su rango.

### 2026-11-04 - Bloques del chat: mapa y lista por ids (`bloque-asistente.ts`)

Resto del renderer de bloques (registros, puntos, seguimiento y mapa), que ya no se despliega por fases.

- `BloqueMapaSchema` (`tipo: "mapa"`): `idsPunto` (hasta `MAX_PUNTOS_BLOQUE`, 200) que resuelve la herramienta (una
  búsqueda, los cercanos a un punto), `centro` (el punto de referencia, resaltado) y `radioKm` opcionales. Por id, como
  los períodos absolutos: la conversación reabierta muestra los mismos puntos.
- `FiltroBloquePuntosSchema.idsPunto`: la lista que el filtro por estado/UN/CO/división no expresa (resultado de una
  búsqueda por texto, puntos de unas alertas). Los permisos los aplica la API igual.
- Comentario de `BloqueRegistrosSchema`: cada registro rotula el cierre de su intervalo (el de las 16:00 es de 15 a 16).

Aditivo. gas-api-cliente necesita el pin nuevo: valida los bloques con este esquema y descartaría los de tipo `mapa`.

### 2026-11-04 - Bloques del chat del asistente (`bloque-asistente.ts`, `consulta-asistente.ts`)

F0 del renderer de bloques: el chat del asistente intercala el texto del agente con bloques que dibuja el sistema.
Un bloque es una especificación declarativa (qué mostrar, sin valores): lo devuelve una tool del MCP, el texto lo
ubica con `{{bloque:<id>}}` (`marcadorBloque`, `regexMarcadorBloque`) y el front pide los datos con el token del
usuario. Aditivo: todavía no lo consume nadie.

- `BloqueAsistenteSchema`: unión discriminada por `tipo` (`TIPOS_BLOQUE_ASISTENTE`). Comunes: `id`, `titulo`,
  `version` (entero desde 1; sube al refinar el mismo `id`).
  - `valor`: `idPunto` + `canales` (`CanalRef`).
  - `serie`: `series` con los ids de Gráficos (`<idScada>`, `<idPunto>.<campo>`, `L.<id>.<campo>`), `desde`/`hasta`
    absolutos (día o instante; la tool convierte los relativos para que la conversación reabierta muestre lo mismo).
  - `registros`: `idPunto`, `canales`, ventana UTC no vacía y `zonaHoraria` IANA.
  - `seguimiento`: `idPunto`, `canal?`, `modo` (`vivo` | `ultimoReporte` | `ultimoEnvio`, lo decide el backend según
    el equipo) y `cadenciaEsperadaMin`.
  - `puntos`: `filtro` (estados, UN, CO, divisiones) y `orden`.
- `IConsultaAsistente.bloques` (`BloquesRespuestaSchema`, sin ids repetidos): los bloques de la respuesta. Ausente en
  las consultas anteriores, que se muestran como texto.

Es la primera unión con `z.discriminatedUnion` del repo: acá el discriminante es limpio (`tipo` literal en cada
opción) y da errores por tipo en vez de por cada opción. `gen:json-schema` la serializa sin problema.

⚠️ `consultasAsistente` en gas-datos necesita `@Prop({ type: [Object] }) bloques` y los inputs tienen que aceptarlo
(`forbidNonWhitelisted`: sin eso el POST da 400).

### 2026-11-04 - Integración MQTT: puente del crudo de los RTU (`tenant/integraciones.ts`)

`tipoIntegracion` suma `"MQTT"`. Primera integración que no manda datos procesados: gas-api-rtu
reenvía el crudo UCP de los UC300 del cliente a su broker (mismo tópico y payload) y le devuelve
al equipo los comandos (`cmd/update`, `modbus/update`) que el broker publique para esos SN.
Primer uso: el Mosquitto de Acceso (`mqtt.coliving.sh:8883`, cliente `gas-puente`).

Sin campos nuevos: `endpoint` = host o URL `mqtts://`/`mqtt://` (sin esquema, TLS), `puerto`,
`credenciales2` con keys `user`, `password` y opcional `clientId`. `tipoDispositivo` `"UC300"`
(o vacío). gas-integraciones lo ignora (busca por tipo exacto).

No requiere `@Prop()` en gas-datos: `integraciones` es `[Object]`.

### 2026-11-03 - Linepack en el gráfico personalizado (`perfil-lectura.ts`, `serie-linepack.ts`, `grafico-personalizado.ts`)

`PERFIL_LINEPACK` (origen `linepack`, que no es una colección): las señales de un tramo de Aquiom (`LINEPACK`,
`PRESION_PROMEDIO`, `P_INICIO`, `P_FIN`) como canales `linepack/Linepack#<señal>` (`CANALES_LINEPACK`,
`CANAL_LINEPACK`, `esCanalLinepack`). `POST /linepack/series` de gas-api-cliente (`PedidoSeriesLinepackSchema`,
`SeriesLinepackSchema`): por `AmbitoLinepackSchema` (`Sistema` | `Subsistema` | `Tramo`, ids de Aquiom); en sistema y
subsistema sólo `LINEPACK` (la suma de los tramos). `ISeriePreset.linepack`, opcional. Aditivo.

No requiere `@Prop()` en gas-datos: `series` es `[Object]`. gas-api-cliente sí necesita el pin nuevo: valida el preset
con zod, que descarta el campo que no conoce.

### 2026-11-02 - Módulo Red (`cliente.model.ts`, `usuario/modulos.ts`)

`IConfigCliente.moduloRed` (`ModuloRedSchema`) e `IModulosUsuario.red`: la sección Red del portal (sistemas, puntos y
conexiones) se gatea con su propio flag de cliente y de usuario, como Operación y Clima. Aditivo.

`moduloClasificacion` del cliente pasa a ser **sólo** el interruptor del clasificador automático (gas-cron escribe la
clasificación y la pertenencia a sistemas de ese cliente); no muestra pantalla. `modulos.clasificacion` del usuario
queda `@deprecated`: la pantalla de clasificación es la pestaña Puntos de Red.

No requiere `@Prop()` en gas-datos: `config` y `modulos` son `@Prop({ type: Object })`.

### 2026-10-30 - Pertenencia del punto a un sistema de red (`punto-medicion.ts`, `sistema.ts`)

`IPuntoMedicion.idSistema` (uno solo, en el nivel más bajo conocido: el subsistema) y `origenSistema`
(`OrigenSistemaPuntoSchema`: `nodo` | `traza` | `manual`, en `sistema.ts`). Aditivo y opcional.

**Campo derivado**, mismo patrón que `idsZonasBalance`: lo escribe un recálculo nocturno de gas-datos (disparado por
gas-cron) a partir de la red. Primera regla (`nodo`): el punto que está en una estación —a pocos metros de un
`NodoRed`— de un solo subsistema toma ese subsistema; estaciones de dos subsistemas no asignan y se reportan. `manual`
no lo pisa el recálculo. La regla para los consumos queda por diseñar.

**Red desde los KMZ del cliente** (spec gas-insideht-doc `2026-10-30-sistemas-red-desde-kmz-design.md`):
`TramoRed.idNodoDesde/Hasta` pasan a opcionales (el caño del GIS no trae topología) y suma `nombre`;
`esTramoBucle` da `false` si falta un extremo. `NodoRed` suma `idTramo` (el caño del que cuelga la estación) y
`presionSuministro`/`presionRegulada` en la unidad del GIS, sin convertir (unidad sin confirmar).

Para qué: la agrupación que cruza unidades de negocio sin repetir puntos (decisión del 26-oct, pedido R7 de la
operación) y la base de los cruces por sistema (qué consume y qué controla en un subsistema).

Sin populate: `sistema.ts` sólo importa `commodity.ts`, así que el punto lo importa como valor sin cerrar ciclo.
⚠️ gas-datos necesita `@Prop()` de los campos nuevos en `puntomedicions`, `tramoreds` y `nodoreds` (schemas
estrictos), y sacar el `required` de los extremos del tramo.
### 2026-10-30 - Key de IA del asistente por cliente (`cliente.model.ts`)

`IAsistenteCliente`: `usaNuestraIa` (tilde: responde con nuestra key), `proveedorIa` (`"claude"`, por ahora el único)
y `apiKey` (la del cliente). Sin tilde ni `apiKey` el asistente no corre en el cliente, aunque tenga `usaLlm`.
Aditivo; `config` es `Object` en gas-datos.

Para qué: que cada cliente pague su consumo con su propia key, o que lo paguemos nosotros con el tilde.

⚠️ `apiKey` nunca sale en una respuesta (json replacer de gas-api-cliente y gas-admin) y gas-datos ya la tapa en
los logs. gas-admin hace merge SHALLOW de `config`: al guardar sin key tiene que conservar la guardada.
⚠️ Antes de que gas-api-cliente exija tilde o key, los clientes con `usaLlm` (prod: GPE y Camuzzi) llevan el tilde.

### 2026-10-30 - Módulo de clasificación por usuario (`usuario/modulos.ts`)

`IModulosUsuario.clasificacion`: la clasificación del padrón pasa a pedir el flag del usuario además de
`config.moduloClasificacion` del cliente, como Operación, Linepack y Clima. Ausente ⇒ apagado, también para el
administrador global. Aditivo; gas-datos guarda `modulos` como `Object`, sin `@Prop()` nuevo.

Para qué: encender la clasificación en un cliente sin mostrársela a todos sus usuarios.

### 2026-10-30 - Traza de herramientas en la consulta al asistente (`consulta-asistente.ts`)

`IConsultaAsistente.herramientas` (`HerramientaConsultaAsistenteSchema`): las herramientas que usó el asistente para
responder, en orden, con `nombre`, `argumentos`, `resultado` (recortado por gas-asistente) y `esError`. Aditivo.

Para qué: auditar cada respuesta (hasta ahora el registro no decía qué se consultó) y que la pregunta siguiente de
la misma charla vea lo consultado antes. gas-api-cliente reenviaba el historial sólo con texto y el modelo
desmentía consultas que sí había hecho (dos veces en las consultas reales del 29-oct).

⚠️ `consultasAsistente` en gas-datos necesita `@Prop({ type: [Object] }) herramientas` (el schema es estricto).

### 2026-10-28 - Nombre e imagen del asistente por cliente (`cliente.model.ts`)

`IConfigCliente.asistente` (`AsistenteClienteSchema`): `nombre` e `imagen` (URL, como `imagenes.logo`) con los que se
presenta Horacito en ese cliente. Ausentes = "Horacito" y la H. El nombre lo manda gas-api-cliente a gas-asistente
en el contexto; el front toma los dos de la config del cliente.

No requiere `@Prop()` en gas-datos: `config` es `@Prop({ type: Object })`.
⚠️ gas-web-admin arma `config` desde el form con claves fijas: `asistente` tiene que ser control del form o guardar
un cliente lo borra.

### 2026-10-19 - Escala de una serie ajustada a sus márgenes (`grafico-personalizado.ts`)

`IEscalaSerie.margenes` (opcional): el eje se ajusta a los datos y a los márgenes de la variable. Tercera opción junto
a la automática (ajustada a los datos; ausente) y la fija (`min`/`max`); no se combina con extremos fijos (lo valida el
schema). No requiere `@Prop()` en gas-datos: `series` es `@Prop({ type: [Object] })`.

### 2026-10-19 - Gráfico personalizado: escala por serie y márgenes (`grafico-personalizado.ts`)

Aditivo y opcional: un preset sin los campos nuevos se lee como hasta ahora.

- `EscalaSerieSchema` (`IEscalaSerie`): `min` y/o `max` fijos del eje de una serie; ausente (o sin ninguno) =
  automática. Valida `min < max`. `SeriePresetSchema.escala` la lleva por serie.
- `IGraficoPersonalizado.margenes`: si el gráfico muestra los límites de las variables (HH/H/L/LL de SCADA; mínimo y
  máximo de la unidad de presión). Ausente = se muestran.
- `escala` (`auto` | `configurada`) queda por compatibilidad: el front traduce un preset `configurada` (mín/máx de la
  variable SCADA para todo el gráfico) a escala por serie al abrirlo, y guarda `auto`.

⚠️ `graficospersonalizados` en gas-datos necesita `@Prop() margenes` (el schema es estricto). La escala por serie no:
`series` es `@Prop({ type: [Object] })`.

### 2026-10-15 - Variables SCADA: con límites y réplica en iFix (`scada.ts`)

Primera tajada de `PLAN-NORMALIZACION-TAGS-OPERACION` (E1 + E6.1), sin migración.

- `IScada.conLimites?`: la variable se evalúa contra HH/H/L/LL. `false`: sin fuera de rango ni adopción de límites de
  iFix. No afecta a las booleanas.
- `IScada.replicarEnIfix?`: los límites se escriben en iFix y la plataforma reconcilia. `false`: quedan sólo en
  INSIDEht. Como mucho una variable por tag con réplica (lo valida gas-api-cliente).
- **Ausente = `true` en los dos**: las variables de prod siguen como hoy sin correr un seed (D-F). El alta desde el ABM
  las crea en `false` (decisión 12).
- Helpers `usaLimites(s)` y `replicaEnIfix(s)` con esa regla. En el front, usar la misma condición inline
  (`!== false`): `scada.ts` es del SCC de `IDispositivo`.

⚠️ `scadas` en gas-datos necesita `@Prop()` de los dos campos (el schema es estricto).

### 2026-10-15 - Corte diario también en la serie SCADA (`historian.ts`)

`DesfaseMinSchema` y `desfaseMin` opcional en `PedidoSerieScadaSchema` y `PedidoSeriesScadaSchema`: los baldes diarios
de la serie SCADA (tramo local y tramo del Historian) cortan en el día gas o en el día calendario del navegador, no
en UTC. Sin él, día gas (gas-api-cliente). `PedidoSeriesPuntoSchema.desfaseMin` usa el mismo schema.

### 2026-10-15 - Gráficos para todos los puntos: series que no son SCADA (`serie-punto.ts`, `perfil-lectura.ts`)

Plan: gas-insideht-doc `docs/superpowers/plans/2026-10-15-graficos-todos-los-puntos.md` (P56 § 6). Aditivo.

- `PERFIL_PRESION` (`reportes/Presion#valores.presion`): presión de la unidad de presión **por división**, no por
  familia. NSP y Veribox guardan igual (`valores.presion`, `idsAsignados` con el punto), así que un preset sigue
  andando si el punto cambia de equipo. `rangoPlausible.min = 0` deja afuera el `-1` de sensor en falla.
- `CANALES_GRAFICABLES` por división (Presión; Correctoras: presión, temperatura y caudal del NUC) y `perfilDe(ref)`.
  Primer consumidor del catálogo de canales.
- `caudalPromedio` del NUC suma `rangoPlausible.min = 0`.
- `PedidoSeriesPuntoSchema` (`POST /puntos/series`, 1 a 20 `{idPunto, canal}`) → `SeriesPuntoSchema` (misma serie
  que SCADA, `ISerieScada`).
- Corte diario: `CorteDiarioSchema` (`dia-gas` | `dia-calendario`), `HORAS_OFFSET_DIA_GAS = 10` (mismo valor que
  gas-cron), `desfaseCorteDiario()` e `inicioBaldeConDesfase()`. El backend recibe el desfase en minutos; el
  calendario lo pone el navegador. Nunca UTC a la vista.
- `IGraficoPersonalizado.corteDiario` (opcional; ausente = día gas).

⚠️ `graficospersonalizados` en gas-datos necesita `@Prop() corteDiario` (el schema es estricto).

### 2026-10-14 - Declarar el medidor anterior sobre un vínculo existente

`DeclararMedidorAnteriorSchema` (`POST /vinculacion/punto/medidor-anterior/declarar`):
para los puntos que ya tenían su medidor de agua vinculado cuando se agregó
`medidorAnterior` (los 5 de Santa Barbara, vinculados el 16-jul) o que se vincularon sin
cargarlo. No toca la vinculación: deja un `cambio-medidor-anterior` con la fecha de la
vinculación vigente.

**Cambia la regla de original vs. corrección:** original = evento con `medidorAnterior`
y **sin `idAsignacionCorregida`** (antes: `accion !== 'cambio-medidor-anterior'`). Una
declaración es un `cambio-medidor-anterior` sin `idAsignacionCorregida`, así que pasa a ser
el original de su recambio y se corrige igual que el `asignar`. Los dos lectores
(`recambiosVigentes` en gas-api-cliente y `medidorAnteriorPorPunto` en gas-datos) aplican
la misma regla: si cambia en uno, cambia en el otro.

### 2026-10-14 - Medidor retirado sin telemetría (`medidorAnterior`)

Caso Santa Barbara: se saca un medidor mecánico que nunca estuvo en la plataforma y se
instala un EUW300 que arranca de cero. Lo que consumió el viejo entre la última lectura
facturada y el retiro no lo midió nadie, y se perdía de la facturación del período.

- Nuevo archivo hoja `medidor-anterior.ts`: `MedidorAnteriorInputSchema` (lo que declara
  el operador: `numeroSerie`, `lecturaRetiro`, `fechaRetiro`, `lecturaFacturada`,
  `fechaLecturaFacturada`) y `MedidorAnteriorSchema` (+ `consumoParcial` y `pendiente`,
  que calcula gas-api-cliente).
- `IAsignacion.medidorAnterior` en el evento `asignar` del medidor de agua al punto, e
  `IAsignacion.idAsignacionCorregida` para las correcciones.
- `ACCIONES_ASIGNACION` suma `cambio-medidor-anterior`: completar o corregir el dato es un
  evento nuevo que apunta al original; gana el más reciente (mismo criterio que
  `cambio-lectura`).
- `VincularEntidadPuntoSchema.medidorAnterior` (opcional), `CambiarMedidorAnteriorSchema`
  y `RecambioMedidorAnteriorSchema` (respuesta de `/vinculacion/punto/medidor-anterior`).

**Se cargan las dos lecturas físicas del medidor viejo y la plataforma calcula la
diferencia**, no el parcial ya calculado: mezclar una lectura del medidor viejo con una
del equipo nuevo —como se armaba a mano— dio parciales negativos. `pendiente` ≠
`consumoParcial: 0`: un recambio sin las dos lecturas no se factura como cero.

El parcial se suma al período de facturación del **retiro** (`fechaRetiro`, o la
instalación del nuevo), en la hoja "Periodo" del export de agua de gas-datos.

⚠️ Necesita su `@Prop()` en `gas-datos/src/entidades/asignacion/schema.ts`
(`medidorAnterior` como `type: Object`, `idAsignacionCorregida`): el schema es estricto y
sin el `@Prop()` Mongoose descarta el valor en silencio.

### 2026-10-13 - Puente OPC-UA por instancia (`estado-onpremise.ts`)

`/PLAN-MULTI-FUENTE-SCADA.md`. Aditivo: sin `instancias`, el componente se lee como hasta ahora.

Con una segunda fuente SCADA (Camuzzi `FIX02`) hay dos adaptadores por cliente, y el heartbeat de uno
pisaba el del otro: `integracionScada` guardaba un solo `heartbeat`.

- `EstadoPuenteInstanciaSchema` (`IEstadoPuenteInstancia`): estado, desde, heartbeat, recepción,
  `ultimoDato`, muestras y `ultimoConErrores` de UNA instancia (`CANAL_INST`).
- `IEstadoComponenteIntegracion.instancias`: record por instancia. Con instancias, `estado` es el peor
  (`peorEstadoIntegracion`, por la precedencia del enum) y el `heartbeat` de arriba —el del
  `POST /integracion/heartbeat`, sin instancia— no se evalúa.
- Corregido el comentario de `HeartbeatIntegracionScadaSchema`: viaja por `scada.v1.estado.<inst>`.

No requiere `@Prop()` en gas-datos: `integracionScada` es `@Prop({ type: Object })`.

### 2026-10-13 - Gráfico personalizado (`grafico-personalizado.ts`, `perfil-lectura.ts`, `historian.ts`)

Preset por usuario del trend (`IGraficoPersonalizado`, series por `canalRef`); perfil SCADA en el catálogo de
canales (`PERFIL_SCADA`, `canalScada`, `tagDeCanalScada`); varias series SCADA por pedido (`IPedidoSeriesScada` →
`ISeriesScada`) y catálogo del historiador por tag (`IRespuestaCatalogoHistorian`, `ICatalogoScada`). gas-datos:
entidad nueva `graficospersonalizados` (`@Prop()` en todos los campos).

### 2026-10-09 - Registros SCADA consolidados (`historian.ts`)

Pendiente 7 de `/HANDOFF-HISTORIAN.md`. Aditivo: todavía no lo consume nadie.

La tabla y el export del listado de una variable SCADA leían sólo la base; con el TTL quedarían vacíos antes
del corte. Pasan a un endpoint de gas-api-cliente que usa el mismo planificador que la serie del gráfico.

- `PedidoRegistrosScadaSchema`: `desde`, `hasta`, `page`, `limit` (≤ `MAX_LIMIT_REGISTROS_SCADA`) y `sort`
  (`-fecha` por defecto; por valor sólo si todo el período es local).
- `ListadoRegistrosScadaSchema` (`IListadoRegistrosScada`): filas `IRegistroScada` (`timestamp`, `valor`,
  `minimo`/`maximo` en lo agregado, `fuente`), `totalCount`, `tramos` y `ordenPorValor`.
- `PedidoExportRegistrosScadaSchema` + `MAX_DIAS_EXPORT_CRUDO_SCADA` (31): hasta ese período el export lleva
  el Historian crudo a 2 min; más largo, por hora con promedio, mínimo y máximo.

### 2026-10-09 - Fuentes SCADA de un cliente (`fuente-scada.ts`)

`/PLAN-MULTI-FUENTE-SCADA.md` §4.1. Aditivo: todavía no lo consume nadie.

Camuzzi tiene un segundo iFix (`srv-ifix02`, nodo `FIX02`) del que hay que leer tags en vivo. Cada
servidor lo lee una instancia propia del adaptador OPC-UA, así que hace falta saber de qué servidor es
cada tag.

- `FuenteScadaSchema` (`IFuenteScada`): las fuentes de un cliente. `alias` (el nodo: `FIX`, `FIX02`),
  `porDefecto`, `inst` (el `CANAL_INST` del adaptador que la lee), `protocolo` (`opcua`) y
  `perfilNodeId` (`ifix`). Endpoint y credenciales **no** van acá: viven en el env de la VM.
- `normalizarTagScada(entrada, fuentes)`: lleva el tag ingresado a cómo se guarda.
  - `TAG`, `TAG.F_CV`, `FIX.TAG`, `FIX.TAG.F_CV` → `TAG` (fuente por defecto, como hoy).
  - `FIX02.TAG[.F_CV]` → `FIX02.TAG`.
  - Un alias que no es fuente del cliente se rechaza.
- `partirTagScada`, `calificarTagScada`, `esTagDeFuenteScada`: un tag guardado pertenece a una sola
  fuente. Sin prefijo = la por defecto.

**Por qué el tag guardado lleva el prefijo** y no un campo `fuente` aparte: la plataforma busca el punto
por tag solo (`scadas:tag:<tag>`, `configdispositivos:tag:<tag>`, la guarda del consumidor). Con el
prefijo el tag sigue siendo único y ninguna de esas claves cambia. Los tags sin prefijo no se migran.

**Sólo corta por `.`.** Verificado en `gas_production` (09-oct): ninguno de los 1.254 `scadas.tag` tiene
`.`, y 20 usan `-`, `&` o `Ñ`. 18 `configdispositivos` tienen el tag en notación iFIX (`FIX.<TAG>`,
`<TAG>.F_CV`), pegado tal como lo muestra iFIX: es lo que la normalización absorbe.

No requiere `@Prop()` en gas-datos: la colección `fuentesscada` es nueva.

### 2026-10-09 - Estado on-premise en tres componentes: túnel, puente OPC-UA, conector Historian

§10 de `/PLAN-HISTORIAN-CAMUZZI.md`. Nombres frente al cliente: **Túnel** (`enlace`), **Puente OPC-UA**
(`integracionScada`) y **Conector Historian** (`historian`, nuevo).

- `estado-onpremise.ts`:
  - `SondaTunelSchema` y `IEstadoComponenteEnlace.sondas` (por instancia): la sonda de punta a punta del canal
    (la plataforma le pide a cada leaf `$JS.<dominio>.API.INFO`). Un nodo del tailnet online no implica que el
    canal funcione. Un cliente puede tener más de una VM con leaf: el túnel cae si cae cualquiera.
  - `HeartbeatConectorHistorianSchema` (lo publica el lector por `subjectEstadoHistorian`),
    `EstadoConectorHistorianSchema`, `TIPO_ALERTA_POR_ESTADO_HISTORIAN`, `EstadoComponenteHistorianSchema`.
  - `EstadoIntegracionScadaSchema` y el del conector empiezan con **`"Sin información"`**: los heartbeats van
    por el canal, así que con el túnel caído no llegan; esos componentes se muestran así y **no abren alerta**
    (la única alerta es la del túnel). `"Pausado"` (interruptor del lector) tampoco alerta.
  - `ComponenteOnPremise` suma `historian`; `IEstadoOnPremise.historian`.
- `historian.ts`: `subjectEstadoHistorian(inst)` = `hist.v1.estado.<inst>` (core NATS, sin stream).
- `alerta.ts`: cuatro tipos `"Conector Historian …"`, también en `TIPOS_ALERTA_ONPREMISE`.
- `cliente.model.ts`: `IConfigOnPremise.historian` (declaración explícita por cliente).

Sin plantillas de envío nuevas: las notificaciones del estado on-premise quedaron fuera por decisión del usuario.

⚠️ `gas-datos` `estado-onpremise.model.ts` necesita `@Prop({ type: Object }) historian` (el schema es estricto).
⚠️ `gas-web-cliente` `integracion-onpremise/service.ts` tiene `Record<EstadoIntegracionScada, string>`: al subir de
versión hay que darle nombre a `"Sin información"` o no compila.

### 2026-10-08 - Historian del SCADA (`historian.ts`)

§2.1 y §8 de `/PLAN-HISTORIAN-CAMUZZI.md`. Aditivo: todavía no lo consume nadie.

- `hist.v1`: `ConsultaHistorian` (`serie` | `catalogo`) → `RespuestaHistorian` (`OK` | `RECHAZADA` |
  `ERROR_HISTORIAN`), por `subjectConsultaHistorian(inst)` (petición/respuesta, fuera de todo stream).
  La plataforma elige tags, ventana y resolución; el lector en la VM los traduce a una lista cerrada de
  rutas de lectura de Proficy. Nunca viaja una ruta ni un parámetro crudo de Proficy.
- Escalera fija de resoluciones (`2m`, `5m`, `15m`, `1h`, `1d`) para reusar bloques de caché. `2m` es la
  grilla de archivo medida (120.000 ms) y se pide cruda; las demás llevan **envolvente obligatoria**
  (promedio, mínimo, máximo): bajar resolución no puede esconder un pico.
- Muestras como tuplas (`[ts, valor, calidad]` / `[ts, prom, min, max, calidad]`) para achicar la
  respuesta que cruza el túnel. Calidad de Proficy 0..3.
- Serie SCADA consolidada (`PedidoSerieScada` → `SerieScada`): puntos + `tramos` con fuente (`local` |
  `historian`), resolución y estado (`ok` | `no-disponible` | `sin-mapeo`), para que el front marque de
  dónde sale cada parte.

### 2026-10-05 - Canal SCADA: fuera los tipos de la transición (H8)

Desde el 05-oct el canal NATS es el único camino de la integración SCADA (gas-opcua-externo `v2.0.0`,
gas-api-integraciones `v1.19.0`, gas-api-cliente `v3.20.0`). Se quitan los tipos que sostenían la
convivencia con HTTP y MQTT, que ya no importa nadie:

- `OPCTypeSchema`, `OPCDataSchema`, `OPCLeerLimitesSchema` (payloads de los comandos MQTT).
- `SalidaTelemetriaScadaSchema`, `ComandosMqttScadaSchema`, `CLAVES_KV_CANAL_SCADA` y
  `KV_CONFIG_CANAL_SCADA` (modo del adaptador en el KV `SCADA_CFG` del leaf).
- `AutoritativoScadaSchema`: `LoteTelemetria.autoritativo` queda fijo en `"nats"`.
- Origen de huella `adaptador-http`.

### 2026-09-29 - Canal SCADA por el túnel (`canal-scada.ts`)

§ 2 de `/PLAN-SCADA-POR-TUNEL.md` (hito H0). Aditivo: todavía no lo consume nadie.

- Mensajes del canal NATS entre el adaptador OPC-UA y la plataforma: `LoteTelemetria` /
  `MuestraScada`, comandos en dos tiempos (`ComandoEscribirLimite`, `ComandoLeerLimites` →
  `AceptacionComandoScada`; resultado como evento `ResultadoComandoScada`), `LimitesLeidosScada`,
  `PedidoTagsScada` / `ListaTagsScada`.
- Constantes: `subjectsCanalScada(inst)`, `STREAM_SUBJECTS_CANAL_SCADA` (sólo `tel` y `evt`: un
  test falla si un stream captura `cfg`, `cmd` o `estado`), nombres de streams y KV,
  `natsMsgIdCanalScada`.
- `IHeartbeatIntegracionScada` suma `pendientesAdaptador?` y `ultimoAckLeaf?` (opcionales).
- `OPCDataSchema` / `OPCType`: el payload MQTT de escritura de límites, hoy duplicado como
  `OPCData` en gas-opcua-externo, gas-api-integraciones y gas-api-cliente. El adaptador nombra
  `CV` al valor actual y las APIs `Valor Actual`: el enum tiene los dos.
- Sin `idCliente` ni `apikey` en los payloads: la identidad es el account de NATS.

### 2026-09-28 - Reloj del EUW300: `offsetRelojHoras`

`IDispositivoEUW300.offsetRelojHoras`: zona del reloj del equipo, en horas respecto de UTC.
La fecha/hora del payload viene en ese reloj **sin zona**; gas-api-euw300 le resta el
offset para guardar `valores.timestamp` en **UTC real**. Ausente = -3 (hora Argentina).

Hasta ahora `valores.timestamp` era la hora de pared del equipo rotulada como UTC. Relevado
en `gas_production` (28-sep): los 5 de Santa Barbara tienen el reloj en -3, pero los 9 de
AYSAM y Dalvian vienen de fábrica en **+8** (hora China), así que se veían 11 h adelantados
(fechas "futuras" en el listado) y su diario "00:00" cae a las 13:00 ARG.

No requiere `@Prop()` en gas-datos: `config` es `z.record` / `@Prop({ type: Object })`.

### 2026-09-26 - Error de configuración de límite SCADA

§ 6.bis de `/PLAN-ESTADO-ONPREMISE.md`. Aditivo.

- Nuevo `rechazo-limite-scada.ts` (hoja): `LimiteScadaSchema` (`HH|H|L|LL`), `RechazoLimiteScadaSchema` (lo que el
  adaptador manda a `POST /integracion/rechazo-limite`), `CODIGOS_OPC_CONFIGURACION` (hoy sólo `BadOutOfRange`) y
  `esRechazoDeConfiguracion()`.
- `TipoAlertaSchema` suma `"Error de configuración de límite"`: una por tag SCADA y por límite, con `idScada` y **sin
  `tag`** (con `tag`, el cron no abriría "Sin Reportar" en ese tag y reportesOPC la cerraría como "Fuera de rango").
- `ValoresAlertaSchema` suma `limite`, `valorRechazado` y `codigoOpc` (extiende el de NUCv2; `IAlertaInputsNucv2` no
  cambia).
- `IHeartbeatIntegracionScada`: `rechazosOpc` pasa a ser sólo de la integración (lo usa "Con errores") y se suma
  `rechazosConfiguracion` (opcional, informativo).

No requiere `@Prop()` en gas-datos: `Alerta.valores` es `@Prop({ type: Object })`.

### 2026-09-26 - Estado de la integración on-premise (enlace + adaptador OPC-UA)

Fase 0 de `/PLAN-ESTADO-ONPREMISE.md` (raíz del sistema). Todo aditivo y opcional: publicarlo
no cambia el comportamiento de ningún servicio.

- `IConfigCliente.onPremise` (`ConfigOnPremiseSchema`): `modo` (`apagado` | `observacion` |
  `activo`, **ausente = apagado**), `tags` (tags de Headscale de los nodos del tailnet que son
  INSIDEht para ese cliente) e `integracionScada` (el cliente tiene adaptador OPC-UA).
- Nuevo `estado-onpremise.ts`: `IHeartbeatIntegracionScada` (lo que el adaptador manda cada
  minuto) e `IEstadoOnPremise` (un documento por cliente, lo escribe sólo el evaluador de
  gas-cron), más los enums de estado de cada componente y el mapeo estado → tipo de alerta.
- `TipoAlertaSchema` suma cinco tipos (`TIPOS_ALERTA_ONPREMISE`): van sin punto, sin deveui y
  sin división, y sólo los ve el admin global.
- `TipoAlertaEnvioSchema` suma `"Enlace con la plataforma"`. Los estados del adaptador salen
  por el valor existente `"SCADA - Error de comunicación con servidor"`, que hoy no tiene
  ninguna regla cargada en producción (verificado el 26-sep).
- `TemplatesWhatsappSchema` (y por lo tanto `TemplatesMailSchema`) suma las plantillas de
  aviso y de recuperación de los dos componentes.

**El flag no condiciona nada de lo que ya existe**: las alertas y notificaciones SCADA por tag
siguen igual con cualquier modo. Con `apagado` u `observacion` no se crea ninguna alerta de
los tipos nuevos, así que un consumidor con modelos viejo nunca las lee (y si las leyera, no
falla: gas-datos guarda `tipo` como `String` sin enum).

⚠️ En gas-web-admin, `config` y `config.twilio.templates*` se arman desde el form con claves
fijas: `onPremise` y las plantillas nuevas tienen que ser controles del form, o guardar un
cliente las borra.

⚠️ `EstadoEnlaceSchema` ya existía (`enlace-red.ts`): los nombres del enlace on-premise llevan
el sufijo `OnPremise`.

### 2026-09-07 - Baseline del acumulado residencial: provisorio/confirmado, arrastre y convención del borde

Fases F1 y F1-bis de `/PLAN-ACUMULADO-RESIDENCIAL-TRAZABILIDAD.md`. Todo aditivo y
opcional; ausente = comportamiento actual.

**El problema.** `consumoCorregido` (el acumulado del MEDIDOR) se calcula como
`consumoInicial + max(0, consumo - lecturaInicialDispositivo)`, y el baseline se congela
al vincular, **en un instante del que todavía puede no haber dato**: un equipo nuevo nunca
reportó (baseline 0 ⇒ el odómetro entero entra al medidor) y el WRC manda el bloque del día
D recién a las ~09:00Z del D+1. El dato correcto llega después y nadie lo mira, así que el
error es permanente — `gas-datos` lo saca del `$set` y lo manda por `$setOnInsert`
justamente para que la ingesta no re-baselinee.

Medido en `gas_production` el 7-sep-2026: **34 de 3383** medidores de gas tienen
`fechaAsignacionDispositivo` y **0 de 1091** de agua; 33 tienen baseline, **12 con valor
distinto de 0**. O sea el 99,3% del parque corre con `consumoInicial + odómetro entero`.
**349 medidores con más de 1 m³ heredado, 106.643 m³ a descontar.**

Nuevo archivo hoja **`baseline-dispositivo.ts`** (`EstadoBaselineDispositivoSchema`:
`provisorio` | `confirmado`). Va en archivo propio, igual que `estado.ts`, porque lo
necesitan como VALOR los dos medidores residenciales, que son del SCC de `IDispositivo` y
no pueden importarse entre sí.

`IMedidorResidencial` e `IMedidorResidencialAgua` suman:

- **`lecturaInicialDispositivoEstado`** — **ausente se lee como `confirmado`** (todo el
  parque anterior). `provisorio` es lo único que autoriza a la ingesta a re-baselinear, y
  una sola vez. Es el discriminante que hace el arreglo idempotente: sin él no hay forma de
  saber a qué medidor volver cuando llega el bloque que cruza la hora de instalación.
- **`dialPendiente`** — nadie leyó el dial en el vínculo vigente. Es el caso del medidor
  creado automáticamente por la ingesta (`origen: 'SISTEMA'`), que son **100 de los 153**
  eventos residenciales de producción. Distinto de `consumoInicial: 0`, que afirma que el
  dial ERA 0. El acumulado se sigue emitiendo con ancla 0 —el comportamiento actual— pero
  marcado, así que alimenta una cola de trabajo y las vistas pueden rotularlo como
  acumulado relativo al equipo en vez de hacerlo pasar por la lectura del medidor físico.

**Las anclas del acumulado son propiedad del TRAMO, no del medidor.** `IAsignacion` suma
`dialLectura`, `dialLecturaFecha`, `dialInicial`, `dialPendiente`,
`lecturaInicialDispositivo` y `lecturaInicialDispositivoEstado`, y
`ACCIONES_ASIGNACION` suma **`cambio-lectura`** (corrección de una lectura ya declarada;
evento nuevo, no mutación, porque la colección es un log append-only — al resolver el tramo
gana la corrección más reciente).

Motivo, que el propio código ya documentaba como callejón sin salida en
`gas-datos/.../medidorResidencials.service.ts`: *"el baseline viejo no está guardado en
ninguna parte: no hay forma de recalcularlos"*. Un medidor sobrevive al recambio de equipo,
así que guardar las anclas en el medidor destruye las del tramo anterior en cada recambio, y
por eso `recalcularConsumoCorregido` sólo puede cubrir el vínculo vigente. Con las anclas en
el evento, los tramos cerrados se reconstruyen y el recálculo alcanza toda la historia.

Los dos campos del medidor (`consumoInicial`, `lecturaInicialDispositivo`) **quedan como
copia denormalizada de las anclas del tramo VIGENTE**: es el camino rápido de la ingesta,
que resuelve el acumulado sin una consulta por uplink, igual que `VinculosService` usa el
estado actual cuando el bloque cae entero dentro del vínculo. Lo que cambia es quién los
escribe: la lectura se declara al asignar el dispositivo y se corrige con un evento, **ya no
se editan desde el ABM del medidor**.

⚠️ **`dialLecturaFecha` no es decorativa.** La lectura del dial se toma días después de
instalar, y con la fecha el ancla se proyecta exacto al instante de instalación —
`dialInicial = dialLectura − (odómetro(fecha) − lecturaInicialDispositivo)`, porque el
equipo midió ese tramo. Sin la fecha el offset queda sin verificar para siempre: es el
estado de los **1514** medidores de gas que hoy tienen `consumoInicial` cargado en un
instante desconocido.

**Descartado: `arrastreDispositivos`.** Se había agregado en la primera versión de esta fase
para que el dial no retrocediera en un recambio, sumando lo que midieron los equipos
anteriores. Las anclas por tramo lo hacen innecesario y además **el arrastre estaba mal**:
si entre dos equipos hay un hueco sin dispositivo, el medidor siguió contando y nadie lo
midió, así que un arrastre calculado daba ese hueco en cero, en silencio y para siempre. La
única entrada posible del arranque del tramo nuevo es una lectura física. Borrarlo no cuesta
nada: medido en prod, sólo **3 de 3366** medidores de gas y **0 de 1091** de agua tienen más
de un dispositivo en su serie.

`IReporteSML` e `IReporteWRC` suman **`baselineIncoherente`**: el odómetro quedó por debajo
del baseline, así que `consumoCorregido` va **ausente**. Reemplaza al clamp
`Math.max(0, ...)`, que dejaba el acumulado planchado en `consumoInicial` durante días y
después saltaba, sin más rastro que un `Logger.warn`. Mismo rol que `regresionAcumulado` en
`IRegistroMedidorElectrico`: es cómo se encuentran los equipos que esperan intervención.

**`IReporteWRC.tsCierre` — la asimetría del WRC se unifica.** El `timestamp` pasa a rotular
el **cierre** del intervalo y `consumo` a ser el odómetro al cierre, o sea
`consumoInstantaneo = consumo(X) - consumo(X-1)` como el resto de la plataforma. Hasta ahora
el WRC rotulaba el **inicio** (`consumo(X+1) - consumo(X)`), herencia del
`dense_data_one_day`, que trae `fecha` + `initialFlowPulseNumber` (la lectura EN `fecha`) +
N diffs. Era la decisión de producto pendiente que dejó abierta el backfill de ago-2026.

⚠️ **`tsCierre` no es informativo: un registro WRC sin la marca está en la convención
vieja.** Es lo que permite leer una serie que mezcla las dos durante la ventana entre el
deploy y el backfill, y lo que hace el backfill idempotente y resumible. Mismo criterio y
mismo motivo que `tsCorrido` en `IRegistro` (corrimiento American Meter).

El **nivel** del bloque no cambia con la convención: el ancla sigue siendo
`initialFlowPulseNumber`. Lo único que cambia es a qué fila se atribuye cada diff — por eso
la verificación que valida el backfill es que el **consumo de período no se mueva**.

Corregido de paso el comentario de `IReporteSML.consumoParcial`, que decía "consumoCorregido
de este reporte − consumoCorregido del último": el código usa el **odómetro** (`consumo`), y
a propósito, para que editar `consumoInicial` o el arrastre no genere un parcial espurio.

⚠️ Los campos nuevos necesitan su `@Prop()` en `gas-datos`:
`lecturaInicialDispositivoEstado` y `dialPendiente` en `medidorResidencial.model.ts` y
`medidorResidencialAgua.model.ts`, y los seis del tramo en `asignacion/schema.ts`. Los
schemas son estrictos y sin el `@Prop()` Mongoose descarta el valor **en silencio**. Los de
`valores` no lo necesitan (`Reporte.valores` es `@Prop({ type: Object })`).

### 2026-08-28 - `reverse_flow_alarm_record`: el registro de eventos de flujo inverso

`AlarmSchema` suma `reverse_flow_alarm_record` (`ReverseFlowRecordSchema`), la key 26 del
recurso `/82/0`. `gas-api-wrc` ya la decodificaba y la guardaba **cruda**
(`server-udp.ts:1371`), sin tipo y sin forma.

**No es un flag histórico, y el inverso no tiene uno.** El ataque magnético (keys 0 y 1) y
el tamper (keys 2 y 3) sí vienen en par estado/histórico 0-1. El flujo inverso tiene el
estado (key 10, **sólo lectura**) y este registro, que guarda **hasta 12 eventos con fecha
y hora**: `veces` (1 byte), `fechaInicio` (3 bytes YY MM DD) y `horas` (2 bytes por evento).
Cualquier criterio de alerta que espere "el histórico del inverso" como un 0-1 está
buscando algo que el protocolo no define.

**Todavía no tiene productor: 0 de 3.315 equipos del parque lo mandan** (relevado por
firmware sobre `gas_production`, 28-ago). Se declara igual porque el decoder de
`gas-api-wrc` lo necesita para dejar de guardar el valor crudo, y porque el paso caro es
justamente éste: un campo nuevo son un PR acá más un bump en cada consumidor.

`crudo` existe para no perder el valor cuando la trama no se pueda decodificar: la forma en
que el equipo encapsula estos bytes en el SenML no está verificada contra un equipo real.

No requiere `@Prop()` en gas-datos: `Reporte.valores` es `@Prop({ type: Object })`, así que
Mongoose lo persiste tal cual.

### 2026-08-28 - Indicadores de Unidad de Negocio: contrato del cálculo único

Fase F2.0 de `/PLAN-INDICADORES-UNIFICADOS.md`. Aditivo: publicarlo no cambia el
comportamiento de ningún servicio.

`exportacion/indicadores.ts` — la forma de una fila de indicadores. El cálculo pasa a vivir
**una sola vez, en gas-datos**, y alimenta dos salidas: el tablero de inicio (JSON) y la
hoja `Indicadores` del Excel. Hasta ahora había **cinco** implementaciones divergentes de
los mismos números (el tablero calculando en el navegador, el export, `/unidadnegocios/resumen`,
el generador de xlsx y `indicadores-historicos/`, estas dos últimas sin un solo consumidor).

**El catálogo NO tiene tipos propios**: reusa `ICatalogoExport` / `IColumnaExportDescriptor`,
con `grupo` como bloque. El descriptor suma `formula`, `universo` y `fuente` — los tres
campos que alimentan la hoja `Definiciones`, sin los cuales una columna no es auditable.
Los valores del catálogo viven en gas-datos, igual que los del padrón.

**Dos decisiones que viven en la forma del tipo, no en el código que lo llena:**

1. **`porEstado` y `ratios` son records con clave de enum, y en zod eso es EXHAUSTIVO**:
   exigen las diez claves de estado y los tres ratios aunque valgan 0. Es a propósito. El
   export anterior contaba **8 de los 9 estados** de `IEstado` —faltaba `Sin Comunicación`—
   y no tenía balde para los puntos sin estado calculado, así que `Total Puntos` no cerraba
   contra la suma de sus columnas (verificado en test: 50 contra 49). Que el tipo lo exija
   es lo que impide que vuelva a pasar.
2. **Un ratio viaja con `numerador` y `denominador`, y vale `null` cuando el denominador es
   0.** Lo primero es lo que hace auditable el porcentaje: dividir las dos columnas tiene
   que dar la celda — hoy no da (una UN muestra 100 % con 7 sobre 8). Lo segundo distingue
   dos cosas que no son iguales: una unidad sin un solo equipo cargado no tiene 0 % de
   instalación, no tiene porcentaje.

`TipoExportJob` suma `"indicadores"` (el worker ya despacha por tipo).
`IFiltrosExportPuntosMedicion` suma `incluirSinUnidadNegocio`: los puntos sin unidad
asignada existen —8 de 58 en el tenant de test— y el export anterior los descartaba en
silencio recorriendo sólo las UNs.

`EstadoIndicador` se arma como `union(EstadoCorrectoraSchema, literal("Sin Estado"))` y no
como un enum de diez para que **no haya una segunda lista de estados que mantener**: si
mañana `IEstado` suma un valor, este tipo lo hereda y el record exhaustivo obliga a darle
columna.

⚠️ `entidades/indicadores-historicos/` (`IIndicadorHistorico`) **no tiene consumidores en
ningún repo del sistema** — relevado en gas-datos, gas-api-cliente, gas-web-cliente,
gas-cron y gas-web-admin. Es un intento anterior del mismo tema, y arrastra los mismos 8
estados. No lo toca este PR; se limpia en F2.4.

### 2026-08-26 - Ciclo de facturación por división (día de cierre)

`IConfigCliente.ciclosFacturacion` — el día del mes (1-28) en que cierra el período de
facturación de una división. Hoy sólo lo usa `"Residencial Agua"`: habilita el selector de
período en las vistas de detalle y el tipo de exportación "Periodo" (el "Mes" existente
queda como mes calendario).

El período rotulado por un mes es **media abierta**: `[diaCierre del mes anterior 00:00,
diaCierre de ese mes 00:00)`. Sin solapamientos ni huecos.

Tres decisiones que no se pueden cambiar sin volver a pensarlas:

1. **El corte es a las 00:00 locales, no a las 7:00.** El 7:00-6:59 del resto de las
   exportaciones es el día gas de las correctoras. Los medidores de agua reportan una vez
   por día y con corte a las 7:00 el reporte de madrugada del día de cierre caía en el
   período anterior.
2. **Tope 28.** Un cierre 29/30/31 no existe en todos los meses y el período quedaría sin
   definir en febrero.
3. **Ausente ≠ 1.** Sin `diaCierre` la división no tiene ciclo y todo se comporta como
   antes (mes calendario, ventana de N días en el detalle). No hay default.

⚠️ **`CiclosFacturacionPorDivisionSchema` es un `z.object` literal, NO
`z.partialRecord(DivisionSchema, ...)`.** Tomar `DivisionSchema` como valor desde
`cliente.model.ts` cierra el ciclo runtime `cliente.model → usuario/permiso → localidad →
cliente.model` y el barrel compilado explota con `ClienteSchema` undefined (pasó al
implementar esto: `TypeError: Cannot read properties of undefined (reading 'optional')` en
`dist/interfaces/entidades/localidad.js`). El import de `DivisionSchema` que estaba en el
archivo era **código muerto** —lo elidía tsc por no usarse— y por eso el ciclo no se veía;
`VistasPersonalizadasPorDivisionSchema` ya usaba `z.object` literal por el mismo motivo.
Sumar una división es agregar una clave.

No requiere cambios en gas-datos: `config` es `@Prop({ type: Object })`.

### 2026-08-25 - Config del dispositivo OCR y la lectura que calcula el backend

Dos huecos que aparecieron al poner el clasificador de dígito por rueda a leer medidores
reales en test.

**`configs-dispositivo/dispositivoOcr.ts`** — la config del equipo OCR estaba entera en
`config` (un `z.record(z.string(), z.any())`) y se cargaba a mano. Ahora tiene forma:
`ocrRoi` (ventana del registro en coordenadas fraccionales + rotación, calibrada una vez
por equipo porque la cámara va montada rígida), `anchoRegistro`, `ocrCeldas`,
`ocrCeldasIgnoradas` y `modeloMedidor`.

⚠️ **`modeloMedidor` es un enum (`ModeloMedidorOcr`) y no texto libre a propósito.** El
worker aplica el clasificador **solo** a los modelos que tiene entrenados: se entrena con
crops del odómetro real, y en un medidor que nunca vio la precisión cae a la mitad (medido:
97% contra 50%). Con texto libre, un modelo mal tipeado deshabilitaba el clasificador **en
silencio** y la lectura pasaba a OCR de línea sin que nadie se enterara. La lista blanca
operativa —con qué datos se entrenó cada uno y sus métricas— vive junto al modelo, en
`gas-ocr-worker/ocr_worker/models/entrenamiento.json`; acá está solo el catálogo de valores
válidos, que es lo que cruza el borde de la API y lo que el ABM debe ofrecer como combo.

**`IReporteOCR.lecturaBackend`** — `lectura` solo se promueve con consenso, así que cuando
la lectura cae a `revision` la propuesta del backend **se perdía**: quedaban la confianza y
las confianzas por celda, pero no el número. El operador que abre la cola tiene que leer la
foto a ojo (el OCR no le ahorra nada) y no hay forma de auditar la calidad del pipeline
sobre el histórico. Se persiste siempre, en m³.

⚠️ Ambos necesitan su `@Prop()` en gas-datos (`reporte.model.ts` y `dispositivo.model.ts`):
los schemas son estrictos y sin el `@Prop()` Mongoose descarta el valor **en silencio**.

### 2026-08-14 - La recepción por gateway como entidad (conectividad LoRaWAN)

Fase F0 de `/PLAN-CONECTIVIDAD-COBERTURA-LORAWAN-V3.md`. Aditivo y opcional: publicarlo no
cambia el comportamiento de ningún servicio.

**Un uplink LoRaWAN no es "el RSSI del dispositivo": es N recepciones, una por gateway que
lo escuchó.** Ese detalle llega hoy a `gas-entrada-lora` en `IUplink.metadatos[]`
(gatewayID, rssi, loRaSNR, location por gateway), viaja a la API de device… y **ninguna lo
lee**: `gas-sml`, `gas-api-ml107a`, `gas-api-euw300` y `gas-api-nme` no mencionan `rssi` en
todo su `src/`. Por eso `IDispositivo.rssi/snr/dr/adr` **están muertos** — el único escritor
de `rssi` en todo el sistema es `gas-api-uwm-nb`, que es NB-IoT, no LoRa. Quedan marcados
`@deprecated` (los sigue leyendo el padrón exportado y el detalle del PM de agua, siempre
vacíos; se limpian en F6).

- Nuevo `recepcion-uplink.ts`: `GatewayRecepcionSchema`, `UltimaRecepcionSchema` (estado del
  enlace en el último uplink, para embeber) y `RecepcionUplinkSchema` (traza histórica, la
  colección lleva TTL).
- `IDispositivo.ultimaRecepcion` — lo escribe `gas-entrada-lora`, único punto por donde
  pasan todos los uplinks de los tres network servers (ChirpStack v3, v4, Orbiwise). Escribir
  ahí evita tocar las ~8 APIs de device.
- `TipoAlertaSchema` suma `"Gateway sin reportar"` e `IAlerta` suma `idGatewayLorawan` + el
  virtual `gatewayLorawan`. **Es el primer tipo de alerta a nivel infraestructura**: no lleva
  `deveui` ni punto de medición. Hasta ahora un backhaul caído sólo se veía como N puntos
  "Sin Reportar" — los 3 gateways de ITCSA estuvieron 9 h 19 min caídos sin generar una sola
  alerta. La abre gas-cron **con histéresis** (antecedente: 16.570 alertas por flapping).

⚠️ **`distancia` se calcula contra `IGatewayLorawan.ubicacion`, NUNCA contra el `location`
de `rxInfo`.** Los gateways hospedados reportan la ubicación estática del packet forwarder:
los tres de ITCSA informan Chascomús estando en Mendoza, a 1.000 km. La cobertura actual
(`gas-field-tester`) usa `rxInfo` y por eso tiene las distancias mal.

`IRecepcionUplink` **no lleva virtuals de populate**: `IDispositivo`/`IPuntoMedicion` son del
SCC y un schema real de ese lado cierra el ciclo. Lo que hace falta para mostrar la fila va
denormalizado. `alerta.ts` sí usa el schema real de `IGatewayLorawan` (está fuera del SCC).
Verificado: `madge --circular` sobre `dist/` da 0.

⚠️ Necesita sus `@Prop()` en gas-datos (`dispositivo.model.ts` y `alerta.model.ts`): los
schemas son estrictos y sin el `@Prop()` Mongoose descarta el valor **en silencio**.

### 2026-08-11 - Grados-día con sentido: calefacción y refrigeración

La base de los grados-día **ya era paramétrica** (el rollup guarda el vector de 15 bases,
10 a 24 °C). Lo que estaba horneado era el **sentido**: en el nombre de los campos y en el
cálculo, `Σ max(0, base − T)` — sólo frío.

Alcanza para gas, donde la demanda sube con el frío y nada más. **No alcanza para
electricidad, cuya demanda es bimodal en temperatura**: sube con el frío y también con el
calor. Con un solo sentido, el verano de una red eléctrica se lee como si no pasara nada.

- `SentidoGradosDia` = `'calefaccion' | 'refrigeracion'`. **Ausente se lee como
  `calefaccion`**, que es lo que son todos los datos anteriores.
- `IResumenOperativoNivel.sentidoGradosDia` y `IResumenDesvioHijo.sentidoGradosDia`, al
  lado de `baseHdd` y por el mismo motivo: sin él el número no se interpreta — 600
  grados-día de calefacción y 600 de refrigeración describen estaciones opuestas.
- `IResumenDiarioLocalidad.gradosDiaRefrigeracion` y `gradosDiaOwmRefrigeracion`: los
  vectores diarios de CDD, contraparte de `gradosDia` y `gradosDiaOwm`.

**`gradosDia` sigue siendo calefacción** y no se renombra: tiene datos escritos y el
rename no aportaría nada que el `sentido` explícito no resuelva.

**Ausente ≠ cero** en los campos nuevos. Los días anteriores a este cambio no los tienen;
poblarlos exige recalcular la serie diaria de ERA5 (76 años de histórico), que es una
decisión aparte.


### 2026-08-11 - `OrigenClasificacion` suma `'division'`

Detectado leyendo el reporte del **primer dry-run desplegado en test**: 862 puntos de
`Residencial Agua` salían atribuidos a `patron-nombre` y su `commodity` a `manual`.

Las dos atribuciones eran falsas, y son justamente las que existen para poder auditar:

- Esos puntos se clasifican **por su división**, con certeza, sin evaluar ningún nombre.
- `patron-nombre` además fuerza `confianza: 'baja'` en el cálculo del clasificador, así
  que el caso **más** seguro del padrón quedaba registrado como el menos confiable.
- `manual` es peor: significa "lo decidió un operador", que es lo que acompaña a
  `bloqueada` en el resto del sistema. Atribuirle eso a un cálculo automático es mentir
  en el campo que existe para no mentir.

El valor faltaba y su ausencia obligaba a elegir entre dos mentiras. En el padrón de
Camuzzi afectaba a los 1.279 puntos residenciales más el `commodity` de los 4.473.

**Nada escrito para corregir**: todas las corridas fueron en dry-run.


### 2026-08-10 - `IClasificacionPunto.commodity` como campo propio

Bug de diseño encontrado al implementar el clasificador (F3): el `commodity` se
derivaba de `nivelRed.commodity`, y los tres ejes de catálogo (`tipoInstalacion`,
`subrol`, `segmentoUsuario`) se validan contra el catálogo de ese servicio. Pero
`nivelRed` sale de la **presión medida**, y hay dato de presión para **1.228 de 4.473**
puntos del padrón: una correctora con subrol conocido y sin presión **habría sido
rechazada al escribir**.

`commodity` pasa a ser campo propio y opcional. Cuando además hay `nivelRed`, los dos
tienen que coincidir (lo valida el backend). Es lo correcto de todas formas: el servicio
de un punto no es una propiedad de su nivel de red.

`mismoGrupoDeAgregacion()` ahora compara `commodity` primero (con fallback a
`nivelRed.commodity`) y **sigue exigiendo nivel de red en los dos**: sin nivel no se
puede afirmar que dos puntos estén en el mismo, y agregar entre niveles distintos es
justo lo que hay que impedir.


### 2026-08-10 - `categoriaTarifaria` -> `segmentoUsuario`, y fuera el eje económico

**Decisión de alcance**: la plataforma **no hace facturación ni valorización**, y en
principio no va a hacerlo. Todo lo que se había modelado como gancho económico era
especulativo — sin productor y sin plan de tenerlo — así que se saca. Vale la regla de
siempre: no hay campos en este paquete sin alguien que los escriba.

**Sacado** de `canal-descriptor.ts` y del catálogo:

- `DimensionEconomica` y `ICanalDescriptor.valorEconomicoDependeDe`, más los cinco usos
  en los canales NME.
- `neteable()` **se simplifica y se endurece**: antes consultaba
  `valorEconomicoDependeDe` para permitir excepciones; ahora **sentidos opuestos o
  bandas distintas nunca se netean**, y no hay forma de declarar un opt-in.

**La regla sobrevive, cambia el motivo.** No netear `whImportada` con `whExportada` no
se justificaba por el precio: se justifica porque **cuánto se inyectó** es el dato que
determina el alivio de carga del transformador de la zona y si se cruzó el umbral por
encima del cual el flujo se invierte. Eso es operación, y sí está en alcance. Sumarlas
sigue permitido (energía que cruzó el medidor es una magnitud real); restarlas, no.

**Renombrado**: `IClasificacionPunto.categoriaTarifaria` -> **`segmentoUsuario`**.

El eje sigue sirviendo —comparar un comercio con un comercio y no con un yacimiento, que
es justamente lo que hoy produce promedios sin significado— pero eso es **segmentación**,
no categoría de tarifa. Se renombra ahora porque no tiene ningún consumidor: en tres
fases más habría sido un bump en 34 repos.

Efecto secundario útil: **deja de depender del cuadro tarifario de ENARGAS**. Los ~247
puntos del padrón cuyo nombre no da ninguna pista se pueden segmentar por bandas de
consumo propias, sin pretender que sean las oficiales. Ese documento pasa de bloqueante
a innecesario, igual que el marco de generación distribuida.

`tou` se mantiene (perfilar demanda por franja horaria es operativo) pero se le quita la
lectura tarifaria: las bandas suman al total, y mezclar una banda con el total es doble
conteo — eso ya lo cubre `particion`.


### 2026-08-10 - Modelo canónico multi-vertical: descriptor de canal, clasificación y zona de balance

Fase F1 de `/PLAN-MODELO-CANONICO-MULTIVERTICAL.md`. **Todo aditivo, todo opcional, sin
migración y sin ningún consumidor todavía**: publicarlo no cambia el comportamiento de
ningún servicio.

Cinco archivos nuevos en `interfaces/entidades/`:

- **`commodity.ts`** — `CommoditySchema` (`gas|agua|electricidad|otro|na`). Fuente única
  de verdad, en archivo propio porque la necesitan tanto el catálogo (data pura) como las
  entidades que se persisten.
- **`canal-descriptor.ts`** — `ICanalDescriptor` + los ejes + `sumable()`, `neteable()`,
  `aggDe()`. **No es Zod a propósito**: es catálogo, no entidad; no se persiste ni viaja en
  un body. Mismo criterio que `METADATA_ENTIDADES_VINCULABLES`.
- **`perfil-lectura.ts`** — `IPerfilLectura`, `canalRef()`/`parseCanalRef()` y
  `CATALOGO_CANALES`, con un **slice deliberado de dos perfiles** (NUC correctora y NME
  medidor eléctrico). Agregar una familia es agregar una entrada; no toca lo publicado.
- **`clasificacion-punto.ts`** — `ClasificacionPuntoSchema` (Zod: se persiste) con los
  cuatro ejes + `mismoGrupoDeAgregacion()`.
- **`zona-balance.ts`** — `ZonaBalanceSchema`: jerarquía **de red** (la de UN → CO →
  Localidad es organizativa y no sirve para el balance), con nodo frontera, anidamiento,
  reversibilidad y observabilidad del almacenamiento.

`punto-medicion.ts` suma `clasificacion` (objeto embebido), `idsZonasBalance` y el virtual
`zonasBalance`.

**Tres decisiones que no se pueden cambiar sin volver a pensarlas:**

1. **`flowDirection` es parte de la IDENTIDAD del canal.** `whImportada` y `whExportada`
   tienen todos los demás ejes idénticos y **no son neteables**, porque la distribuidora
   paga la energía inyectada a su precio de compra y la vende a tarifa. De ahí que
   `neteable()` sea un predicado **más estricto** que `sumable()`, no un alias.
2. **`accumulation` incluye `extremoIntervalo`.** La demanda máxima del medidor eléctrico
   no es acumulado ni instantáneo, y es **la variable de facturación** de electricidad: se
   agrega con `max`, jamás con `sum`.
3. **`rolesRed` es un CONJUNTO y describe capacidad estructural, no sentido instantáneo.**
   Un usuario con paneles es consumo de noche y fuente al mediodía. El sentido de cada
   lectura lo dice el canal.

**Ciclos**: `IZonaBalance` está fuera del SCC de `IDispositivo` porque su
`idPuntoFrontera` es un `string` **sin populate** — deliberado, para no cerrar el ciclo y
poder usar el schema real en el populate `zonasBalance` del punto. Verificado con
`madge --circular` sobre `dist/`: 0.

`Rol` del descriptor se llama **`RolCanal`**: `Rol` ya existe en `tenant/usuario/permiso`
(rol de usuario) y el barrel colisionaba.

**Retrocompatibilidad**: `mismoGrupoDeAgregacion()` devuelve `false` cuando falta la
clasificación — "no sé" nunca autoriza. Mientras los 4.467 puntos de producción sigan sin
clasificar, ninguna agregación nueva se habilita. Es lo que permite ir desplegando esto
detrás de bambalinas sin mover ningún número que el cliente ya ve.


### 2026-08-10 - Asignación como proceso auditable (fase 1)

Primer PR de `PLAN-ASIGNACION-VINCULACION.md`. Sólo el modelo; los productores van en
gas-api-cliente.

**`fechaAsignacionDispositivo?: string | null` en las 5 entidades que no lo tenían** —
`correctora.ts`, `unidad-presion.ts`, `medidor-residencial.ts`, `medidor-electrico.ts`,
`dispositivo-externo-nuc.ts`. `medidor-residencial-agua.ts` ya lo declaraba desde antes,
**sin un solo escritor ni lector en todo el sistema** (relevado en gas-api-cliente,
gas-web-cliente, gas-sml, gas-api-integraciones): era el único campo de fecha del vínculo
dispositivo→entidad y estaba muerto.

**Por qué hace falta.** La fecha de asignación existía sólo del lado del punto
(`punto.fechaAsignacionXxx`, 7 campos). El vínculo dispositivo→entidad —que es el que se
escribe pisando `entidad.deveui`— no tenía fecha, así que un recambio de equipo era
destructivo y silencioso: no quedaba ni cuándo pasó. `scada.ts` **no** lleva el campo: se
vincula por `tag`, no por `deveui`, y no tiene un dispositivo asignable.

⚠️ Necesita su `@Prop({ type: Date })` en los 5 modelos de gas-datos. Los schemas son
estrictos y sin el `@Prop()` Mongoose descarta el valor **en silencio** — el mismo problema
documentado para `horaTruncada` y `tsCorrido`.

**`asignacion.ts` pasa de registro de UN/CO a evento de asignación.** La colección existía
con service, controller, índice `{idCliente, idEntidadModificada}`, 8 virtuals de populate y
un listado en gas-web-cliente (`standalone/listado-asignaciones/`), pero sus **únicos dos
escritores** eran `createAsignacionUnidadNegocio()` y `createAsignacionCentroOperativa()` de
`gas-api-cliente/src/entidades/dispositivos/dispositivos.service.ts`: sólo cambios de UN/CO
de un dispositivo. Ninguna asignación de equipo se registraba en ninguna parte.

- `EntidadesSchema` suma `"Medidor Residencial Agua"`, `"Medidor Eléctrico"`,
  `"Dispositivo Externo NUC"` y `"Punto de Medición"` — los 4 que faltaban para poder
  describir los vínculos reales.
- Nuevos `AccionAsignacionSchema` (`asignar` / `desasignar` / `reemplazar` / `cambio-fecha`),
  `OrigenAsignacionSchema` (`USUARIO` / `SISTEMA` / `MOVIL` / `IMPORT`) y
  `MotivoAsignacionSchema` (catálogo cerrado de 6).
- `AsignacionSchema` suma `accion`, `origen`, `motivo`, `observaciones`, `fechaVigencia`,
  `division`, `idEntidadAsignadaAnterior`, `nombreEntidadAsignadaAnterior`, y los 4
  populates nuevos.

**`fechaVigencia` no es `fechaCreacion`.** La primera es la fecha real de instalación o
retiro que declara quien opera; la segunda, cuándo se cargó. La distinción no es cosmética:
`fechaVigencia` es la que gobierna `buildPlanVinculacion`
(`gas-api-cliente/src/entidades/puntos-medicion/puntos-medicion.service.ts:1397`), o sea qué
reportes, registros y alertas cambian de punto. Un movimiento cargado con tres días de atraso
mueve el histórico de esos tres días.

**`origen` existe porque hay 4 caminos que asignan sin formulario** y se decidió mantenerlos:
la autocreación del medidor en el ingest (gas-sml / gas-api-mra-beta-ml107a, gateada por
`crearMedidorResidencialAutomatico`), el alta compuesta de la app móvil
(`POST /puntosDeMedicion/residencial-agua-con-medidor`), el importador de puntos y
`bulkCreate`. Sin la marca, el historial mezclaría actos de un operador con efectos del
sistema, y `idUsuario` quedaría vacío sin explicación.

**`idEntidadAsignada` pasa a aceptar `null`** (una desasignación no tiene destino) y la
entidad anterior se guarda **denormalizada, sin populate**: puede haberse borrado y el
historial tiene que seguir legible. ⚠️ En gas-datos `idEntidadAsignada` e `idUsuario` están
declarados `required` — hay que sacarlo, o toda desasignación y todo movimiento de origen
`SISTEMA` falla al escribir.

Los 4 populates nuevos usan los **schemas reales**, no `z.custom`, igual que los 8 que ya
estaban: `asignacion.ts` no es importado por ningún archivo del SCC de `IDispositivo`, así
que no cierra ciclo. Verificado: `npx madge --circular --extensions js dist/interfaces` da 0.

### 2026-08-06 - `tsCorrido` en el registro de correctora

`IRegistro` suma `tsCorrido?: boolean`: el `timestamp` de ese registro está corrido +1 h
respecto de la etiqueta que reportó el equipo. Sólo lo llevan los registros de correctoras
**American Meter**, que etiquetan la lectura horaria con el **inicio** de la hora mientras
el resto de los modelos la etiqueta con el **cierre** — y como el día gas corre de 7:00 a
6:00 ARG, sin corregir cada hora caía en el día gas equivocado. Plan completo en
`/PLAN-CORRIMIENTO-AMERICAN-METER.md` (raíz del sistema).

**No es un campo informativo: es el discriminante de convención.** Un registro sin la marca
está en la convención vieja. Eso es lo que permite que `/externo` de gas-api-cliente
devuelva la etiqueta original en los datos anteriores a la fecha de implementación —y que la
regla siga siendo correcta durante la ventana mixta entre el deploy y el backfill del
histórico, cuando la colección tiene documentos de las dos convenciones. También hace el
backfill idempotente y resumible.

⚠️ Necesita su `@Prop()` en `gas-datos/src/entidades/registros/registro.model.ts`. El
schema es estricto y sin el `@Prop()` Mongoose descarta el valor **en silencio**: le pasa
hoy a `horaTruncada`, que está en esta interfaz, lo setea gas-nuc4g y no tiene `@Prop()` —
en PROD hay 0 documentos con ese campo.

### 2026-08-06 - Grados-día proyectados desde el pronóstico

`IResumenOperativoNivel.pronosticoGradosDia` (nuevo `IPuntoGradosDiaPronostico`): los
próximos ~8 días de grados-día, para extender la curva.

**Va aparte de `serie` y NO entra en `gradosDiaAcumulado` ni en `desvioClimaticoPct`**: un
desvío que mezcla medición con pronóstico deja de ser una medición, y es el número con el
que se decide.

**Se calcula por Localidad y se agrega ponderado**, igual que la serie real. Hacerlo sobre
la temperatura ya promediada del nivel —que es lo que haría el frontend con `pronostico`—
subestima entre **9% y 24%** (medido sobre 29 días de una UN: −9,1% desde la media, −23,6%
desde `(Tmax+Tmin)/2`). Mismo Jensen que gobierna el resto del diseño.

`integracionHoraria` distingue los dos tramos: el pronóstico horario cubre ~48 h y permite
el método exacto; de ahí en adelante sólo hay máxima y mínima, y `(Tmax+Tmin)/2` subestima
−2,5% (medido sobre 790 pares Localidad-día). A partir del día 3 ese sesgo queda tapado por
la incertidumbre del pronóstico en sí, pero los dos tramos no se midieron igual y eso se dice.


### 2026-08-06 - Cinco tipos de alerta para las alarmas del SML/WRC

`TipoAlertaSchema` suma `"Flujo inverso"`, `"Falla de medición"`, `"Medidor detenido"`,
`"Fuga"` y `"Sobrecaudal"`. Son alarmas que el firmware **ya reporta en cada uplink** y que
`gas-api-wrc` **ya decodifica** (`/82/0`, 25 keys) y gas-sml **ya persiste** en cada reporte
horario — pero que no tenían ningún tipo de alerta donde expresarse, así que nadie las lee.
Análisis completo en `/ANALISIS-ALARMAS-SML-WRC.md` (raíz del sistema).

Medido en PROD sobre 3.052 equipos: 254 con `metering fault`, 321 con `meter_stop_alarm`,
236 con `leakage_alarm`, 90 con `reverse_flow_alarm`, 9 con `over_flow_alarm`. Ninguno
generó una sola alerta.

⚠️ **`metering_error_status` es un bitfield, no un enum** (`/80/0` key 6: bit 1 = metering
data error, bit 4 = metering fault). Se lee `(err & 16) !== 0`. En PROD hoy sólo toma los
valores 0 y 16, pero compararlo con `=== 16` se rompe el día que el firmware prenda bit 1.

⚠️ **`meter_stop_alarm` y `leakage_alarm` no son alertables tal cual.** Su criterio lo fija
la configuración del propio equipo (`/82/0` key 14 caudal mínimo de fuga, key 15 duración de
fuga, key 16 duración de consumo cero), así que el mismo flag no significa lo mismo en dos
equipos con distinta config. Verificado en PROD: `SML-4G-2601270290` tiene
`meter_stop_alarm=1` con consumo 0 y acumulado 0,08 m³ — es una casa deshabitada, no una
falla. Hay que relevar los umbrales del parque antes de conectarlas.

**El enum es único para todo el sistema y tiene tres listas divergentes** (hallazgo A7 de
`/ANALISIS-RECLAMO-SML-CAMUZZI.md`): el modelo Mongoose de puntos en gas-datos, el filtro del
listado en gas-web-cliente y el catálogo de export en gas-datos. Un tipo nuevo que no se dé
de alta en las tres queda invisible en los filtros.

No se tocó `TipoAlertaEnvioSchema` (`envio-sms.ts`): son las categorías que disparan canal
externo (SMS/push), no tiene ninguna categoría residencial, y qué alertas ameritan
notificación externa es una decisión de producto que todavía no se tomó.

### 2026-08-06 - Grados-día de relleno desde OpenWeatherMap

ERA5-Land publica con ~5 días de atraso, así que el último tramo del rango —el que se mira
para saber cómo viene el invierno— queda vacío. Desde el **27-jul-2026** la serie horaria de
OWM cubre las **24 h** de cada Localidad (antes eran 1 a 4 muestras por día), así que permite
el mismo cálculo por integración horaria, y con resolución por Localidad en vez de por celda
de 9 km.

`ResumenDiarioLocalidad` suma `gradosDiaOwm` (record por base, igual que el de ERA5) y
`PuntoSerieResumen` suma `gradosDiaProvisorio`. **Campo aparte, no reemplazo**: cuando llega
ERA5 gana solo, sin borrar nada.

**No cuesta requests**: el dato ya está en `registroclimas`. Se calcula en el `$group` por
hora que el rollup ya ejecuta.

⚠️ **Las dos series no son intercambiables.** Medido sobre 158 pares Localidad-día con ambas
completas: OWM corre **+0,48 °C de media** (mediana +0,25, p90 +1,90; 31% por encima de 1 °C)
más cálido que ERA5 — en base 18, ~0,3-0,5 grados-día por día. Como la normal sale de ERA5,
ese sesgo entra directo en el desvío. De ahí la bandera: lo que el lector necesita saber es
que **ese punto se va a mover**.

Mismo gate de calidad que ERA5: sólo con **≥ 20 horas** del día.


### 2026-08-05 - Banda p10-p90 del día y desvío por hijo

Lo que le faltaba al DTO para que la vista Resumen pueda dibujar los grados-día.

`ResumenDiarioLocalidadSchema` suma `gradosDiaNormalP10` y `gradosDiaNormalP90` (records
por base, igual que `gradosDiaNormal`, que es la mediana). `PuntoSerieResumenSchema` suma
los dos escalares equivalentes.

⚠️ **Los percentiles no son aditivos.** Sumar los p10 diarios NO da el p10 del acumulado:
los desvíos diarios se cancelan a lo largo de la temporada, así que la suma da una banda
mucho más ancha que la real y nada cae nunca afuera. La banda del acumulado se percentila
sobre acumulados de temporada — y eso necesita antes una definición de temporada, que es
un pendiente por cliente. Por eso estos campos son **sólo del día** y no hay acumulados
p10/p90 en el nivel.

`ResumenOperativoNivelSchema` suma `cantidadLocalidadesTotal` y
`cantidadLocalidadesConGeografia`: sin centroide no hay celda ERA5-Land y por lo tanto no
hay grados-día, y eso hay que poder decirlo. Son 175 Localidades de Naturgy BAN y todas
las de Metrogas, Ecogas y Naturgy NOA; mostrarlas como `0%` sería mentir sobre miles de
puntos. "Sin geografía cargada" pide una acción, "sin dato climático todavía" se resuelve
solo.

Nuevo `IResumenDesvioHijo` (`GET /resumen/desvio-hijos/:nivel` en gas-api-cliente),
separado de `IResumenClimaHijo` a propósito: depende del rango de fechas (la tarjeta
climática no, y se cachea por nivel+padre) y sale del rollup diario (la tarjeta sale de
`registroclimas`).

### 2026-08-05 - Grados-día en el rollup diario y en el DTO de resumen

Cierra el puente entre el histórico ERA5-Land —que vive en el PostgreSQL propio de
`gas-api-clima`— y las vistas, que leen Mongo. Los grados-día se **copian** al rollup en
vez de leerse al vuelo, para que el camino de servicio siga siendo una sola consulta.

`ResumenDiarioLocalidadSchema` suma `gradosDia`, `gradosDiaEfectivos` y `gradosDiaNormal`
(los tres como `z.record(z.string(), z.number())`, indexados por temperatura base),
`temperaturaEfectiva`, `heladaConsecutivos`, `climaConsolidado` y `claveGridEra5`.

**Se guarda el VECTOR de bases, no un escalar.** La base de grados-día todavía no está
decidida: se calibra con consenso de cada tenant (`PLAN-GRADOS-DIA.md` §F5-bis), porque un
ajuste puramente estadístico confundiría un shock tarifario con un cambio de comportamiento
térmico. Con el vector guardado, cambiar la base es una decisión de **lectura** y no obliga
a recalcular el rollup de las 395 Localidades.

⚠️ **`gradosDia` NO se deriva de `temperaturaMedia` del mismo documento.** Esa temperatura
viene de OpenWeatherMap y en PROD tiene ~1 muestra por día en la mayoría de las filas; los
grados-día salen de ERA5-Land, con las 24 horas y por integración horaria. Son dos series
distintas conviviendo en la misma fila.

`PuntoSerieResumenSchema` suma `gradosDia` y `gradosDiaNormal` como **escalares** ya
resueltos a la base vigente: el frontend dibuja una serie, no quince.
`ResumenOperativoNivelSchema` suma `baseHdd`, `gradosDiaAcumulado`,
`gradosDiaNormalAcumulado` y `desvioClimaticoPct`. `baseHdd` viaja explícita porque el
número no se interpreta sin ella — 600 grados-día base 18 y 600 base 22 describen inviernos
muy distintos.

Se dejó afuera `baseHddAplicada` a nivel de fila del rollup: su productor es el mecanismo de
calibración, que todavía no existe.


### 2026-08-04 - Ícono/color por estado configurable por cliente

`IConfigCliente.iconosEstado?: Partial<Record<IEstado, IconoEstado>>` — el cliente puede
reasignar qué ícono del catálogo fijo usa cada estado de punto de medición. El ícono trae
el color horneado (los assets son círculo de color + glifo blanco), así que elegir ícono
elige color. Caso de uso: Camuzzi invierte `Alerta` ↔ `Sin Reportar`.
Plan completo en `/PLAN-COLORES-ESTADO-POR-CLIENTE.md` (raíz del sistema).

`IconoEstadoSchema` es un `z.enum` de 9 slugs, uno por asset existente en los frontends.
Acá van **sólo los slugs**: el catálogo con asset + hex + variantes de card es un valor
que sólo consumen los frontends Angular y vive duplicado en gas-web-cliente y
gas-web-admin.

**`EstadoCorrectoraSchema` / `IEstado` se movieron de `entidades/correctora.ts` a
`entidades/estado.ts`** (archivo hoja, sólo depende de zod). Motivo: `cliente.model.ts`
necesita el schema como VALOR para el `z.partialRecord`, y tomarlo de `correctora.ts`
cerraba un ciclo runtime real — `correctora → localidad.ts → ClienteSchema → correctora`
(`localidad.ts` importa `ClienteSchema` como valor). `correctora.ts` **no** lo re-exporta:
el barrel de `entidades` exporta `./estado` y un `export *` duplicado haría ambigua la
exportación. Los 6 archivos que lo importaban (`correctora`, `punto-medicion`, `scada`,
`unidad-presion`, `medidor-residencial`, `medidor-residencial-agua`, `medidor-electrico`)
apuntan a `./estado`. Para los consumidores no cambia nada: importan de `'modelos'` y el
barrel sigue exportando `IEstado` una sola vez.

### 2026-08-03 - Registro NME: las 18 métricas del protocolo declaradas

`IRegistroMedidorElectrico` suma los 26 campos de las tarifas 1 y 2 (energías T1/T2 con
acumulado + delta + kilo, y las dos demandas de T2). Con eso están las **18 métricas** que
define el protocolo: 6 bases × 3 tarifas, `bit = base + 8×tarifa`, fPort `110 + bit`.

**Declarados a propósito sin productor.** Ningún firmware las reporta todavía
(`INTEGRACION_LORAWAN_NUBE_NME.md` §4: "Definido, sin soporte aún" para los bits 8-11 y
toda la tarifa 2). Se declaran igual porque **este es el paso caro** del cambio futuro:
este repo es dependencia de todos los servicios, así que un campo nuevo son un PR acá, un
bump en cada consumidor y un `@Prop()` en el schema de gas-datos — que es **estricto**, y
sin el `@Prop()` Mongoose descarta el valor en silencio. Mapear el fPort en cada servicio,
en cambio, es una línea. El día que el firmware las mande, no hay que tocar modelos.

No cuesta nada: un campo opcional ausente no ocupa lugar en el documento ni pide
migración. El `implements Exactly<IRegistroMedidorElectrico, ...>` del schema de gas-datos
fuerza que los dos lados queden alineados.

El medidor de banco ya lista dos de éstas — reporta `disponible_mask = 7199`, con los bits
10 y 11 (`3.8.0.1` y `4.8.0.1`) encendidos: el dato existe en el medidor, falta que el
firmware lo pueda reportar.

### 2026-08-03 - Serie climática histórica por celda (grados-día) — Modelos A

Primer PR de `PLAN-GRADOS-DIA.md`. Sólo la superficie que **cruza el borde de la API**;
el esquema del store histórico vive en las migraciones de `gas-api-clima`.

- Nuevo `clima-historico.ts`: `IGridEra5` (celda de la grilla ERA5-Land 0,1° ≈ 9 km a la
  que cae una Localidad) e `IClimaDiarioCelda` (DTO de lectura del día histórico:
  agregados, vector de grados-día, temperatura efectiva, helada consecutiva).
- `ILocalidad`: nuevo `gridEra5?: IGridEra5`. Lo escribe `gas-api-clima` al resolver la
  celda. Deriva de `ubicacion`: **Localidad sin centroide = sin celda = sin histórico**,
  hasta que cargue su geografía.
- `FuenteClima`: nuevo `"ERA5-Land"`.

**Por qué el histórico NO es una colección de Mongo.** Vive en un **PostgreSQL propio de
`gas-api-clima`**, fuera de `gas-datos`. El motivo no es performance: **el dataset no
tiene tenant** — es geodato público de referencia (reanálisis del Copernicus CDS), sin
`idCliente`, sin permisos, sin ciclo de vida ligado a un cliente. La regla "todo acceso a
DB pasa por gas-datos" gobierna datos de tenant. Es además lo que le da a `gas-api-clima`
el módulo de **lectura** que le faltaba para ser de verdad la "API única de clima".

**Se indexa por CELDA, no por Localidad**, y por eso el store crece sublinealmente: varias
Localidades comparten celda y la serie se guarda una sola vez. Medido en PROD: las 395
Localidades con centroide dan **353 celdas únicas** (10,6% de dedup).

**`esFallback` no es un detalle interno.** ERA5-Land es *sólo tierra*: 11 de esas 353
celdas (3,1%) caen en mar — Mar del Plata, Comodoro Rivadavia, Ushuaia, Necochea y otras
— y se resuelven con la celda contigua (6,4 a 11,1 km). Quien lee ese dato tiene que poder
saber que viene de un punto desplazado.

**`gradosDia` es un vector por base, no un escalar.** 18,3 °C es sólo la conversión de los
65 °F del default estadounidense; IRAM 11603 usa 18/20/22 y la base óptima real varía por
segmento. Guardar el vector permite recalibrar sin releer el histórico. Se calculan por
**integración horaria**, no por `(Tmax+Tmin)/2`, que subestima cuando la temperatura cruza
la base durante el día. Y **no se promedian entre Localidades**: `max(0, base − T)` es
convexa, así que por Jensen el HDD de una temperatura promediada queda sistemáticamente
por debajo del promedio de los HDD.

Lo que **no** entra en este PR, por no tener productor todavía: los campos de HDD en
`IResumenDiarioLocalidad`, la extensión de `IResumenOperativoNivel` y el DTO de la normal
climática. Van en Modelos B, cuando exista el código que los escribe.
También se descartó agregar `"HISTORICO"` a `TipoDatoClima`: la serie histórica no se
persiste en `registroclimas`, así que sería un valor sin productor.

### 2026-07-31 - Migración a schemas Zod v4

- Todas las interfaces pasaron a `XSchema` (Zod) + `IX = z.infer<typeof XSchema>`,
  mismo patrón que `gestion-modelos`. `package.json` agrega `zod`, `main`/`types`
  apuntan a `dist/`, hook `prepare` compila en el install del consumidor.
  `scripts/gen-json-schema.mjs` genera JSON Schema/OpenAPI desde los schemas.
- Ningún nombre de tipo (`IX`) existente se eliminó (verificado antes/después).
  Consumidores actuales (100% imports de tipos, 0 de valores, relevado antes de
  mergear) no se rompen por el merge en sí — el trabajo de actualizar los ~30
  consumidores para usar los schemas queda para otra sesión (ver `CONSUMIDORES.md`).
- Todos los imports de barrel (`from "."`, `from "../entidades"`, etc.) se
  reemplazaron por imports directos al archivo específico.
- El cluster de 19 archivos de `IDispositivo` (ver sección "De solo tipos a schemas
  Zod" arriba) usa `z.custom<T>()` entre sí. Verificado con
  `npx madge --circular --extensions js dist/interfaces`: **0 ciclos** en el JS
  compilado (el único chequeo confiable — sobre el `.ts` fuente madge da falsos
  positivos porque no distingue `import type`).
- `ModeloCorrectora`/`modelosCorrectoras` (modelo/marca de correctora) se mantuvo en
  `entidades/mensajes-nuc/mensajes-nuc.ts`, su ubicación original — no se dupliques
  en otro archivo (`correctora.ts` los reimportaba desde ahí antes de la migración;
  sigue haciéndolo, sin redefinirlos, para no chocar con el barrel de
  `entidades/index.ts`).
- Colisiones de nombre resueltas al promover types locales a `XSchema` (dos archivos
  distintos tenían un type con el mismo nombre, invisible antes porque nunca se había
  compilado el barrel completo como un solo programa): `envio-sms.ts` renombró su
  `TipoAlerta`/`Agrupacion` locales a `TipoAlertaEnvio`/`AgrupacionEnvio` (distintos de
  `alerta.ts`/`gas/agrupacion`); `mensajes-nuc.ts` renombró su `TipoMensaje` a
  `TipoMensajeNuc` (distinto del de `LLM/chat-tipos.ts`).

### 2026-07-31 - Configuración Global «Parámetros OBIS» (ciclo C)

- `IConfigCliente`: nuevo `parametrosObis?: IParametrosObis` — el `reporte_mask` de
  24 bits que el cliente quiere en todos sus NME. Cuarta configuración global, al
  lado de `sincHoraria`, `moduloClima` y `vistasPersonalizadas`.
- Nueva `IConfigDownlinkNme` (`configDownlinkNme.ts`) + `ICreate`/`IUpdate` y los
  types `EstadoConfigDownlinkNme` / `IIntentoConfigDownlinkNme`. Control por equipo
  del SET_CONFIG, espejo de `IConfigDownlinkEuw300`. Colección `configDownlinkNme`
  en gas-datos.
- **Es de un solo tiro, NO reconciliación.** La existencia del documento de control
  es lo que lo garantiza: la pasada de alta solo toma equipos que nunca lo tuvieron,
  así que un mask cambiado por BLE en campo no se pisa. Se descarta a propósito la
  reconciliación continua que recomienda la doc del firmware, porque dejaría sin
  sentido la pantalla OBIS de la app móvil.
- El estado nuevo `'esperando_equipo'` es para el equipo que nunca mandó un fPort
  100: el SET_CONFIG de 4 B lleva `tz` + mask juntos y no se le inventa una zona
  horaria. **No consume intentos.**

### 2026-07-31 - Estado 'fecha_invalida' en la recuperación NME (ciclo B)

- `EstadoRecuperacionNme`: nuevo `'fecha_invalida'` — la plataforma pidió un día
  futuro y el equipo lo rechazó (fPort 34 motivo 3). **Terminal**: reintentar
  repite el error.
- Sale de desambiguar `'error'`, que el ciclo A había dejado con dos significados
  opuestos: el original "falló el enqueue" (transitorio, se reintenta) y el motivo
  3 del fPort 34 (el pedido estaba mal armado, no reintentar). `'error'` vuelve a
  significar solo lo primero.
- **Al agregar un estado hay que darlo de alta en `ESTADOS_TERMINALES`**
  (`gas-cron/src/auxiliares/recuperacion-nme/constants.ts`), que es el único lugar
  que los enumera desde el ciclo B. Antes eran tres listas separadas y esa
  duplicación es justo lo que rompió `'sin_datos'`.

### 2026-07-30 - Ingesta v3 del NME (ciclo A de plataforma)

- `IDispositivoNme`: nuevos `reporteMask?` y `disponibleMask?` (u24 del fPort 100 de
  11 B). El primero es configuración (qué reporta), el segundo observación (qué lista el
  medidor). `reporteMask` **no** indica disponibilidad. `intervaloRegistroMin` queda
  declarado pero deprecado: el firmware dejó de mandarlo en junio 2026.
- `IRegistroMedidorElectrico`: nuevo `regresionAcumulado?` — marca la hora cuyo acumulado
  bajó respecto del último válido. La muestra no produce delta ni avanza el baseline, así
  que tras un recambio de medidor el equipo deja de producir deltas: este flag es cómo se
  encuentran los equipos que esperan intervención.
- `EstadoRecuperacionNme`: nuevo `'sin_datos'` — el equipo confirmó por fPort 34 que el día
  no tiene registros. Terminal. **No confundir con `'agotado'`**: acá el dato no existe,
  allá no lo pudimos traer; piden acciones opuestas.
- `IIntentoRecuperacionNme`: nuevo `motivo?` — el motivo del fPort 34 (1/2/3).

### 2026-07-29 - Demandas máximas horarias del NME

- `IRegistroMedidorElectrico`: nuevos `demandaMaxImportadaW`, `demandaMaxExportadaW`,
  `demandaMaxImportadaT1W`, `demandaMaxExportadaT1W` (OBIS 1.6.0 / 2.6.0 / 1.6.0.1 /
  2.6.0.1). **Snapshots en W al cierre de la hora, NO acumulados**: es la máxima desde el
  último reset de facturación del medidor. No calcular deltas ni sumarlos.
- Llegan por dos caminos con la misma forma: el reporte diario LoRaWAN (fPort 114/115/122/123)
  y el backfill BLE de la app móvil (claves `dmd_w`/`dmd_exp_w`/`dmd_t1_w`/`dmd_exp_t1_w` de
  la característica Registros `…06`).
- Ausencia = campo **omitido** (el medidor no lista ese OBIS, o el registro es previo al
  upgrade de firmware). El `-1` (`REGISTRO_AUSENTE`) sigue reservado al centinela
  `0xFFFFFFFF` del path LoRa.
- Los puertos de reporte diario ya no son fijos 110-113: son `110 + bit` del `reporte_mask`
  configurable (ver `INTEGRACION_LORAWAN_NUBE_NME.md` §4).

### 2026-07-30 - IMEI del UWM-NB (payload V4 cifrado)

- `IDispositivoUwmNb`: nuevo `imei?: string`. El payload V4 (AES) del UWM-NB deja el
  IMEI **en claro** (reemplaza al IMSI del V1, que pasa adentro del bloque cifrado…
  desaparece del frame) y es la clave de lookup para resolver `claveAes` del device
  antes de descifrar.
- `IReporteUWMNB`: nuevo `imei?: string`; `imsi` queda como campo del payload V1.

### 2026-07-29 - Catálogo de exportación y jobs de export

- Nuevo namespace `interfaces/gas/exportacion`: descriptores del catálogo
  (`IColumnaExportDescriptor`, `IFiltroExportDescriptor`, `IPresetColumnasExport`,
  `ICatalogoExport`), pedido y estado del job (`ICrearExportRequest`,
  `ICrearExportResponse`, `IExportJob`) y filtros del padrón de puntos
  (`IFiltrosExportPuntosMedicion`). `TipoExportJob` agrega `"puntos-medicion"`.
- El **catálogo con sus valores vive en gas-datos**
  (`entidades/puntos-medicion-export/puntos-medicion-export.catalogo.ts`), no acá: son
  valores runtime y romperían los servicios NestJS (ver "SOLO TIPOS" arriba). Acá solo
  está la forma que viaja por la API.
- `IExportJob` reemplaza las cinco copias sueltas de esa interfaz que había en el front
  y en los services de gas-api-cliente.

### 2026-07-28 - Tarjetas climáticas de la vista Resumen (1 pedido en vez de N)

- `resumen-operativo-nivel.ts`: nuevos `IResumenClimaHijo`, `IPuntoTemperaturaResumen`,
  `ITendenciaResumen` y `DireccionTendencia`. DTO de la grilla de drill-down de la vista
  Resumen (Clima): describe la tarjeta de cada hijo (UN / CO / Localidad) con clima
  actual, tendencia del pronóstico y serie de temperatura para el sparkline.
  Lo produce `GET /resumen/hijos/:nivel` en gas-api-cliente, que resuelve **todos** los
  hijos en una sola llamada. Antes el frontend pedía `GET /resumen/:nivel/:id` una vez
  por tarjeta (N veces las 4 consultas a gas-datos, devolviendo `serie[30]` +
  `pronostico[8]` para usar 6 valores).
- Es solo clima a propósito: consumo y conteos de parque no van en la tarjeta.

### 2026-07-27 - Módulo Clima activable por cliente

- `IConfigCliente`: nuevo `moduloClima?: IModuloClima` (`{ activo?: boolean }`), mismo
  patrón que `moduloCoberturaLorawan`. Gatea la sección "Clima" (vistas resumen) en
  gas-web-cliente: sin el flag no aparece en el menú y la ruta `/clima` redirige. Permite
  desplegar el frontend a producción con la funcionalidad aún sin liberar al cliente.
  No requiere cambios en gas-datos: `config` es `@Prop({ type: Object })`.

### 2026-07-27 - Revertido: helper `windChillC`

Se había agregado `auxiliares/clima.ts` con una función `windChillC` compartida entre
`gas-api-clima` y `gas-api-cliente`. **Se revierte**: al ser un valor y no un tipo,
dejó a los dos servicios en CrashLoopBackOff con `MODULE_NOT_FOUND` (ver la sección
"Este paquete es de SOLO TIPOS" arriba). La fórmula quedó duplicada en cada servicio,
documentada en ambos.

### 2026-07-27 - Granularidad del dato climático + sensación térmica

- `IRegistroClima`: nuevos `granularidad?: GranularidadClima` (`"horaria" | "diaria"`) y
  `sensacionTermica?: number` (°C). La serie horaria y la diaria se persistían ambas con
  `tipo: "PRONOSTICO"` y sin discriminante: el promedio del día usaba 1-3 muestras
  diurnas (nunca la madrugada) y la curva de pronóstico promediaba horas sueltas con la
  media del día, sesgando los primeros días. Los registros previos quedan sin
  `granularidad`: los `ACTUAL` históricos se tratan como horarios, los `PRONOSTICO` sin
  granularidad quedan fuera de los cálculos diarios.
- `IResumenDiarioLocalidad`: nuevos `sensacionTermicaMedia?` y `horasClima?` (horas
  distintas con dato: 24 = día completo). El clima del día ahora se calcula agrupando
  primero **por hora** (cada hora pesa igual y no se cuenta dos veces) y después por día.
  Corregido el comentario de `consumoResidencial`: es el delta del acumulado
  `valores.consumo`, no una suma de `consumoTotal`.
- `IPuntoSerieResumen`: nuevos `sensacionTermicaMedia?` y `horasClima?`.
  `IClimaResumen`: nuevo `sensacionTermica?`. `climaActual` pasa a ser el punto horario
  más cercano a ahora (antes: último `ACTUAL`, hasta 6 h de atraso).

### 2026-07-24 - Consumo parcial EUW300 (agua residencial)
- `IReporteDiarioEUW300`: agregado `consumoParcial?: number` (consumo del período =
  `consumo` de este reporte − `consumo` del reporte anterior del medidor). Lo calcula
  `gas-api-euw300`, mismo patrón que `IReporteSML.consumoParcial` en gas-sml /
  gas-api-mra-beta-ml107a.
- Aclarado que `consumo` (alias de `flujoAcumuladoActual`) es **acumulado/odómetro**,
  no parcial: el frontend lo sumaba a lo largo de la ventana e inflaba los cards de
  consumo 24hs / mensual / bimestral.
- `IReporteHorarioEUW300`: `flujoAcumuladoInicial` e `incrementosHorarios` ahora vienen
  escalados según `unidadFlujoAcumulado` (antes eran enteros crudos, a diferencia del
  reporte diario).

### 2026-07-16 - Recuperación de registros faltantes NME (GET_HISTORIC)
- Nueva interfaz `IRecuperacionNme` (`recuperacion-nme.ts`) + `ICreate/IUpdate` y
  types `EstadoRecuperacionNme` / `IIntentoRecuperacionNme`. Control y auditoría de
  la recuperación de días incompletos de un NME: gas-cron detecta huecos en
  `registrosmedidorelectrico`, encola y envía un downlink GET_HISTORIC (fPort 108) a
  ChirpStack, y persiste estado/intentos por (`deveui`, `dia`). Colección
  `recuperacionNme` en gas-datos.

### 2026-07-08 - Vista personalizada para división Residencial
- `DivisionConVistaPersonalizada`: ahora incluye `"Residencial"` además de
  `"Correctoras"`
- `IVistasPersonalizadasPorDivision`: agregado `Residencial?`
- Nuevos types: `ColumnaVistaPersonalizadaResidencial` (`consumoInstantaneo`,
  `consumo`, `consumoCorregido`, `bateria`) y `ColumnaVistaPersonalizada`
  (unión de correctoras + residencial). `IVistaPersonalizadaColumna.key` usa
  la unión.

### 2026-06-26 - Subfiltro por tipo de alerta en Punto de Medición
- `IPuntoMedicion`: agregado `tiposAlertaActivos?: ITipoAlerta[]` (campo calculado por
  el backend). Permite subfiltrar el listado de puntos por tipo de alerta cuando
  `estado === "Alerta"`. Reutiliza el type `ITipoAlerta` de `alerta.ts`. Se espeja la
  señal de `estado` en los write-paths de cada división (no se consulta la colección
  `alertas`, salvo SCADA que la recomputa por ser 1:N con closure confiable).

### 2026-06-08 - Nueva división "Medidores Eléctricos" (dispositivo NME)
- Agregado `"Medidores Eléctricos"` al type `Division`
- Agregado `"NME"` a `TipoDispositivoGas` y `TIPOS_DISPOSITIVOS`
- Nuevas interfaces: `IMedidorElectrico`, `IRegistroMedidorElectrico`, `IDispositivoNme`
- `IPuntoMedicion`: agregados `idMedidorElectrico`, `fechaAsignacionMedidorElectrico` y
  virtual `medidorElectrico`
- `IAlerta`: agregados `idMedidorElectrico` y virtual `medidorElectrico`

### 2025-10-15 - Soporte de teléfonos SMS para NUC v2.0
- Agregados `telefono1`, `telefono2`, `telefono3` a `IConfigDispositivoNUC4G`
- Agregados campos de teléfono a `ISetConfiguracionV2`
- Agregados campos GPIO (`tipo_input_1`, `tipo_input_2`) a `ISetConfiguracionV2`

## Referencias

- Ver `/CLAUDE.md` (raíz del sistema) para arquitectura general
- Ver `/NUC/CLAUDE.md` para detalles del firmware NUC
- Ver `/NUC/NUC-2/CLAUDE.md` para funcionalidad GPIO del NUC v2.0
