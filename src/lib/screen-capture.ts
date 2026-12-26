"use client";

/**
 * Compresses any screenshot / DataURL / Blob to JPEG (quality 0.78, max width 1280px)
 * to guarantee fast Vision requests and prevent 413 Payload Too Large errors on Vercel.
 */
export async function compressDataUrlToJpeg(
  dataUrl: string,
  maxWidth = 1280,
  quality = 0.78
): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return dataUrl;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("לא ניתן לקרוא את התמונה לדחיסה."));
      el.src = dataUrl;
    });

    const naturalW = img.naturalWidth || img.width || 1;
    const naturalH = img.naturalHeight || img.height || 1;
    const scale = naturalW > maxWidth ? maxWidth / naturalW : 1;
    const width = Math.max(1, Math.round(naturalW * scale));
    const height = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return dataUrl;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const out = canvas.toDataURL("image/jpeg", quality);
    // Safety fallback if somehow still huge (> ~1.4MB base64)
    if (out.length > 1_400_000) {
      return canvas.toDataURL("image/jpeg", 0.58);
    }
    return out;
  } catch {
    return dataUrl;
  }
}

export async function compressBlobToJpegDataUrl(
  blob: Blob,
  maxWidth = 1280,
  quality = 0.78
): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("קריאת התמונה נכשלה.")));
    reader.onerror = () => reject(new Error("קריאת התמונה נכשלה."));
    reader.readAsDataURL(blob);
  });
  return compressDataUrlToJpeg(raw, maxWidth, quality);
}

/**
 * Web fallback for capturing a tab/window (e.g. Campus IL) without iframes.
 * Immediately stops all capture tracks after grabbing a single compressed JPEG frame.
 */
export async function captureWebScreenAsJpeg(
  maxWidth = 1280,
  quality = 0.78
): Promise<string> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) {
    throw new Error("הדפדפן הזה לא תומך בצילום מסך ישיר. אפשר להדביק צילום מסך עם Ctrl+V.");
  }

  let stream: MediaStream | null = null;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { width: { ideal: maxWidth } },
      audio: false,
    });

    const video = document.createElement("video");
    video.srcObject = stream;
    video.muted = true;
    await video.play();

    // Give the browser one frame to paint cleanly
    await new Promise((r) => setTimeout(r, 150));

    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const scale = vw > maxWidth ? maxWidth / vw : 1;
    const width = Math.max(1, Math.round(vw * scale));
    const height = Math.max(1, Math.round(vh * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("לא ניתן ליצור תמונה מצילום המסך.");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(video, 0, 0, width, height);

    const out = canvas.toDataURL("image/jpeg", quality);
    return out.length > 1_400_000 ? canvas.toDataURL("image/jpeg", 0.58) : out;
  } finally {
    if (stream) {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
    }
  }
}
