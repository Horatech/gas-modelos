// Package esquema expone la metadata de persistencia de las entidades de
// INSIDEht, derivada de las anotaciones .meta() de los schemas zod de
// gas-modelos.
//
// Es la fuente única para gas-datos-go: en vez de declarar a mano qué
// campos castea, qué paths son array y qué virtuals popula, todo sale del
// mismo bundle que describe los tipos de los consumidores TypeScript.
//
// El código (bundle_json.go, construir.go, metadata.go) es una COPIA del
// paquete go/esquema de seguridad-modelos-nest (que sale de gestion-modelos) más
// normalizar(), en bundle_json.go. La convención de anotaciones es la misma. Cuando exista el motor
// común (GPE-282) este paquete debería pasar a ser el compartido; mientras
// tanto, un arreglo en uno se replica en el otro.
//
// Lo que este paquete NO hace, a propósito:
//
//   - NO valida bodies. El legacy (Mongoose en strict mode) DESCARTA las
//     claves desconocidas en silencio; validar con las reglas de zod empezaría
//     a RECHAZAR bodies que el legacy aceptaba, que es un cambio de contrato.
//   - NO genera structs. El motor trabaja con documentos dinámicos
//     (map[string]any / bson.M).
package esquema

import _ "embed"

// bundleCrudo es el bundle JSON Schema commiteado. Se regenera con
// `npm run gen:bundle-go` desde dist/json-schema/index.json, que está
// gitignored y por eso no se puede embeber directo.
//
//go:embed bundle.json
var bundleCrudo []byte

// Bundle devuelve el JSON Schema con las anotaciones x-*, para que lo lea el
// motor común (datos-go-motor/esquema).
func Bundle() []byte { return bundleCrudo }
