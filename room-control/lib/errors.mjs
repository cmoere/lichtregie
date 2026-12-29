// Every error of the API: code → HTTP status and German text. The documentation lists the same table.
export const errorCodes = Object.freeze({
  invalid_request: [400, "Die Anfrage ist unvollständig oder enthält ungültige Werte."],
  invalid_json: [400, "Die Anfrage enthält kein gültiges JSON."],
  not_authenticated: [401, "Melde dich an oder verbinde dieses Gerät neu."],
  wrong_login: [401, "Benutzername oder Passwort ist falsch."],
  wrong_code: [401, "Der Code ist falsch oder abgelaufen."],
  forbidden: [403, "Dafür fehlt die Berechtigung."],
  not_local: [403, "Diese Adresse ist nur im eigenen Netzwerk erreichbar."],
  wrong_origin: [403, "Die Anfrage kommt von einer fremden Webseite."],
  not_found: [404, "Das gibt es hier nicht (mehr)."],
  method_not_allowed: [405, "Diese Aktion gibt es unter dieser Adresse nicht."],
  conflict: [409, "Das passt nicht zum aktuellen Stand."],
  foh_active: [409, "Die Beleuchtung wird derzeit durch die Veranstaltungstechnik gesteuert. Die Raumsteuerung ist vorübergehend eingeschränkt."],
  owned_by_other: [409, "Ein anderes Lichtpult steuert gerade das Licht."],
  lease_lost: [409, "Diese Übernahme gilt nicht mehr."],
  already_set_up: [409, "Der Server ist schon eingerichtet."],
  in_use: [409, "Das wird noch verwendet."],
  too_large: [413, "Die Anfrage ist zu groß."],
  unsupported_type: [415, "Sende die Daten als application/json."],
  protected_output: [422, "Dieser DMX-Ausgang ist für Sicherheits- oder Notbeleuchtung gesperrt."],
  unsafe_fixture: [422, "Dieses Gerät darf hier nicht angesteuert werden."],
  locked: [423, "Die Bedienung ist gesperrt."],
  too_many_requests: [429, "Zu viele Anfragen. Warte einen Moment."],
  internal: [500, "Im Server ist ein Fehler aufgetreten."],
  not_ready: [503, "Der Server startet noch."]
});

export class ApiError extends Error {
  constructor(code, message, details) {
    super(message ?? errorCodes[code]?.[1] ?? errorCodes.internal[1]);
    this.code = Object.hasOwn(errorCodes, code) ? code : "internal";
    this.status = errorCodes[this.code][0];
    if (details !== undefined) this.details = details;
  }
}
export const fail = (code, message, details) => { throw new ApiError(code, message, details); };
