// VAPID public keys are publishable by design. The paired private key stays in backend secrets.
export const VAPID_PUBLIC_KEY = "BAlBMQFVkeIkxvrPitj8svcl7RufJL0Xcw5JkinwLPJaaTVtDRF6vjLAGrt9Iv1PmC2lOdGaxAU7w0P_-efE2fI";

export function applicationServerKey(key = VAPID_PUBLIC_KEY): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (key.length % 4)) % 4);
  const base64 = (key + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}
