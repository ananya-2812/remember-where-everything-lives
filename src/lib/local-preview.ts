export function shouldUseLocalPreview(settings: {
  localPreview?: string | undefined;
  cloudUrl?: string | undefined;
  publishableKey?: string | undefined;
}): boolean {
  return settings.localPreview === "true" || !settings.cloudUrl?.trim() || !settings.publishableKey?.trim();
}

/** Public configuration only. Never read a private key to decide how Home renders. */
export const LOCAL_PREVIEW = shouldUseLocalPreview({
  localPreview: import.meta.env["VITE_LOCAL_PREVIEW"],
  cloudUrl: import.meta.env["VITE_SUPABASE_URL"],
  publishableKey: import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"],
});