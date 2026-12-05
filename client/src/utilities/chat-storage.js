// The chatbot conversation lasts for this browser tab, so switching pages or
// reloading keeps it. Login and logout clear it, so the next citizen on the
// same browser never sees it.
const CHAT_KEY = "jansunwai-chat";

export function loadChat() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(CHAT_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export function saveChat(messages) {
  sessionStorage.setItem(CHAT_KEY, JSON.stringify(messages));
}

export function clearChat() {
  sessionStorage.removeItem(CHAT_KEY);
}
