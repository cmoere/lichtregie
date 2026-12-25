/* Direct connection to the PGB Light computer in the same network (lib/local-exchange.cjs). */
const token = location.hash.slice(1);
const lost = "Keine Verbindung zum PC. Handy und PC müssen im selben WLAN sein, und das Fenster am PC muss offen bleiben.";

async function ask(path, options = {}) {
  let response;
  try { response = await fetch(path, {...options, headers: {...options.headers, Authorization: `Bearer ${token}`}, signal: AbortSignal.timeout(60000)}); }
  catch { throw Error(lost); }
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(answer.error || lost);
  return answer;
}
export const openLocal = () => {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw Error("Dieser Link ist unvollständig. Scanne den QR-Code am PC noch einmal.");
  return ask("/api/open");
};
export const sendLocal = (body, type) => ask("/api/submit", {method: "POST", headers: {"Content-Type": type}, body});
