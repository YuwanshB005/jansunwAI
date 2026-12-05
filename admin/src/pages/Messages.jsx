import { useEffect, useState } from "react";

// Messages sent from the citizen app's Contact page (newest first).
const Messages = () => {
  const [messages, setMessages] = useState(null);

  useEffect(() => {
    let active = true;
    fetch("/api/local/contact", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : []))
      .then((data) => { if (active) setMessages(data); })
      .catch(() => { if (active) setMessages([]); });
    return () => { active = false; };
  }, []);

  return (
    <div className="container mx-auto px-4">
      <h2 className="text-3xl font-bold text-gray-800 mb-6">✉️ Contact messages</h2>
      {messages === null ? (
        <p className="text-gray-500">Loading…</p>
      ) : messages.length === 0 ? (
        <p className="text-gray-500">No messages yet.</p>
      ) : (
        <ul className="space-y-4">
          {messages.map((message) => (
            <li key={message._id} className="bg-white p-5 rounded-lg shadow">
              <div className="flex flex-wrap justify-between gap-2 text-sm text-gray-600">
                <span>
                  <strong className="text-gray-800">{message.name}</strong> ·{" "}
                  <a className="text-blue-600 underline" href={`mailto:${message.email}`}>{message.email}</a>
                  {message.phone && ` · ${message.phone}`}
                </span>
                <span>{new Date(message.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
              </div>
              <p className="mt-3 text-gray-800 whitespace-pre-wrap">{message.message}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default Messages;
