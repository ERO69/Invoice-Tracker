/* ============================================================
   INVOICE TRACKER — APPLICATION LOGIC
   ============================================================
   WORKFLOW:
     Vendor sends physical invoice to TSH
     Step 1: TSH receives physical invoice from vendor
     Step 2: TSH sends physical invoice to CNF for digitization
     Step 3: CNF receives physical invoice
     Step 4: CNF digitizes & sends digital invoice back to TSH
     Step 5: TSH receives digital invoice from CNF
     Step 6: TSH sends digital invoice to Manager
     Step 7: Manager receives & reviews
   ============================================================ */

// ──────────────────────────────────────────────
// STATE
// ──────────────────────────────────────────────
const STATE_KEY = 'invoice_tracker_v2';

function loadState() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function saveState() {
  localStorage.setItem(STATE_KEY, JSON.stringify(appState));
}

/*
  Invoice status steps (workflow stages):
  'tsh_received_physical'   – TSH got physical invoice from vendor
  'tsh_sent_to_cnf'         – TSH sent physical to CNF
  'cnf_received'            – CNF acknowledged receipt
  'cnf_digitized'           – CNF digitized and sent digital back to TSH
  'tsh_received_digital'    – TSH received digital from CNF
  'tsh_sent_to_manager'     – TSH sent digital to Manager
  'manager_received'        – Manager received (completed)
*/

const WORKFLOW_STEPS = [
  { key: 'tsh_received_physical', label: 'TSH Received',   shortLabel: 'TSH ← Vendor',  role: 'tsh',     icon: '📥' },
  { key: 'tsh_sent_to_cnf',       label: 'Sent to CNF',    shortLabel: 'TSH → CNF',     role: 'tsh',     icon: '📤' },
  { key: 'cnf_received',          label: 'CNF Received',   shortLabel: 'CNF ← TSH',     role: 'cnf',     icon: '📥' },
  { key: 'cnf_digitized',         label: 'CNF Digitized',  shortLabel: 'CNF → TSH',     role: 'cnf',     icon: '🖨️'  },
  { key: 'tsh_received_digital',  label: 'TSH Got Digital',shortLabel: 'TSH ← CNF',     role: 'tsh',     icon: '💾' },
  { key: 'tsh_sent_to_manager',   label: 'Sent to Mgr',   shortLabel: 'TSH → Mgr',     role: 'tsh',     icon: '📨' },
  { key: 'manager_received',      label: 'Mgr Received',   shortLabel: 'Manager',       role: 'manager', icon: '✅' },
];

const DEFAULT_STATE = {
  users: [
    { id: 'u1', name: 'Priya Sharma', role: 'manager', pin: '1234' },
    { id: 'u2', name: 'Rahul Mehta',  role: 'tsh',     pin: '2222' },
    { id: 'u3', name: 'CNF Team',     role: 'cnf',     pin: '3333' },
  ],
  invoices: [
    {
      id: 'inv1',
      number: 'INV-2024-00145',
      vendor: 'Apex Supplies Pvt Ltd',
      amount: 1250000,
      date: '2024-11-20',
      notes: 'Branding material for Q4 campaign',
      currentStep: 2,   // index into WORKFLOW_STEPS
      status: 'active', // active | completed | stalled
      history: [
        { step: 'tsh_received_physical', by: 'Rahul Mehta', timestamp: '2024-11-21T09:30:00', remark: 'Physical invoice received from vendor.' },
        { step: 'tsh_sent_to_cnf',       by: 'Rahul Mehta', timestamp: '2024-11-21T10:00:00', remark: 'Sent to CNF office for digitization.' },
      ]
    },
    {
      id: 'inv2',
      number: 'INV-2024-00178',
      vendor: 'Sharma Enterprises',
      amount: 580000,
      date: '2024-11-18',
      notes: 'Store display units',
      currentStep: 0,
      status: 'active',
      history: []
    },
    {
      id: 'inv3',
      number: 'INV-2024-00102',
      vendor: 'National Print Co.',
      amount: 2100000,
      date: '2024-11-10',
      notes: 'Annual branding refresh — print run',
      currentStep: 7,   // past all steps = completed
      status: 'completed',
      history: [
        { step: 'tsh_received_physical', by: 'Rahul Mehta', timestamp: '2024-11-11T10:00:00', remark: '' },
        { step: 'tsh_sent_to_cnf',       by: 'Rahul Mehta', timestamp: '2024-11-11T11:00:00', remark: '' },
        { step: 'cnf_received',          by: 'CNF Team',    timestamp: '2024-11-12T09:00:00', remark: '' },
        { step: 'cnf_digitized',         by: 'CNF Team',    timestamp: '2024-11-13T14:00:00', remark: 'Digitized and emailed.' },
        { step: 'tsh_received_digital',  by: 'Rahul Mehta', timestamp: '2024-11-14T09:30:00', remark: '' },
        { step: 'tsh_sent_to_manager',   by: 'Rahul Mehta', timestamp: '2024-11-14T10:00:00', remark: 'Forwarded to manager.' },
        { step: 'manager_received',      by: 'Priya Sharma',timestamp: '2024-11-15T11:30:00', remark: 'Received and reviewed.' },
      ]
    },
  ]
};

