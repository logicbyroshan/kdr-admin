import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface KMMessageMarkdownProps {
  content: string;
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  // Split inline code first, then bold, italic, and links cleanly without raw HTML injection
  const tokens: React.ReactNode[] = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    keyCounter += 1;
    if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code
          key={`ic-${keyCounter}`}
          className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200/80 font-mono text-[11px] text-[#0062E3]"
        >
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={`b-${keyCounter}`} className="font-semibold text-slate-900">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(
        <em key={`i-${keyCounter}`} className="italic text-slate-700">
          {raw.slice(1, -1)}
        </em>
      );
    } else if (match[2] && match[3]) {
      tokens.push(
        <a
          key={`a-${keyCounter}`}
          href={match[3]}
          target="_blank"
          rel="noreferrer"
          className="text-[#0062E3] underline hover:text-blue-800"
        >
          {match[2]}
        </a>
      );
    } else {
      tokens.push(raw);
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

const CodeBlock: React.FC<{ language: string; code: string }> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-3 rounded-lg border border-slate-200 overflow-hidden bg-slate-900 text-slate-100">
      <div className="px-3 py-1.5 bg-slate-800 border-b border-slate-700 flex items-center justify-between text-[11px]">
        <span className="font-mono uppercase text-slate-400">{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-xs font-mono leading-relaxed">{code}</pre>
    </div>
  );
};

export const KMMessageMarkdown: React.FC<KMMessageMarkdownProps> = ({ content }) => {
  const lines = (content || '').replace(/\r\n/g, '\n').split('\n');
  const elements: React.ReactNode[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const line = lines[idx];
    const trimmed = line.trim();

    if (!trimmed) {
      idx += 1;
      continue;
    }

    // Fenced code blocks
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      idx += 1;
      while (idx < lines.length && !lines[idx].trim().startsWith('```')) {
        codeLines.push(lines[idx]);
        idx += 1;
      }
      idx += 1;
      elements.push(<CodeBlock key={`cb-${idx}`} language={lang} code={codeLines.join('\n')} />);
      continue;
    }

    // Markdown Table
    if (
      trimmed.startsWith('|') &&
      idx + 1 < lines.length &&
      /^\|\s*[:\-| ]+\|$/.test(lines[idx + 1].trim())
    ) {
      const headerCells = trimmed
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim());
      idx += 2;
      const bodyRows: string[][] = [];
      while (idx < lines.length && lines[idx].trim().startsWith('|')) {
        bodyRows.push(
          lines[idx]
            .trim()
            .split('|')
            .slice(1, -1)
            .map((c) => c.trim())
        );
        idx += 1;
      }
      elements.push(
        <div key={`tbl-${idx}`} className="my-3 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                {headerCells.map((hc, hIdx) => (
                  <th key={hIdx} className="px-3 py-2 font-semibold text-slate-800 whitespace-nowrap">
                    {renderInlineFormatting(hc)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/70">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 text-slate-700 align-top">
                      {renderInlineFormatting(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(trimmed)) {
      elements.push(<hr key={`hr-${idx}`} className="my-3 border-slate-200" />);
      idx += 1;
      continue;
    }

    // Headings
    if (trimmed.startsWith('### ')) {
      elements.push(
        <h4 key={`h3-${idx}`} className="text-xs font-bold text-slate-900 mt-3 mb-1.5">
          {renderInlineFormatting(trimmed.slice(4))}
        </h4>
      );
      idx += 1;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      elements.push(
        <h3 key={`h2-${idx}`} className="text-sm font-bold text-slate-900 mt-3.5 mb-1.5">
          {renderInlineFormatting(trimmed.slice(3))}
        </h3>
      );
      idx += 1;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      elements.push(
        <h2 key={`h1-${idx}`} className="text-base font-bold text-slate-900 mt-3.5 mb-2">
          {renderInlineFormatting(trimmed.slice(2))}
        </h2>
      );
      idx += 1;
      continue;
    }

    // Blockquote / Note callout
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (idx < lines.length && lines[idx].trim().startsWith('>')) {
        quoteLines.push(lines[idx].trim().replace(/^>\s?/, ''));
        idx += 1;
      }
      elements.push(
        <blockquote
          key={`bq-${idx}`}
          className="my-2.5 pl-3 pr-3 py-2 rounded-r-lg border-l-3 border-[#0062E3] bg-blue-50/50 text-xs text-slate-700 space-y-1"
        >
          {quoteLines.map((ql, qIdx) => (
            <p key={qIdx}>{renderInlineFormatting(ql)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (idx < lines.length && /^\s*[-*]\s+/.test(lines[idx])) {
        items.push(lines[idx].trim().replace(/^[-*]\s+/, ''));
        idx += 1;
      }
      elements.push(
        <ul key={`ul-${idx}`} className="my-2 pl-5 list-disc space-y-1 text-[13px] text-slate-700">
          {items.map((it, iIdx) => (
            <li key={iIdx} className="leading-relaxed">
              {renderInlineFormatting(it)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (idx < lines.length && /^\s*\d+\.\s+/.test(lines[idx])) {
        items.push(lines[idx].trim().replace(/^\d+\.\s+/, ''));
        idx += 1;
      }
      elements.push(
        <ol key={`ol-${idx}`} className="my-2 pl-5 list-decimal space-y-1 text-[13px] text-slate-700">
          {items.map((it, iIdx) => (
            <li key={iIdx} className="leading-relaxed">
              {renderInlineFormatting(it)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Normal paragraph
    const paraLines: string[] = [trimmed];
    idx += 1;
    while (
      idx < lines.length &&
      lines[idx].trim() &&
      !lines[idx].trim().startsWith('#') &&
      !lines[idx].trim().startsWith('|') &&
      !lines[idx].trim().startsWith('>') &&
      !lines[idx].trim().startsWith('```') &&
      !/^[-*]\s+/.test(lines[idx].trim()) &&
      !/^\d+\.\s+/.test(lines[idx].trim()) &&
      !/^---+$/.test(lines[idx].trim())
    ) {
      paraLines.push(lines[idx].trim());
      idx += 1;
    }
    elements.push(
      <p key={`p-${idx}`} className="text-[13px] leading-relaxed text-slate-800 my-1.5">
        {renderInlineFormatting(paraLines.join(' '))}
      </p>
    );
  }

  return <div className="space-y-0.5">{elements}</div>;
};
