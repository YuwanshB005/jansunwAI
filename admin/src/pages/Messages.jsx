import { useEffect, useState } from "react";
import { Mail } from "lucide-react";
import PageTitle from "../ui/PageTitle";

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
    <div className="max-w-4xl">
      <PageTitle icon={Mail} title="Contact messages" lede="Questions sent from the citizen site's Contact page, newest first. Reply by email." />
      {messages === null ? (
        <p className="text-sub">Loading messages…</p>
      ) : messages.length === 0 ? (
        <p className="alert alert-info">No messages yet. They appear here when someone uses the Contact page.</p>
      ) : (
        <ul className="space-y-4">
          {messages.map((message) => (
            <li key={message._id} className="card p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <p className="font-bold">{message.name}</p>
                <p className="text-sub tabular-nums" style={{ fontSize: "0.9rem" }}>
                  {new Date(message.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                </p>
              </div>
              <p className="mt-0.5">
                <a href={`mailto:${message.email}`}>{message.email}</a>
                {message.phone && <span className="text-sub">, {message.phone}</span>}
              </p>
              <p className="mt-3 border-t border-line pt-3 whitespace-pre-wrap">{message.message}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default Messages;
