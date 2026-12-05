// Largest file we accept before compression. uploadImage compresses to about
// 1 MB in the browser, so this only bounds how much work that step has to do.
export const MAX_IMAGE_UPLOAD_MB = 10;

type FileLike = { name: string; type: string; size: number };

// Returns the message to show the seller if the file cannot be uploaded,
// or null if it is fine.
export function imageFileError(file: FileLike): string | null {
  if (!file.type.startsWith("image/")) {
    return `"${file.name}" is not an image. Upload an image file such as a JPG or PNG.`;
  }
  const sizeMB = file.size / (1024 * 1024);
  if (sizeMB > MAX_IMAGE_UPLOAD_MB) {
    return `"${file.name}" is too large (${sizeMB.toFixed(1)} MB). Images must be ${MAX_IMAGE_UPLOAD_MB} MB or smaller.`;
  }
  return null;
}

// Path of a file inside a Supabase storage bucket, given its public URL.
// Returns null for URLs that do not point into the bucket (e.g. seed images
// hosted elsewhere), so callers never try to delete those.
export function storagePathFromUrl(url: string, bucket: string): string | null {
  const marker = `/storage/v1/object/public/${bucket}/`;
  const start = url.indexOf(marker);
  if (start === -1) return null;
  const path = url.slice(start + marker.length).split(/[?#]/)[0];
  return path || null;
}

// URLs that were saved before and are no longer referenced after a save.
export function removedImageUrls(
  before: (string | null | undefined)[],
  after: (string | null | undefined)[],
): string[] {
  const kept = new Set(after.filter(Boolean));
  return [
    ...new Set(before.filter((url): url is string => !!url && !kept.has(url))),
  ];
}
