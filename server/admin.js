(() => {
  const TOKEN_KEY = 'committee_admin_token';
  let adminToken = sessionStorage.getItem(TOKEN_KEY) || '';

  const loginCard = document.getElementById('loginCard');
  const dashboard = document.getElementById('dashboard');
  const loginForm = document.getElementById('loginForm');
  const tokenInput = document.getElementById('tokenInput');
  const loginError = document.getElementById('loginError');
  const dashError = document.getElementById('dashError');
  const storageBadge = document.getElementById('storageBadge');
  const rowsBody = document.getElementById('rowsBody');
  const emptyMsg = document.getElementById('emptyMsg');
  const typeFilter = document.getElementById('typeFilter');
  const statusFilter = document.getElementById('statusFilter');
  const searchInput = document.getElementById('searchInput');

  function getHeaders(extra = {}) {
    return { 'x-admin-token': adminToken, ...extra };
  }

  function buildQuery() {
    const params = new URLSearchParams();
    if (typeFilter.value) params.set('type', typeFilter.value);
    if (statusFilter.value) params.set('status', statusFilter.value);
    if (searchInput.value.trim()) params.set('search', searchInput.value.trim());
    const qs = params.toString();
    return qs ? `?${qs}` : '';
  }

  function showLogin(message = '') {
    loginCard.classList.remove('hidden');
    dashboard.classList.add('hidden');
    loginError.textContent = message;
  }

  function showDashboard() {
    loginCard.classList.add('hidden');
    dashboard.classList.remove('hidden');
    dashError.textContent = '';
  }

  function addBtn(container, label, cls, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `small ${cls}`;
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    container.appendChild(btn);
  }

  function renderRows(rows) {
    rowsBody.textContent = '';
    if (!rows.length) {
      emptyMsg.classList.remove('hidden');
      return;
    }
    emptyMsg.classList.add('hidden');

    for (const row of rows) {
      const tr = document.createElement('tr');

      const tdDate = document.createElement('td');
      tdDate.textContent = row.receivedAt ? new Date(row.receivedAt).toLocaleString('en-IN') : '';
      tr.appendChild(tdDate);

      const tdType = document.createElement('td');
      tdType.textContent = row.type;
      tr.appendChild(tdType);

      const tdStatus = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = `badge ${row.status || ''}`;
      badge.textContent = row.status || 'submitted';
      tdStatus.appendChild(badge);
      tr.appendChild(tdStatus);

      const tdName = document.createElement('td');
      tdName.textContent = row.name || '—';
      tr.appendChild(tdName);

      const tdDetails = document.createElement('td');
      tdDetails.textContent = row.type === 'join'
        ? (row.phone || '—')
        : `₹${row.amount ?? 0}${row.upiRef ? ` • ${row.upiRef}` : ''}`;
      tr.appendChild(tdDetails);

      const tdMsg = document.createElement('td');
      tdMsg.textContent = row.message || '—';
      tr.appendChild(tdMsg);

      const tdActions = document.createElement('td');
      const wrap = document.createElement('div');
      wrap.className = 'actions';

      if (row.type === 'join') {
        if (row.status !== 'contacted') addBtn(wrap, 'Contacted', 'ok', () => updateStatus(row.id, 'contacted'));
        if (row.status !== 'rejected') addBtn(wrap, 'Reject', 'secondary', () => updateStatus(row.id, 'rejected'));
      } else {
        if (row.status !== 'verified') addBtn(wrap, 'Verify', 'ok', () => updateStatus(row.id, 'verified'));
        if (row.status !== 'rejected') addBtn(wrap, 'Reject', 'secondary', () => updateStatus(row.id, 'rejected'));
      }
      addBtn(wrap, 'Delete', 'danger', () => deleteRow(row.id));

      tdActions.appendChild(wrap);
      tr.appendChild(tdActions);
      rowsBody.appendChild(tr);
    }
  }

  async function apiFetch(url, options = {}) {
    const res = await fetch(url, {
      ...options,
      headers: getHeaders(options.headers || {}),
    });
    if (res.status === 401) {
      sessionStorage.removeItem(TOKEN_KEY);
      adminToken = '';
      showLogin('Invalid or missing admin token.');
      throw new Error('Unauthorized');
    }
    return res;
  }

  async function loadDashboard() {
    dashError.textContent = '';
    try {
      const [statsRes, rowsRes] = await Promise.all([
        apiFetch('/api/admin/stats'),
        apiFetch(`/api/admin/submissions${buildQuery()}`),
      ]);
      if (!statsRes.ok || !rowsRes.ok) throw new Error('Failed to load submissions.');
      const stats = await statsRes.json();
      const rows = await rowsRes.json();

      storageBadge.textContent = `Storage: ${stats.storage}`;
      document.getElementById('statJoinTotal').textContent = stats.joinTotal;
      document.getElementById('statJoinPending').textContent = stats.joinPending;
      document.getElementById('statVerifiedAmt').textContent = `₹${stats.donationVerifiedAmount}`;
      document.getElementById('statClaimedAmt').textContent = `₹${stats.donationClaimedAmount}`;

      showDashboard();
      renderRows(rows);
    } catch (err) {
      if (err.message !== 'Unauthorized') dashError.textContent = err.message;
    }
  }

  async function updateStatus(id, status) {
    try {
      const res = await apiFetch(`/api/admin/submissions/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Could not update status.');
      }
      await loadDashboard();
    } catch (err) {
      if (err.message !== 'Unauthorized') dashError.textContent = err.message;
    }
  }

  async function deleteRow(id) {
    if (!window.confirm('Delete this submission permanently?')) return;
    try {
      const res = await apiFetch(`/api/admin/submissions/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Could not delete submission.');
      await loadDashboard();
    } catch (err) {
      if (err.message !== 'Unauthorized') dashError.textContent = err.message;
    }
  }

  async function exportCsv() {
    try {
      const res = await apiFetch(`/api/admin/export.csv${buildQuery()}`);
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'submissions.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      if (err.message !== 'Unauthorized') dashError.textContent = err.message;
    }
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    adminToken = tokenInput.value.trim();
    if (!adminToken) return;
    const submitBtn = loginForm.querySelector('button[type="submit"]');
    const originalText = submitBtn ? submitBtn.textContent : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Signing in...';
    }
    loginError.textContent = '';
    sessionStorage.setItem(TOKEN_KEY, adminToken);
    tokenInput.value = '';
    try {
      await loadDashboard();
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText || 'Open Dashboard';
      }
    }
  });

  document.getElementById('refreshBtn').addEventListener('click', loadDashboard);
  document.getElementById('exportBtn').addEventListener('click', exportCsv);
  document.getElementById('logoutBtn').addEventListener('click', () => {
    sessionStorage.removeItem(TOKEN_KEY);
    adminToken = '';
    storageBadge.textContent = '';
    showLogin();
  });

  typeFilter.addEventListener('change', loadDashboard);
  statusFilter.addEventListener('change', loadDashboard);
  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadDashboard, 250);
  });

  if (adminToken) {
    loadDashboard();
  } else {
    showLogin();
  }
})();
