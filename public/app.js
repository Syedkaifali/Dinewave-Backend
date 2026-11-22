/* ════════════════════════════════════════
   STATE
════════════════════════════════════════ */
let ME = null;
let RESTAURANT = null;
let ALL_RESTS = [];

const BADGE_OPTS = ['', 'Chef\'s Special', 'Popular', 'Vegan 🌿', 'Spicy 🌶', 'New ✨', 'Gluten-Free', 'Signature', 'Must Try', 'Seasonal'];

/* ════════════════════════════════════════
   BOOT
════════════════════════════════════════ */
(async function boot() {
  try {
    const r = await api('GET', '/api/auth/me');
    ME = r.user;
    RESTAURANT = r.restaurant;
    routeByRole();
  } catch (e) {
    // /me returns 403 when session exists but subscription is inactive
    if (e.status === 403 && e.code === 'SUBSCRIPTION_INACTIVE') {
      window.location.href = '/pricing?payment=required';
      return;
    }
    show('login');
  }
})();


function routeByRole() {
  if (!ME) return show('login');
  if (ME.role === 'super_admin') { show('admin'); loadAdmin(); }
  else { show('restaurant'); loadRestaurant(); }
}

function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('screen-' + id).classList.add('active');
}

/* ════════════════════════════════════════
   AUTH
════════════════════════════════════════ */
async function doLogin() {
  const email = v('l-email').trim();
  const pass = v('l-pass');
  const errEl = g('login-err');
  errEl.style.display = 'none';
  try {
    const r = await api('POST', '/api/auth/login', { email, password: pass });
    ME = r.user;
    RESTAURANT = r.restaurant || null;
    routeByRole();
  } catch (e) {
    // ── Subscription inactive → redirect to pricing/payment page ──
    if (e.status === 403 && e.code === 'SUBSCRIPTION_INACTIVE') {
      // Store minimal user info so the pricing page can personalise
      ME = e.data?.user || null;
      RESTAURANT = e.data?.restaurant || null;
      // Redirect to your pricing / billing page
      window.location.href = '/pricing?payment=required';
      return;
    }
    // ── All other errors → show inline message ──────────────────
    errEl.style.display = 'block';
    errEl.textContent = e.message || 'Invalid email or password';
  }
}

function quickLogin(email, pass) {
  g('l-email').value = email;
  g('l-pass').value = pass;
  doLogin();
}

async function doLogout() {
  await api('POST', '/api/auth/logout').catch(() => { });
  ME = null; RESTAURANT = null;
  show('login');
  toast('Signed out');
}

document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && document.getElementById('screen-login').classList.contains('active')) doLogin();
});

/* ════════════════════════════════════════
   MOBILE MENU
════════════════════════════════════════ */
function toggleAdminMenu() {
  const sidebar = document.querySelector('#screen-admin .adm-sidebar');
  if (sidebar) sidebar.classList.toggle('open');
  syncMobileBackdrop();
}

function toggleRestaurantMenu() {
  const sidebar = document.querySelector('#screen-restaurant .rs-sidebar');
  if (sidebar) sidebar.classList.toggle('open');
  syncMobileBackdrop();
}

function closeAdminMenu() {
  const sidebar = document.querySelector('#screen-admin .adm-sidebar');
  if (sidebar) sidebar.classList.remove('open');
  syncMobileBackdrop();
}

function closeRestaurantMenu() {
  const sidebar = document.querySelector('#screen-restaurant .rs-sidebar');
  if (sidebar) sidebar.classList.remove('open');
  syncMobileBackdrop();
}

function closeMobileMenus() {
  document.querySelectorAll('.adm-sidebar.open,.rs-sidebar.open').forEach(s => s.classList.remove('open'));
  syncMobileBackdrop();
}

function syncMobileBackdrop() {
  const isOpen = !!document.querySelector('.adm-sidebar.open,.rs-sidebar.open');
  const backdrop = g('mobile-backdrop');
  if (backdrop) backdrop.classList.toggle('open', isOpen);
  document.body.classList.toggle('menu-open', isOpen);
}

/* Close menu when clicking menu items */
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('#screen-admin .nb').forEach(btn => {
    btn.addEventListener('click', closeAdminMenu);
  });
  document.querySelectorAll('#screen-restaurant .nb').forEach(btn => {
    btn.addEventListener('click', closeRestaurantMenu);
  });
});

