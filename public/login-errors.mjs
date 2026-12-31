/** Preserve the provider's distinction without attempting to discover accounts. */
export function loginError(error, {byName = false} = {}) {
  switch (error?.code) {
    case "auth/unknown-login-name": return "Benutzername in dieser Organisation nicht gefunden. Prüfe den Benutzernamen oder nutze deine E-Mail-Adresse.";
    case "auth/invalid-email": return "Die E-Mail-Adresse ist ungültig. Prüfe die Schreibweise.";
    case "auth/user-not-found": return byName ? "Das Konto zu diesem Benutzernamen wurde nicht gefunden." : "Die E-Mail-Adresse wurde nicht gefunden.";
    case "auth/wrong-password": return "Das Passwort ist falsch.";
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials": return byName ? "Anmeldung fehlgeschlagen. Prüfe den Benutzernamen und das Passwort." : "Anmeldung fehlgeschlagen. Prüfe die E-Mail-Adresse und das Passwort.";
    case "auth/user-disabled": return "Dieses Konto ist deaktiviert.";
    case "auth/too-many-requests": return "Zu viele Anmeldeversuche. Versuche es später erneut.";
    case "auth/network-request-failed":
    case "unavailable":
    case "deadline-exceeded": return "Anmeldedienst nicht erreichbar. Prüfe deine Internetverbindung.";
    case "auth/web-storage-unsupported": return "Der Browser lässt das Speichern der Anmeldung nicht zu.";
    default: return "Die Anmeldung konnte nicht abgeschlossen werden. Versuche es erneut.";
  }
}
