/** Images from other servers go through Nolto, so those servers never see who is looking. */
export const getProxiedMediaUrl = (originalUrl: string): string => {
  const backend = import.meta.env.VITE_SUPABASE_URL;
  if (!originalUrl || originalUrl.startsWith(`${backend}/`) || originalUrl.startsWith("data:")) return originalUrl;
  return `${backend}/functions/v1/proxy-media?url=${encodeURIComponent(originalUrl)}`;
};
