const API = '/api';

// --- DOM refs ---
const toggleFormBtn = document.getElementById('toggle-form-btn');
const itemForm = document.getElementById('item-form');
const formTitle = document.getElementById('form-title');
const editIdInput = document.getElementById('edit-id');
const submitBtn = document.getElementById('submit-btn');
const cancelBtn = document.getElementById('cancel-btn');
const itemsList = document.getElementById('items-list');
const emptyState = document.getElementById('empty-state');
const modalOverlay = document.getElementById('modal-overlay');
const modalMessage = document.getElementById('modal-message');
const modalConfirm = document.getElementById('modal-confirm');
const modalCancel = document.getElementById('modal-cancel');

const filterStatus = document.getElementById('filter-status');
const filterCategory = document.getElementById('filter-category');
const filterStorage = document.getElementById('filter-storage');
const filterSort = document.getElementById('filter-sort');

// --- State ---
let pendingModalAction = null;

// --- Init ---
document.addEventListener('DOMContentLoaded', () => {
  // Default purchase date to today
  document.getElementById('purchase_date').valueAsDate = new Date();

  loadItems();
  loadStats();
});

// --- Form toggle ---
toggleFormBtn.addEventListener('click', () => {
  resetForm();
  itemForm.classList.remove('hidden');
  toggleFormBtn.classList.add('hidden');
  document.getElementById('name').focus();
});

cancelBtn.addEventListener('click', () => {
  itemForm.classList.add('hidden');
  toggleFormBtn.classList.remove('hidden');
  resetForm();
});

// --- Form submit ---
itemForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const data = {
    name: document.getElementById('name').value.trim(),
    category: document.getElementById('category').value,
    quantity: parseFloat(document.getElementById('quantity').value) || 1,
    unit: document.getElementById('unit').value,
    size: document.getElementById('size').value.trim() || null,
    purchase_date: document.getElementById('purchase_date').value,
    expiration_date: document.getElementById('expiration_date').value,
    storage_location: document.getElementById('storage_location').value,
    notes: document.getElementById('notes').value.trim() || null,
  };

  const editId = editIdInput.value;

  if (editId) {
    await fetch(`${API}/items/${editId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  } else {
    await fetch(`${API}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }

  itemForm.classList.add('hidden');
  toggleFormBtn.classList.remove('hidden');
  resetForm();
  loadItems();
  loadStats();
});

// --- Filters ---
filterStatus.addEventListener('change', loadItems);
filterCategory.addEventListener('change', loadItems);
filterStorage.addEventListener('change', loadItems);
filterSort.addEventListener('change', loadItems);

// Stats bar click to filter
document.querySelectorAll('.stat[data-filter]').forEach(stat => {
  stat.addEventListener('click', () => {
    filterStatus.value = stat.dataset.filter;
    loadItems();
  });
});

