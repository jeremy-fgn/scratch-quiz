import { CATEGORY_IDS } from '../data/avatars.js';

const CATEGORY_PATTERN = CATEGORY_IDS.join('|');
const RICH_TOKEN_RE = new RegExp(
  `\\[\\[(${CATEGORY_PATTERN}):(.+?)\\]\\]|` +
  '`([^`\\n]+?)`|' +
  '\\*\\*([^*\\n]+?)\\*\\*',
  'g',
);
const BLOCK_TOKEN_SCAN_RE = /\[\[.*?\]\]/gs;
const VALID_BLOCK_TOKEN_RE = new RegExp(`^\\[\\[(${CATEGORY_PATTERN}):.+\\]\\]$`);

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

export function renderRichText(str) {
  const escaped = escapeHtml(str);
  return escaped.replace(
    RICH_TOKEN_RE,
    (match, blockCategory, blockText, codeText, boldText) => {
      if (blockCategory !== undefined) {
        return `<span class="scratch-block scratch-block--${blockCategory}">${blockText}</span>`;
      }
      if (codeText !== undefined) {
        return `<code>${codeText}</code>`;
      }
      if (boldText !== undefined) {
        return `<strong>${boldText}</strong>`;
      }
      return match;
    },
  );
}

export function hasValidBlockTokens(str) {
  const text = String(str ?? '');
  const openCount = (text.match(/\[\[/g) || []).length;
  const tokens = text.match(BLOCK_TOKEN_SCAN_RE) || [];
  if (openCount !== tokens.length) {
    return false;
  }
  return tokens.every((token) => VALID_BLOCK_TOKEN_RE.test(token));
}
