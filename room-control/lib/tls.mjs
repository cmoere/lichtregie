// HTTPS inside the own network: the server is its own small certificate authority. The iPads trust its root certificate once;
// it is limited to local names and private addresses, so it cannot vouch for any website on the internet.
import "reflect-metadata";
import {X509Certificate, createHash, webcrypto} from "node:crypto";
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from "node:fs";
import {hostname, networkInterfaces} from "node:os";
import {join} from "node:path";
import * as x509 from "@peculiar/x509";

x509.cryptoProvider.set(webcrypto);
const algorithm = {name: "ECDSA", namedCurve: "P-256", hash: "SHA-256"}, day = 86400000;
const privateRange = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.|127\.)/;
export const isLocalAddress = address => { const plain = String(address ?? "").replace(/^::ffff:/i, ""); return privateRange.test(plain) || plain === "::1" || /^f[cd][0-9a-f]{2}:/i.test(plain) || /^fe[89ab][0-9a-f]:/i.test(plain); };
export const localAddresses = (interfaces = networkInterfaces()) => [...new Set(Object.values(interfaces).flat().filter(entry => !entry.internal && entry.family === "IPv4" && privateRange.test(entry.address)).map(entry => entry.address))].sort();

const der = (tag, ...parts) => { const body = Buffer.concat(parts.map(part => Buffer.from(part))), size = body.length; return Buffer.concat([Buffer.from(size < 128 ? [tag, size] : size < 256 ? [tag, 0x81, size] : [tag, 0x82, size >> 8, size & 255]), body]); };
function nameConstraints(names) {
  const ranges = [[10, 0, 0, 0, 255, 0, 0, 0], [172, 16, 0, 0, 255, 240, 0, 0], [192, 168, 0, 0, 255, 255, 0, 0], [169, 254, 0, 0, 255, 255, 0, 0], [127, 0, 0, 0, 255, 0, 0, 0]];
  const subtree = value => der(0x30, value);
  return new x509.Extension("2.5.29.30", true, der(0x30, der(0xa0, ...names.map(name => subtree(der(0x82, Buffer.from(name)))), ...ranges.map(range => subtree(der(0x87, range))))));
}
const pem = (label, data) => `-----BEGIN ${label}-----\n${Buffer.from(data).toString("base64").match(/.{1,64}/g).join("\n")}\n-----END ${label}-----\n`;
const exportKey = async key => pem("PRIVATE KEY", await webcrypto.subtle.exportKey("pkcs8", key));
const importKey = text => webcrypto.subtle.importKey("pkcs8", Buffer.from(text.replace(/-----[^-]+-----|\s/g, ""), "base64"), algorithm, true, ["sign"]);
const serial = () => { const bytes = Buffer.from(webcrypto.getRandomValues(new Uint8Array(16))); bytes[0] &= 0x7f; bytes[0] |= 1; return bytes.toString("hex"); };
const write = (file, text) => { writeFileSync(`${file}.new`, text, {mode: 0o600}); renameSync(`${file}.new`, file); };

