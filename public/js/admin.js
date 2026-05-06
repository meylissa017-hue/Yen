const Admin = (() => {
  const app = () => document.getElementById('app');

  function guard() {
    if (!API.isAuthed()) { location.hash = '#/login'; return false; }
    if (!API.isAdmin()) {
      app().innerHTML = `<div class="alert alert-error">Akses ditolak. Hanya admin yang dapat membuka halaman ini.</div>`;
      return false;
    }
    return true;
  }

  function tabs(active) {
    return `
      <div class="tabs">
        <a href="#/admin" class="tab ${active==='dashboard'?'active':''}">Dashboard</a>
        <a href="#/admin/books" class="tab ${active==='books'?'active':''}">Kelola Buku</a>
        <a href="#/admin/borrowings" class="tab ${active==='borrowings'?'active':''}">Peminjaman</a>
        <a href="#/admin/users" class="tab ${active==='users'?'active':''}">Pengguna</a>
      </div>
    `;
  }

  async function dashboard() {
    if (!guard()) return;
    app().innerHTML = `<h1>Panel Admin</h1>${tabs('dashboard')}${UI.spinner()}`;
    try {
      const { stats, popular } = await API.admin.stats();
      const cards = [
        { label: 'Total Pengguna', value: stats.users },
        { label: 'Total Buku', value: stats.books },
        { label: 'Total Salinan', value: stats.total_copies },
        { label: 'Tersedia', value: stats.available_copies },
        { label: 'Sedang Dipinjam', value: stats.active_borrowings },
        { label: 'Terlambat', value: stats.overdue },
        { label: 'Total Views', value: stats.total_views },
      ].map(c => `
        <div class="stat-card">
          <div class="stat-label">${c.label}</div>
          <div class="stat-value">${c.value}</div>
        </div>
      `).join('');
      app().innerHTML = `
        <h1>Panel Admin</h1>${tabs('dashboard')}
        <div class="stats-grid">${cards}</div>
        <div class="section-header"><h2>Buku Terpopuler</h2></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>#</th><th>Judul</th><th>Penulis</th><th>Views</th></tr></thead>
            <tbody>
              ${popular.length ? popular.map((p,i) => `
                <tr>
                  <td>${i+1}</td>
                  <td><a href="#/books/${p.id}">${UI.escapeHtml(p.title)}</a></td>
                  <td>${UI.escapeHtml(p.author)}</td>
                  <td>${p.views}</td>
                </tr>
              `).join('') : '<tr><td colspan="4" style="text-align:center;color:var(--muted)">Belum ada data</td></tr>'}
            </tbody>
          </table>
        </div>
      `;
    } catch (err) {
      app().innerHTML = `<h1>Panel Admin</h1>${tabs('dashboard')}<div class="alert alert-error">${UI.escapeHtml(err.message)}</div>`;
    }
  }

  async function books() {
    if (!guard()) return;
    app().innerHTML = `
      <h1>Panel Admin</h1>${tabs('books')}
      <div class="section-header">
        <h2>Daftar Buku</h2>
        <button class="btn btn-primary" id="addBookBtn">+ Tambah Buku</button>
      </div>
      <div id="booksList">${UI.spinner()}</div>
    `;
    document.getElementById('addBookBtn').addEventListener('click', () => bookForm(null));
    loadBooksTable();
  }

  async function loadBooksTable(page = 1) {
    const el = document.getElementById('booksList');
    el.innerHTML = UI.spinner();
    try {
      const res = await API.books.list({ limit: 50, page });
      if (!res.data.length) {
        el.innerHTML = UI.empty('Belum ada buku. Klik "Tambah Buku" untuk memulai.');
        return;
      }
      el.innerHTML = `
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Judul</th><th>Penulis</th><th>Kategori</th><th>Tahun</th>
                  <th>Salinan</th><th>Berkas</th><th>Aksi</th></tr>
            </thead>
            <tbody>
              ${res.data.map(b => `
                <tr>
                  <td><a href="#/books/${b.id}">${UI.escapeHtml(b.title)}</a></td>
                  <td>${UI.escapeHtml(b.author)}</td>
                  <td>${UI.escapeHtml(b.category || '-')}</td>
                  <td>${b.year || '-'}</td>
                  <td>${b.available_copies}/${b.total_copies}</td>
                  <td>${b.file_path ? `<span class="badge badge-success">${b.file_type.toUpperCase()}</span>` : '<span class="badge badge-warning">Tidak ada</span>'}</td>
                  <td>
                    <div class="row-actions">
                      <button class="btn btn-secondary btn-sm" data-edit="${b.id}">Edit</button>
                      <button class="btn btn-danger btn-sm" data-del="${b.id}">Hapus</button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        ${UI.pagination(res.pagination, loadBooksTable)}
      `;
      el.querySelectorAll('[data-edit]').forEach(b => {
        b.addEventListener('click', async () => {
          const r = await API.books.get(b.dataset.edit);
          bookForm(r.data);
        });
      });
      el.querySelectorAll('[data-del]').forEach(b => {
        b.addEventListener('click', async () => {
          if (!confirm('Hapus buku ini? Tindakan tidak dapat dibatalkan.')) return;
          try {
            await API.books.remove(b.dataset.del);
            UI.toast('Buku dihapus', 'success');
            loadBooksTable();
          } catch (err) { UI.toast(err.message, 'error'); }
        });
      });
    } catch (err) {
      el.innerHTML = `<div class="alert alert-error">${UI.escapeHtml(err.message)}</div>`;
    }
  }

  function bookForm(book) {
    const isEdit = !!book;
    UI.modal({
      title: isEdit ? 'Edit Buku' : 'Tambah Buku Baru',
      size: '640px',
      submitLabel: isEdit ? 'Simpan Perubahan' : 'Tambah Buku',
      body: `
        <form id="bookForm">
          <div class="form-row">
            <label>Judul *</label>
            <input class="input" name="title" required value="${UI.escapeHtml(book?.title || '')}" />
          </div>
          <div class="form-row">
            <label>Penulis *</label>
            <input class="input" name="author" required value="${UI.escapeHtml(book?.author || '')}" />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div class="form-row">
              <label>Kategori</label>
              <input class="input" name="category" value="${UI.escapeHtml(book?.category || '')}" />
            </div>
            <div class="form-row">
              <label>Tahun</label>
              <input class="input" name="year" type="number" min="0" max="9999" value="${book?.year || ''}" />
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div class="form-row">
              <label>ISBN</label>
              <input class="input" name="isbn" value="${UI.escapeHtml(book?.isbn || '')}" />
            </div>
            <div class="form-row">
              <label>Total Salinan *</label>
              <input class="input" name="total_copies" type="number" min="1" value="${book?.total_copies || 1}" required />
            </div>
          </div>
          <div class="form-row">
            <label>Deskripsi / Sinopsis</label>
            <textarea name="description">${UI.escapeHtml(book?.description || '')}</textarea>
          </div>
          <div class="form-row">
            <label>Cover (gambar) ${isEdit && book.cover_path ? '<span class="muted" style="font-size:.78rem">(sudah ada, kosongkan untuk tidak mengubah)</span>' : ''}</label>
            <input type="file" name="cover" accept="image/*" />
          </div>
          <div class="form-row">
            <label>Berkas E-Book (PDF/EPUB) ${isEdit && book.file_path ? '<span class="muted" style="font-size:.78rem">(sudah ada, kosongkan untuk tidak mengubah)</span>' : ''}</label>
            <input type="file" name="file" accept=".pdf,.epub,application/pdf,application/epub+zip" />
          </div>
        </form>
      `,
      onSubmit: async (root) => {
        const form = root.querySelector('#bookForm');
        if (!form.reportValidity()) return false;
        const fd = new FormData(form);
        try {
          if (isEdit) {
            await API.books.update(book.id, fd);
            UI.toast('Buku berhasil diperbarui', 'success');
          } else {
            await API.books.create(fd);
            UI.toast('Buku berhasil ditambahkan', 'success');
          }
          loadBooksTable();
        } catch (err) {
          UI.toast(err.message, 'error');
          return false;
        }
      },
    });
  }

  async function borrowings() {
    if (!guard()) return;
    app().innerHTML = `<h1>Panel Admin</h1>${tabs('borrowings')}${UI.spinner()}`;
    try {
      const res = await API.borrowings.all();
      const rows = res.data.map(r => {
        const overdue = r.status === 'active' && new Date(r.due_at) < new Date();
        const statusBadge = r.status === 'returned'
          ? '<span class="badge badge-primary">Dikembalikan</span>'
          : (overdue ? '<span class="badge badge-danger">Terlambat</span>' : '<span class="badge badge-success">Aktif</span>');
        return `
          <tr>
            <td>${r.id}</td>
            <td>${UI.escapeHtml(r.user_name)}<br><span class="muted" style="font-size:.8rem">${UI.escapeHtml(r.user_email)}</span></td>
            <td>${UI.escapeHtml(r.book_title)}<br><span class="muted" style="font-size:.8rem">${UI.escapeHtml(r.book_author)}</span></td>
            <td>${new Date(r.borrowed_at).toLocaleDateString('id-ID')}</td>
            <td>${new Date(r.due_at).toLocaleDateString('id-ID')}</td>
            <td>${r.returned_at ? new Date(r.returned_at).toLocaleDateString('id-ID') : '-'}</td>
            <td>${statusBadge}</td>
          </tr>
        `;
      }).join('');
      app().innerHTML = `
        <h1>Panel Admin</h1>${tabs('borrowings')}
        ${res.data.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>#</th><th>Pengguna</th><th>Buku</th><th>Dipinjam</th><th>Jatuh Tempo</th><th>Dikembalikan</th><th>Status</th></tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        ` : UI.empty('Belum ada data peminjaman.')}
      `;
    } catch (err) {
      app().innerHTML = `<h1>Panel Admin</h1>${tabs('borrowings')}<div class="alert alert-error">${UI.escapeHtml(err.message)}</div>`;
    }
  }

  async function users() {
    if (!guard()) return;
    app().innerHTML = `<h1>Panel Admin</h1>${tabs('users')}${UI.spinner()}`;
    try {
      const res = await API.admin.users();
      const me = API.getUser();
      const rows = res.data.map(u => `
        <tr>
          <td>${u.id}</td>
          <td>${UI.escapeHtml(u.name)}</td>
          <td>${UI.escapeHtml(u.email)}</td>
          <td>
            <select class="input" style="max-width:120px" data-role="${u.id}" ${u.id===me.id?'disabled':''}>
              <option value="user" ${u.role==='user'?'selected':''}>User</option>
              <option value="admin" ${u.role==='admin'?'selected':''}>Admin</option>
            </select>
          </td>
          <td>${u.borrow_count}</td>
          <td>${new Date(u.created_at).toLocaleDateString('id-ID')}</td>
          <td>
            ${u.id !== me.id ? `<button class="btn btn-danger btn-sm" data-del-user="${u.id}">Hapus</button>` : '<span class="muted" style="font-size:.85rem">(Anda)</span>'}
          </td>
        </tr>
      `).join('');
      app().innerHTML = `
        <h1>Panel Admin</h1>${tabs('users')}
        <div class="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Nama</th><th>Email</th><th>Peran</th><th>Pinjaman</th><th>Bergabung</th><th>Aksi</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
      document.querySelectorAll('[data-role]').forEach(s => {
        s.addEventListener('change', async () => {
          try {
            await API.admin.setRole(s.dataset.role, s.value);
            UI.toast('Peran diperbarui', 'success');
          } catch (err) { UI.toast(err.message, 'error'); users(); }
        });
      });
      document.querySelectorAll('[data-del-user]').forEach(b => {
        b.addEventListener('click', async () => {
          if (!confirm('Hapus pengguna ini?')) return;
          try {
            await API.admin.deleteUser(b.dataset.delUser);
            UI.toast('Pengguna dihapus', 'success');
            users();
          } catch (err) { UI.toast(err.message, 'error'); }
        });
      });
    } catch (err) {
      app().innerHTML = `<h1>Panel Admin</h1>${tabs('users')}<div class="alert alert-error">${UI.escapeHtml(err.message)}</div>`;
    }
  }

  return { dashboard, books, borrowings, users };
})();
