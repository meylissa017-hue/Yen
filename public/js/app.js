const state = {
  campaignId: null,
  pollTimer: null,
};

async function api(path, options = {}) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Ralat ${res.status}`);
  return data;
}

function $(id) {
  return document.getElementById(id);
}

function setProgress(job) {
  const block = $('progressBlock');
  if (!job) {
    block.hidden = true;
    return;
  }
  block.hidden = false;
  const total = job.total || 0;
  const processed = (job.done || 0) + (job.failed || 0);
  const pct = total ? Math.round((processed / total) * 100) : 0;
  $('progressFill').style.width = `${pct}%`;
  $('progressText').textContent = `${processed} / ${total} · berjaya ${job.done || 0} · gagal ${job.failed || 0}`;
  $('progressMeta').textContent = `${job.type} · ${job.status}${job.message ? ' · ' + job.message : ''}`;
}

function renderRecipients(campaign) {
  const rows = $('recipientRows');
  rows.innerHTML = '';
  const list = campaign.recipients || [];
  for (const r of list.slice(0, 100)) {
    const tr = document.createElement('tr');
    const cert = r.cert_path
      ? `<a href="/api/campaigns/${campaign.id}/certificate/${r.id}" target="_blank" rel="noopener">PDF</a>`
      : '—';
    tr.innerHTML = `
      <td>${escapeHtml(r.name)}</td>
      <td>${escapeHtml(r.email)}</td>
      <td>${cert}</td>
      <td>${escapeHtml(r.email_status || 'pending')}</td>
    `;
    rows.appendChild(tr);
  }
  if (list.length > 100) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td colspan="4">… dan ${list.length - 100} lagi</td>`;
    rows.appendChild(tr);
  }
}

function escapeHtml(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function loadMeta() {
  const meta = await api('/api/campaigns/meta');
  $('metaInfo').textContent = `Mod: ${meta.email_mode} · concurrency ${meta.concurrency}`;
}

async function refreshList() {
  const list = await api('/api/campaigns');
  const ul = $('campaignList');
  ul.innerHTML = '';
  if (!list.length) {
    ul.innerHTML = '<li><span>Belum ada kempen.</span></li>';
    return;
  }
  for (const c of list) {
    const li = document.createElement('li');
    li.innerHTML = `
      <div>
        <strong>${escapeHtml(c.event_name)}</strong><br />
        <span style="color:var(--muted);font-size:.9rem">
          ${escapeHtml(c.event_date)} · ${c.recipient_count || 0} penerima · ${escapeHtml(c.status)}
        </span>
      </div>
      <button type="button" data-id="${c.id}">Buka</button>
    `;
    li.querySelector('button').addEventListener('click', () => openCampaign(c.id));
    ul.appendChild(li);
  }
}

async function openCampaign(id) {
  state.campaignId = id;
  const c = await api(`/api/campaigns/${id}`);
  $('campaignPanel').hidden = false;
  $('campaignTitle').textContent = c.event_name;
  $('campaignStatus').textContent = c.status;
  $('uploadHint').textContent = `${(c.recipients || []).length} penerima dimuatkan`;
  renderRecipients(c);

  const running = (c.jobs || []).find((j) => j.status === 'running');
  if (running) {
    setProgress(running);
    watchJob(running.id);
  } else if ((c.jobs || []).length) {
    setProgress(c.jobs[0]);
  } else {
    setProgress(null);
  }
}

async function watchJob(jobId) {
  if (state.pollTimer) clearInterval(state.pollTimer);
  state.pollTimer = setInterval(async () => {
    try {
      const job = await api(`/api/campaigns/jobs/${jobId}`);
      setProgress(job);
      if (job.status === 'completed' || job.status === 'failed') {
        clearInterval(state.pollTimer);
        state.pollTimer = null;
        if (state.campaignId) await openCampaign(state.campaignId);
        await refreshList();
      }
    } catch (err) {
      console.error(err);
    }
  }, 700);
}

function todayInputValue() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function init() {
  $('createForm').event_date.value = todayInputValue();

  $('createForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    try {
      const created = await api('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      await refreshList();
      await openCampaign(created.id);
      window.scrollTo({ top: $('campaignPanel').offsetTop - 20, behavior: 'smooth' });
    } catch (err) {
      alert(err.message);
    }
  });

  $('uploadBtn').addEventListener('click', async () => {
    if (!state.campaignId) return;
    const file = $('csvFile').files[0];
    if (!file) {
      alert('Pilih fail CSV dahulu');
      return;
    }
    const fd = new FormData();
    fd.append('file', file);
    try {
      const result = await api(`/api/campaigns/${state.campaignId}/recipients`, {
        method: 'POST',
        body: fd,
      });
      $('uploadHint').textContent = `${result.imported} penerima diimport`;
      await openCampaign(state.campaignId);
      await refreshList();
    } catch (err) {
      alert(err.message);
    }
  });

  $('generateBtn').addEventListener('click', async () => {
    if (!state.campaignId) return;
    try {
      const job = await api(`/api/campaigns/${state.campaignId}/generate`, { method: 'POST' });
      setProgress(job);
      watchJob(job.id);
    } catch (err) {
      alert(err.message);
    }
  });

  $('sendBtn').addEventListener('click', async () => {
    if (!state.campaignId) return;
    const ok = confirm(
      'Hantar email kepada semua penerima yang ada sijil?\n\nDalam mod dry-run, email tidak dihantar sebenar — hanya disimulasikan.'
    );
    if (!ok) return;
    try {
      const job = await api(`/api/campaigns/${state.campaignId}/send`, { method: 'POST' });
      setProgress(job);
      watchJob(job.id);
    } catch (err) {
      alert(err.message);
    }
  });

  loadMeta().catch(console.error);
  refreshList().catch(console.error);
}

init();
