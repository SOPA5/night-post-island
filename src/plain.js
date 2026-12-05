// content.js → 일반 페이지 HTML. 빌드 때 index.html에 미리 넣고(검색엔진·화면 낭독기용), 실행 중에도 같은 함수를 쓴다.

export const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const link = (url, label) =>
  url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>` : '';

export function contactLinks(contact) {
  const items = [];
  if (contact.github) items.push({ label: 'GitHub', url: contact.github });
  if (contact.email) items.push({ label: '이메일', url: `mailto:${contact.email}`, text: contact.email });
  for (const s of contact.sns || []) if (s.url) items.push(s);
  return items;
}

export function renderPlain(c) {
  const projects = c.projects
    .map(
      (p) => `
      <article class="plain-card">
        <h3>${esc(p.title)}</h3>
        <p>${esc(p.summary)}</p>
        <p class="plain-meta">역할: ${esc(p.role)}${p.tools?.length ? ` · 도구: ${p.tools.map(esc).join(', ')}` : ''}</p>
        ${p.links.filter((l) => l.url).map((l) => `<p>${link(l.url, l.label)}</p>`).join('')}
        ${p.note ? `<p class="plain-meta">${esc(p.note)}</p>` : ''}
      </article>`,
    )
    .join('');
  const talks = c.talks
    .map(
      (t) =>
        `<li><span class="plain-meta">${esc(t.kind)} · ${esc(t.date)}</span> ${t.url ? link(t.url, t.title) : esc(t.title)} <span class="plain-meta">— ${esc(t.where)}</span></li>`,
    )
    .join('');
  const contacts = contactLinks(c.contact)
    .map((l) => `<li>${link(l.url, l.text ? `${l.label}: ${l.text}` : l.label)}</li>`)
    .join('');
  return `
  <header class="plain-head">
    <p class="plain-kicker">${esc(c.site.title)}</p>
    <h1>${esc(c.owner.name)} · ${esc(c.owner.tagline)}</h1>
  </header>
  <section aria-labelledby="pl-about"><h2 id="pl-about">소개</h2>
    ${c.owner.about.map((t) => `<p>${esc(t)}</p>`).join('')}
    <p class="plain-meta">관심사: ${c.owner.interests.map(esc).join(' · ')}</p>
  </section>
  <section aria-labelledby="pl-projects"><h2 id="pl-projects">대표 프로젝트</h2>${projects}</section>
  <section aria-labelledby="pl-talks"><h2 id="pl-talks">강의와 글</h2><ul>${talks}</ul></section>
  <section aria-labelledby="pl-contact"><h2 id="pl-contact">연락처</h2><ul>${contacts}</ul></section>`;
}
