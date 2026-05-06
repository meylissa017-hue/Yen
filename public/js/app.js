(() => {
  const routes = [
    { path: /^#?\/?$/, handler: () => Pages.home() },
    { path: /^#\/login$/, handler: () => Pages.login() },
    { path: /^#\/register$/, handler: () => Pages.register() },
    { path: /^#\/books\/(\d+)$/, handler: (m) => Pages.bookDetail(m[1]) },
    { path: /^#\/read\/(\d+)$/, handler: (m) => Pages.reader(m[1]) },
    { path: /^#\/my-books$/, handler: () => Pages.myBooks() },
    { path: /^#\/admin$/, handler: () => Admin.dashboard() },
    { path: /^#\/admin\/books$/, handler: () => Admin.books() },
    { path: /^#\/admin\/borrowings$/, handler: () => Admin.borrowings() },
    { path: /^#\/admin\/users$/, handler: () => Admin.users() },
  ];

  function route() {
    const hash = location.hash || '#/';
    for (const r of routes) {
      const m = hash.match(r.path);
      if (m) {
        UI.renderTopnav();
        r.handler(m);
        return;
      }
    }
    Pages.notFound();
  }

  function initTheme() {
    const saved = localStorage.getItem('elib_theme');
    if (saved) document.documentElement.setAttribute('data-theme', saved);
    else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
    document.getElementById('themeToggle').addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', cur);
      localStorage.setItem('elib_theme', cur);
    });
  }

  window.addEventListener('hashchange', route);
  window.addEventListener('DOMContentLoaded', () => {
    document.getElementById('year').textContent = new Date().getFullYear();
    initTheme();
    UI.renderUserMenu();
    UI.renderTopnav();
    route();
  });
})();
