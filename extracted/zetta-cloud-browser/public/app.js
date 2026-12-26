const state = { history: [], bookmarks: [], tabs: [], view: 'home', filter: '' };
const $ = (id) => document.getElementById(id);
const toast = (message) => { const el = $('toast'); el.textContent = message; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 2600); };
const hostLabel = (value) => { try { return new URL(value).hostname.replace(/^www\./, ''); } catch { return value; } };
const titleFromUrl = (value) => hostLabel(value);
const faviconLetter = (value) => (hostLabel(value)[0] || '•').toUpperCase();
const dateLabel = (value) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
async function api(path, options = {}) {
  const response = await fetch(path, { ...options, headers: { 'content-type': 'application/json', ...(options.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}
function setSync(label, good = false) { $('syncLabel').textContent = label; document.querySelector('.sync-state i').style.background = good ? '#83e4c3' : '#e1ad63'; }
function renderQuick() {
  const grid = $('quickGrid');
  if (!state.bookmarks.length) { grid.innerHTML = '<div class="empty-tile">Your bookmarks will appear here.</div>'; return; }
  grid.innerHTML = state.bookmarks.slice(0, 8).map(item => `<button class="quick-tile" data-open="${escapeAttr(item.url)}"><span class="favicon">${escapeHtml(faviconLetter(item.url))}</span><span><strong>${escapeHtml(item.title || titleFromUrl(item.url))}</strong><small>${escapeHtml(hostLabel(item.url))}</small></span></button>`).join('');
}
function renderRecent() {
  const list = $('recentList');
  if (!state.history.length) { list.innerHTML = '<div class="empty-row">Your browsing history will appear here.</div>'; return; }
  list.innerHTML = state.history.slice(0, 5).map(item => `<div class="recent-item"><span class="favicon">${escapeHtml(faviconLetter(item.url))}</span><span class="item-info"><strong>${escapeHtml(item.title || titleFromUrl(item.url))}</strong><small>${escapeHtml(item.url)}</small></span><span class="item-date">${escapeHtml(dateLabel(item.visited_at))}</span><button class="item-action" data-open="${escapeAttr(item.url)}" aria-label="Open page">↗</button></div>`).join('');
}
function renderList() {
  const isHistory = state.view === 'history';
  const items = (isHistory ? state.history : state.view === 'bookmarks' ? state.bookmarks : state.tabs).filter(item => `${item.title || ''} ${item.url || ''}`.toLowerCase().includes(state.filter.toLowerCase()));
  $('listTitle').textContent = isHistory ? 'Browsing history' : state.view === 'bookmarks' ? 'Bookmarks' : 'Saved tabs';
  $('listSubtitle').textContent = isHistory ? 'Every recorded visit, saved to your private account.' : state.view === 'bookmarks' ? 'Your favorite places, ready whenever you are.' : 'Pick up where you left off on any device.';
  $('listContent').innerHTML = items.length ? items.map(item => `<div class="list-item"><span class="favicon">${escapeHtml(faviconLetter(item.url))}</span><span class="item-info"><strong>${escapeHtml(item.title || titleFromUrl(item.url))}</strong><small>${escapeHtml(item.url)}</small></span><span class="item-date">${escapeHtml(dateLabel(item.visited_at || item.updated_at || ''))}</span>${isHistory || state.view === 'bookmarks' ? `<button class="item-action" data-delete="${escapeAttr(item.id)}" aria-label="Remove">×</button>` : ''}<button class="item-action" data-open="${escapeAttr(item.url)}" aria-label="Open">↗</button></div>`).join('') : '<div class="empty-state">Nothing here yet.</div>';
}
function showView(view) {
  state.view = view; $('homeView').classList.toggle('hidden', view !== 'home'); $('listView').classList.toggle('hidden', view === 'home');
  document.querySelectorAll('.side-link').forEach(button => button.classList.toggle('selected', button.dataset.view === view));
  if (view !== 'home') renderList();
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
function escapeAttr(value) { return escapeHtml(value).replace(/`/g, '&#96;'); }
async function refreshData() {
  const [history, bookmarks, tabs] = await Promise.all([api('/api/history?limit=300'), api('/api/bookmarks'), api('/api/tabs')]);
  state.history = history.items || []; state.bookmarks = bookmarks.items || []; state.tabs = tabs.tabs || [];
  renderQuick(); renderRecent(); if (state.view !== 'home') renderList();
}
async function navigate(raw) {
  let value = raw.trim(); if (!value) return;
  if (!/^https?:\/\//i.test(value)) value = value.includes('.') && !value.includes(' ') ? `https://${value}` : `https://www.google.com/search?q=${encodeURIComponent(value)}`;
  let url; try { url = new URL(value); } catch { toast('Please enter a valid address.'); return; }
  if (!['http:', 'https:'].includes(url.protocol)) { toast('Only web addresses are supported.'); return; }
  $('addressInput').value = url.href; $('heroInput').value = url.href;
  try {
    await api('/api/history', { method: 'POST', body: JSON.stringify({ url: url.href, title: titleFromUrl(url.href) }) });
    await refreshData();
    toast('Visit saved to your cloud history.');
    $('engineStatus').textContent = 'Container deployment pending';
  } catch (error) { toast(error.message); }
}
$('addressForm').addEventListener('submit', event => { event.preventDefault(); navigate($('addressInput').value); });
$('heroForm').addEventListener('submit', event => { event.preventDefault(); navigate($('heroInput').value); });
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => showView(button.dataset.view)));
$('filterInput').addEventListener('input', event => { state.filter = event.target.value; renderList(); });
document.addEventListener('click', async event => {
  const open = event.target.closest('[data-open]');
  if (open) { $('addressInput').value = open.dataset.open; navigate(open.dataset.open); return; }
  const remove = event.target.closest('[data-delete]');
  if (remove) {
    try { const endpoint = state.view === 'history' ? '/api/history/' : '/api/bookmarks/'; await api(endpoint + remove.dataset.delete, { method: 'DELETE' }); await refreshData(); toast('Removed.'); }
    catch (error) { toast(error.message); }
  }
});
$('bookmarkCurrent').addEventListener('click', async () => {
  const value = $('addressInput').value.trim(); if (!value) { toast('Enter a website address first.'); return; }
  let url; try { url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`); } catch { toast('Enter a valid website address.'); return; }
  try { await api('/api/bookmarks', { method: 'POST', body: JSON.stringify({ url: url.href, title: titleFromUrl(url.href) }) }); await refreshData(); toast('Bookmark saved.'); }
  catch (error) { toast(error.message); }
});
$('newTab').addEventListener('click', () => { $('addressInput').value = ''; $('heroInput').focus(); showView('home'); toast('New tab space ready.'); });
$('reloadBtn').addEventListener('click', () => refreshData().then(() => toast('Cloud data refreshed.')).catch(error => toast(error.message)));
$('backBtn').addEventListener('click', () => toast('Page navigation becomes available after the Obscura engine is connected.'));
$('forwardBtn').addEventListener('click', () => toast('Page navigation becomes available after the Obscura engine is connected.'));
$('profileBtn').addEventListener('click', async () => { try { const me = await api('/api/me'); toast(me.email || 'Signed in securely.'); } catch (error) { toast(error.message); } });
$('moreBtn').addEventListener('click', () => toast('More browser tools will be added with the engine integration.'));
(async () => {
  try {
    const me = await api('/api/me'); $('accountEmail').textContent = me.email || 'Signed in';
    await refreshData(); setSync('Cloud synced', true); $('engineStatus').textContent = 'Waiting for paid container';
  } catch (error) { setSync('Sign-in required'); $('accountEmail').textContent = 'Cloudflare Access'; $('engineStatus').textContent = 'Not deployed'; toast(error.message); }
})();
