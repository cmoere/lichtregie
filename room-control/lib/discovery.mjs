// Makes the server known in the local network: http(s)://licht.local for iPads, and a service entry for PGB Light.
import multicastDns from "multicast-dns";

export const serviceType = "_pgb-room._tcp.local";
export function createDiscovery({name, port, addresses, title, version, onError = () => {}, options = {}}) {
  const host = `${name}.local`, instance = `${title.replace(/[.\\]/g, " ").slice(0, 50)}.${serviceType}`;
  let mdns;
  try { mdns = multicastDns({reuseAddr: true, ...options}); } catch (error) { onError(error); return {close() {}}; }
  const records = () => {
    const a = addresses().map(data => ({name: host, type: "A", ttl: 120, flush: true, data}));
    return {a, ptr: {name: serviceType, type: "PTR", ttl: 120, data: instance}, srv: {name: instance, type: "SRV", ttl: 120, flush: true, data: {port, target: host, weight: 0, priority: 0}},
      txt: {name: instance, type: "TXT", ttl: 120, flush: true, data: [`v=${version}`, "api=1"]}};
  };
  mdns.on("error", onError); mdns.on("warning", () => {});
  mdns.on("query", query => {
    const {a, ptr, srv, txt} = records(), answers = [], additionals = [];
    for (const question of query.questions) {
      const wanted = question.name.toLowerCase(), any = question.type === "ANY";
      if (wanted === host && (question.type === "A" || any)) answers.push(...a);
      else if (wanted === serviceType && (question.type === "PTR" || any)) { answers.push(ptr); additionals.push(srv, txt, ...a); }
      else if (wanted === instance.toLowerCase()) { if (question.type === "SRV" || any) { answers.push(srv); additionals.push(...a); } if (question.type === "TXT" || any) answers.push(txt); }
    }
    if (answers.length) mdns.respond({answers, additionals}, () => {});
  });
  const announce = () => { const {a, ptr, srv, txt} = records(); if (a.length) mdns.respond({answers: [ptr, srv, txt, ...a]}, () => {}); };
  mdns.on("ready", announce);
  const timer = setInterval(announce, 60000); timer.unref();
  return {announce, close() { clearInterval(timer); try { mdns.destroy(); } catch { /* closed */ } }};
}