let appState = loadState() || JSON.parse(JSON.stringify(DEFAULT_STATE));
let currentUser = null;
let tshCurrentTab = 'tsh-action-needed';
let cnfCurrentTab = 'cnf-action-needed';

// active modal invoice ids
let tshActiveInvId = null;
let cnfActiveInvId = null;

// ──────────────────────────────────────────────
// UTILITIES
// ──────────────────────────────────────────────
function $(id) { return document.getElementById(id); }
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  $(id).classList.add('active');
}
function formatCurrency(n) {
  if (!n && n !== 0) return '—';
  return '₹' + Number(n).toLocaleString('en-IN');
}
function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
function formatDateTime(dt) {
  if (!dt) return '—';
  return new Date(dt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function formatShortTime(dt) {
  if (!dt) return '';
  return new Date(dt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}
function uid() { return 'id_' + Math.random().toString(36).slice(2, 10); }

function getStepIndex(stepKey) {
  return WORKFLOW_STEPS.findIndex(s => s.key === stepKey);
}

function isStepDone(inv, stepKey) {
  return inv.history.some(h => h.step === stepKey);
}

function getStepStatus(inv, stepIdx) {
  const step = WORKFLOW_STEPS[stepIdx];
  if (!step) return 'waiting';
  if (isStepDone(inv, step.key)) return 'done';
  if (inv.currentStep === stepIdx && inv.status !== 'completed') return 'active';
  return 'waiting';
}

function getInvStatusLabel(inv) {
  if (inv.status === 'completed') return 'Completed';
  if (inv.status === 'stalled') return 'Stalled';
  if (inv.currentStep === 0 && inv.history.length === 0) return 'Not Started';
  const step = WORKFLOW_STEPS[inv.currentStep];
  return step ? step.label : 'In Progress';
}

function getBadgeClass(inv) {
  if (inv.status === 'completed') return 'badge-completed';
  if (inv.status === 'stalled') return 'badge-stalled';
  if (inv.currentStep === 0 && inv.history.length === 0) return 'badge-pending';
  return 'badge-active';
}

// ──────────────────────────────────────────────
// LOGIN
// ──────────────────────────────────────────────
$('btn-login').addEventListener('click', handleLogin);
$('login-pin').addEventListener('keydown', e => { if (e.key === 'Enter') handleLogin(); });

function handleLogin() {
  const name = $('login-name').value.trim().toLowerCase();
  const pin  = $('login-pin').value.trim();
  const user = appState.users.find(u =>
    u.name.toLowerCase() === name && u.pin === pin
  );
  if (!user) {
    $('login-error').classList.remove('hidden');
    $('login-pin').value = '';
    return;
  }
  $('login-error').classList.add('hidden');
  currentUser = user;

  if (user.role === 'manager') {
    renderManagerDashboard();
    showScreen('screen-manager');
  } else if (user.role === 'tsh') {
    renderTSHDashboard();
    showScreen('screen-tsh');
  } else if (user.role === 'cnf') {
    renderCNFDashboard();
    showScreen('screen-cnf');
  }
}

function logout() {
  currentUser = null;
  $('login-name').value = '';
  $('login-pin').value = '';
  showScreen('screen-login');
}

$('btn-manager-logout').addEventListener('click', logout);
$('btn-tsh-logout').addEventListener('click', logout);
$('btn-cnf-logout').addEventListener('click', logout);

// ──────────────────────────────────────────────
// SETUP SCREEN
// ──────────────────────────────────────────────
$('link-setup').addEventListener('click', e => { e.preventDefault(); renderSetup(); showScreen('screen-setup'); });
$('btn-setup-back').addEventListener('click', () => showScreen('screen-login'));
$('btn-setup-done').addEventListener('click', () => { saveState(); showScreen('screen-login'); });

function renderSetup() {
  renderUsersList();
  $('form-add-user').classList.add('hidden');
}

$('btn-add-user').addEventListener('click', () => {
  $('form-add-user').classList.toggle('hidden');
});
$('btn-cancel-user').addEventListener('click', () => $('form-add-user').classList.add('hidden'));

$('form-add-user').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('new-user-name').value.trim();
  const role = $('new-user-role').value;
  const pin  = $('new-user-pin').value.trim();
  if (!name || !pin) return alert('Name and PIN are required.');
  appState.users.push({ id: uid(), name, role, pin });
  saveState();
  $('new-user-name').value = '';
  $('new-user-pin').value = '';
  $('form-add-user').classList.add('hidden');
  renderUsersList();
});

function renderUsersList() {
  const el = $('users-list');
  el.innerHTML = '';
  appState.users.forEach(u => {
    const roleLabels = { manager: 'Manager', tsh: 'TSH', cnf: 'CNF' };
    const roleTagClass = { manager: 'role-tag-manager', tsh: 'role-tag-tsh', cnf: 'role-tag-cnf' };
    const div = document.createElement('div');
    div.className = 'setup-list-item';
    div.innerHTML = `
      <div style="flex:1">
        <span class="item-label">${u.name}</span>
        <span class="item-sub"> · PIN: ${u.pin}</span>
      </div>
      <span class="item-role ${roleTagClass[u.role] || ''}">${roleLabels[u.role] || u.role}</span>
      <button class="btn-delete-item" data-uid="${u.id}" title="Remove">✕</button>
    `;
    el.appendChild(div);
  });
  el.querySelectorAll('.btn-delete-item').forEach(btn => {
    btn.addEventListener('click', () => {
      appState.users = appState.users.filter(u => u.id !== btn.dataset.uid);
      saveState();
      renderUsersList();
    });
  });
}

// ──────────────────────────────────────────────
// MANAGER DASHBOARD
// ──────────────────────────────────────────────
function renderManagerDashboard() {
  $('manager-welcome').textContent = 'Hello, ' + currentUser.name;

  const total     = appState.invoices.length;
  const active    = appState.invoices.filter(i => i.status === 'active').length;
  const completed = appState.invoices.filter(i => i.status === 'completed').length;
  const stalled   = appState.invoices.filter(i => i.status === 'stalled').length;
  const notStarted = appState.invoices.filter(i => i.history.length === 0).length;

  $('manager-stats').innerHTML = `
    <div class="stat-card"><div class="stat-label">Total Invoices</div><div class="stat-value primary">${total}</div></div>
    <div class="stat-card"><div class="stat-label">In Progress</div><div class="stat-value warning">${active}</div></div>
    <div class="stat-card"><div class="stat-label">Completed</div><div class="stat-value success">${completed}</div></div>
    <div class="stat-card"><div class="stat-label">Stalled</div><div class="stat-value danger">${stalled}</div></div>
    <div class="stat-card"><div class="stat-label">Not Started</div><div class="stat-value neutral">${notStarted}</div></div>
  `;

  let invoices = [...appState.invoices];
  const search  = ($('search-inv').value || '').toLowerCase();
  const statusF = $('filter-status').value;
  if (search)  invoices = invoices.filter(i => i.number.toLowerCase().includes(search) || i.vendor.toLowerCase().includes(search));
  if (statusF) invoices = invoices.filter(i => i.status === statusF);

  const listEl = $('inv-list');
  listEl.innerHTML = '';

  if (!invoices.length) {
    $('inv-empty').classList.remove('hidden');
    listEl.classList.add('hidden');
    return;
  }
  $('inv-empty').classList.add('hidden');
  listEl.classList.remove('hidden');

  invoices.forEach(inv => {
    const card = document.createElement('div');
    card.className = 'inv-card';
    card.innerHTML = `
      <div class="inv-card-header">
        <div>
          <div class="inv-number">${inv.number}</div>
          <div class="inv-vendor">Vendor: ${inv.vendor}</div>
        </div>
        <div class="inv-card-meta">
          <span class="inv-amount">${formatCurrency(inv.amount)}</span>
          <span>${formatDate(inv.date)}</span>
          <span class="inv-status-badge ${getBadgeClass(inv)}">${getInvStatusLabel(inv)}</span>
        </div>
      </div>
      <div class="inv-card-tracker">
        ${renderMiniTracker(inv)}
      </div>
    `;
    card.addEventListener('click', () => openInvDetail(inv.id));
    listEl.appendChild(card);
  });
}

function renderMiniTracker(inv) {
  let html = '<div class="mini-tracker">';
  WORKFLOW_STEPS.forEach((step, i) => {
    const status = getStepStatus(inv, i);
    let cls = 'waiting';
    let icon = (i + 1).toString();
    if (status === 'done')   { cls = 'done';   icon = '✓'; }
    else if (status === 'active') { cls = 'active'; icon = step.icon; }

    const hist = inv.history.find(h => h.step === step.key);
    const ts = hist ? formatShortTime(hist.timestamp) : '';

    html += `
      <div class="mini-stage ${cls}">
        <div class="stage-dot">${icon}</div>
        <div class="stage-label">${step.shortLabel}</div>
        ${ts ? `<div class="stage-time">${ts}</div>` : ''}
      </div>
    `;
  });
  html += '</div>';
  return html;
}

$('search-inv').addEventListener('input', () => renderManagerDashboard());
$('filter-status').addEventListener('change', () => renderManagerDashboard());

// ──────────────────────────────────────────────
// REGISTER INVOICE MODAL (Manager)
// ──────────────────────────────────────────────
function openRegisterInv() {
  $('rinv-date').value = new Date().toISOString().split('T')[0];
  $('rinv-number').value = '';
  $('rinv-vendor').value = '';
  $('rinv-amount').value = '';
  $('rinv-notes').value = '';
  $('modal-register-inv').classList.remove('hidden');
}

$('btn-new-inv').addEventListener('click', openRegisterInv);
$('btn-new-inv-empty').addEventListener('click', openRegisterInv);
$('btn-close-register').addEventListener('click', () => $('modal-register-inv').classList.add('hidden'));
$('btn-cancel-register').addEventListener('click', () => $('modal-register-inv').classList.add('hidden'));

$('btn-save-register').addEventListener('click', () => {
  const number = $('rinv-number').value.trim();
  const vendor = $('rinv-vendor').value.trim();
  if (!number || !vendor) return alert('Invoice Number and Vendor are required.');

  const newInv = {
    id: uid(),
    number,
    vendor,
    amount: parseFloat($('rinv-amount').value) || 0,
    date: $('rinv-date').value,
    notes: $('rinv-notes').value.trim(),
    currentStep: 0,
    status: 'active',
    history: []
  };

  appState.invoices.unshift(newInv);
  saveState();
  $('modal-register-inv').classList.add('hidden');
  renderManagerDashboard();
});

// ──────────────────────────────────────────────
// INVOICE DETAIL MODAL (Manager)
// ──────────────────────────────────────────────
function openInvDetail(invId) {
  const inv = appState.invoices.find(i => i.id === invId);
  if (!inv) return;

  $('detail-inv-number').textContent = inv.number;
  $('detail-inv-vendor').textContent = 'Vendor: ' + inv.vendor;

  $('detail-meta').innerHTML = `
    <div class="detail-meta-item"><div class="detail-meta-label">Vendor</div><div class="detail-meta-value">${inv.vendor}</div></div>
    <div class="detail-meta-item"><div class="detail-meta-label">Amount</div><div class="detail-meta-value">${formatCurrency(inv.amount)}</div></div>
    <div class="detail-meta-item"><div class="detail-meta-label">Invoice Date</div><div class="detail-meta-value">${formatDate(inv.date)}</div></div>
    <div class="detail-meta-item"><div class="detail-meta-label">Status</div><div class="detail-meta-value">${getInvStatusLabel(inv)}</div></div>
    ${inv.notes ? `<div class="detail-meta-item" style="width:100%"><div class="detail-meta-label">Notes</div><div class="detail-meta-value" style="font-weight:400;font-size:.85rem">${inv.notes}</div></div>` : ''}
  `;

  renderFullTracker(inv);
  renderHistory(inv);

  $('modal-inv-detail').classList.remove('hidden');
}

function renderFullTracker(inv) {
  const el = $('inv-tracker');
  el.innerHTML = '';

  WORKFLOW_STEPS.forEach((step, i) => {
    const status = getStepStatus(inv, i);
    let cls = 'waiting';
    let icon = step.icon;

    if (status === 'done')   { cls = 'done'; }
    else if (status === 'active') { cls = 'active'; }

    const hist = inv.history.find(h => h.step === step.key);

    let statusText = '';
    if (status === 'done')   statusText = 'Done';
    else if (status === 'active') statusText = 'Pending';
    else statusText = 'Waiting';

    const stageEl = document.createElement('div');
    stageEl.className = `tracker-stage ${cls}`;
    stageEl.innerHTML = `
      <div class="tracker-dot">${icon}</div>
      <div class="tracker-code">${step.shortLabel}</div>
      <div class="tracker-status-text">${statusText}</div>
      ${hist ? `<div class="tracker-timestamp">${formatShortTime(hist.timestamp)}</div>` : ''}
    `;
    el.appendChild(stageEl);
  });
}

function renderHistory(inv) {
  const el = $('inv-history');
  if (!inv.history.length) {
    el.innerHTML = '<p style="font-size:.82rem;color:var(--color-text-muted)">No activity recorded yet.</p>';
    return;
  }
  el.innerHTML = '';
  [...inv.history].reverse().forEach(h => {
    const step = WORKFLOW_STEPS.find(s => s.key === h.step);
    const dotClass = h.step.includes('received') ? 'primary' : h.step.includes('digitized') ? 'warning' : 'success';
    const item = document.createElement('div');
    item.className = 'history-item';
    item.innerHTML = `
      <div class="history-dot ${dotClass}"></div>
      <div class="history-content">
        <div class="history-main">
          <strong>${h.by}</strong> — ${step ? step.label : h.step}
        </div>
        ${h.remark ? `<div class="history-remark">"${h.remark}"</div>` : ''}
      </div>
      <div class="history-time">${formatDateTime(h.timestamp)}</div>
    `;
    el.appendChild(item);
  });
}

$('btn-close-detail').addEventListener('click', () => $('modal-inv-detail').classList.add('hidden'));

// ──────────────────────────────────────────────
// TSH DASHBOARD
// ──────────────────────────────────────────────

// Steps that TSH can act on
const TSH_ACTION_STEPS = [
  'tsh_received_physical',   // Step 0: TSH marks receipt of physical invoice
  'tsh_sent_to_cnf',         // Step 1: TSH marks sent to CNF
  'tsh_received_digital',    // Step 4: TSH marks receipt of digital from CNF
  'tsh_sent_to_manager',     // Step 5: TSH marks sent to manager
];

function renderTSHDashboard(tab) {
  if (tab) tshCurrentTab = tab;
  $('tsh-welcome').textContent = 'Hello, ' + currentUser.name;

  document.querySelectorAll('#screen-tsh .tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tshCurrentTab);
  });

  let invoices = [...appState.invoices];

  if (tshCurrentTab === 'tsh-action-needed') {
    // Invoices where the current pending step belongs to TSH
    invoices = invoices.filter(inv => {
      if (inv.status === 'completed') return false;
      const step = WORKFLOW_STEPS[inv.currentStep];
      return step && step.role === 'tsh';
    });
  } else if (tshCurrentTab === 'tsh-sent-to-cnf') {
    invoices = invoices.filter(inv => isStepDone(inv, 'tsh_sent_to_cnf') && !isStepDone(inv, 'tsh_sent_to_manager'));
  } else if (tshCurrentTab === 'tsh-sent-to-manager') {
    invoices = invoices.filter(inv => isStepDone(inv, 'tsh_sent_to_manager'));
  }
  // 'tsh-all' shows all

  const listEl = $('tsh-inv-list');
  listEl.innerHTML = '';

  if (!invoices.length) {
    $('tsh-empty').classList.remove('hidden');
    listEl.classList.add('hidden');
    return;
  }
  $('tsh-empty').classList.add('hidden');
  listEl.classList.remove('hidden');

  invoices.forEach(inv => {
    const card = document.createElement('div');
    card.className = 'worker-inv-card';

    const currentStep = WORKFLOW_STEPS[inv.currentStep];
    const needsAction = currentStep && currentStep.role === 'tsh' && inv.status !== 'completed';

    // Build action buttons
    let actionBtns = '';
    if (needsAction) {
      if (inv.currentStep === 0) {
        actionBtns = `
          <button class="btn btn-success btn-sm tsh-action-btn" data-id="${inv.id}" data-action="tsh_received_physical">
            📥 Mark Received from Vendor
          </button>`;
      } else if (inv.currentStep === 1) {
        actionBtns = `
          <button class="btn btn-warning btn-sm tsh-action-btn" data-id="${inv.id}" data-action="tsh_sent_to_cnf">
            📤 Mark Sent to CNF
          </button>`;
      } else if (inv.currentStep === 4) {
        actionBtns = `
          <button class="btn btn-success btn-sm tsh-action-btn" data-id="${inv.id}" data-action="tsh_received_digital">
            💾 Mark Digital Received from CNF
          </button>`;
      } else if (inv.currentStep === 5) {
        actionBtns = `
          <button class="btn btn-primary btn-sm tsh-action-btn" data-id="${inv.id}" data-action="tsh_sent_to_manager">
            📨 Mark Sent to Manager
          </button>`;
      }
    }

    // Status tags
    const stepsDone = inv.history.map(h => h.step);
    const stepTags = stepsDone.map(sk => {
      const s = WORKFLOW_STEPS.find(ws => ws.key === sk);
      return s ? `<span class="status-inline ${sk.includes('received') ? 'primary' : 'success'}">${s.icon} ${s.label}</span>` : '';
    }).join('');

    card.innerHTML = `
      <div class="worker-inv-card-top">
        <div class="worker-inv-info">
          <div class="worker-inv-number">${inv.number}</div>
          <div class="worker-inv-vendor">Vendor: ${inv.vendor}</div>
          <div class="worker-inv-meta">${formatCurrency(inv.amount)} · ${formatDate(inv.date)}</div>
          ${inv.notes ? `<div class="worker-inv-meta" style="font-style:italic">"${inv.notes}"</div>` : ''}
        </div>
        <div class="worker-inv-actions">
          <span class="inv-status-badge ${getBadgeClass(inv)}">${getInvStatusLabel(inv)}</span>
          ${actionBtns}
        </div>
      </div>
      ${stepTags ? `<div style="display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.5rem">${stepTags}</div>` : ''}
    `;
    listEl.appendChild(card);
  });

  // Bind action buttons — open modal for remark
  listEl.querySelectorAll('.tsh-action-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      openTSHActionModal(btn.dataset.id, btn.dataset.action);
    });
  });
}

