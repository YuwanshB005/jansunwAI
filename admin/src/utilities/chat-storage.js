// Staff AI conversations last for this browser tab, so leaving a page or
// reloading keeps them. Staff login and logout clear them all, so the next
// officer on the same browser never sees them.
const PREFIX = "jansunwai-staff-chat:";

export function loadChat(key) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(PREFIX + key));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export function saveChat(key, messages) {
  sessionStorage.setItem(PREFIX + key, JSON.stringify(messages));
}

export function clearStaffChats() {
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith(PREFIX)) sessionStorage.removeItem(key);
  }
}
