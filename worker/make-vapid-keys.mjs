// Makes the key pair that lets your Worker send push notifications. Run once:
//   node make-vapid-keys.mjs
// then follow the three commands it prints.
const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const raw = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
const pub = Buffer.from(raw).toString("base64url");
const jwk = JSON.stringify(await crypto.subtle.exportKey("jwk", kp.privateKey));

console.log("\nRun these in the worker/ folder and paste each value when asked:\n");
console.log("npx wrangler secret put VAPID_PUBLIC_KEY");
console.log("   " + pub + "\n");
console.log("npx wrangler secret put VAPID_PRIVATE_JWK");
console.log("   " + jwk + "\n");
console.log("npx wrangler secret put VAPID_SUBJECT");
console.log("   mailto:your-email@example.com   (use your real email)\n");
console.log("Keep the private key secret. Don't put it in your GitHub repo.\n");