// Tabs
document.querySelectorAll('#screen-tsh .tab-btn').forEach(btn => {
  btn.addEventListener('click', () => renderTSHDashboard(btn.dataset.tab));
});

// TSH Action Modal
function openTSHActionModal(invId, action) {
  tshActiveInvId = invId;
  const inv = appState.invoices.find(i => i.id === invId);
  if (!inv) return;

  const step = WORKFLOW_STEPS.find(s => s.key === action);
  $('tsh-modal-title').textContent = step ? step.label : 'Invoice Action';
  $('tsh-modal-inv-info').innerHTML = `
    <strong>${inv.number}</strong>
    <span>Vendor: ${inv.vendor}</span><br>
    <span>${formatCurrency(inv.amount)} · ${formatDate(inv.date)}</span>
    ${inv.notes ? `<br><span style="font-style:italic;font-size:.8rem">"${inv.notes}"</span>` : ''}
  `;

  let btnLabel = '';
  let btnClass = '';
  let icon = '';
  if (action === 'tsh_received_physical') { btnLabel = 'Confirm: Received from Vendor'; btnClass = 'action-btn-received'; icon = '📥'; }
  else if (action === 'tsh_sent_to_cnf')  { btnLabel = 'Confirm: Sent to CNF';          btnClass = 'action-btn-sent';     icon = '📤'; }
  else if (action === 'tsh_received_digital') { btnLabel = 'Confirm: Digital Received from CNF'; btnClass = 'action-btn-received'; icon = '💾'; }
  else if (action === 'tsh_sent_to_manager')  { btnLabel = 'Confirm: Sent to Manager';   btnClass = 'action-btn-sent';     icon = '📨'; }

  $('tsh-action-buttons').innerHTML = `
    <button class="action-btn-large ${btnClass}" id="btn-tsh-confirm-action" data-action="${action}">
      <span class="action-icon">${icon}</span> ${btnLabel}
    </button>
  `;

  $('tsh-remark').value = '';
  $('modal-tsh-action').classList.remove('hidden');

  $('btn-tsh-confirm-action').addEventListener('click', () => {
    executeTSHAction(invId, action);
  });
}

