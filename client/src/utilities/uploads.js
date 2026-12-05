const limit = 4 * 1024 * 1024;
export const fileTypes = "application/pdf,image/jpeg,image/png,image/webp";

async function prepare(file) {
  if (!file.type.startsWith("image/")) return file;
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) throw new Error("This photo could not be read.");
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } finally { bitmap.close(); }
}

export async function uploadFiles(files) {
  if (files.length > 3) throw new Error("Choose up to three attachments.");
  const names = [];
  for (const file of files) {
    const ready = await prepare(file);
    if (ready.size > limit) throw new Error("Each file must be 4 MB or smaller.");
    const data = new FormData();
    data.append("file", ready);
    const response = await fetch("/api/local/upload", { method: "POST", credentials: "include", body: data });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.error || "Upload failed. Try again."), { status: response.status });
    names.push(result.filename);
  }
  return names;
}
