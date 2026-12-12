import { supabase } from "@/integrations/supabase/client";

// Candidate uploads are saved with time-limited links (they expire after about a week).
// When staff open a stored file, create a fresh short-lived link from the bucket and path instead.
export function parseStoragePath(url: string | null | undefined): { bucket: string; path: string } | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean).map((p) => decodeURIComponent(p));
    const objIdx = parts.indexOf("object");
    if (parts[0] !== "storage" || objIdx < 0) return null;
    const hasMode = ["public", "sign", "authenticated"].includes(parts[objIdx + 1] ?? "");
    const bucketIdx = objIdx + (hasMode ? 2 : 1);
    const bucket = parts[bucketIdx];
    const path = parts.slice(bucketIdx + 1).join("/");
    return bucket && path ? { bucket, path } : null;
  } catch {
    return null;
  }
}

export async function openStoredFile(url: string | null | undefined) {
  if (!url) return;
  // Open the tab straight away (before any await) so the browser doesn't block it as a pop-up.
  const win = window.open("", "_blank");
  let target = url;
  const loc = parseStoragePath(url);
  if (loc) {
    const { data } = await supabase.storage.from(loc.bucket).createSignedUrl(loc.path, 60 * 10);
    if (data?.signedUrl) target = data.signedUrl;
  }
  if (win) {
    win.opener = null;
    win.location.href = target;
  } else {
    window.location.href = target;
  }
}