/* Close menu when clicking outside */
document.addEventListener('click', (e) => {
  const adminSidebar = document.querySelector('#screen-admin .adm-sidebar');
  const restaurantSidebar = document.querySelector('#screen-restaurant .rs-sidebar');
  const adminBtn = document.querySelector('#screen-admin .mobile-menu-btn');
  const restaurantBtn = document.querySelector('#screen-restaurant .mobile-menu-btn');

  if (adminSidebar && adminBtn && !adminSidebar.contains(e.target) && !adminBtn.contains(e.target)) {
    adminSidebar.classList.remove('open');
    syncMobileBackdrop();
  }
  if (restaurantSidebar && restaurantBtn && !restaurantSidebar.contains(e.target) && !restaurantBtn.contains(e.target)) {
    restaurantSidebar.classList.remove('open');
    syncMobileBackdrop();
  }
});

/* ════════════════════════════════════════
   ADMIN
════════════════════════════════════════ */
async function loadAdmin() {
  g('adm-uname').textContent = ME.name || ME.email;
  await Promise.all([loadAdminStats(), loadRestaurants(), loadUsers(), loadActivity()]);
}

async function loadAdminStats() {
  const s = await api('GET', '/api/admin/stats');
  g('ov-rests').textContent = s.totalRestaurants;
  g('ov-active').textContent = s.activeRestaurants;
  g('ov-users').textContent = s.totalUsers;
  g('ov-items').textContent = s.totalItems;
  g('anb-r-cnt').textContent = s.totalRestaurants;
  g('anb-u-cnt').textContent = s.totalUsers;

  const rests = await api('GET', '/api/admin/restaurants');
  const recent = rests.slice(0, 5);
  g('ov-rest-list').innerHTML = recent.map(r => `
    <div class="act-item">
      <div class="act-dot" style="background:${r.active ? 'var(--success)' : 'var(--muted)'}"></div>
      <div class="act-txt"><strong>${x(r.name)}</strong><br>${x(r.type || 'Restaurant')} · ${r.item_count} items</div>
      <div class="act-time">${fmtDate(r.created_at)}</div>
    </div>`).join('') || '<p style="font-size:13px;color:var(--muted)">No restaurants yet</p>';

  g('ov-activity').innerHTML = s.recentActivity.slice(0, 8).map(a => `
    <div class="act-item">
      <div class="act-dot" style="background:var(--brand)"></div>
      <div class="act-txt"><strong>${x(a.action)}</strong> ${a.user_name ? 'by ' + x(a.user_name) : ''} ${a.rest_name ? '· ' + x(a.rest_name) : ''}</div>
      <div class="act-time">${fmtDate(a.created_at)}</div>
    </div>`).join('') || '<p style="font-size:13px;color:var(--muted)">No activity yet</p>';
}

async function loadRestaurants() {
  ALL_RESTS = await api('GET', '/api/admin/restaurants');
  g('rest-count-lbl').textContent = `${ALL_RESTS.length} Restaurant${ALL_RESTS.length !== 1 ? 's' : ''}`;
  renderRestTable(ALL_RESTS);
}

function renderRestTable(rows) {
  g('rest-tbody').innerHTML = rows.map(r => `
    <tr>
      <td><div style="font-weight:700;color:var(--navy)">${x(r.name)}</div><div style="font-size:11px;color:var(--muted)">${x(r.slug)}</div></td>
      <td><div style="font-weight:600">${x(r.owner_name || '—')}</div><div style="font-size:11px;color:var(--muted)">${x(r.owner_email || '')}</div></td>
      <td>${r.type ? `<span class="pill pill-blue">${x(r.type)}</span>` : '—'}</td>
      <td><strong>${r.item_count || 0}</strong> <span style="color:var(--muted);font-size:12px">in ${r.cat_count || 0} cats</span></td>
      <td>${fmtDate(r.created_at)}</td>
      <td><span class="pill ${r.active ? 'pill-green' : 'pill-red'}">${r.active ? 'Active' : 'Inactive'}</span></td>
      <td>
        <div class="tbl-actions">
          <button class="btn btn-sm btn-secondary" onclick="editRest('${r.id}')">Edit</button>
          <button class="btn btn-sm ${r.active ? 'btn-danger' : 'btn-success'}" onclick="toggleRest('${r.id}','${x(r.name)}')">${r.active ? 'Deactivate' : 'Activate'}</button>
          <a href="/menu/${r.slug}" target="_blank"><button class="btn btn-sm btn-secondary">View Menu</button></a>
          <button class="btn btn-sm btn-danger" onclick="deleteRest('${r.id}','${x(r.name)}')">Delete</button>
        </div>
      </td>
    </tr>`).join('') || `<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--muted)">No restaurants found</td></tr>`;
}

