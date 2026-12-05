import { defineConfig } from 'vite';
import { content } from './src/content.js';
import { renderPlain, esc } from './src/plain.js';

// 일반 페이지 내용을 index.html에 미리 넣어, 3D 없이도(검색엔진·화면 낭독기·스크립트 꺼짐) 읽히게 한다.
const plainPage = {
  name: 'plain-page',
  transformIndexHtml: (html) =>
    html
      .replace('<!--PLAIN-->', renderPlain(content))
      .replaceAll('%TITLE%', esc(content.site.title))
      .replaceAll('%DESC%', esc(content.site.description)),
};

export default defineConfig({
  plugins: [plainPage],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
});
