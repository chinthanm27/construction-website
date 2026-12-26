// Turns the password into a login key. The slow work happens here, in the browser, so the password itself
// never leaves the device and a stolen database cannot be searched quickly for passwords.
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export async function loginKey(username, password) {
  const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: e.encode(`anugraha-admin:${username.trim().toLowerCase()}`) }, k, 256));
}
