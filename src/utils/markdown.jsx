import React from 'react';

/**
 * Safely render inline Markdown (**bold**, __bold__, *italic*, `code`) into React nodes
 * without using dangerouslySetInnerHTML.
 */
function renderInline(text, keyPrefix) {
  const src = String(text ?? '');
  const tokenRegex = /(\*\*[^*\n]+?\*\*|__[^_\n]+?__|`[^`\n]+?`|\*[^\s*\n](?:[^*\n]*?[^\s*\n])?\*)/g;
  const parts = [];
  let lastIndex = 0;
  let match;
  let idx = 0;

  while ((match = tokenRegex.exec(src)) !== null) {
    if (match.index > lastIndex) {
      parts.push(src.slice(lastIndex, match.index));
    }
    const token = match[0];
    const k = `${keyPrefix}-${idx++}`;
    if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      parts.push(
        <strong key={k} className="font-extrabold text-ink">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={k}
          className="px-1.5 py-0.5 rounded-md bg-ink/10 font-mono text-[0.9em] font-bold text-ink"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={k} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      parts.push(token);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < src.length) {
    parts.push(src.slice(lastIndex));
  }

  return parts;
}

function renderTextBlock(block, keyPrefix) {
  const lines = block.split('\n');
  const elements = [];
  let listItems = [];
  let listOrdered = false;

  const flushList = (suffix) => {
    if (listItems.length === 0) return;
    const ListTag = listOrdered ? 'ol' : 'ul';
    elements.push(
      <ListTag
        key={`${keyPrefix}-list-${suffix}`}
        className={`${listOrdered ? 'list-decimal' : 'list-disc'} pl-5 space-y-1`}
      >
        {listItems.map((item, idx) => (
          <li key={`${keyPrefix}-li-${suffix}-${idx}`}>
            {renderInline(item, `${keyPrefix}-li-${suffix}-${idx}`)}
          </li>
        ))}
      </ListTag>
    );
    listItems = [];
  };

  lines.forEach((rawLine, lineIdx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList(`blank-${lineIdx}`);
      return;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    const orderedMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);

    if (bulletMatch) {
      if (listItems.length > 0 && listOrdered) flushList(`switch-${lineIdx}`);
      listOrdered = false;
      listItems.push(bulletMatch[1]);
      return;
    }

    if (orderedMatch) {
      if (listItems.length > 0 && !listOrdered) flushList(`switch-${lineIdx}`);
      listOrdered = true;
      listItems.push(orderedMatch[1]);
      return;
    }

    flushList(`pre-${lineIdx}`);

    if (headingMatch) {
      elements.push(
        <div key={`${keyPrefix}-h-${lineIdx}`} className="font-extrabold text-ink">
          {renderInline(headingMatch[1], `${keyPrefix}-h-${lineIdx}`)}
        </div>
      );
      return;
    }

    elements.push(
      <p key={`${keyPrefix}-p-${lineIdx}`} className="leading-relaxed">
        {renderInline(trimmed, `${keyPrefix}-p-${lineIdx}`)}
      </p>
    );
  });

  flushList('end');
  return elements;
}

export default function MarkdownText({ text, className = '' }) {
  const source = String(text ?? '').trim();
  if (!source) return null;

  // Split out fenced code blocks first so internal ** or # aren't parsed as prose.
  const segments = source.split(/(```[\s\S]*?```)/g);

  return (
    <div className={`space-y-2 ${className}`}>
      {segments.map((seg, segIdx) => {
        if (seg.startsWith('```') && seg.endsWith('```')) {
          const inner = seg.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '').trim();
          return (
            <pre
              key={`code-${segIdx}`}
              className="rounded-xl bg-ink text-yellow border-2 border-ink p-3 text-xs overflow-x-auto leading-relaxed font-mono"
            >
              <code>{inner}</code>
            </pre>
          );
        }

        const trimmedSeg = seg.trim();
        if (!trimmedSeg) return null;
        return (
          <React.Fragment key={`txt-${segIdx}`}>
            {renderTextBlock(trimmedSeg, `seg-${segIdx}`)}
          </React.Fragment>
        );
      })}
    </div>
  );
}
