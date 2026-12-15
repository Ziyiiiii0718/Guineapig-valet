// Private stdin/stdout protocol. No key, SQL, object name or exception is logged.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

try {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    if (length > 768 * 1024 * 1024) throw new Error();
    chunks.push(chunk);
  }
  const request = JSON.parse(Buffer.concat(chunks).toString());
  if (typeof request.password !== "string" || request.password.length < 32) throw new Error();
  const aad = Buffer.from("PiggieVault recovery archive v1");
  if (request.mode === "seal") {
    const salt = randomBytes(16);
    const iv = randomBytes(12);
    const key = scryptSync(request.password, salt, 32);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(aad);
    const encrypted = Buffer.concat([cipher.update(request.data, "utf8"), cipher.final()]);
    process.stdout.write(JSON.stringify({ version: 1, salt: salt.toString("base64"),
      iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"),
      ciphertext: encrypted.toString("base64") }));
    key.fill(0);
  } else if (request.mode === "open") {
    const e = JSON.parse(request.data);
    if (e.version !== 1) throw new Error();
    const salt = Buffer.from(e.salt, "base64");
    const iv = Buffer.from(e.iv, "base64");
    const tag = Buffer.from(e.tag, "base64");
    if (salt.length !== 16 || iv.length !== 12 || tag.length !== 16) throw new Error();
    const key = scryptSync(request.password, salt, 32);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(aad);
    decipher.setAuthTag(tag);
    // Authenticate before releasing ANY plaintext.
    const plaintext = Buffer.concat([decipher.update(Buffer.from(e.ciphertext, "base64")), decipher.final()]);
    process.stdout.write(plaintext);
    key.fill(0);
  } else throw new Error();
} catch {
  process.stderr.write("Recovery envelope rejected.\n");
  process.exitCode = 1;
}
