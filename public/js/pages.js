const Pages = (() => {
  const app = () => document.getElementById('app');

  // ============ HOME / CATALOG ============
  let catalogState = { q: '', category: '', sort: 'newest', page: 1 };

  async function home() {
    catalogState.page = 1;
    app().innerHTML = `
      <div class="hero">
        <div>
          <h1>Selamat datang di E-Library</h1>
          <p>Jelajahi ribuan buku digital, pinjam, dan baca langsung di browser. Tersedia dalam berbagai kategori untuk semua kalangan.</p>
        </div>
        <div class="hero-stats" id="heroStats"></div>
      </div>
      <div class="filters">
        <input type="search" class="input" id="qInput" placeholder="🔍 Cari judul, penulis, atau deskripsi…" value="${UI.escapeHtml(catalogState.q)}" />
        <select class="input" id="catInput" style="max-width:200px"></select>
        <select class="input" id="sortInput" style="max-width:170px">
          <option value="newest">Terbaru</option>
          <option value="oldest">Terlama</option>
          <option value="title">Judul A-Z</option>
          <option value="popular">Terpopuler</option>
        </select>
      </div>
      <div id="catalog">${UI.spinner()}</div>
    `;
    document.getElementById('sortInput').value = catalogState.sort;

    const catSel = document.getElementById('catInput');
    try {
      const cats = await API.books.categories();
      catSel.innerHTML = `<option value="">Semua kategori</option>` +
        cats.data.map(c => `<option value="${UI.escapeHtml(c.category)}">${UI.escapeHtml(c.category)} (${c.count})</option>`).join('');
      catSel.value = catalogState.category;
    } catch { /* ignore */ }

    document.getElementById('qInput').addEventListener('input', debounce((e) => {
      catalogState.q = e.target.value;
      catalogState.page = 1;
      loadCatalog();
    }, 300));
    catSel.addEventListener('change', (e) => {
      catalogState.category = e.target.value;
      catalogState.page = 1;
      loadCatalog();
    });
    document.getElementById('sortInput').addEventListener('change', (e) => {
      catalogState.sort = e.target.value;
      catalogState.page = 1;
      loadCatalog();
    });

    loadCatalog();
    loadHeroStats();
  }

  async function loadHeroStats() {
    try {
      const res = await API.books.list({ limit: 1 });
      const cats = await API.books.categories();
      document.getElementById('heroStats').innerHTML = `
        <div class="hero-stat"><strong>${res.pagination.total}</strong><span>Total Buku</span></div>
        <div class="hero-stat"><strong>${cats.data.length}</strong><span>Kategori</span></div>
      `;
    } catch { /* silent */ }
  }

  async function loadCatalog() {
    const el = document.getElementById('catalog');
    el.innerHTML = UI.spinner();
    try {
      const res = await API.books.list(catalogState);
      if (!res.data.length) {
        el.innerHTML = UI.empty('Tidak ada buku yang cocok dengan pencarian Anda.');
        return;
      }
      el.innerHTML = `
        <div class="book-grid">${res.data.map(UI.bookCard).join('')}</div>
        ${UI.pagination(res.pagination, (p) => { catalogState.page = p; loadCatalog(); window.scrollTo(0, 0); })}
      `;
    } catch (err) {
      el.innerHTML = `<div class="alert alert-error">${UI.escapeHtml(err.message)}</div>`;
    }
  }

  // ============ AUTH ============
  function login() {
    app().innerHTML = `
      <div class="form">
        <div class="form-card">
          <h1>Masuk</h1>
          <p class="muted">Masuk untuk meminjam dan membaca buku.</p>
          <div id="loginErr"></div>
          <form id="loginForm">
            <div class="form-row">
              <label>Email</label>
              <input class="input" type="email" name="email" required autofocus />
            </div>
            <div class="form-row">
              <label>Password</label>
              <input class="input" type="password" name="password" required />
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%">Masuk</button>
          </form>
          <p class="text-center mt-3 muted">
            Belum punya akun? <a href="#/register">Daftar di sini</a>
          </p>
        </div>
      </div>
    `;
    document.getElementById('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await API.auth.login(fd.get('email'), fd.get('password'));
        API.setToken(res.token);
        API.setUser(res.user);
        UI.toast(`Selamat datang, ${res.user.name}!`, 'success');
        UI.renderTopnav();
        UI.renderUserMenu();
        location.hash = '#/';
      } catch (err) {
        document.getElementById('loginErr').innerHTML =
          `<div class="alert alert-error">${UI.escapeHtml(err.message)}</div>`;
      }
    });
  }

  function register() {
    app().innerHTML = `
      <div class="form">
        <div class="form-card">
          <h1>Daftar Akun Baru</h1>
          <p class="muted">Mendaftar gratis dan mulai pinjam buku.</p>
          <div id="regErr"></div>
          <form id="regForm">
            <div class="form-row">
              <label>Nama Lengkap</label>
              <input class="input" type="text" name="name" required autofocus />
            </div>
            <div class="form-row">
              <label>Email</label>
              <input class="input" type="email" name="email" required />
            </div>
            <div class="form-row">
              <label>Password (min. 6 karakter)</label>
              <input class="input" type="password" name="password" minlength="6" required />
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%">Daftar</button>
          </form>
          <p class="text-center mt-3 muted">
            Sudah punya akun? <a href="#/login">Masuk</a>
          </p>
        </div>
      </div>
    `;
    document.getElementById('regForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await API.auth.register(fd.get('name'), fd.get('email'), fd.get('password'));
        API.setToken(res.token);
        API.setUser(res.user);
        UI.toast(`Akun dibuat. Selamat datang, ${res.user.name}!`, 'success');
        UI.renderTopnav();
        UI.renderUserMenu();
        location.hash = '#/';
      } catch (err) {
        document.getElementById('regErr').innerHTML =
          `<div class="alert alert-error">${UI.escapeHtml(err.message)}</div>`;
      }
    });
  }

  // ============ BOOK DETAIL ============
  async function bookDetail(id) {
    app().innerHTML = UI.spinner();
    try {
      const res = await API.books.get(id);
      const b = res.data;
      const cover = b.cover_path
        ? `<img src="/uploads/covers/${encodeURIComponent(b.cover_path)}" alt="${UI.escapeHtml(b.title)}" />`
        : `<div class="book-cover-placeholder" style="font-size:1.6rem">${UI.escapeHtml(b.title)}</div>`;
      const available = b.available_copies > 0;
      const hasFile = !!b.file_path;
      const isAuthed = API.isAuthed();

      app().innerHTML = `
        <a href="#/" class="muted">&larr; Kembali ke katalog</a>
        <div class="book-detail" style="margin-top:12px">
          <div class="cover-large">${cover}</div>
          <div>
            <h1>${UI.escapeHtml(b.title)}</h1>
            <p class="muted" style="font-size:1.05rem">oleh <strong>${UI.escapeHtml(b.author)}</strong></p>
            <div class="detail-meta">
              ${b.category ? `<span class="badge badge-primary">${UI.escapeHtml(b.category)}</span>` : ''}
              ${b.year ? `<span class="badge badge-primary">📅 ${b.year}</span>` : ''}
              <span class="badge ${available?'badge-success':'badge-danger'}">
                ${available ? `${b.available_copies}/${b.total_copies} tersedia` : 'Habis dipinjam'}
              </span>
              <span class="badge badge-primary">👁 ${b.views} dilihat</span>
              ${b.isbn ? `<span class="badge badge-primary">ISBN: ${UI.escapeHtml(b.isbn)}</span>` : ''}
            </div>
            <h3>Sinopsis</h3>
            <p style="white-space:pre-wrap">${UI.escapeHtml(b.description || 'Tidak ada deskripsi.')}</p>
            <div class="detail-actions">
              ${hasFile && isAuthed ? `<a href="#/read/${b.id}" class="btn btn-primary">📖 Baca Online</a>` : ''}
              ${isAuthed && available ? `<button class="btn btn-secondary" id="borrowBtn">📥 Pinjam Buku</button>` : ''}
              ${!isAuthed ? `<a href="#/login" class="btn btn-primary">Masuk untuk meminjam / membaca</a>` : ''}
            </div>
          </div>
        </div>
      `;
      const borrowBtn = document.getElementById('borrowBtn');
      if (borrowBtn) {
        borrowBtn.addEventListener('click', async () => {
          borrowBtn.disabled = true;
          try {
            await API.borrowings.borrow(b.id);
            UI.toast('Buku berhasil dipinjam!', 'success');
            bookDetail(id);
          } catch (err) {
            UI.toast(err.message, 'error');
            borrowBtn.disabled = false;
          }
        });
      }
    } catch (err) {
      app().innerHTML = `<div class="alert alert-error">${UI.escapeHtml(err.message)}</div>`;
    }
  }

  // ============ READER ============
  async function reader(id) {
    if (!API.isAuthed()) { location.hash = '#/login'; return; }
    app().innerHTML = UI.spinner();
    let book;
    try {
      const res = await API.books.get(id);
      book = res.data;
    } catch (err) {
      app().innerHTML = `<div class="alert alert-error">${UI.escapeHtml(err.message)}</div>`;
      return;
    }
    if (!book.file_path) {
      app().innerHTML = `<div class="alert alert-info">Berkas e-book belum tersedia untuk buku ini.</div>`;
      return;
    }

    app().innerHTML = `
      <a href="#/books/${book.id}" class="muted">&larr; Kembali ke detail</a>
      <h1 style="margin-top:8px">${UI.escapeHtml(book.title)}</h1>
      <p class="muted" style="margin-top:0">${UI.escapeHtml(book.author)}</p>
      <div class="reader-shell">
        <div class="reader-toolbar">
          <button class="btn btn-secondary btn-sm" id="prevPage">◀ Sebelumnya</button>
          <button class="btn btn-secondary btn-sm" id="nextPage">Berikutnya ▶</button>
          <div class="reader-page-info"><span id="pageNum">-</span> / <span id="pageCount">-</span></div>
          <div class="spacer"></div>
          <button class="btn btn-secondary btn-sm" id="zoomOut">−</button>
          <span class="reader-page-info"><span id="zoomLevel">100</span>%</span>
          <button class="btn btn-secondary btn-sm" id="zoomIn">+</button>
          <button class="btn btn-secondary btn-sm" id="fitWidth">Pas Lebar</button>
        </div>
        <div class="reader-canvas-wrap" id="canvasWrap">
          <canvas id="pdfCanvas"></canvas>
        </div>
      </div>
    `;

    const token = API.getToken();
    const url = API.books.fileUrl(book.id);

    let pdfDoc = null, pageNum = 1, scale = 1.2, rendering = false, pendingPage = null;
    const canvas = document.getElementById('pdfCanvas');
    const ctx = canvas.getContext('2d');

    function renderPage(num) {
      rendering = true;
      pdfDoc.getPage(num).then((page) => {
        const viewport = page.getViewport({ scale });
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        const task = page.render({ canvasContext: ctx, viewport });
        task.promise.then(() => {
          rendering = false;
          if (pendingPage !== null) { const p = pendingPage; pendingPage = null; renderPage(p); }
        });
      });
      document.getElementById('pageNum').textContent = num;
      document.getElementById('zoomLevel').textContent = Math.round(scale * 100);
    }
    function queueRender(n) { if (rendering) pendingPage = n; else renderPage(n); }

    try {
      const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!resp.ok) throw new Error('Gagal memuat berkas');
      const buf = await resp.arrayBuffer();
      pdfDoc = await pdfjsLib.getDocument({ data: buf }).promise;
      document.getElementById('pageCount').textContent = pdfDoc.numPages;
      renderPage(pageNum);
    } catch (err) {
      document.getElementById('canvasWrap').innerHTML =
        `<div class="alert alert-error" style="margin:0">Gagal memuat PDF: ${UI.escapeHtml(err.message)}</div>`;
      return;
    }

    document.getElementById('prevPage').addEventListener('click', () => {
      if (pageNum <= 1) return; pageNum--; queueRender(pageNum);
    });
    document.getElementById('nextPage').addEventListener('click', () => {
      if (pageNum >= pdfDoc.numPages) return; pageNum++; queueRender(pageNum);
    });
    document.getElementById('zoomIn').addEventListener('click', () => {
      scale = Math.min(3, scale + 0.2); queueRender(pageNum);
    });
    document.getElementById('zoomOut').addEventListener('click', () => {
      scale = Math.max(0.4, scale - 0.2); queueRender(pageNum);
    });
    document.getElementById('fitWidth').addEventListener('click', () => {
      const wrap = document.getElementById('canvasWrap');
      pdfDoc.getPage(pageNum).then((page) => {
        const v = page.getViewport({ scale: 1 });
        scale = (wrap.clientWidth - 40) / v.width;
        queueRender(pageNum);
      });
    });
    document.addEventListener('keydown', (e) => {
      if (!location.hash.startsWith('#/read/')) return;
      if (e.key === 'ArrowLeft' && pageNum > 1) { pageNum--; queueRender(pageNum); }
      if (e.key === 'ArrowRight' && pageNum < pdfDoc.numPages) { pageNum++; queueRender(pageNum); }
    });
  }

  // ============ MY BOOKS ============
  async function myBooks() {
    if (!API.isAuthed()) { location.hash = '#/login'; return; }
    app().innerHTML = `<h1>Buku Saya</h1>${UI.spinner()}`;
    try {
      const res = await API.borrowings.mine();
      if (!res.data.length) {
        app().innerHTML = `<h1>Buku Saya</h1>${UI.empty('Anda belum meminjam buku. Yuk jelajahi katalog!', '📭')}`;
        return;
      }
      const rows = res.data.map(r => {
        const overdue = r.status === 'active' && new Date(r.due_at) < new Date();
        const statusBadge = r.status === 'returned'
          ? '<span class="badge badge-primary">Dikembalikan</span>'
          : (overdue ? '<span class="badge badge-danger">Terlambat</span>' : '<span class="badge badge-success">Aktif</span>');
        const cover = r.cover_path
          ? `<img src="/uploads/covers/${encodeURIComponent(r.cover_path)}" style="width:40px;height:56px;object-fit:cover;border-radius:4px" />`
          : `<div style="width:40px;height:56px;border-radius:4px;background:var(--surface-2)"></div>`;
        return `
          <tr>
            <td>${cover}</td>
            <td>
              <div style="font-weight:600">${UI.escapeHtml(r.title)}</div>
              <div class="muted" style="font-size:.82rem">${UI.escapeHtml(r.author)}</div>
            </td>
            <td>${new Date(r.borrowed_at).toLocaleDateString('id-ID')}</td>
            <td>${new Date(r.due_at).toLocaleDateString('id-ID')}</td>
            <td>${statusBadge}</td>
            <td>
              <div class="row-actions">
                <a class="btn btn-secondary btn-sm" href="#/read/${r.book_id}">Baca</a>
                ${r.status === 'active' ? `<button class="btn btn-danger btn-sm" data-return="${r.id}">Kembalikan</button>` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('');
      app().innerHTML = `
        <h1>Buku Saya</h1>
        <div class="table-wrap">
          <table>
            <thead><tr><th></th><th>Buku</th><th>Dipinjam</th><th>Jatuh Tempo</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
      document.querySelectorAll('[data-return]').forEach(b => {
        b.addEventListener('click', async () => {
          if (!confirm('Kembalikan buku ini?')) return;
          try {
            await API.borrowings.returnBook(b.dataset.return);
            UI.toast('Buku berhasil dikembalikan', 'success');
            myBooks();
          } catch (err) { UI.toast(err.message, 'error'); }
        });
      });
    } catch (err) {
      app().innerHTML = `<h1>Buku Saya</h1><div class="alert alert-error">${UI.escapeHtml(err.message)}</div>`;
    }
  }

  function debounce(fn, ms) {
    let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  }

  function notFound() {
    app().innerHTML = UI.empty('Halaman tidak ditemukan.', '🤔');
  }

  return { home, login, register, bookDetail, reader, myBooks, notFound };
})();
