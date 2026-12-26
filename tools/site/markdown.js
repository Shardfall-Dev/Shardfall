// Small Markdown subset for the official website (STAGE1_PLAN §10.1, conventions in site/content/README.md).
// Headings, paragraphs, lists, block quotes, tables, rules, images, :::aside / :::figure blocks, `{.dropcap}`,
// "> **Box. Name.**" boxes, inline code, links, emphasis. No dependencies.
'use strict';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slugify = s => String(s).toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* Front matter: the small YAML subset the hand-written files use (key: value, key: [a, b]) plus what the news panel
   (site/admin, Sveltia CMS) writes: quoted strings, block lists (key: then "- item" lines), long values folded onto indented
   lines, and | / > block scalars. Every value stays a string (or a list of strings), as before. */
function unquote(v) {
  v = v.trim();
  if (v.length >= 2 && v[0] === "'" && v[v.length - 1] === "'") return v.slice(1, -1).replace(/''/g, "'");
  if (v.length >= 2 && v[0] === '"' && v[v.length - 1] === '"') return v.slice(1, -1).replace(/\\(["\\\/nt])/g, (_, c) => ({ n: '\n', t: '\t' })[c] || c);
  return v;
}
function parseFrontMatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { fm: {}, body: text };
  const fm = {}, lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const k = /^([A-Za-z_][\w-]*):(?:\s+(.*)|\s*)$/.exec(lines[i]);
    if (!k) continue;
    let v = (k[2] || '').trim();
    const more = []; while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || /^- /.test(lines[i + 1]) || lines[i + 1].trim() === '' && i + 2 < lines.length && /^\s+\S/.test(lines[i + 2]))) more.push(lines[++i]);
    if (!v && more.length && more.every(l => /^\s*- /.test(l) || !l.trim())) { fm[k[1]] = more.filter(l => l.trim()).map(l => unquote(l.replace(/^\s*- /, ''))); continue; }
    if (/^[|>][-+]?$/.test(v)) { const ind = Math.min(...more.filter(l => l.trim()).map(l => /^\s*/.exec(l)[0].length)); const body = more.map(l => l.slice(ind)); fm[k[1]] = (v[0] === '|' ? body.join('\n') : body.join(' ').replace(/ {2,}/g, ' ')).replace(/\s+$/, ''); continue; }
    if (more.length) v = [v, ...more.map(l => l.trim())].filter(Boolean).join(' ');
    if (v.startsWith('[') && v.endsWith(']')) { fm[k[1]] = v.slice(1, -1).split(',').map(x => unquote(x)).filter(Boolean); continue; }
    fm[k[1]] = unquote(v);
  }
  return { fm, body: text.slice(m[0].length) };
}

// opts.link(href) -> { href } | { pending: true }; opts.image(src) -> src
function inline(src, opts) {
  const o = opts || {};
  const codes = [];
  let s = src.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
  s = esc(s);
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, u) => `<img src="${esc(o.image ? o.image(u) : u)}" alt="${alt}" loading="lazy">`);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, href) => {
    const r = o.link ? o.link(href.replace(/&amp;/g, '&')) : { href };
    if (r.pending) return `<span class="pending" title="This chapter is still being written">${text}</span>`;
    const ext = /^https?:/.test(r.href) ? ' rel="noopener"' : '';
    return `<a href="${esc(r.href)}"${ext}>${text}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[i])}</code>`);
}