// --- Load items ---
async function loadItems() {
  const params = new URLSearchParams();
  if (filterStatus.value) params.set('status', filterStatus.value);
  if (filterCategory.value) params.set('category', filterCategory.value);
  if (filterStorage.value) params.set('storage', filterStorage.value);
  if (filterSort.value) params.set('sort', filterSort.value);

  const res = await fetch(`${API}/items?${params}`);
  const items = await res.json();

  if (items.length === 0) {
    itemsList.innerHTML = '';
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  itemsList.innerHTML = items.map(item => renderItem(item)).join('');
}

// --- Load stats ---
async function loadStats() {
  const res = await fetch(`${API}/stats`);
  const stats = await res.json();

  document.getElementById('stat-total').textContent = stats.total;
  document.getElementById('stat-fresh').textContent = stats.fresh;
  document.getElementById('stat-expiring').textContent = stats.expiring_soon;
  document.getElementById('stat-expired').textContent = stats.expired;
}

// --- Render a single item card ---
function renderItem(item) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expDate = new Date(item.expiration_date + 'T00:00:00');
  const daysUntilExpiry = Math.ceil((expDate - today) / (1000 * 60 * 60 * 24));

  let cardClass = '';
  let expiryClass = 'expiry-fresh';
  let expiryText = '';
  const isDone = item.status === 'consumed' || item.status === 'discarded';

  if (isDone) {
    cardClass = 'done';
    expiryClass = '';
    expiryText = item.status;
  } else if (daysUntilExpiry < 0) {
    cardClass = 'expired';
    expiryClass = 'expiry-danger';
    expiryText = `Expired ${Math.abs(daysUntilExpiry)}d ago`;
  } else if (daysUntilExpiry === 0) {
    cardClass = 'expiring';
    expiryClass = 'expiry-danger';
    expiryText = 'Expires today!';
  } else if (daysUntilExpiry <= 3) {
    cardClass = 'expiring';
    expiryClass = 'expiry-warning';
    expiryText = `${daysUntilExpiry}d left`;
  } else {
    expiryText = `${daysUntilExpiry}d left`;
  }

  const qtyDisplay = item.quantity !== 1 || item.unit !== 'item'
    ? `${item.quantity} ${item.unit}${item.quantity !== 1 && item.unit === 'item' ? 's' : ''}`
    : '';

  const sizeDisplay = item.size ? ` &middot; ${escapeHtml(item.size)}` : '';
  const purchaseDisplay = formatDate(item.purchase_date);

  const statusButtons = isDone
    ? `<button class="btn btn-sm btn-secondary" onclick="reactivateItem(${item.id})">Reactivate</button>`
    : `<button class="btn btn-sm btn-primary" onclick="markConsumed(${item.id})">Used</button>
       <button class="btn btn-sm btn-secondary" onclick="markDiscarded(${item.id})">Toss</button>`;

  return `
    <div class="item-card ${cardClass}">
      <div class="item-info">
        <div class="item-name">${escapeHtml(item.name)}</div>
        <div class="item-meta">
          <span class="badge badge-category">${escapeHtml(item.category)}</span>
          <span class="badge badge-storage">${escapeHtml(item.storage_location)}</span>
          ${qtyDisplay ? `<span>${qtyDisplay}${sizeDisplay}</span>` : (sizeDisplay ? `<span>${sizeDisplay.replace(' &middot; ', '')}</span>` : '')}
          <span>Got: ${purchaseDisplay}</span>
        </div>
        ${item.notes ? `<div class="item-notes">${escapeHtml(item.notes)}</div>` : ''}
      </div>
      <div class="item-expiry">
        <div class="item-expiry-date ${expiryClass}">${expiryText}</div>
        <div class="item-expiry-label">${isDone ? '' : formatDate(item.expiration_date)}</div>
      </div>
      <div class="item-actions">
        ${statusButtons}
        <button class="btn btn-sm btn-secondary" onclick="editItem(${item.id})">Edit</button>
        <button class="btn btn-sm btn-danger" onclick="confirmDelete(${item.id}, '${escapeHtml(item.name).replace(/'/g, "\\'")}')">Del</button>
      </div>
    </div>
  `;
}

// --- Item actions ---
async function markConsumed(id) {
  await fetch(`${API}/items/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'consumed' }),
  });
  loadItems();
  loadStats();
}

async function markDiscarded(id) {
  await fetch(`${API}/items/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'discarded' }),
  });
  loadItems();
  loadStats();
}