function filterRestTable(q) {
  const f = q.toLowerCase();
  const filtered = ALL_RESTS.filter(r => r.name.toLowerCase().includes(f) || (r.owner_email || '').toLowerCase().includes(f) || (r.type || '').toLowerCase().includes(f));
  renderRestTable(filtered);
}

async function loadUsers() {
  const users = await api('GET', '/api/admin/users');
  g('users-tbody').innerHTML = users.map(u => `
    <tr>
      <td><div style="font-weight:700;color:var(--navy)">${x(u.name || '—')}</div><div style="font-size:11px;color:var(--muted)">${x(u.email)}</div></td>
      <td><span class="pill ${u.role === 'super_admin' ? 'pill-red' : u.role === 'owner' ? 'pill-brand' : 'pill-gold'}">${u.role}</span></td>
      <td>${u.restaurant_name ? `<span style="font-size:13px">${x(u.restaurant_name)}</span>` : '<span style="color:var(--muted)">—</span>'}</td>
      <td style="font-size:12px;color:var(--muted)">${u.last_login ? fmtDate(u.last_login) : 'Never'}</td>
      <td><span class="pill ${u.active ? 'pill-green' : 'pill-red'}">${u.active ? 'Active' : 'Inactive'}</span></td>
      <td>
        <div class="tbl-actions">
          ${u.role !== 'super_admin' ? `<button class="btn btn-sm ${u.active ? 'btn-danger' : 'btn-success'}" onclick="toggleUser('${u.id}')">${u.active ? 'Deactivate' : 'Activate'}</button>` : ''}
          <button class="btn btn-sm btn-secondary" onclick="openResetPw('${u.id}','${x(u.email)}')">Reset Pw</button>
          ${u.role !== 'super_admin' ? `<button class="btn btn-sm btn-danger" onclick="deleteUser('${u.id}','${x(u.email)}')">Delete</button>` : ''}
        </div>
      </td>
    </tr>`).join('') || `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--muted)">No users found</td></tr>`;
}

async function loadActivity() {
  const rows = await api('GET', '/api/admin/activity');
  g('activity-tbody').innerHTML = rows.map(a => `
    <tr>
      <td style="font-size:12px;white-space:nowrap">${fmtDateFull(a.created_at)}</td>
      <td><div style="font-size:13px;font-weight:600">${x(a.user_name || 'System')}</div><div style="font-size:11px;color:var(--muted)">${x(a.email || '')}</div></td>
      <td style="font-size:12px;color:var(--mid)">${x(a.rest_name || '—')}</td>
      <td><span class="pill pill-gray" style="font-size:10px">${x(a.action)}</span></td>
      <td style="font-size:12px;color:var(--mid);max-width:160px;overflow:hidden;text-overflow:ellipsis">${x(a.details || '')}</td>
      <td style="font-size:11px;color:var(--muted)">${x(a.ip || '—')}</td>
    </tr>`).join('') || `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--muted)">No activity</td></tr>`;
}

function admSec(id, btn) {
  document.querySelectorAll('.adm-section').forEach(s => s.classList.remove('active'));
  g('asec-' + id).classList.add('active');
  if (btn) { document.querySelectorAll('.nb').forEach(b => b.classList.remove('active')); btn.classList.add('active'); }
  const T = { overview: 'Overview', restaurants: 'Restaurants', users: 'Users', activity: 'Activity Log', rbac: 'RBAC Policy' };
  g('adm-bc').textContent = T[id] || id;
}