const splitRow = line => { let t = line.trim(); if (t.startsWith('|')) t = t.slice(1); if (t.endsWith('|')) t = t.slice(0, -1); return t.split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|')); };

// Returns { html, headings:[{level,text,id}], firstText }
function render(body, opts) {
  const o = opts || {};
  const headings = [];
  const text = body.replace(/<!--[\s\S]*?-->/g, '').replace(/\r\n/g, '\n');
  const out = blocks(text.split('\n'), o, headings, 0);
  return { html: out, headings };
}

function blocks(lines, o, headings, depth) {
  let i = 0, html = '', dropcap = false;
  const isBlank = l => /^\s*$/.test(l);
  while (i < lines.length) {
    const l = lines[i];
    if (isBlank(l)) { i++; continue; }
    let m;
    if (/^\s*\{\.dropcap\}\s*$/.test(l)) { dropcap = true; i++; continue; }
    if ((m = /^(#{1,4})\s+(.*?)\s*#*\s*$/.exec(l))) {
      const level = m[1].length, inner = inline(m[2], o), id = slugify(m[2]);
      if (depth === 0) headings.push({ level, text: m[2].replace(/[*`]/g, ''), id });
      html += `<h${level} id="${id}">${inner}</h${level}>\n`; i++; continue;
    }
    if (/^\s*(---+|\*\*\*+)\s*$/.test(l)) { html += '<hr>\n'; i++; continue; }
    if ((m = /^:::(aside|figure)\s*(.*)$/.exec(l))) {
      const kind = m[1], cap = m[2].trim(), buf = []; i++;
      while (i < lines.length && !/^:::\s*$/.test(lines[i])) buf.push(lines[i++]);
      i++;
      const inner = blocks(buf, o, headings, depth + 1);
      html += kind === 'aside' ? `<aside class="note">${inner}</aside>\n` : `<figure class="fig">${inner}${cap ? `<figcaption>${inline(cap, o)}</figcaption>` : ''}</figure>\n`;
      continue;
    }
    // :::youtube <video id> <poster> <title> … caption … ::: : a poster that turns into the YouTube player when it is pressed (site.js).
    // Nothing is asked of YouTube before that press; without scripts the link opens the video on YouTube.
    if ((m = /^:::youtube\s+([\w-]{11})\s+(\S+)\s+(.+)$/.exec(l))) {
      const id = m[1], src = o.image ? o.image(m[2]) : m[2], title = esc(m[3].trim()), buf = []; i++;
      while (i < lines.length && !/^:::\s*$/.test(lines[i])) buf.push(lines[i++]);
      i++;
      const cap = buf.join(' ').trim(), url = `https://www.youtube.com/watch?v=${id}`;
      html += `<figure class="fig yt"><div class="video" data-youtube="${id}" data-label="Video: ${title}"><img src="${esc(src)}" alt="${title}" width="1280" height="720" loading="lazy"><button type="button" class="play-tr" hidden><span>Play the video</span></button><noscript><a href="${url}">Watch the video on YouTube</a></noscript></div><figcaption>${cap ? inline(cap, o) + ' ' : ''}<a href="${url}" rel="noopener">Watch it on YouTube</a></figcaption></figure>\n`;
      continue;
    }
    if (/^\s*>/.test(l)) {
      const buf = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ''));
      const inner = blocks(buf, o, headings, depth + 1);
      const box = /^\s*<p><strong>Box\.\s*([^<]*?)<\/strong>/.exec(inner);
      if (box) html += `<aside class="box"><p class="box-name">${box[1].replace(/\.\s*$/, '')}</p>${inner.replace(/^\s*<p><strong>Box\.[^<]*<\/strong>\s*/, '<p>')}</aside>\n`;
      else html += `<blockquote>${inner}</blockquote>\n`;
      continue;
    }
    if (/^\s*\|/.test(l) && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const head = splitRow(l); i += 2;
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(splitRow(lines[i++]));
      const cell = c => badges(inline(c, o));
      const num = c => /^[\d.,%+\-–× ]+$/.test(c) && c.trim() !== '';
      html += '<div class="tablewrap" tabindex="0"><table><thead><tr>' + head.map(c => `<th scope="col">${inline(c, o)}</th>`).join('') + '</tr></thead><tbody>' +
        rows.map(r => '<tr>' + head.map((_, k) => { const c = r[k] || ''; return `<td${num(c) ? ' class="num"' : ''}>${cell(c)}</td>`; }).join('') + '</tr>').join('') + '</tbody></table></div>\n';
      continue;
    }
    if (/^\s*([-*+]|\d+\.)\s+/.test(l)) {
      const ordered = /^\s*\d+\./.test(l), items = [];
      while (i < lines.length && (/^\s*([-*+]|\d+\.)\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        if (/^\s*([-*+]|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*+]|\d+\.)\s+/, ''));
        else items[items.length - 1] += ' ' + lines[i++].trim();
      }
      html += `<${ordered ? 'ol' : 'ul'}>` + items.map(t => `<li>${inline(t, o)}</li>`).join('') + `</${ordered ? 'ol' : 'ul'}>\n`;
      continue;
    }
    const buf = [];
    while (i < lines.length && !isBlank(lines[i]) && !/^(#{1,4}\s|:::|\s*>|\s*\|\s*.*\|\s*$|\s*([-*+]|\d+\.)\s+|\s*---+\s*$|\s*\{\.dropcap\})/.test(lines[i])) buf.push(lines[i++]);
    if (!buf.length) { buf.push(lines[i++]); }
    const t = buf.join(' ').trim();
    const img = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(t);
    if (img) html += `<figure class="fig">${inline(t, o)}${img[1] ? `<figcaption>${esc(img[1])}</figcaption>` : ''}</figure>\n`;
    else { html += `<p${dropcap ? ' class="dropcap"' : ''}>${inline(t, o)}</p>\n`; dropcap = false; }
  }
  return html;
}

// Status words (STAGE1_PLAN §5.4) become badges inside table cells. Each has its own shape, never colour alone.
const BADGES = [['Online · verified', 'online'], ['Online · verified', 'online'], ['In testing', 'testing'], ['Coming soon', 'soon'], ['Playable', 'playable']];
function badges(h) {
  return h.replace(/<strong>(Playable|Online · verified|In testing|Coming soon)<\/strong>|(?<![\w>])(Playable|Online · verified|In testing|Coming soon)(?![\w<])/g, (_, a, b) => {
    const w = a || b, k = BADGES.find(x => x[0] === w)[1];
    return `<span class="badge badge-${k}">${w}</span>`;
  });
}
const BADGE_LABEL = { 'playable-offline': ['playable', 'Playable'], 'online-verified': ['online', 'Online · verified'], 'in-testing': ['testing', 'In testing'], 'coming-soon': ['soon', 'Coming soon'] };

module.exports = { parseFrontMatter, inline, render, esc, slugify, badges, BADGE_LABEL };
