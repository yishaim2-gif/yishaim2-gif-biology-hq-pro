"use client";

/**
 * Compresses an image File or Data URL via HTML Canvas to max 1280px & JPEG quality <=0.78
 * keeping payloads comfortably under 250KB for Vercel serverless & fast Supabase upload.
 */
export async function compressImageFile(
  file: Blob,
  maxDimension = 1280,
  targetMaxBytes = 240 * 1024
): Promise<{ blob: Blob; filename: string; mimeType: string }> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") {
    return { blob: file, filename: "attachment.bin", mimeType: file.type || "application/octet-stream" };
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("לא ניתן לטעון את התמונה לדחיסה."));
      el.src = bitmapUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const qualities = [0.78, 0.65, 0.52];
    for (const q of qualities) {
      const out = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", q)
      );
      if (out && (out.size <= targetMaxBytes || q === qualities[qualities.length - 1])) {
        return { blob: out, filename: `chat-img-${Date.now()}.jpg`, mimeType: "image/jpeg" };
      }
    }
    return { blob: file, filename: "chat-img.jpg", mimeType: file.type };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
