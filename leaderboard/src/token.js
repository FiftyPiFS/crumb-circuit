// Signed receipts for the start of a Grand Prix. Nothing is stored until it's finished.
const enc = new TextEncoder(),
  dec = new TextDecoder();
const b64 = buf =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const key = secret =>
  crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function sign(data, secret) {
  const body = b64(enc.encode(JSON.stringify(data)));
  return `${body}.${b64(await crypto.subtle.sign('HMAC', await key(secret), enc.encode(body)))}`;
}
export async function open(token, secret) {
  try {
    const [body, sig, extra] = String(token).split('.');
    if (extra !== undefined || !(await crypto.subtle.verify('HMAC', await key(secret), un64(sig), enc.encode(body))))
      return null;
    return JSON.parse(dec.decode(un64(body)));
  } catch {
    return null;
  }
}
export async function hash(text) {
  return b64(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}
