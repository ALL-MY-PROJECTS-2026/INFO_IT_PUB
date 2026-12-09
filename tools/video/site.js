// 화면 테마 단추(사이트와 같은 저장 값을 쓴다). 줄이는 코드는 app.js
const SVG = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const THEMES = ['light', 'sepia', 'dark'];
const ICON = {
  light: SVG('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>'),
  sepia: SVG('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>'),
  dark: SVG('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
};
const btn = document.getElementById('theme');
const cur = () => (THEMES.includes(document.documentElement.dataset.theme) ? document.documentElement.dataset.theme : 'light');
const paint = () => { btn.innerHTML = ICON[cur()]; };
btn.onclick = () => {
  const next = THEMES[(THEMES.indexOf(cur()) + 1) % THEMES.length];
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch (e) {}
  paint();
};
paint();
