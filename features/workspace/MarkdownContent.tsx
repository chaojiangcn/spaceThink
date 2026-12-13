'use client';

import React, { createElement } from 'react';
import { useLocale } from '@/lib/locale';

function inline(text: string, keyPrefix = 'i', imageFallback = 'Image'): React.ReactNode[] {
  const token = /(\`[^\`]+\`|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*\n]+\*|_[^_\n]+_|!\[[^\]]*\]\([^)]+\)|\[[^\]]+\]\([^)]+\))/g;
  const output: React.ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = token.exec(text))) {
    if (match.index > cursor) output.push(text.slice(cursor, match.index));
    const raw = match[0];
    const key = keyPrefix + index++;
    if (raw.startsWith('\`')) {
      output.push(createElement('code', { className: 'md-inline-code', key }, raw.slice(1, -1)));
    } else if (raw.startsWith('**') || raw.startsWith('__')) {
      output.push(createElement('strong', { key }, ...inline(raw.slice(2, -2), key, imageFallback)));
    } else if (raw.startsWith('~~')) {
      output.push(createElement('del', { key }, ...inline(raw.slice(2, -2), key, imageFallback)));
    } else if (raw.startsWith('*') || raw.startsWith('_')) {
      output.push(createElement('em', { key }, ...inline(raw.slice(1, -1), key, imageFallback)));
    } else if (raw.startsWith('![')) {
      const image = raw.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      output.push(image ? createElement('span', { className: 'md-image-alt', key }, image[1] || imageFallback) : raw);
    } else {
      const link = raw.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (!link) output.push(raw);
      else {
        const href = link[2].trim();
        const safe = /^(https?:\/\/|mailto:|\/|#)/i.test(href);
        output.push(safe
          ? createElement('a', { href, key, target: href.startsWith('http') ? '_blank' : undefined, rel: href.startsWith('http') ? 'noopener noreferrer' : undefined }, ...inline(link[1], key, imageFallback))
          : link[1]);
      }
    }
    cursor = match.index + raw.length;
  }
  if (cursor < text.length) output.push(text.slice(cursor));
  return output;
}

function isTableDivider(line: string): boolean {
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
}

function cells(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
}

function renderBlocks(source: string, prefix = 'b', imageFallback = 'Image'): React.ReactNode[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const result: React.ReactNode[] = [];
  let i = 0;
  let keyIndex = 0;
  const key = () => prefix + keyIndex++;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    const fence = line.match(/^\s*(\`{3,}|~{3,})\s*([\w.+-]*)?.*$/);
    if (fence) {
      const marker = fence[1][0];
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !new RegExp('^\\s*' + marker + '{3,}\\s*$').test(lines[i])) codeLines.push(lines[i++]);
      if (i < lines.length) i++;
      result.push(createElement('pre', { className: 'md-code-block', key: key() },
        createElement('code', { 'data-language': fence[2] || undefined }, codeLines.join('\n'))));
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const level = heading[1].length;
      result.push(createElement('h' + level, { key: key() }, ...inline(heading[2], 'i', imageFallback)));
      i++;
      continue;
    }
    if (/^\s*(---+|\*\*\*+|___+)\s*$/.test(line)) {
      result.push(createElement('hr', { key: key() }));
      i++;
      continue;
    }
    if (/^\s*>/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) quote.push(lines[i++].replace(/^\s*>\s?/, ''));
      result.push(createElement('blockquote', { key: key() }, ...renderBlocks(quote.join('\n'), key(), imageFallback)));
      continue;
    }

    if (i + 1 < lines.length && line.includes('|') && isTableDivider(lines[i + 1])) {
      const headers = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) rows.push(cells(lines[i++]));
      result.push(createElement('div', { className: 'md-table-wrap', key: key() },
        createElement('table', null,
          createElement('thead', null, createElement('tr', null, ...headers.map((cell, n) => createElement('th', { key: n }, ...inline(cell, 'i', imageFallback))))),
          createElement('tbody', null, ...rows.map((row, r) => createElement('tr', { key: r }, ...headers.map((_, c) => createElement('td', { key: c }, ...inline(row[c] ?? '', 'i', imageFallback)))))))));
      continue;
    }

    const unordered = line.match(/^\s*[-+*]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (unordered || ordered) {
      const orderedList = Boolean(ordered);
      const items: React.ReactNode[] = [];
      while (i < lines.length) {
        const item = lines[i].match(orderedList ? /^\s*\d+[.)]\s+(.+)$/ : /^\s*[-+*]\s+(.+)$/);
        if (!item) break;
        items.push(createElement('li', { key: items.length }, ...inline(item[1], 'i', imageFallback)));
        i++;
      }
      result.push(createElement(orderedList ? 'ol' : 'ul', { key: key() }, ...items));
      continue;
    }

    const paragraph: string[] = [];
    while (i < lines.length && lines[i].trim() &&
      !/^\s*(#{1,6}\s|>|[-+*]\s+|\d+[.)]\s+|(\`{3,}|~{3,}))/.test(lines[i]) &&
      !/^\s*(---+|\*\*\*+|___+)\s*$/.test(lines[i]) &&
      !(i + 1 < lines.length && lines[i].includes('|') && isTableDivider(lines[i + 1]))) {
      paragraph.push(lines[i++]);
    }
    if (!paragraph.length) { paragraph.push(lines[i++]); }
    result.push(createElement('p', { key: key() }, ...inline(paragraph.join('\n').replace(/  \n/g, '\n'), 'i', imageFallback)));
  }
  return result;
}

export default function MarkdownContent({ content }: { content: string }) {
  const { t } = useLocale();
  return <div className="md-content">{renderBlocks(content, 'b', t('图片'))}</div>;
}