function executeTSHAction(invId, action) {
  const inv = appState.invoices.find(i => i.id === invId);
  if (!inv) return;

  const remark = $('tsh-remark').value.trim();

  inv.history.push({
    step: action,
    by: currentUser.name,
    timestamp: new Date().toISOString(),
    remark
  });

  // Advance workflow
  inv.currentStep++;
  if (action === 'tsh_sent_to_manager') {
    // Next step is manager_received — advance again automatically?
    // No — we just move to step 6 (manager_received) but that needs manager action
    // inv.currentStep is now 6
  }
  if (inv.currentStep >= WORKFLOW_STEPS.length) {
    inv.status = 'completed';
  }

  saveState();
  $('modal-tsh-action').classList.add('hidden');
  renderTSHDashboard();
}

$('btn-close-tsh-modal').addEventListener('click', () => $('modal-tsh-action').classList.add('hidden'));

// ──────────────────────────────────────────────
// CNF DASHBOARD
// ──────────────────────────────────────────────

function renderCNFDashboard(tab) {
  if (tab) cnfCurrentTab = tab;
  $('cnf-welcome').textContent = 'Hello, ' + currentUser.name;

  document.querySelectorAll('#screen-cnf .tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === cnfCurrentTab);
  });

  let invoices = [...appState.invoices];

  if (cnfCurrentTab === 'cnf-action-needed') {
    invoices = invoices.filter(inv => {
      if (inv.status === 'completed') return false;
      const step = WORKFLOW_STEPS[inv.currentStep];
      return step && step.role === 'cnf';
    });
  } else if (cnfCurrentTab === 'cnf-received') {
    invoices = invoices.filter(inv => isStepDone(inv, 'cnf_received') && !isStepDone(inv, 'cnf_digitized'));
  } else if (cnfCurrentTab === 'cnf-sent-back') {
    invoices = invoices.filter(inv => isStepDone(inv, 'cnf_digitized'));
  }
  // 'cnf-all' shows all

  const listEl = $('cnf-inv-list');
  listEl.innerHTML = '';

  if (!invoices.length) {
    $('cnf-empty').classList.remove('hidden');
    listEl.classList.add('hidden');
    return;
  }
  $('cnf-empty').classList.add('hidden');
  listEl.classList.remove('hidden');

  invoices.forEach(inv => {
    const card = document.createElement('div');
    card.className = 'worker-inv-card';

    const currentStep = WORKFLOW_STEPS[inv.currentStep];
    const needsAction = currentStep && currentStep.role === 'cnf' && inv.status !== 'completed';

    let actionBtns = '';
    if (needsAction) {
      if (inv.currentStep === 2) {
        actionBtns = `
          <button class="btn btn-success btn-sm cnf-action-btn" data-id="${inv.id}" data-action="cnf_received">
            📥 Mark Received from TSH
          </button>`;
      } else if (inv.currentStep === 3) {
        actionBtns = `
          <button class="btn btn-warning btn-sm cnf-action-btn" data-id="${inv.id}" data-action="cnf_digitized">
            🖨️ Mark Digitized & Sent to TSH
          </button>`;
      }
    }

    const stepsDone = inv.history.map(h => h.step);
    const stepTags = stepsDone.map(sk => {
      const s = WORKFLOW_STEPS.find(ws => ws.key === sk);
      return s ? `<span class="status-inline ${sk.includes('received') ? 'primary' : 'warning'}">${s.icon} ${s.label}</span>` : '';
    }).join('');

    card.innerHTML = `
      <div class="worker-inv-card-top">
        <div class="worker-inv-info">
          <div class="worker-inv-number">${inv.number}</div>
          <div class="worker-inv-vendor">Vendor: ${inv.vendor}</div>
          <div class="worker-inv-meta">${formatCurrency(inv.amount)} · ${formatDate(inv.date)}</div>
          ${inv.notes ? `<div class="worker-inv-meta" style="font-style:italic">"${inv.notes}"</div>` : ''}
        </div>
        <div class="worker-inv-actions">
          <span class="inv-status-badge ${getBadgeClass(inv)}">${getInvStatusLabel(inv)}</span>
          ${actionBtns}
        </div>
      </div>
      ${stepTags ? `<div style="display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.5rem">${stepTags}</div>` : ''}
    `;
    listEl.appendChild(card);
  });

  listEl.querySelectorAll('.cnf-action-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      openCNFActionModal(btn.dataset.id, btn.dataset.action);
    });
  });
}

