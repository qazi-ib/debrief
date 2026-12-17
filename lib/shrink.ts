// Shrinks a recording in the browser with ffmpeg.wasm, before anything is
// uploaded. Used by /new for the one-recording way.
//
// The ffmpeg files are ours: a prebuild script copies them from node_modules
// into public/ffmpeg (kept out of git). ffmpeg.js is loaded with a script tag
// and makes window.FFmpegWASM; it starts its worker from /ffmpeg/814.ffmpeg.js.
// The file is read through WORKERFS, so it is never loaded into memory whole.

export const MB = 1024 * 1024;
/** Refused before anything starts. */
export const MAX_INPUT_BYTES = 1024 * MB;
/** Shrink anything bigger than this (and every video). */
export const SHRINK_OVER_BYTES = 45 * MB;
/** The bucket's own limit. A shrunk file over this is too long. */
export const MAX_UPLOAD_BYTES = 50 * MB;

const VIDEO_EXT = /\.(mp4|mov|m4v|webm|mkv|avi|3gp|3g2|wmv|mpg|mpeg|ts|mts|flv)$/i;
const AUDIO_EXT = /\.(mp3|m4a|wav|aac|ogg|oga|opus|flac|wma|amr|aif|aiff|caf|weba)$/i;

export function isVideo(file: File): boolean {
  if (file.type.startsWith("video/")) return true;
  return !file.type.startsWith("audio/") && VIDEO_EXT.test(file.name);
}

export function isAudio(file: File): boolean {
  if (file.type.startsWith("audio/")) return true;
  return !file.type.startsWith("video/") && AUDIO_EXT.test(file.name);
}

export function needsShrinking(file: File): boolean {
  return isVideo(file) || file.size > SHRINK_OVER_BYTES;
}

export type ShrinkResult =
  | { ok: true; file: File }
  | { ok: false; reason: "failed" | "too_long" | "cancelled" };

type FFmpegInstance = {
  load: (config: { coreURL: string; wasmURL: string }) => Promise<boolean>;
  on: (event: "log" | "progress", cb: (e: { message?: string; progress?: number }) => void) => void;
  off: (event: "log" | "progress", cb: (e: { message?: string; progress?: number }) => void) => void;
  exec: (args: string[]) => Promise<number>;
  createDir: (path: string) => Promise<boolean>;
  mount: (type: string, options: { files: File[] }, mountPoint: string) => Promise<boolean>;
  unmount: (mountPoint: string) => Promise<boolean>;
  deleteDir: (path: string) => Promise<boolean>;
  deleteFile: (path: string) => Promise<boolean>;
  readFile: (path: string) => Promise<Uint8Array | string>;
  terminate: () => void;
};

declare global {
  interface Window {
    FFmpegWASM?: { FFmpeg: new () => FFmpegInstance };
  }
}

let scriptLoading: Promise<void> | null = null;

// Adds the script tag once per page load.
function loadScript(): Promise<void> {
  if (window.FFmpegWASM) return Promise.resolve();
  if (scriptLoading) return scriptLoading;
  scriptLoading = new Promise<void>((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = "/ffmpeg/ffmpeg.js";
    tag.async = true;
    tag.onload = () => (window.FFmpegWASM ? resolve() : reject(new Error("FFmpegWASM missing")));
    tag.onerror = () => reject(new Error("ffmpeg.js didn't load"));
    document.head.appendChild(tag);
  }).catch((err) => {
    scriptLoading = null;
    throw err;
  });
  return scriptLoading;
}

function seconds(h: string, m: string, s: string): number {
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
}

/**
 * Turns any audio or video into a small mono MP3 (16 kHz, 48 kbps).
 * onProgress gets a whole number from 0 to 100.
 * Cancel by aborting the signal: the worker is stopped at once.
 */
export async function shrink(
  file: File,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
): Promise<ShrinkResult> {
  if (signal?.aborted) return { ok: false, reason: "cancelled" };

  let ffmpeg: FFmpegInstance | null = null;
  const stop = () => ffmpeg?.terminate();
  signal?.addEventListener("abort", stop, { once: true });

  try {
    await loadScript();
    if (signal?.aborted) return { ok: false, reason: "cancelled" };

    ffmpeg = new window.FFmpegWASM!.FFmpeg();
    const origin = window.location.origin;
    await ffmpeg.load({
      coreURL: `${origin}/ffmpeg/ffmpeg-core.js`,
      wasmURL: `${origin}/ffmpeg/ffmpeg-core.wasm`,
    });
    if (signal?.aborted) return { ok: false, reason: "cancelled" };

    // A real percentage: ffmpeg's own progress, checked against the times it
    // writes in its log ("Duration: 00:42:10.5", then "time=00:03:12.4").
    let duration = 0;
    let shown = 0;
    const report = (fraction: number) => {
      if (!Number.isFinite(fraction)) return;
      const pct = Math.min(99, Math.max(0, Math.floor(fraction * 100)));
      if (pct > shown) {
        shown = pct;
        onProgress(pct);
      }
    };
    const onLog = ({ message = "" }: { message?: string }) => {
      const d = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(message);
      if (d && !duration) duration = seconds(d[1], d[2], d[3]);
      const t = /time=\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(message);
      if (t && duration > 0) report(seconds(t[1], t[2], t[3]) / duration);
    };
    const onProgressEvent = ({ progress }: { progress?: number }) => {
      if (typeof progress === "number" && progress >= 0 && progress <= 1) report(progress);
    };
    ffmpeg.on("log", onLog);
    ffmpeg.on("progress", onProgressEvent);
    onProgress(0);

    await ffmpeg.createDir("/in");
    await ffmpeg.mount("WORKERFS", { files: [file] }, "/in");
    const code = await ffmpeg.exec([
      "-i", "/in/" + file.name,
      "-vn", "-ac", "1", "-ar", "16000",
      "-c:a", "libmp3lame", "-b:a", "48k",
      "out.mp3",
    ]);
    if (signal?.aborted) return { ok: false, reason: "cancelled" };
    if (code !== 0) return { ok: false, reason: "failed" };

    const data = await ffmpeg.readFile("out.mp3");
    if (typeof data === "string" || data.byteLength === 0) return { ok: false, reason: "failed" };
    if (data.byteLength > MAX_UPLOAD_BYTES) return { ok: false, reason: "too_long" };

    ffmpeg.off("log", onLog);
    ffmpeg.off("progress", onProgressEvent);
    onProgress(100);
    const base = file.name.replace(/\.[^.]+$/, "") || "recording";
    // Copy into a plain ArrayBuffer so the File owns its bytes.
    const bytes = new Uint8Array(data.byteLength);
    bytes.set(data);
    return { ok: true, file: new File([bytes], `${base}.mp3`, { type: "audio/mpeg" }) };
  } catch (err) {
    if (signal?.aborted) return { ok: false, reason: "cancelled" };
    console.error("Shrinking failed:", err);
    return { ok: false, reason: "failed" };
  } finally {
    signal?.removeEventListener("abort", stop);
    // Frees the worker and its memory; the mount and out.mp3 go with it.
    try {
      ffmpeg?.terminate();
    } catch {
      // already stopped
    }
  }
}
