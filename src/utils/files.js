// Older records hold a full public URL. Newer ones hold only the path inside the private bucket.
export function storagePath(bucket, value) {
  if (!/^https?:/.test(value)) return value;
  const marker = `/${bucket}/`;
  const start = value.indexOf(marker);
  return start === -1 ? null : decodeURIComponent(value.slice(start + marker.length).split("?")[0]);
}

export async function getPrivateUrl(supabase, bucket, value) {
  if (!value || value.startsWith("data:")) return value || "";
  const path = storagePath(bucket, value);
  if (!path) return "";
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 300);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export async function uploadPrivateFile(supabase, bucket, path, file) {
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type });
  if (error) throw new Error(error.message);
  return path;
}

export function fileExtension(file) {
  return (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
}
