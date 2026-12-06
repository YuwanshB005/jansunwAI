// Light Markdown from the AI (headings, bullets, numbered lists, **bold**)
// rendered as React elements: no HTML is injected, so it is safe for any text.

const LIST_ITEM = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;

function inline(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((piece, index) => (
    /^\*\*[^*]+\*\*$/.test(piece) ? <strong key={index}>{piece.slice(2, -2)}</strong> : piece
  ));
}

export default function RichText({ text = "" }) {
  const blocks = [];
  let items = [];
  const flush = () => {
    if (items.length) blocks.push(<ul key={blocks.length} className="list-disc space-y-1 pl-5">{items.map((item, i) => <li key={i}>{inline(item)}</li>)}</ul>);
    items = [];
  };
  for (const line of text.split("\n")) {
    const item = line.match(LIST_ITEM);
    if (item) { items.push(item[1]); continue; }
    flush();
    const heading = line.match(HEADING);
    if (heading) blocks.push(<p key={blocks.length} className="font-semibold">{inline(heading[1])}</p>);
    else if (line.trim()) blocks.push(<p key={blocks.length}>{inline(line)}</p>);
  }
  flush();
  return <div className="space-y-2 [overflow-wrap:anywhere]">{blocks}</div>;
}

// Plain text for a message box: drops Markdown markers but keeps list lines.
export function plainText(text = "") {
  return text.split("\n")
    .map((line) => line.replace(HEADING, "$1").replace(/^\s*[*•]\s+/, "- ").replace(/\*\*([^*]+)\*\*/g, "$1"))
    .join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
