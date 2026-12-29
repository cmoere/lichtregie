// Small validator for the JSON Schemas of the API. The same schemas are printed in the OpenAPI documentation,
// so documentation and behaviour cannot drift apart. Unknown fields are refused.
import {fail} from "./errors.mjs";

const typeOf = value => value === null ? "null" : Array.isArray(value) ? "array" : Number.isInteger(value) ? "integer" : typeof value;

export function check(schema, value, path = "", problems = []) {
  const add = text => { problems.push(`${path || "Anfrage"}: ${text}`); return problems; };
  if (schema.anyOf) {
    if (!schema.anyOf.some(option => !check(option, value, path, []).length)) add("ungültiger Wert");
    return problems;
  }
  const type = typeOf(value), types = [schema.type].flat().filter(Boolean);
  if (types.length && !types.includes(type) && !(type === "integer" && types.includes("number"))) return add(`erwartet ${types.join(" oder ")}`);
  if (schema.enum && !schema.enum.includes(value)) return add(`erlaubt sind ${schema.enum.join(", ")}`);
  if (type === "number" || type === "integer") {
    if (!Number.isFinite(value) || value < (schema.minimum ?? -Infinity) || value > (schema.maximum ?? Infinity)) add(`erlaubt ist ${schema.minimum ?? "…"} bis ${schema.maximum ?? "…"}`);
  } else if (type === "string") {
    if (value.length < (schema.minLength ?? 0) || (schema.minLength && !value.trim())) add(value.trim() ? "ist zu kurz" : "darf nicht leer sein");
    if (value.length > (schema.maxLength ?? 2000)) add(`höchstens ${schema.maxLength ?? 2000} Zeichen`);
    if (schema.pattern && !new RegExp(schema.pattern, "u").test(value)) add("hat ein ungültiges Format");
  } else if (type === "array") {
    if (value.length > (schema.maxItems ?? 1000)) return add(`höchstens ${schema.maxItems ?? 1000} Einträge`);
    if (value.length < (schema.minItems ?? 0)) add(`mindestens ${schema.minItems} Einträge`);
    if (schema.uniqueItems && new Set(value.map(item => JSON.stringify(item))).size !== value.length) add("enthält doppelte Einträge");
    if (schema.items) value.forEach((item, index) => check(schema.items, item, `${path}[${index}]`, problems));
  } else if (type === "object" && (schema.properties || schema.additionalProperties)) {
    for (const name of schema.required ?? []) if (!Object.hasOwn(value, name)) problems.push(`${path ? `${path}.` : ""}${name}: fehlt`);
    const names = Object.keys(value);
    if (names.length > (schema.maxProperties ?? 1000)) return add("zu viele Einträge");
    for (const name of names) {
      const inner = Object.hasOwn(schema.properties ?? {}, name) ? schema.properties[name] : schema.additionalProperties, place = path ? `${path}.${name}` : name;
      if (["__proto__", "constructor", "prototype"].includes(name) || !inner) problems.push(`${place.slice(0, 80)}: unbekanntes Feld`);
      else if (inner !== true) check(inner, value[name], place, problems);
    }
  }
  return problems;
}

export function validate(schema, value) {
  const problems = check(schema, value);
  if (problems.length) fail("invalid_request", problems[0], problems.slice(0, 20));
  return value;
}
