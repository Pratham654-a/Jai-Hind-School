import type { ReactNode } from "react";

function inline(text: string, key: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*]+\*|_[^_]+_)/g;
  let offset = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > offset) nodes.push(text.slice(offset, index));
    const value = match[0];
    if (value.startsWith("**") || value.startsWith("__")) {
      nodes.push(<strong key={`${key}-${index}`}>{value.slice(2, -2)}</strong>);
    } else if (value.startsWith("`")) {
      nodes.push(<code key={`${key}-${index}`}>{value.slice(1, -1)}</code>);
    } else {
      nodes.push(<em key={`${key}-${index}`}>{value.slice(1, -1)}</em>);
    }
    offset = index + value.length;
  }
  if (offset < text.length) nodes.push(text.slice(offset));
  return nodes;
}

function paragraph(lines: string[], key: string) {
  return <p key={key}>{lines.map((line, index) => (
    <span key={`${key}-${index}`}>{index > 0 && <br />}{inline(line, `${key}-${index}`)}</span>
  ))}</p>;
}

export function SafeMarkdown({ children, className }: { children: string; className?: string }) {
  const lines = children.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let paragraphLines: string[] = [];
  let index = 0;
  const flushParagraph = () => {
    if (paragraphLines.length) {
      blocks.push(paragraph(paragraphLines, `p-${index++}`));
      paragraphLines = [];
    }
  };

  for (let line = 0; line < lines.length;) {
    const value = lines[line].trim();
    if (!value) {
      flushParagraph();
      line++;
      continue;
    }
    const heading = /^(#{1,4})\s+(.+)$/.exec(value);
    if (heading) {
      flushParagraph();
      const Tag = heading[1].length <= 2 ? "h3" : "h4";
      blocks.push(<Tag key={`h-${index++}`}>{inline(heading[2], `h-${index}`)}</Tag>);
      line++;
      continue;
    }
    const listItem = /^(?:[-*+]\s+|\d+[.)]\s+)/.exec(value);
    if (listItem) {
      flushParagraph();
      const ordered = /^\d+[.)]\s+/.test(value);
      const items: string[] = [];
      while (line < lines.length && /^(?:[-*+]\s+|\d+[.)]\s+)/.test(lines[line].trim())) {
        items.push(lines[line].trim().replace(/^(?:[-*+]\s+|\d+[.)]\s+)/, ""));
        line++;
      }
      const List = ordered ? "ol" : "ul";
      blocks.push(<List key={`list-${index++}`}>{items.map((item, itemIndex) =>
        <li key={`list-${index}-${itemIndex}`}>{inline(item, `list-${index}-${itemIndex}`)}</li>
      )}</List>);
      continue;
    }
    paragraphLines.push(lines[line]);
    line++;
  }
  flushParagraph();
  return <div className={["safe-markdown", className].filter(Boolean).join(" ")}>{blocks}</div>;
}
