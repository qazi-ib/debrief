// Uploads one file from the browser straight to Supabase Storage, with a real
// percentage. supabase-js can't report upload progress, so this sends the same
// request it would (POST /storage/v1/object/{bucket}/{path}) with XMLHttpRequest.
// It uses the coach's own token and the public URL and anon key from settings;
// never a service key. upsert is off: a file already there counts as done.

import { supabase } from "@/lib/supabase";

export type UploadResult = "done" | "failed" | "signed_out";

function isAlreadyThere(status: number, text: string): boolean {
  if (status === 409) return true;
  try {
    const body = JSON.parse(text) as { statusCode?: string; error?: string; message?: string };
    return (
      body.statusCode === "409" ||
      body.error === "Duplicate" ||
      (body.message ?? "").toLowerCase().includes("already exists")
    );
  } catch {
    return false;
  }
}

export async function uploadWithProgress(
  bucket: string,
  path: string,
  file: Blob,
  contentType: string,
  onProgress: (percent: number) => void,
): Promise<UploadResult> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return "signed_out";

  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const url = `${base}/storage/v1/object/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;

  return new Promise<UploadResult>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", anonKey);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("content-type", contentType);
    xhr.setRequestHeader("cache-control", "max-age=3600");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) {
        onProgress(Math.min(99, Math.floor((e.loaded / e.total) * 100)));
      }
    };
    xhr.onload = () => {
      if ((xhr.status >= 200 && xhr.status < 300) || isAlreadyThere(xhr.status, xhr.responseText)) {
        onProgress(100);
        resolve("done");
        return;
      }
      console.error("Upload failed:", xhr.status, xhr.responseText.slice(0, 300));
      resolve(xhr.status === 401 ? "signed_out" : "failed");
    };
    xhr.onerror = () => {
      console.error("Upload failed: network error");
      resolve("failed");
    };
    xhr.ontimeout = xhr.onerror;
    xhr.send(file);
  });
}
