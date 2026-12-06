export async function callLocalAI(path, body, type) {
  const response = await fetch(`/api/ai/${path}`, {
    method: "POST",
    headers: { "Content-Type": type, "X-Jansunwai-Local": "1" },
    body,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "The AI service is unavailable. Please try again.");
  return result;
}
