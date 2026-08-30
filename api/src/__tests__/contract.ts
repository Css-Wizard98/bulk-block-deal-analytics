// Loads the LOCKED OpenAPI contract (docs/contracts/openapi.yaml) and
// exposes a helper that validates a real HTTP response body against the
// exact response schema declared for a given path+method+status in that
// file — so a "contract test" here means literally validating against
// the parsed OpenAPI document, not a hand-copied re-description of it
// (per the task instructions and Execution Plan Rule R1).
import path from 'path';
// eslint-disable-next-line @typescript-eslint/no-var-requires
import SwaggerParser from '@apidevtools/swagger-parser';
import Ajv, { AnySchema } from 'ajv';
import addFormats from 'ajv-formats';

const OPENAPI_PATH = path.resolve(__dirname, '../../../docs/contracts/openapi.yaml');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type JsonSchema = any;

/**
 * OpenAPI 3.0 schemas use `nullable: true` instead of standard JSON
 * Schema's `type: [X, "null"]`, and don't set `additionalProperties:
 * false` (so extra/invented fields would silently pass ajv validation
 * even though the contract doesn't list them). This walks a dereferenced
 * schema and:
 *   1. converts `nullable: true` into a `type` array including "null"
 *      (so fields the API legitimately returns as null validate), and
 *   2. adds `additionalProperties: false` to every object schema that
 *      doesn't already declare it (so a field invented beyond the
 *      contract fails validation instead of passing silently).
 * This only transforms the schema used for testing; it never modifies
 * docs/contracts/openapi.yaml itself.
 */
function toStrictJsonSchema(schema: JsonSchema): JsonSchema {
  if (schema === null || typeof schema !== 'object') return schema;
  if (Array.isArray(schema)) return schema.map(toStrictJsonSchema);

  const result: JsonSchema = {};
  for (const [key, value] of Object.entries(schema)) {
    result[key] = toStrictJsonSchema(value);
  }

  if (result.nullable === true) {
    if (Array.isArray(result.type)) {
      if (!result.type.includes('null')) result.type.push('null');
    } else if (typeof result.type === 'string') {
      result.type = [result.type, 'null'];
    }
    delete result.nullable;
  }

  if (result.type === 'object' && result.additionalProperties === undefined) {
    result.additionalProperties = false;
  }

  return result;
}

let dereferencedDoc: JsonSchema | null = null;

async function loadDereferencedDoc(): Promise<JsonSchema> {
  if (dereferencedDoc) return dereferencedDoc;
  // SwaggerParser.dereference resolves every internal $ref (e.g.
  // '#/components/schemas/Deal') in place, so the schema pulled from a
  // given path/method/status below is the fully-expanded real shape —
  // not a hand-retyped copy of it.
  dereferencedDoc = (await SwaggerParser.dereference(OPENAPI_PATH)) as JsonSchema;
  return dereferencedDoc;
}

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

/**
 * Returns an ajv-compiled validator for the response schema declared at
 * `paths[apiPath][method].responses[status].content['application/json'].schema`
 * in the locked openapi.yaml (fully dereferenced).
 */
export async function getResponseValidator(
  apiPath: string,
  method: 'get' | 'post' | 'delete',
  status: string,
) {
  const doc = await loadDereferencedDoc();
  const operation = doc.paths[apiPath]?.[method];
  if (!operation) {
    throw new Error(`No operation found in openapi.yaml for ${method.toUpperCase()} ${apiPath}`);
  }
  const responseSchema = operation.responses?.[status]?.content?.['application/json']?.schema;
  if (!responseSchema) {
    throw new Error(
      `No ${status} application/json schema found in openapi.yaml for ${method.toUpperCase()} ${apiPath}`,
    );
  }

  const strictSchema = toStrictJsonSchema(responseSchema) as AnySchema;
  return ajv.compile(strictSchema);
}