document.querySelectorAll('#screen-cnf .tab-btn').forEach(btn => {
  btn.addEventListener('click', () => renderCNFDashboard(btn.dataset.tab));
});

function openCNFActionModal(invId, action) {
  cnfActiveInvId = invId;
  const inv = appState.invoices.find(i => i.id === invId);
  if (!inv) return;

  const step = WORKFLOW_STEPS.find(s => s.key === action);
  $('cnf-modal-title').textContent = step ? step.label : 'Invoice Action';
  $('cnf-modal-inv-info').innerHTML = `
    <strong>${inv.number}</strong>
    <span>Vendor: ${inv.vendor}</span><br>
    <span>${formatCurrency(inv.amount)} · ${formatDate(inv.date)}</span>
    ${inv.notes ? `<br><span style="font-style:italic;font-size:.8rem">"${inv.notes}"</span>` : ''}
  `;

  let btnLabel = '';
  let btnClass = '';
  let icon = '';
  if (action === 'cnf_received')  { btnLabel = 'Confirm: Received from TSH';          btnClass = 'action-btn-received';   icon = '📥'; }
  else if (action === 'cnf_digitized') { btnLabel = 'Confirm: Digitized & Sent to TSH'; btnClass = 'action-btn-digitized'; icon = '🖨️'; }

  $('cnf-action-buttons').innerHTML = `
    <button class="action-btn-large ${btnClass}" id="btn-cnf-confirm-action" data-action="${action}">
      <span class="action-icon">${icon}</span> ${btnLabel}
    </button>
  `;

  $('cnf-remark').value = '';
  $('modal-cnf-action').classList.remove('hidden');

  $('btn-cnf-confirm-action').addEventListener('click', () => {
    executeCNFAction(invId, action);
  });
}

function executeCNFAction(invId, action) {
  const inv = appState.invoices.find(i => i.id === invId);
  if (!inv) return;

  const remark = $('cnf-remark').value.trim();

  inv.history.push({
    step: action,
    by: currentUser.name,
    timestamp: new Date().toISOString(),
    remark
  });

  inv.currentStep++;
  if (inv.currentStep >= WORKFLOW_STEPS.length) {
    inv.status = 'completed';
  }

  saveState();
  $('modal-cnf-action').classList.add('hidden');
  renderCNFDashboard();
}

$('btn-close-cnf-modal').addEventListener('click', () => $('modal-cnf-action').classList.add('hidden'));

// ──────────────────────────────────────────────
// INIT
// ──────────────────────────────────────────────
showScreen('screen-login');
