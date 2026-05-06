const UI = (() => {
  function escapeHtml(s) {
    if (s == null) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function toast(msg, type = '') {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = `toast show ${type}`;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.className = 'toast'; }, 3200);
  }

  function spinner() { return '<div class="spinner"></div>'; }

  function empty(message, icon = '📚') {
    return `<div class="empty">
      <div style="font-size:48px;margin-bottom:8px">${icon}</div>
      <div>${escapeHtml(message)}</div>
    </div>`;
  }

  function bookCard(book) {
    const cover = book.cover_path
      ? `<img src="/uploads/covers/${encodeURIComponent(book.cover_path)}" alt="${escapeHtml(book.title)}" />`
      : `<div class="book-cover-placeholder">${escapeHtml(book.title.substring(0, 20))}</div>`;
    const available = book.available_copies > 0;
    return `
      <div class="book-card" data-id="${book.id}" onclick="location.hash='#/books/${book.id}'">
        <div class="book-cover">${cover}</div>
        <div class="book-info">
          <h3 class="book-title">${escapeHtml(book.title)}</h3>
          <p class="book-author">${escapeHtml(book.author)}</p>
          <div class="book-meta">
            <span>${escapeHtml(book.category || 'Umum')}</span>
            <span class="badge ${available ? 'badge-success' : 'badge-danger'}">
              ${available ? `${book.available_copies} tersedia` : 'Habis'}
            </span>
          </div>
        </div>
      </div>
    `;
  }

  function pagination(p, onClick) {
    if (!p || p.pages <= 1) return '';
    const pages = [];
    const max = p.pages;
    const cur = p.page;
    const range = (a, b) => Array.from({length: b-a+1}, (_,i)=>a+i);
    let nums = [];
    if (max <= 7) nums = range(1, max);
    else if (cur <= 4) nums = [...range(1, 5), '…', max];
    else if (cur >= max - 3) nums = [1, '…', ...range(max-4, max)];
    else nums = [1, '…', cur-1, cur, cur+1, '…', max];

    pages.push(`<button ${cur===1?'disabled':''} data-pg="${cur-1}">‹</button>`);
    for (const n of nums) {
      if (n === '…') pages.push(`<button disabled>…</button>`);
      else pages.push(`<button class="${n===cur?'active':''}" data-pg="${n}">${n}</button>`);
    }
    pages.push(`<button ${cur===max?'disabled':''} data-pg="${cur+1}">›</button>`);
    setTimeout(() => {
      document.querySelectorAll('.pagination button[data-pg]').forEach(b => {
        b.addEventListener('click', () => onClick(parseInt(b.dataset.pg, 10)));
      });
    }, 0);
    return `<div class="pagination">${pages.join('')}</div>`;
  }

  function renderTopnav() {
    const nav = document.getElementById('topnav');
    const isAuthed = API.isAuthed();
    const isAdmin = API.isAdmin();
    const links = [
      { href: '#/', label: 'Beranda' },
    ];
    if (isAuthed) links.push({ href: '#/my-books', label: 'Buku Saya' });
    if (isAdmin) links.push({ href: '#/admin', label: 'Admin' });

    const cur = location.hash || '#/';
    nav.innerHTML = links.map(l => {
      const active = cur === l.href || (l.href !== '#/' && cur.startsWith(l.href));
      return `<a href="${l.href}" class="${active ? 'active' : ''}">${l.label}</a>`;
    }).join('');
  }

  function renderUserMenu() {
    const el = document.getElementById('userMenu');
    const user = API.getUser();
    if (!user) {
      el.innerHTML = `
        <a href="#/login" class="btn btn-secondary btn-sm">Masuk</a>
        <a href="#/register" class="btn btn-primary btn-sm">Daftar</a>
      `;
      return;
    }
    const initial = user.name ? user.name.charAt(0).toUpperCase() : 'U';
    el.innerHTML = `
      <div class="user-pill" id="userPill">
        <span class="avatar">${initial}</span>
        <span>${escapeHtml(user.name)}</span>
        <div class="dropdown" id="userDropdown">
          <a href="#/my-books">Buku Saya</a>
          ${user.role === 'admin' ? '<a href="#/admin">Panel Admin</a>' : ''}
          <div class="sep"></div>
          <button id="logoutBtn">Keluar</button>
        </div>
      </div>
    `;
    const pill = document.getElementById('userPill');
    const dd = document.getElementById('userDropdown');
    pill.addEventListener('click', (e) => {
      e.stopPropagation();
      dd.classList.toggle('open');
    });
    document.addEventListener('click', () => dd.classList.remove('open'), { once: true });
    document.getElementById('logoutBtn').addEventListener('click', () => {
      API.clearToken();
      toast('Anda telah keluar', 'success');
      location.hash = '#/';
      renderUserMenu();
      renderTopnav();
    });
  }

  function modal({ title, body, onSubmit, submitLabel = 'Simpan', size }) {
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = `
      <div class="modal" ${size ? `style="max-width:${size}"` : ''}>
        <div class="modal-header">
          <h2>${escapeHtml(title)}</h2>
          <button class="icon-btn" data-close>✕</button>
        </div>
        <div class="modal-body">${body}</div>
        <div class="modal-footer">
          <button class="btn btn-secondary" data-close>Batal</button>
          <button class="btn btn-primary" data-submit>${escapeHtml(submitLabel)}</button>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', close));
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
    wrap.querySelector('[data-submit]').addEventListener('click', async () => {
      try {
        const ok = await onSubmit(wrap);
        if (ok !== false) close();
      } catch (err) {
        toast(err.message || 'Gagal menyimpan', 'error');
      }
    });
    return { close, root: wrap };
  }

  return { escapeHtml, toast, spinner, empty, bookCard, pagination, renderTopnav, renderUserMenu, modal };
})();
