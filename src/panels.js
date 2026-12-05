// content.js → 설명 패널 내용
import { content as c } from './content.js';
import { esc, contactLinks } from './plain.js';

const a = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;

export function aboutPanel() {
  return {
    kicker: '등대',
    title: `${c.owner.name} · ${c.owner.tagline}`,
    html: `${c.owner.about.map((t) => `<p>${esc(t)}</p>`).join('')}
      <p class="meta">관심사</p><ul>${c.owner.interests.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`,
  };
}

export function projectPanel(i) {
  const p = c.projects[i];
  if (!p) return { kicker: `오두막 ${i + 1}`, title: '빈 오두막', html: '<p>아직 전시 준비 중이에요.</p>' };
  const links = p.links.filter((l) => l.url);
  return {
    kicker: `오두막 ${i + 1} · 대표 프로젝트`,
    title: p.title,
    html: `<p>${esc(p.summary)}</p>
      <p class="meta">역할: ${esc(p.role)}${p.tools?.length ? ` · 도구: ${p.tools.map(esc).join(', ')}` : ''}</p>
      ${links.length ? `<div class="links">${links.map((l) => a(l.url, `${l.label} ↗`)).join('')}</div>` : ''}
      ${p.note ? `<p class="meta">${esc(p.note)}</p>` : ''}`,
  };
}

export function talksPanel() {
  return {
    kicker: '바닷가 게시판',
    title: '강의와 글',
    html: c.talks.length
      ? `<ul>${c.talks
          .map((t) => `<li><span class="meta">${esc(t.kind)} · ${esc(t.date)}</span><br>${t.url ? a(t.url, t.title) : esc(t.title)} <span class="meta">— ${esc(t.where)}</span></li>`)
          .join('')}</ul>`
      : '<p>곧 붙일 거예요.</p>',
  };
}

export function contactPanel(reply) {
  const links = contactLinks(c.contact);
  return {
    kicker: '선착장 우체통',
    title: '연락처',
    html: `${reply ? `<div class="postcard"><span class="stamp-mark">답장</span><p>${esc(reply)}</p><p class="meta">— 집배원 소파</p></div>` : ''}
      <p>편지 대신 여기로 연락 주세요.</p>
      <div class="links">${links.map((l) => a(l.url, l.text ? `${l.label} · ${l.text}` : `${l.label} ↗`)).join('')}</div>`,
  };
}

export function signPanel(places) {
  return {
    kicker: '광장',
    title: '이정표',
    html: `<p>가고 싶은 곳을 누르면 그쪽을 비춰 드려요.</p>
      <div class="links">${places.map((p) => `<button class="btn" data-look="${esc(p.id)}">${esc(p.label)}</button>`).join('')}</div>`,
  };
}

export function endingPanel(delivered) {
  return {
    kicker: '견습 집배원 수료',
    title: c.ending.title,
    html: `<div class="postcard"><span class="stamp-mark">완료</span>
        <p>${esc(c.ending.body)}</p>
        <ul>${delivered.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
        <p>${esc(c.ending.sign)}</p></div>
      <div class="links">${contactLinks(c.contact).map((l) => a(l.url, `${l.label} ↗`)).join('')}</div>`,
  };
}