export async function createCertificates(folder, {names = [], addresses = localAddresses(), title = "PGB Light Room Control", now = Date.now()} = {}) {
  mkdirSync(folder, {recursive: true, mode: 0o700});
  const path = name => join(folder, name), extra = names.filter(name => !name.endsWith(".local") && name.includes("."));
  const caFiles = [path("ca.crt"), path("ca.key")];
  let caText, caKey;
  if (caFiles.every(existsSync)) { caText = readFileSync(caFiles[0], "utf8"); caKey = await importKey(readFileSync(caFiles[1], "utf8")); }
  else {
    const keys = await webcrypto.subtle.generateKey(algorithm, true, ["sign", "verify"]), mark = Buffer.from(webcrypto.getRandomValues(new Uint8Array(3))).toString("hex").toUpperCase();
    const certificate = await x509.X509CertificateGenerator.createSelfSigned({serialNumber: serial(), name: `CN=${title} ${mark}`, notBefore: new Date(now - day), notAfter: new Date(now + 3650 * day), signingAlgorithm: algorithm, keys,
      extensions: [new x509.BasicConstraintsExtension(true, 0, true), new x509.KeyUsagesExtension(x509.KeyUsageFlags.keyCertSign | x509.KeyUsageFlags.cRLSign, true), nameConstraints(["local", ...extra]), await x509.SubjectKeyIdentifierExtension.create(keys.publicKey)]});
    caText = certificate.toString("pem") + "\n"; caKey = keys.privateKey;
    write(caFiles[1], await exportKey(caKey)); write(caFiles[0], caText);
  }
  const ca = new X509Certificate(caText), wanted = [...new Set([...names, `${hostname().toLowerCase().split(".")[0]}.local`])].filter(name => /^[a-z0-9.-]+$/.test(name));
  const ips = [...new Set([...addresses, "127.0.0.1"])];
  let cert = null, key = null;
  if (existsSync(path("server.crt")) && existsSync(path("server.key"))) {
    cert = readFileSync(path("server.crt"), "utf8"); key = readFileSync(path("server.key"), "utf8");
    const old = new X509Certificate(cert), names2 = old.subjectAltName ?? "";
    const fits = old.checkIssued(ca) && Date.parse(old.validTo) - now > 30 * day && wanted.every(name => names2.includes(`DNS:${name}`)) && ips.every(ip => names2.split(", ").includes(`IP Address:${ip}`));
    if (!fits) cert = null;
  }
  if (!cert) {
    const keys = await webcrypto.subtle.generateKey(algorithm, true, ["sign", "verify"]), issuer = new x509.X509Certificate(caText);
    // Apple accepts server certificates for at most 825 days.
    const certificate = await x509.X509CertificateGenerator.create({serialNumber: serial(), subject: `CN=${wanted[0]}`, issuer: issuer.subject, notBefore: new Date(now - day), notAfter: new Date(Math.min(now + 397 * day, Date.parse(ca.validTo))), signingAlgorithm: algorithm, publicKey: keys.publicKey, signingKey: caKey,
      extensions: [new x509.BasicConstraintsExtension(false, undefined, true), new x509.KeyUsagesExtension(x509.KeyUsageFlags.digitalSignature, true), new x509.ExtendedKeyUsageExtension(["1.3.6.1.5.5.7.3.1"]), new x509.SubjectAlternativeNameExtension([...wanted.map(value => ({type: "dns", value})), ...ips.map(value => ({type: "ip", value}))]), await x509.AuthorityKeyIdentifierExtension.create(issuer.publicKey), await x509.SubjectKeyIdentifierExtension.create(keys.publicKey)]});
    cert = certificate.toString("pem") + "\n"; key = await exportKey(keys.privateKey);
    write(path("server.key"), key); write(path("server.crt"), cert);
  }
  return {key, cert: cert + caText, ca: caText, fingerprint: ca.fingerprint256, validTo: Date.parse(new X509Certificate(cert).validTo), names: wanted, addresses: ips, commonName: ca.subject.replace(/^CN=/, "")};
}

const xml = text => String(text).replace(/[&<>"]/g, sign => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;"})[sign]);
const uuid = seed => { const hex = createHash("sha256").update(seed).digest("hex"); return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`.toUpperCase(); };
/** Configuration profile for iPhone and iPad with the root certificate and a full-screen icon on the home screen. */
export function appleProfile({ca, fingerprint, commonName}, {url, icon, name}) {
  const data = ca.replace(/-----[^-]+-----|\s/g, ""), part = seed => uuid(fingerprint + seed);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>PayloadContent</key><array>
<dict><key>PayloadType</key><string>com.apple.security.root</string><key>PayloadVersion</key><integer>1</integer><key>PayloadIdentifier</key><string>org.pgb.light.room.ca</string><key>PayloadUUID</key><string>${part("ca")}</string><key>PayloadDisplayName</key><string>${xml(commonName)}</string><key>PayloadCertificateFileName</key><string>pgb-light.cer</string><key>PayloadContent</key><data>${data}</data></dict>
<dict><key>PayloadType</key><string>com.apple.webClip.managed</string><key>PayloadVersion</key><integer>1</integer><key>PayloadIdentifier</key><string>org.pgb.light.room.clip</string><key>PayloadUUID</key><string>${part("clip")}</string><key>PayloadDisplayName</key><string>${xml(name)}</string><key>Label</key><string>${xml(name)}</string><key>URL</key><string>${xml(url)}</string><key>FullScreen</key><true/><key>IsRemovable</key><true/><key>Precomposed</key><true/><key>Icon</key><data>${icon.toString("base64")}</data></dict>
</array>
<key>PayloadType</key><string>Configuration</string><key>PayloadVersion</key><integer>1</integer><key>PayloadIdentifier</key><string>org.pgb.light.room</string><key>PayloadUUID</key><string>${part("profile")}</string>
<key>PayloadDisplayName</key><string>${xml(name)}</string><key>PayloadDescription</key><string>Zertifikat und Symbol für die Lichtsteuerung im eigenen Netzwerk. Gilt nur für Adressen im Haus.</string><key>PayloadOrganization</key><string>PGB Light</string>
</dict></plist>
`;
}