async function reactivateItem(id) {
  await fetch(`${API}/items/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'active' }),
  });
  loadItems();
  loadStats();
}

async function editItem(id) {
  const res = await fetch(`${API}/items/${id}`);
  const item = await res.json();

  editIdInput.value = item.id;
  document.getElementById('name').value = item.name;
  document.getElementById('category').value = item.category;
  document.getElementById('quantity').value = item.quantity;
  document.getElementById('unit').value = item.unit;
  document.getElementById('size').value = item.size || '';
  document.getElementById('purchase_date').value = item.purchase_date;
  document.getElementById('expiration_date').value = item.expiration_date;
  document.getElementById('storage_location').value = item.storage_location;
  document.getElementById('notes').value = item.notes || '';

  formTitle.textContent = 'Edit Item';
  submitBtn.textContent = 'Save Changes';
  itemForm.classList.remove('hidden');
  toggleFormBtn.classList.add('hidden');
  document.getElementById('name').focus();
}

function confirmDelete(id, name) {
  modalMessage.textContent = `Delete "${name}"? This can't be undone.`;
  modalOverlay.classList.remove('hidden');
  pendingModalAction = () => deleteItem(id);
}

modalConfirm.addEventListener('click', () => {
  if (pendingModalAction) pendingModalAction();
  modalOverlay.classList.add('hidden');
  pendingModalAction = null;
});

modalCancel.addEventListener('click', () => {
  modalOverlay.classList.add('hidden');
  pendingModalAction = null;
});

async function deleteItem(id) {
  await fetch(`${API}/items/${id}`, { method: 'DELETE' });
  loadItems();
  loadStats();
}

// --- Helpers ---
function resetForm() {
  itemForm.reset();
  editIdInput.value = '';
  formTitle.textContent = 'Add New Item';
  submitBtn.textContent = 'Add Item';
  document.getElementById('purchase_date').valueAsDate = new Date();
}

function formatDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// --- Alexa Notifications ---
const alexaStatusBadge = document.getElementById('alexa-status-badge');
const alexaConnectBtn = document.getElementById('alexa-connect-btn');
const alexaDisconnectBtn = document.getElementById('alexa-disconnect-btn');
const alexaTestBtn = document.getElementById('alexa-test-btn');
const alexaNotifyBtn = document.getElementById('alexa-notify-btn');
const alexaDevices = document.getElementById('alexa-devices');
const alexaDeviceList = document.getElementById('alexa-device-list');
const alexaPreviewText = document.getElementById('alexa-preview-text');
const alexaLast = document.getElementById('alexa-last');
const alexaLastText = document.getElementById('alexa-last-text');

// Toggle Alexa panel
document.getElementById('alexa-toggle').addEventListener('click', () => {
  document.getElementById('alexa-body').classList.toggle('hidden');
});

function updateAlexaUI(status) {
  if (status.connected) {
    alexaStatusBadge.textContent = `Connected (${status.deviceCount} devices)`;
    alexaStatusBadge.className = 'alexa-status alexa-connected';
    alexaConnectBtn.disabled = true;
    alexaDisconnectBtn.disabled = false;
    alexaTestBtn.disabled = false;
    alexaNotifyBtn.disabled = false;

    if (status.devices && status.devices.length > 0) {
      alexaDevices.classList.remove('hidden');
      alexaDeviceList.textContent = status.devices.map(d => d.name).join(', ');
    }
  } else {
    alexaStatusBadge.textContent = 'Disconnected';
    alexaStatusBadge.className = 'alexa-status';
    alexaConnectBtn.disabled = false;
    alexaDisconnectBtn.disabled = true;
    alexaTestBtn.disabled = true;
    alexaNotifyBtn.disabled = true;
    alexaDevices.classList.add('hidden');
  }
}

async function alexaLoadStatus() {
  try {
    const res = await fetch(`${API}/alexa/status`);
    const status = await res.json();
    updateAlexaUI(status);
  } catch (e) {
    // Alexa not configured yet - that's fine
  }
}

async function alexaLoadPreview() {
  try {
    const res = await fetch(`${API}/notifications/preview`);
    const data = await res.json();
    alexaPreviewText.textContent = data.message;
  } catch (e) {
    alexaPreviewText.textContent = 'Could not load preview.';
  }
}

async function alexaLoadLast() {
  try {
    const res = await fetch(`${API}/notifications/last`);
    const data = await res.json();
    if (data.timestamp) {
      alexaLast.classList.remove('hidden');
      const time = new Date(data.timestamp).toLocaleString();
      alexaLastText.textContent = `[${time}] ${data.message} (announced: ${data.announced})`;
    }
  } catch (e) {
    // No last notification
  }
}

async function alexaConnect() {
  alexaConnectBtn.disabled = true;
  alexaConnectBtn.textContent = 'Connecting...';
  try {
    const res = await fetch(`${API}/alexa/connect`, { method: 'POST' });
    const status = await res.json();
    if (status.error) {
      alert(`Connection failed: ${status.error}`);
    } else {
      updateAlexaUI(status);
    }
  } catch (e) {
    alert('Connection failed. Check server logs.');
  }
  alexaConnectBtn.textContent = 'Connect to Alexa';
  alexaConnectBtn.disabled = false;
}

async function alexaDisconnect() {
  await fetch(`${API}/alexa/disconnect`, { method: 'POST' });
  updateAlexaUI({ connected: false });
}

async function alexaTest() {
  alexaTestBtn.disabled = true;
  alexaTestBtn.textContent = 'Sending...';
  try {
    const res = await fetch(`${API}/alexa/test`, { method: 'POST' });
    const data = await res.json();
    if (data.error) {
      alert(`Test failed: ${data.error}`);
    } else {
      alert('Test announcement sent! Check your Echo.');
    }
  } catch (e) {
    alert('Test failed. Check server logs.');
  }
  alexaTestBtn.textContent = 'Test Announcement';
  alexaTestBtn.disabled = false;
}

async function alexaSendNow() {
  alexaNotifyBtn.disabled = true;
  alexaNotifyBtn.textContent = 'Sending...';
  try {
    const res = await fetch(`${API}/notifications/send`, { method: 'POST' });
    const data = await res.json();
    if (data.error) {
      alert(`Notification failed: ${data.error}`);
    } else if (!data.announced && data.itemsExpiring === 0 && data.itemsExpired === 0) {
      alert('No items are expiring or expired. Nothing to announce!');
    } else {
      alert(`Announced: ${data.message}`);
    }
    alexaLoadLast();
  } catch (e) {
    alert('Notification failed. Check server logs.');
  }
  alexaNotifyBtn.textContent = 'Send Expiration Alert Now';
  alexaNotifyBtn.disabled = false;
}

// Load Alexa state on page load
document.addEventListener('DOMContentLoaded', () => {
  alexaLoadStatus();
  alexaLoadPreview();
  alexaLoadLast();
});
