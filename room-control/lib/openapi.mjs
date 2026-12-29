// OpenAPI 3.1 description, made from the table of routes.
import {errorCodes} from "./errors.mjs";
import {scopes} from "./auth.mjs";

const answers = {
  "/ping": {service: "pgb-light-room-control", api: 1, version: "0.44.0", name: "Gemeindesaal", setup: false},
  "/status": {version: "0.44.0", name: "Gemeindesaal", time: 1798509600000, on: true, scene: {id: "7d1f…", name: "Gottesdienst"}, brightness: 80, held: false, offAt: null, zones: {"a81c…": {level: 80, color: null, white: null, available: true}}, control: {owner: "room", state: "room", holder: null}, lock: {locked: false, all: false, reason: ""}}
};
const words = {wrong: ["invalid_request", "invalid_json", "unsupported_type"], body: ["too_large"]};
export function createOpenApi({routes, version, origin}) {
  const paths = {}, codes = names => [...new Set(names)].reduce((map, name) => { const [status] = errorCodes[name]; (map[status] ??= []).push(name); return map; }, {});
  for (const route of routes) {
    const names = ["too_many_requests", "not_local", "internal", ...(route.scope === "public" ? [] : ["not_authenticated", "forbidden"]), ...(route.path.includes("{") ? ["not_found"] : []), ...(route.body ? [...words.wrong, ...words.body] : []), ...(route.query ? ["invalid_request"] : []),
      ...(route.scope === "control" ? ["foh_active", "locked", "conflict"] : []), ...(route.scope === "foh" ? ["owned_by_other", "lease_lost"] : []), ...(route.path === "/pair" ? ["wrong_code"] : []), ...(route.path === "/auth/login" ? ["wrong_login"] : []), ...(route.tag === "Geräte" && route.body ? ["conflict", "protected_output", "unsafe_fixture"] : [])];
    const operation = {
      operationId: `${route.method.toLowerCase()}${route.path.replace(/[^a-zA-Z]+(.)?/g, (_, sign) => (sign ?? "").toUpperCase())}`, tags: [route.tag], summary: route.summary,
      description: [route.scope === "public" ? "Ohne Anmeldung." : `Benötigt die Berechtigung \`${route.scope}\` (${scopes[route.scope]}).`, route.people ? "Nicht für iPads." : "", route.note ?? ""].filter(Boolean).join(" "),
      ...(route.scope === "public" ? {security: []} : {}),
      parameters: [...[...route.path.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({name, in: "path", required: true, schema: {type: "string"}})), ...Object.entries(route.query?.properties ?? {}).map(([name, schema]) => ({name, in: "query", required: false, schema}))],
      ...(route.body ? {requestBody: {required: !route.optional, content: {"application/json": {schema: route.body, ...(route.example ? {example: route.example} : {})}}}} : {}),
      responses: {[route.status]: {description: "Erfolg", content: {"application/json": {schema: {type: "object"}, ...(answers[route.path] ? {example: answers[route.path]} : {})}}},
        ...Object.fromEntries(Object.entries(codes(names)).map(([status, list]) => [status, {description: list.map(name => `\`${name}\`: ${errorCodes[name][1]}`).join("\n\n"), content: {"application/json": {schema: {$ref: "#/components/schemas/Error"}, example: {error: {code: list[0], message: errorCodes[list[0]][1]}}}}}]))}
    };
    (paths[`/api/v1${route.path}`] ??= {})[route.method.toLowerCase()] = operation;
  }
  return {openapi: "3.1.0", info: {title: "PGB Light Room Control", version, description: `Schnittstelle der Raumlichtsteuerung. Sie ist nur im eigenen Netzwerk erreichbar.

**Anmelden:** Personen melden sich mit \`POST /api/v1/auth/login\` an (Cookie), iPads und PGB Light verbinden sich einmal mit einem Code (\`POST /api/v1/pair\`). Andere Systeme, zum Beispiel Wandtaster, senden einen API-Schlüssel: \`Authorization: Bearer pgbk_…\`.

**Echtzeit:** \`wss://…/api/v1/events\` (WebSocket, gleiche Anmeldung). Der Server sendet \`{"type":"state","state":{…}}\` bei jeder Änderung, \`{"type":"changed","topics":["scenes"]}\`, wenn Einstellungen neu gelesen werden sollen, und \`{"type":"warning","kind":"auto-off","at":…}\` vor dem automatischen Ausschalten. Ein Lichtpult sendet darüber \`{"type":"beat","lease":"…","frames":{…}}\`.

**Fehler** haben immer die Form \`{"error":{"code":"…","message":"…","details":…}}\`. Programme werten \`code\` aus.

**Version:** Alles unter \`/api/v1\` bleibt verträglich; neue Felder können dazukommen.`},
    servers: [{url: origin}], tags: [...new Set(routes.map(route => route.tag))].map(name => ({name})), security: [{apiKey: []}, {session: []}, {panel: []}], paths,
    components: {securitySchemes: {apiKey: {type: "http", scheme: "bearer"}, session: {type: "apiKey", in: "cookie", name: "pgb_session"}, panel: {type: "apiKey", in: "cookie", name: "pgb_panel"}},
      schemas: {Error: {type: "object", required: ["error"], properties: {error: {type: "object", required: ["code", "message"], properties: {code: {type: "string", enum: Object.keys(errorCodes)}, message: {type: "string"}, details: {}}}}}}}};
}
