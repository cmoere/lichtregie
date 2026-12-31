"use strict";

const multicastDns = require("multicast-dns");
const {randomBytes} = require("node:crypto");

const service = "_os2l._tcp.local";

function os2lRecords(address, port, tag, ttl = 120) {
  const instance = "PGB Light " + tag + "." + service;
  const host = "pgb-light-" + tag + ".local";
  return [
    {name: service, type: "PTR", ttl, data: instance},
    {name: instance, type: "SRV", ttl, flush: true, data: {target: host, port}},
    {name: instance, type: "TXT", ttl, flush: true, data: [Buffer.alloc(0)]},
    {name: host, type: "A", ttl, flush: true, data: address}
  ];
}

function advertiseOs2l({address, port, onState, createSocket = multicastDns}) {
  const tag = randomBytes(4).toString("hex");
  const records = os2lRecords(address, port, tag);
  const mdns = createSocket({interface: address, bind: "0.0.0.0"});
  let ready = false, closed = false;
  function failed() { if (!closed) onState(false); }
  mdns.on("error", failed);
  mdns.on("warning", failed);
  mdns.on("ready", () => {
    if (closed) return;
    mdns.respond(records, error => {
      if (closed) return;
      ready = !error;
      onState(ready);
    });
  });
  mdns.on("query", (message, peer) => {
    if (closed) return;
    const answers = records.filter(record => message.questions.some(q =>
      q.name.toLowerCase().replace(/\.$/, "") === record.name.toLowerCase() && (q.type === "ANY" || q.type === record.type)));
    if (!answers.length) return;
    const additionals = records.filter(record => !answers.includes(record));
    const legacy = peer?.port && peer.port !== 5353;
    mdns.respond({id: legacy ? message.id : 0, questions: legacy ? message.questions : [], answers, additionals}, legacy ? peer : null, error => {
      if (error) failed();
    });
  });
  return () => {
    if (closed) return;
    closed = true;
    if (ready) mdns.respond(os2lRecords(address, port, tag, 0), () => mdns.destroy());
    else mdns.destroy();
  };
}

module.exports = {advertiseOs2l, os2lRecords};
