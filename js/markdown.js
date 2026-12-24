// Markdown to HTML for the tutor's answers and the lab notes: headings, lists, code, quotes, tables, links, bold and italic.
// The text is escaped first, so it can never add HTML of its own. Works on half an answer while it is still arriving.
import { esc, raw } from './util.js';
import { code } from './ui.js';

const marks = t => {
  const codes = [];
  return t
    .replace(/`([^`\n]+)`/g, (_, c) => `\0${codes.push(c) - 1}\0`)
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/__([^_\n]+)__/g, '<b>$1</b>')
    .replace(/(^|[^*\w])\*([^*\s][^*\n]*)\*(?!\*)/g, '$1<i>$2</i>')
    .replace(/(^|\W)_([^_\n]+)_(?!\w)/g, '$1<i>$2</i>')
    .replace(
      /\[([^\]\n]+)\]\(((?:https?:\/\/|#)[^\s)]+)\)/g,
      (_, text, url) => `<a href="${url}"${url[0] === '#' ? '' : ' target="_blank" rel="noopener"'}>${text}</a>`
    )
    .replace(/\0(\d+)\0/g, (_, i) => `<code>${codes[i]}</code>`);
};
export const inline = text => raw(marks(esc(text)));

export function markdown(text) {
  const lines = esc(text).replace(/\r/g, '').split('\n'),
    out = [];
  let list = '',
    para = [];
  const endPara = () => {
    if (para.length) out.push(`<p>${marks(para.join(' '))}</p>`);
    para = [];
  };
  const endList = () => {
    if (list) out.push(`</${list}>`);
    list = '';
  };
  const block = s => {
    endPara();
    endList();
    out.push(s);
  };
  const cells = (row, tag) =>
    row
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map(c => `<${tag}>${marks(c.trim())}</${tag}>`)
      .join('');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i],
      t = line.trim();
    let m;
    if ((m = t.match(/^```\s*([\w+-]*)/))) {
      const body = [];
      while (++i < lines.length && !lines[i].trim().startsWith('```')) body.push(lines[i]);
      block(code(raw(body.join('\n')), m[1]));
    } else if (!t) {
      endPara();
      if (!/^\s*([-*+]|\d+[.)])\s/.test(lines[i + 1] || '')) endList();
    } else if ((m = t.match(/^(#{1,6})\s+(.*)/)))
      block(`<h${Math.min(6, m[1].length + 2)}>${marks(m[2])}</h${Math.min(6, m[1].length + 2)}>`);
    else if (/^([-*_])\1{2,}$/.test(t)) block('<hr>');
    else if ((m = t.match(/^&gt;\s?(.*)/))) block(`<blockquote>${marks(m[1])}</blockquote>`);
    else if (t[0] === '|' && /^\|?\s*:?-{2,}/.test((lines[i + 1] || '').trim())) {
      const rows = [];
      for (i++; lines[i + 1]?.trim()[0] === '|';) rows.push(`<tr>${cells(lines[++i], 'td')}</tr>`);
      block(`<table><tr>${cells(t, 'th')}</tr>${rows.join('')}</table>`);
    } else if ((m = line.match(/^(\s*)(?:[-*+]|(\d+)[.)])\s+(.*)/))) {
      endPara();
      const kind = m[2] ? 'ol' : 'ul',
        nested = m[1].length > 1;
      if (list && list !== kind && !nested) endList();
      if (!list) (out.push(kind === 'ol' && m[2] !== '1' ? `<ol start="${m[2]}">` : `<${kind}>`), (list = kind));
      out.push(`<li${nested ? ' class="nested"' : ''}>${marks(m[3])}</li>`);
    } else if (list && /^\s{2,}/.test(line)) out.push(out.pop().replace(/<\/li>$/, ` ${marks(t)}</li>`));
    else {
      endList();
      para.push(t);
    }
  }
  endPara();
  endList();
  return raw(out.join(''));
}
