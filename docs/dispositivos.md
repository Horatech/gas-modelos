# Dispositivos y convenciones de dominio

Movido desde `CLAUDE.md` el 2026-12-21 (GPE-353), sin cambios de contenido.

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


## Referencias

- Ver `/CLAUDE.md` (raíz del sistema) para arquitectura general
- Ver `/NUC/CLAUDE.md` para detalles del firmware NUC
- Ver `/NUC/NUC-2/CLAUDE.md` para funcionalidad GPIO del NUC v2.0