/* Admin CRUD */
const VALIDATION = {
  name: { regex: /^[a-zA-Z0-9\s\-&.':,()\/]{2,100}$/, msg: 'Name 2-100 chars (letters, numbers, - & . , () /)' },
  email: { regex: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, msg: 'Valid email required' },
  password: { regex: /^.{6,}$/, msg: 'Password must be 6+ chars' },
  phone: { regex: /^[0-9\s\+\-\(\)\.]{7,}$/, msg: 'Valid phone number' },
  price: { regex: /^\d+(\.\d{1,2})?$/, msg: 'Valid price (e.g., 199 or 199.99)' }
};

function validateField(value, type) {
  if (!value || !value.trim()) return 'Required';
  if (VALIDATION[type] && !VALIDATION[type].regex.test(value)) {
    return VALIDATION[type].msg;
  }
  return null;
}

async function createRestaurant() {
  const name = v('nr-name'), type = v('nr-type'), tagline = v('nr-tagline'), address = v('nr-address'), phone = v('nr-phone');
  const ownerName = v('nr-oname'), ownerEmail = v('nr-oemail'), ownerPassword = v('nr-opass');
  const template = v('nr-template');
  const errEl = g('nr-err');
  errEl.classList.add('hidden');

  let err = validateField(name, 'name');
  if (!err && !type) err = 'Cuisine type required';
  if (!err && phone) err = validateField(phone, 'phone');
  if (!err) err = ownerEmail ? validateField(ownerEmail, 'email') : 'Owner email required';
  if (!err) err = ownerPassword ? validateField(ownerPassword, 'password') : 'Owner password required';

  if (err) {
    errEl.classList.remove('hidden');
    errEl.textContent = err;
    return;
  }

  try {
    await api('POST', '/api/admin/restaurants', {
      name: name.trim(),
      type: type.trim(),
      tagline: tagline.trim(),
      address: address.trim(),
      phone: phone.trim(),
      owner_name: ownerName.trim(),
      owner_email: ownerEmail.trim(),
      owner_password: ownerPassword.trim(),
      template: template.trim()
    });
    closeModal('modal-add-rest');
    toast('Restaurant created successfully!', 'ok');
    loadAdmin();
    ['nr-name', 'nr-type', 'nr-template', 'nr-tagline', 'nr-address', 'nr-phone', 'nr-oname', 'nr-oemail', 'nr-opass'].forEach(id => { const e = g(id); if (e) e.value = ''; });
  } catch (e) {
    errEl.classList.remove('hidden');
    errEl.textContent = e.message || 'Error creating restaurant';
    return;
  }
}

function editRest(id) {
  const r = ALL_RESTS.find(r => r.id === id);
  if (!r) return;
  g('er-id').value = r.id; g('er-name').value = r.name || ''; g('er-type').value = r.type || '';
  g('er-tagline').value = r.tagline || ''; g('er-address').value = r.address || '';
  g('er-phone').value = r.phone || ''; g('er-hours').value = r.hours || ''; g('er-website').value = r.website || '';
  openModal('modal-edit-rest');
}

async function saveRestaurant() {
  const id = v('er-id');
  const data = { name: v('er-name'), type: v('er-type'), tagline: v('er-tagline'), address: v('er-address'), phone: v('er-phone'), hours: v('er-hours'), website: v('er-website'), color: '#C8411A', style: 'classic', currency: '₹' };
  await api('PUT', '/api/admin/restaurants/' + id, data);
  closeModal('modal-edit-rest'); toast('Saved', 'ok'); loadRestaurants();
}

async function toggleRest(id, name) {
  if (!await confirmDialog(`Toggle status for "${name}"?`, 'Change Status')) return;
  const r = await api('PATCH', '/api/admin/restaurants/' + id + '/status');
  toast(`Restaurant ${r.active ? 'activated' : 'deactivated'}`, 'ok'); loadAdmin();
}

async function deleteRest(id, name) {
  if (!await confirmDialog(`Delete "${name}" and ALL its data? This cannot be undone.`, 'Delete Restaurant')) return;
  await api('DELETE', '/api/admin/restaurants/' + id);
  toast('Restaurant deleted'); loadAdmin();
}

async function createUser() {
  const name = v('nu-name'), email = v('nu-email'), password = v('nu-pass'), role = v('nu-role'), restaurant_id = v('nu-rest');
  const errEl = g('nu-err');
  errEl.classList.add('hidden');
  try {
    await api('POST', '/api/admin/users', { name, email, password, role, restaurant_id });
    closeModal('modal-add-user'); toast('User created', 'ok'); loadUsers();
    ['nu-name', 'nu-email', 'nu-pass'].forEach(id => { const e = g(id); if (e) e.value = ''; });
  } catch (e) {
    errEl.classList.remove('hidden'); errEl.textContent = e.message || 'Error';
  }
}

async function toggleUser(id) {
  await api('PATCH', '/api/admin/users/' + id + '/status');
  toast('User status updated', 'ok'); loadUsers();
}

async function deleteUser(id, email) {
  if (!await confirmDialog(`Delete user "${email}"?`, 'Delete User')) return;
  await api('DELETE', '/api/admin/users/' + id);
  toast('User deleted'); loadUsers();
}

function openResetPw(uid, email) {
  g('rp-uid').value = uid; g('rp-email').textContent = email; g('rp-pass').value = '';
  openModal('modal-reset-pw');
}
async function resetUserPw() {
  const uid = v('rp-uid'), password = v('rp-pass');
  await api('PUT', '/api/admin/users/' + uid + '/password', { password });
  closeModal('modal-reset-pw'); toast('Password reset', 'ok');
}

function toggleRestaurantField() {
  const role = v('nu-role');
  g('nu-rest-group').style.display = (role === 'super_admin') ? 'none' : 'block';
}

async function populateRestDropdown() {
  if (!ALL_RESTS.length) ALL_RESTS = await api('GET', '/api/admin/restaurants');
  const sel = g('nu-rest');
  sel.innerHTML = '<option value="">— Select restaurant —</option>' + ALL_RESTS.map(r => `<option value="${r.id}">${x(r.name)}</option>`).join('');
}

/* ════════════════════════════════════════
   RESTAURANT DASHBOARD
════════════════════════════════════════ */
async function loadRestaurant() {
  if (!RESTAURANT) {
    try { const me = await api('GET', '/api/auth/me'); RESTAURANT = me.restaurant; } catch (e) { }
  }
  if (!RESTAURANT) return toast('No restaurant found', 'err');
  g('rs-rest-name').textContent = RESTAURANT.name;
  g('rs-rest-type').textContent = RESTAURANT.type || 'Restaurant';
  g('rs-ov-title').textContent = `Welcome back 👋`;
  g('rs-qr-name').textContent = RESTAURANT.name;
  updateRsStats();
  loadMenu();
  populateInfoForm();
  genQR('rs-ov-qr', menuURL(), 130);
}

function rsSec(id, btn) {
  document.querySelectorAll('.rs-section').forEach(s => s.classList.remove('active'));
  g('rssec-' + id).classList.add('active');
  if (btn) { document.querySelectorAll('.nb').forEach(b => b.classList.remove('active')); btn.classList.add('active'); }
  const T = { overview: 'Overview', menu: 'Edit Menu', info: 'Restaurant Info', qr: 'QR Code', settings: 'Settings' };
  g('rs-bc').textContent = T[id] || id;
  if (id === 'menu') loadMenu();
  if (id === 'info') populateInfoForm();
  if (id === 'qr') { genQR('rs-qr-main', menuURL(), 210); g('rs-qr-url').textContent = menuURL(); }
}

async function updateRsStats() {
  try {
    const menu = await api('GET', `/api/restaurants/${RESTAURANT.id}/menu`);
    const totalItems = menu.reduce((a, c) => a + c.items.length, 0);
    g('rs-st-cats').textContent = menu.length;
    g('rs-st-items').textContent = totalItems;
    g('rnb-item-cnt').textContent = totalItems;
  } catch (e) { }
}

async function loadMenu() {
  const menu = await api('GET', `/api/restaurants/${RESTAURANT.id}/menu`).catch(() => []);
  const list = g('rs-cats-list'), empty = g('rs-cats-empty');
  list.innerHTML = '';
  if (!menu.length) { empty.classList.remove('hidden'); return; }
  empty.classList.add('hidden');
  menu.forEach(cat => list.appendChild(buildCatEl(cat)));
  updateRsStats();
}

function buildCatEl(cat) {
  const el = document.createElement('div');
  el.className = 'mec'; el.dataset.cid = cat.id;
  el.innerHTML = `
    <div class="mec-hd">
      <input class="mec-title-in" value="${x(cat.name)}" placeholder="Category name" onchange="updateCat('${cat.id}',this.value)">
      <div class="cat-tools">
        <button class="sort-btn" title="Move up" onclick="moveCat('${cat.id}',-1)">↑</button>
        <button class="sort-btn" title="Move down" onclick="moveCat('${cat.id}',1)">↓</button>
        <span style="font-size:11px;color:var(--muted);margin-right:8px">${cat.items.length} item${cat.items.length !== 1 ? 's' : ''}</span>
        <button class="btn btn-sm btn-danger" onclick="deleteCat('${cat.id}')">Remove</button>
      </div>
    </div>
    <div class="mec-items" id="mcitems_${cat.id}">
      ${cat.items.map(item => buildItemHTML(cat.id, item)).join('')}
    </div>
    <div class="mec-footer">
      <button class="btn btn-ghost btn-sm" onclick="addItemApi('${cat.id}')">+ Add Item</button>
    </div>`;
  return el;
}

function buildItemHTML(catId, item) {
  const opts = BADGE_OPTS.map(b => `<option value="${x(b)}" ${item.badge === b ? 'selected' : ''}>${b || 'No badge'}</option>`).join('');
  return `<div class="mec-item" data-iid="${item.id}">
    <div class="mec-fields">
      <div class="mec-r1">
        <input class="ii" value="${x(item.name)}" placeholder="Item name *" onchange="updateItem('${catId}','${item.id}','name',this.value)">
        <input class="ii" value="${x(item.price)}" placeholder="Price" onchange="updateItem('${catId}','${item.id}','price',this.value)">
        <select class="iis" onchange="updateItem('${catId}','${item.id}','badge',this.value)">${opts}</select>
      </div>
      <input class="ii" value="${x(item.description || '')}" placeholder="Description (optional)" onchange="updateItem('${catId}','${item.id}','description',this.value)">
    </div>
    <button class="rm-btn" onclick="deleteItem('${catId}','${item.id}')">&times;</button>
  </div>`;
}

async function addCatApi() {
  g('cat-id').value = '';
  g('cat-name').value = '';
  g('cat-err').classList.add('hidden');
  openModal('modal-category');
}

async function saveCategoryModal() {
  const trimmed = v('cat-name');
  const errEl = g('cat-err');
  errEl.classList.add('hidden');
  if (trimmed.length < 2 || trimmed.length > 50) {
    errEl.textContent = 'Category name must be 2-50 characters';
    errEl.classList.remove('hidden');
    return;
  }
  try {
    const cat = await api('POST', `/api/restaurants/${RESTAURANT.id}/categories`, { name: trimmed });
    g('rs-cats-empty').classList.add('hidden');
    g('rs-cats-list').appendChild(buildCatEl({ ...cat, items: [] }));
    closeModal('modal-category');
    updateRsStats();
    toast('Category added', 'ok');
  } catch (e) {
    errEl.textContent = e.message || 'Error adding category';
    errEl.classList.remove('hidden');
  }
}

async function deleteCat(catId) {
  if (!await confirmDialog('Remove this category and all its items?', 'Remove Category')) return;
  try {
    await api('DELETE', `/api/restaurants/${RESTAURANT.id}/categories/${catId}`);
    const el = document.querySelector(`[data-cid="${catId}"]`);
    if (el) el.remove();
    updateRsStats();
    toast('Category removed');
    if (!document.querySelector('.mec')) g('rs-cats-empty').classList.remove('hidden');
  } catch (e) {
    toast(e.message || 'Error deleting category', 'err');
  }
}

async function moveCat(catId, direction) {
  const list = g('rs-cats-list');
  const el = document.querySelector(`[data-cid="${catId}"]`);
  if (!list || !el) return;
  const target = direction < 0 ? el.previousElementSibling : el.nextElementSibling;
  if (!target) return;
  if (direction < 0) list.insertBefore(el, target);
  else list.insertBefore(target, el);
  await saveCategoryOrder();
}

async function saveCategoryOrder() {
  const ids = [...document.querySelectorAll('#rs-cats-list .mec')].map(el => el.dataset.cid);
  if (!ids.length) return;
  try {
    await api('PUT', `/api/restaurants/${RESTAURANT.id}/categories/order`, { category_ids: ids });
    toast('Category order saved', 'ok');
  } catch (e) {
    toast(e.message || 'Error saving category order', 'err');
    loadMenu();
  }
}

async function updateCat(catId, name) {
  if (!name || !name.trim()) return;
  try {
    await api('PUT', `/api/restaurants/${RESTAURANT.id}/categories/${catId}`, { name: name.trim() });
  } catch (e) {
    toast(e.message || 'Error updating category', 'err');
  }
}

async function addItemApi(catId) {
  g('item-cat-id').value = catId;
  g('item-name').value = '';
  g('item-price').value = '0';
  g('item-desc').value = '';
  g('item-err').classList.add('hidden');
  openModal('modal-item');
}

async function saveItemModal() {
  const catId = v('item-cat-id');
  const trimmed = v('item-name');
  const price = v('item-price');
  const errEl = g('item-err');
  errEl.classList.add('hidden');
  if (trimmed.length < 2 || trimmed.length > 100) {
    errEl.textContent = 'Item name must be 2-100 characters';
    errEl.classList.remove('hidden');
    return;
  }
  const priceErr = validateField(price, 'price');
  if (priceErr) {
    errEl.textContent = priceErr;
    errEl.classList.remove('hidden');
    return;
  }
  try {
    const item = await api('POST', `/api/restaurants/${RESTAURANT.id}/items`, {
      category_id: catId,
      name: trimmed,
      price,
      description: v('item-desc'),
      badge: ''
    });
    const cont = g('mcitems_' + catId);
    if (cont) cont.insertAdjacentHTML('beforeend', buildItemHTML(catId, { ...item, name: trimmed, price, description: v('item-desc'), badge: '' }));
    closeModal('modal-item');
    updateRsStats();
    toast('Item added', 'ok');
  } catch (e) {
    errEl.textContent = e.message || 'Error adding item';
    errEl.classList.remove('hidden');
  }
}

async function deleteItem(catId, itemId) {
  if (!await confirmDialog('Remove this menu item?', 'Remove Item')) return;
  try {
    await api('DELETE', `/api/restaurants/${RESTAURANT.id}/items/${itemId}`);
    const el = document.querySelector(`[data-iid="${itemId}"]`);
    if (el) el.remove();
    updateRsStats();
    toast('Item removed', 'ok');
  } catch (e) {
    toast(e.message || 'Error deleting item', 'err');
  }
}

let updateTimers = {};
function updateItem(catId, itemId, field, val) {
  if (field === 'price' && val) {
    const err = validateField(val, 'price');
    if (err) {
      toast(err, 'err');
      return;
    }
  }
  if (field === 'name' && val) {
    const err = validateField(val, 'name');
    if (err) {
      toast(err, 'err');
      return;
    }
  }

  clearTimeout(updateTimers[itemId + field]);
  updateTimers[itemId + field] = setTimeout(() => {
    const itemData = { [field]: val };
    if (field === 'name') itemData.name = val;
    api('PUT', `/api/restaurants/${RESTAURANT.id}/items/${itemId}`, itemData).catch(e => {
      toast(e.message || 'Error updating item', 'err');
    });
  }, 600);
}

function populateInfoForm() {
  if (!RESTAURANT) return;
  const f = ['name', 'type', 'tagline', 'address', 'phone', 'hours', 'website'];
  f.forEach(k => { const e = g('ri-' + k); if (e) e.value = RESTAURANT[k] || ''; });
  const currentColor = RESTAURANT.brand_color || RESTAURANT.color || '#C8411A';
  const currentStyle = RESTAURANT.theme || RESTAURANT.style || 'classic';
  document.querySelectorAll('#ri-colors .sw').forEach(d => d.classList.toggle('sel', d.dataset.c === currentColor));
  document.querySelectorAll('#ri-styles .sty').forEach(o => o.classList.toggle('sel', o.dataset.s === currentStyle));
  document.querySelectorAll('#ri-cur .cur-btn').forEach(b => b.classList.toggle('sel', b.dataset.c === (RESTAURANT.currency || '₹')));
}

async function saveInfoApi() {
  const name = v('ri-name');
  const phone = v('ri-phone');

  let err = validateField(name, 'name');
  if (!err && phone) err = validateField(phone, 'phone');

  if (err) {
    return toast(err, 'err');
  }

  const data = {
    name: name.trim(),
    type: v('ri-type').trim(),
    tagline: v('ri-tagline').trim(),
    address: v('ri-address').trim(),
    phone: phone.trim(),
    hours: v('ri-hours').trim(),
    website: v('ri-website').trim(),
    currency: document.querySelector('#ri-cur .cur-btn.sel')?.dataset.c || '₹',
    brand_color: document.querySelector('#ri-colors .sw.sel')?.dataset.c || '#C8411A',
    theme: document.querySelector('#ri-styles .sty.sel')?.dataset.s || 'classic'
  };
  await api('PUT', `/api/restaurants/${RESTAURANT.id}/info`, data);
  RESTAURANT = {
    ...RESTAURANT,
    ...data,
    brand_color: data.brand_color,
    theme: data.theme
  };
  g('rs-rest-name').textContent = data.name;
  g('rs-qr-name').textContent = data.name;
  populateInfoForm();
  toast('Changes saved ✓', 'ok');
}

async function changePw() {
  const cur = v('pw-cur'), nw = v('pw-new'), cf = v('pw-conf');
  if (!cur || !nw) return toast('All fields required', 'err');
  if (nw !== cf) return toast('New passwords don\'t match', 'err');
  if (nw.length < 6) return toast('Password must be at least 6 characters', 'err');
  if (!RESTAURANT || !RESTAURANT.id) return toast('Restaurant not loaded', 'err');
  await api('PUT', `/api/restaurants/${RESTAURANT.id}/password`, { current_password: cur, new_password: nw });
  toast('Password updated ✓', 'ok');
  ['pw-cur', 'pw-new', 'pw-conf'].forEach(id => { const e = g(id); if (e) e.value = ''; });
}

function openPublicMenu() {
  window.open(menuURL(), '_blank');
}

function menuURL() {
  if (RESTAURANT) return `${location.origin}/menu/${RESTAURANT.slug}`;
  return location.href;
}

function copyLink() {
  navigator.clipboard.writeText(menuURL()).then(() => toast('Link copied!', 'ok')).catch(() => prompt('Copy:', menuURL()));
}

/* ════════════════════════════════════════
   QR CODE
════════════════════════════════════════ */
function genQR(containerId, url, size) {
  const c = g(containerId);
  if (!c) return;
  c.innerHTML = '';
  if (typeof QRCode === 'undefined') { setTimeout(() => genQR(containerId, url, size), 400); return; }
  try {
    new QRCode(c, { text: url, width: size || 180, height: size || 180, colorDark: RESTAURANT?.color || '#1A2240', colorLight: '#FFFFFF', correctLevel: QRCode.CorrectLevel.M });
  } catch (e) { }
}

function dlQR(srcId) {
  const wrap = g(srcId);
  if (!wrap) return toast('QR not ready', 'err');
  const canvas = wrap.querySelector('canvas');
  if (!canvas) return toast('QR generating…', 'err');
  const p = 20, out = document.createElement('canvas');
  out.width = canvas.width + p * 2; out.height = canvas.height + p * 2;
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(canvas, p, p);
  const a = document.createElement('a');
  a.download = (RESTAURANT?.name || 'Menu').replace(/\s+/g, '_') + '_QR.png';
  a.href = out.toDataURL('image/png'); a.click();
  toast('QR downloaded!', 'ok');
}

/* ════════════════════════════════════════
   PICKERS
════════════════════════════════════════ */
function selSw(el, gid) { document.querySelectorAll('#' + gid + ' .sw').forEach(d => d.classList.remove('sel')); el.classList.add('sel'); }
function selSty(el, gid) { document.querySelectorAll('#' + gid + ' .sty').forEach(o => o.classList.remove('sel')); el.classList.add('sel'); }
function selCur(el, gid) { document.querySelectorAll('#' + gid + ' .cur-btn').forEach(b => b.classList.remove('sel')); el.classList.add('sel'); }

/* ════════════════════════════════════════
   MODALS
════════════════════════════════════════ */
function openModal(id) {
  g(id).classList.add('open');
  if (id === 'modal-add-user') populateRestDropdown();
}
function closeModal(id) { g(id).classList.remove('open'); }
document.querySelectorAll('.overlay').forEach(o => o.addEventListener('click', e => {
  if (e.target !== o) return;
  if (o.id === 'modal-confirm') closeConfirm(false);
  else o.classList.remove('open');
}));

let confirmResolver = null;
function confirmDialog(message, title = 'Confirm') {
  g('confirm-title').textContent = title;
  g('confirm-msg').textContent = message;
  openModal('modal-confirm');
  return new Promise(resolve => { confirmResolver = resolve; });
}

function closeConfirm(result) {
  closeModal('modal-confirm');
  if (confirmResolver) confirmResolver(result);
  confirmResolver = null;
}

/* ════════════════════════════════════════
   TOAST
════════════════════════════════════════ */
function toast(msg, type = '') {
  const c = g('toasts');
  const t = document.createElement('div');
  t.className = 'toast' + (type ? ' ' + type : '');
  t.textContent = msg; c.appendChild(t);
  requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('in')));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, 2600);
}

/* ════════════════════════════════════════
   API HELPER
════════════════════════════════════════ */
async function api(method, path, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' }, credentials: 'include' };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Attach the full response data to the error so callers can inspect it
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = data.code || null;
    err.data = data;          // full payload — includes needsPayment, user, etc.
    throw err;
  }
  return data;
}

/* ════════════════════════════════════════
   UTILS
════════════════════════════════════════ */
function g(id) { return document.getElementById(id); }
function v(id) { const e = g(id); return e ? e.value.trim() : ''; }
function x(s) { if (!s) return ''; return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function parseDate(ts) {
  if (!ts) return null;
  if (typeof ts === 'number') return new Date(ts > 100000000000 ? ts : ts * 1000);
  return new Date(ts);
}
function fmtDate(ts) { const d = parseDate(ts); if (!d || Number.isNaN(d.getTime())) return '—'; return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); }
function fmtDateFull(ts) { const d = parseDate(ts); if (!d || Number.isNaN(d.getTime())) return '—'; return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
