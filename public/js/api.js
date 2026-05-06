const API = (() => {
  const TOKEN_KEY = 'elib_token';
  const USER_KEY = 'elib_user';

  function getToken() { return localStorage.getItem(TOKEN_KEY); }
  function setToken(t) { localStorage.setItem(TOKEN_KEY, t); }
  function clearToken() { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); }
  function getUser() {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; }
  }
  function setUser(u) { localStorage.setItem(USER_KEY, JSON.stringify(u)); }

  async function request(method, path, body, isForm = false) {
    const headers = {};
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const opts = { method, headers };
    if (body !== undefined) {
      if (isForm) {
        opts.body = body;
      } else {
        headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(body);
      }
    }
    const res = await fetch(`/api${path}`, opts);
    let data = null;
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      data = await res.json();
    } else {
      data = { ok: res.ok };
    }
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  return {
    getToken, setToken, clearToken, getUser, setUser,
    isAuthed: () => !!getToken(),
    isAdmin: () => (getUser()?.role === 'admin'),

    auth: {
      login: (email, password) => request('POST', '/auth/login', { email, password }),
      register: (name, email, password) => request('POST', '/auth/register', { name, email, password }),
      me: () => request('GET', '/auth/me'),
    },
    books: {
      list: (params = {}) => {
        const qs = new URLSearchParams(
          Object.entries(params).filter(([, v]) => v !== '' && v != null)
        ).toString();
        return request('GET', `/books${qs ? `?${qs}` : ''}`);
      },
      get: (id) => request('GET', `/books/${id}`),
      create: (formData) => request('POST', '/books', formData, true),
      update: (id, formData) => request('PUT', `/books/${id}`, formData, true),
      remove: (id) => request('DELETE', `/books/${id}`),
      categories: () => request('GET', '/books/categories'),
      fileUrl: (id) => `/api/books/${id}/file`,
    },
    borrowings: {
      mine: () => request('GET', '/borrowings/me'),
      borrow: (book_id) => request('POST', '/borrowings', { book_id }),
      returnBook: (id) => request('POST', `/borrowings/${id}/return`),
      all: () => request('GET', '/borrowings'),
    },
    admin: {
      stats: () => request('GET', '/admin/stats'),
      users: () => request('GET', '/admin/users'),
      setRole: (id, role) => request('PUT', `/admin/users/${id}/role`, { role }),
      deleteUser: (id) => request('DELETE', `/admin/users/${id}`),
    },
  };
})();
