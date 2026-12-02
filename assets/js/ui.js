// ===== UI — Notificações, busca e utilitários de interface =====

function showNotification(message, type) {
  let stack = document.getElementById('toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'toast-stack';
    stack.style.cssText = 'position:fixed;bottom:1.5rem;right:1.5rem;z-index:9999;display:flex;flex-direction:column;gap:8px;align-items:flex-end;pointer-events:none;';
    document.body.appendChild(stack);
  }
  // Remove o mais antigo se tiver mais de 4
  while (stack.children.length >= 4) stack.removeChild(stack.firstChild);

  const colors = {
    success: { bg: '#00d4aa', border: '#00b894' },
    error: { bg: '#ff6b6b', border: '#e05555' },
    info: { bg: '#378add', border: '#2563eb' },
    warn: { bg: '#f59e0b', border: '#d97706' }
  };
  const col = colors[type] || colors.info;

  const toast = document.createElement('div');
  toast.style.cssText = `
    background:${col.bg};border:1px solid ${col.border};color:#fff;
    padding:0.65rem 1.1rem;border-radius:10px;font-size:0.8rem;
    font-family:'Space Mono',monospace;max-width:300px;word-break:break-word;
    box-shadow:0 4px 16px rgba(0,0,0,0.18);pointer-events:all;
    animation:toastIn 0.25s cubic-bezier(0.34,1.56,0.64,1);
    transition:opacity 0.35s ease,transform 0.35s ease;
  `;
  toast.innerHTML = message;
  stack.appendChild(toast);

  const remove = () => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(16px)';
    setTimeout(() => toast.remove(), 360);
  };
  toast.addEventListener('click', remove);
  setTimeout(remove, 3500);
}

function toggleSearch() {
  const widget = document.getElementById('search-widget');
  const input = document.getElementById('ticket-search');
  const btn = document.getElementById('search-toggle-btn');
  if (!widget) return;
  const open = widget.classList.toggle('open');
  if (open) {
    setTimeout(() => input?.focus(), 80);
    btn.style.color = 'var(--accent)';
  } else {
    if (input) { input.value = ''; renderTickets(); }
    btn.style.color = '';
  }
}

function collapseSearchIfEmpty() {
  const input = document.getElementById('ticket-search');
  const widget = document.getElementById('search-widget');
  const btn = document.getElementById('search-toggle-btn');
  if (!input?.value.trim()) {
    setTimeout(() => {
      if (!input.value.trim() && document.activeElement !== input) {
        widget?.classList.remove('open');
        if (btn) btn.style.color = '';
        renderTickets();
      }
    }, 200);
  }
}

// ── Dropdown de Ações ──
function toggleActionsDropdown() {
  const menu = document.getElementById('actions-dropdown-menu');
  if (!menu) return;
  const isOpen = menu.style.display === 'block';
  menu.style.display = isOpen ? 'none' : 'block';
  // Fechar ao clicar fora
  if (!isOpen) {
    setTimeout(() => {
      document.addEventListener('click', closeActionsDropdownOutside, { once: true });
    }, 10);
  }
}

function closeActionsDropdown() {
  const menu = document.getElementById('actions-dropdown-menu');
  if (menu) menu.style.display = 'none';
}

function closeActionsDropdownOutside(e) {
  const wrapper = document.getElementById('actions-dropdown-wrapper');
  if (wrapper && !wrapper.contains(e.target)) closeActionsDropdown();
}

// ══════════════════════════════════════════════════════
// AUTO FORMATAR
// ══════════════════════════════════════════════════════

// ══════════════════════════════════════════════════════
// ALTERNAR VISUALIZAÇÃO CARDS / LISTA
// ══════════════════════════════════════════════════════

let viewMode = localStorage.getItem('chamados-view-mode') || 'cards';

function applyViewMode() {
  const btn = document.getElementById('view-toggle-btn');
  if (!btn) return;
  btn.textContent = viewMode === 'cards' ? '☰' : '⊞';
  btn.title = viewMode === 'cards' ? 'Mudar para lista' : 'Mudar para cards';
  btn.style.color = viewMode === 'cards' ? 'var(--muted)' : 'var(--accent)';
}

function toggleViewMode() {
  viewMode = viewMode === 'cards' ? 'list' : 'cards';
  localStorage.setItem('chamados-view-mode', viewMode);
  applyViewMode();
  renderTickets();
}

// ══════════════════════════════════════════════════════
// TEMA CLARO / ESCURO
// ══════════════════════════════════════════════════════

function applyDarkMode(dark) {
  // Aplicar em html E body — html para evitar flash, body para os estilos CSS
  document.documentElement.classList.toggle('dark-mode', dark);
  document.body.classList.toggle('dark-mode', dark);
  const track = document.getElementById('theme-switch-track');
  if (track) track.dataset.dark = dark ? '1' : '0';
}

function toggleDarkMode() {
  const isDark = document.body.classList.contains('dark-mode');
  localStorage.setItem('premovale-theme', isDark ? 'light' : 'dark');
  applyDarkMode(!isDark);
}

function initDarkMode() {
  const saved = localStorage.getItem('premovale-theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyDarkMode(saved ? saved === 'dark' : prefersDark);
}

// ══════════════════════════════════════════════════════
// SESSÃO — LOGOUT POR SEGUNDO PLANO
// ══════════════════════════════════════════════════════

// Tempos em segundo plano por papel
// ══ Sessão compartilhada entre abas (Opção B) ══════════════════════════════
const _SESSION_KEY = 'chamados-current-user-id';
const _SETOR_KEY = 'premovale-current-setor';
let _sessionSyncReady = false;

function _sessionGet() { return localStorage.getItem(_SESSION_KEY); }
function _sessionSet(id, setor) {
  if (id != null) localStorage.setItem(_SESSION_KEY, id);
  if (setor != null) localStorage.setItem(_SETOR_KEY, setor);
}
function _sessionClear() {
  localStorage.removeItem(_SESSION_KEY);
  localStorage.removeItem(_SETOR_KEY);
}

function _requestSessionFromTabs(timeout) {
  return new Promise(function (resolve) {
    var reqId = 'r' + Date.now() + Math.random().toString(36).slice(2);
    var done = false;
    function onResp(e) {
      if (e.key === 'premovale-session-response' && e.newValue) {
        try {
          var r = JSON.parse(e.newValue);
          if (r.reqId === reqId && r.userId) {
            done = true;
            window.removeEventListener('storage', onResp);
            resolve({ userId: r.userId, setor: r.setor || '' });
          }
        } catch (_) { }
      }
    }
    window.addEventListener('storage', onResp);
    localStorage.setItem('premovale-session-request', JSON.stringify({ reqId: reqId, at: Date.now() }));
    localStorage.removeItem('premovale-session-request');
    setTimeout(function () {
      if (!done) { window.removeEventListener('storage', onResp); resolve(null); }
    }, timeout || 350);
  });
}

function setupSessionSync() {
  if (_sessionSyncReady) return;
  _sessionSyncReady = true;
  window.addEventListener('storage', function (e) {
    if (e.key === 'premovale-session-request' && e.newValue) {
      var id = _sessionGet();
      if (id) {
        try {
          var req = JSON.parse(e.newValue);
          localStorage.setItem('premovale-session-response', JSON.stringify({
            reqId: req.reqId, userId: id, setor: localStorage.getItem(_SETOR_KEY) || ''
          }));
          localStorage.removeItem('premovale-session-response');
        } catch (_) { }
      }
    }
    if (e.key === 'premovale-logout-signal' && e.newValue) {
      _sessionClear();
      if (typeof stopSessionTimer === 'function') stopSessionTimer();
      var p = location.pathname;
      if (p.indexOf('login') === -1 && p.indexOf('index') === -1) {
        window.location.href = 'login.html';
      }
    }
  });
}

async function ensureSession() {
  setupSessionSync();
  var id = _sessionGet();
  if (id) return id;
  var inherited = await _requestSessionFromTabs(350);
  if (inherited && inherited.userId) {
    _sessionSet(inherited.userId, inherited.setor);
    return inherited.userId;
  }
  return null;
}

function broadcastLogout() {
  localStorage.setItem('premovale-logout-signal', String(Date.now()));
  localStorage.removeItem('premovale-logout-signal');
}

const SESSION_CONFIG = {
  requester: { bgTimeout: 60 * 60 * 1000, warnBefore: 3 * 60 * 1000 }, // 1h / aviso 3min
  attendant: { bgTimeout: 60 * 60 * 1000, warnBefore: 3 * 60 * 1000 }, // 1h / aviso 3min
  default: { bgTimeout: 60 * 60 * 1000, warnBefore: 3 * 60 * 1000 }, // 1h / aviso 3min
};

let _inacTimeout = SESSION_CONFIG.default.bgTimeout;   // limite de INATIVIDADE
let _inacWarnBefore = SESSION_CONFIG.default.warnBefore;
let _inacInterval = null;
let _inacWarning = false;
let _inacLastMark = 0;
const _LAST_ACTIVE_KEY = 'premovale-app-last-active';
const _ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];

function initSessionTimer(role) {
  const isAttendant = role === 'attendant' || role === 'admin' || role === 'superadmin';
  const cfg = isAttendant ? SESSION_CONFIG.attendant : SESSION_CONFIG.requester;
  _inacTimeout = cfg.bgTimeout;
  _inacWarnBefore = cfg.warnBefore;
  _sessMarkActive(true);
  _ACTIVITY_EVENTS.forEach(function (ev) { window.addEventListener(ev, _sessOnActivity, { passive: true }); });
  window.addEventListener('storage', _sessOnStorageActivity);
  clearInterval(_inacInterval);
  _inacInterval = setInterval(_sessCheck, 5000);
  // Monitor de versão (splash + número na navbar) — roda em toda página logada
  setTimeout(_iniciarMonitorVersao, 0);
}

function stopSessionTimer() {
  clearInterval(_inacInterval);
  _inacInterval = null;
  _ACTIVITY_EVENTS.forEach(function (ev) { window.removeEventListener(ev, _sessOnActivity, { passive: true }); });
  window.removeEventListener('storage', _sessOnStorageActivity);
  dismissSessionWarning();
  hideVisualTimer();
  _inacWarning = false;
}

// Carimbo de última atividade — compartilhado entre abas (presença do app inteiro)
function _sessMarkActive(force) {
  const now = Date.now();
  if (!force && now - _inacLastMark < 3000) return; // throttle: no máx. 1x/3s
  _inacLastMark = now;
  try { localStorage.setItem(_LAST_ACTIVE_KEY, String(now)); } catch (_) { }
  if (_inacWarning) { _inacWarning = false; dismissSessionWarning(); }
}

function _sessOnActivity() { _sessMarkActive(false); }

// Atividade em OUTRA aba (o carimbo compartilhado mudou) → mantém esta viva e some o aviso
function _sessOnStorageActivity(e) {
  if (e.key === _LAST_ACTIVE_KEY && e.newValue) {
    _inacLastMark = Date.now();
    if (_inacWarning) { _inacWarning = false; dismissSessionWarning(); }
  }
}

function _sessGetLastActive() {
  const v = parseInt(localStorage.getItem(_LAST_ACTIVE_KEY) || '0', 10);
  return v || Date.now();
}

function _sessCheck() {
  const idle = Date.now() - _sessGetLastActive();
  if (idle >= _inacTimeout) {
    triggerAfkLogout();
  } else if (idle >= _inacTimeout - _inacWarnBefore) {
    showAfkWarning();
  } else if (_inacWarning) {
    _inacWarning = false;
    dismissSessionWarning();
  }
}

function hideVisualTimer() {
  const el = document.getElementById('session-timer');
  if (el) el.style.display = 'none';
}

function showAfkWarning() {
  if (_inacWarning) return;
  _inacWarning = true;
  const overlay = document.createElement('div');
  overlay.id = 'afk-warning-overlay';
  overlay.innerHTML = `
    <div class="afk-warning-box">
      <div class="afk-warning-icon">⏰</div>
      <div class="afk-warning-title">Sessão expirando</div>
      <div class="afk-warning-text">
        Você está inativo há algum tempo.<br>
        Sua sessão encerrará em <strong id="afk-warn-mins"></strong>.
      </div>
      <div class="afk-warning-countdown" id="afk-countdown"></div>
      <button class="afk-warning-btn" onclick="_sessMarkActive(true)">
        <span style="display:inline-flex;align-items:center;gap:6px;"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg> Continuar conectado</span>
      </button>
    </div>`;
  document.body.appendChild(overlay);
  const warnMins = Math.round(_inacWarnBefore / 60000);
  const warnMinsEl = document.getElementById('afk-warn-mins');
  if (warnMinsEl) warnMinsEl.textContent = `${warnMins} minuto${warnMins > 1 ? 's' : ''}`;
  const countEl = document.getElementById('afk-countdown');
  const tick = function () {
    if (!document.getElementById('afk-countdown')) return;
    const idle = Date.now() - _sessGetLastActive();
    const restante = Math.max(0, Math.ceil((_inacTimeout - idle) / 1000));
    const m = Math.floor(restante / 60);
    const s = String(restante % 60).padStart(2, '0');
    if (countEl) { countEl.textContent = `${m}:${s}`; if (restante <= 60) countEl.style.color = '#ef4444'; }
  };
  tick();
  overlay.dataset.interval = setInterval(tick, 1000);
}

function dismissSessionWarning() {
  _inacWarning = false;
  const overlay = document.getElementById('afk-warning-overlay');
  if (!overlay) return;
  clearInterval(parseInt(overlay.dataset.interval));
  overlay.remove();
}

function triggerAfkLogout() {
  stopSessionTimer();
  saveSessionState();
  _sessionClear();
  try { localStorage.removeItem(_LAST_ACTIVE_KEY); } catch (_) { }
  localStorage.setItem('premovale-logout-reason', 'inatividade');
  if (typeof broadcastLogout === 'function') broadcastLogout();
  window.location.href = 'login.html?reason=inatividade';
}

function saveSessionState() {
  try {
    const state = {
      filter: typeof currentFilter !== 'undefined' ? currentFilter : 'all',
      viewMode: localStorage.getItem('chamados-view-mode') || 'cards',
    };
    localStorage.setItem('premovale-last-session', JSON.stringify(state));
  } catch (e) { }
}

function restoreSessionState() {
  try {
    const raw = localStorage.getItem('premovale-last-session');
    if (!raw) return;
    const state = JSON.parse(raw);
    // Restaurar filtro
    if (state.filter && typeof filterTickets === 'function') {
      const btn = document.querySelector(`[onclick*="filterTickets('${state.filter}')"]`);
      if (btn) btn.click();
      else if (typeof filterTickets === 'function') filterTickets(state.filter);
    }
    // viewMode já é restaurado pelo initDarkMode/applyViewMode via localStorage
    localStorage.removeItem('premovale-last-session');
  } catch (e) { }
}

// ══════════════════════════════
// DROPDOWN RAMAIS
// ══════════════════════════════
let _ramaisOpen = false;
let _ramaisListener = null;

function toggleRamaisDropdown() {
  const dd = document.getElementById('ramais-dropdown');
  if (!dd) return;
  _ramaisOpen = !_ramaisOpen;
  dd.style.display = _ramaisOpen ? 'block' : 'none';
  if (_ramaisOpen) {
    renderRamaisDropdown();
    // Fechar ao clicar fora
    setTimeout(() => {
      document.addEventListener('click', _closeRamaisOutside);
    }, 10);
  } else {
    document.removeEventListener('click', _closeRamaisOutside);
  }
}

function _closeRamaisOutside(e) {
  const wrapper = document.getElementById('ramais-wrapper');
  if (wrapper && !wrapper.contains(e.target)) {
    const dd = document.getElementById('ramais-dropdown');
    if (dd) dd.style.display = 'none';
    _ramaisOpen = false;
    document.removeEventListener('click', _closeRamaisOutside);
  }
}

async function renderRamaisDropdown() {
  const dd = document.getElementById('ramais-dropdown');
  if (!dd) return;

  dd.innerHTML = `
    <div class="ramais-search-wrap">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;color:var(--muted)"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
      <input type="text" id="ramais-search" class="ramais-search-input" placeholder="Buscar nome ou ramal..." oninput="filterRamais(this.value)" autofocus>
      <button onclick="exportRamaisXLS()" title="Exportar para Excel"
        style="flex-shrink:0;border:none;background:none;cursor:pointer;color:var(--muted);display:flex;align-items:center;padding:0 2px;transition:color 0.15s;"
        onmouseover="this.style.color='var(--accent)'" onmouseout="this.style.color='var(--muted)'">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
      </button>
    </div>
    <div id="ramais-list" class="ramais-list">
      <div style="padding:0.75rem;font-size:0.75rem;color:var(--muted);text-align:center;">Carregando...</div>
    </div>`;

  // Garantir que db está disponível
  if (typeof db === 'undefined') {
    document.getElementById('ramais-list').innerHTML =
      '<div style="padding:0.75rem;font-size:0.75rem;color:var(--muted);text-align:center;">Firebase não inicializado.</div>';
    return;
  }

  try {
    const snap = await db.collection('setores').get();

    // Coleção vazia — ainda não há setores cadastrados
    if (snap.empty) {
      document.getElementById('ramais-list').innerHTML =
        '<div style="padding:0.75rem;font-size:0.75rem;color:var(--muted);text-align:center;">Nenhum setor cadastrado ainda.</div>';
      return;
    }

    const setores = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(s => s.ativo !== false && (s.ramais || []).length > 0)
      .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));

    window._ramaisData = setores;
    renderRamaisList(setores);

  } catch (e) {
    console.error('[Premovale] Erro ao carregar ramais:', e?.code, e?.message);
    const list = document.getElementById('ramais-list');
    if (list) {
      const msg = e?.code === 'permission-denied'
        ? 'Sem permissão. Verifique as regras do Firestore.'
        : e?.code === 'unavailable'
          ? 'Sem conexão com o Firebase.'
          : 'Erro ao carregar ramais.';
      list.innerHTML = `<div style="padding:0.75rem;font-size:0.75rem;color:var(--muted);text-align:center;">${msg}</div>`;
    }
  }
}

function renderRamaisList(setores) {
  const list = document.getElementById('ramais-list');
  if (!list) return;

  if (setores.length === 0) {
    list.innerHTML = '<div style="padding:0.75rem;font-size:0.75rem;color:var(--muted);text-align:center;">Nenhum ramal encontrado.</div>';
    return;
  }

  list.innerHTML = setores.map(s => {
    const ramais = (s.ramais || []);
    if (ramais.length === 0) return '';
    return `
      <div class="ramais-setor-label">${s.nome}</div>
      ${ramais.map(r => `
        <div class="ramais-item">
          <span class="ramais-item-nome">${r.nome || '—'}</span>
          <span class="ramais-item-num">${r.ramal || '—'}</span>
        </div>`).join('')}`;
  }).join('');
}

function filterRamais(query) {
  if (!window._ramaisData) return;
  const q = query.toLowerCase().trim();

  if (!q) {
    renderRamaisList(window._ramaisData);
    return;
  }

  const filtered = window._ramaisData.map(s => ({
    ...s,
    ramais: (s.ramais || []).filter(r =>
      (r.nome || '').toLowerCase().includes(q) ||
      (r.ramal || '').toLowerCase().includes(q))
  })).filter(s => s.ramais.length > 0);

  renderRamaisList(filtered);
}

// ── Exportar ramais para XLS ───────────────────────────────────────────────
function exportRamaisXLS() {
  if (!window._ramaisData || !window._ramaisData.length) {
    showNotification('Nenhum ramal para exportar.', 'error');
    return;
  }

  // Montar linhas: Setor | Nome | Ramal
  const rows = [['Setor', 'Nome', 'Ramal']];
  window._ramaisData.forEach(s => {
    (s.ramais || []).forEach(r => {
      rows.push([s.nome || '—', r.nome || '—', r.ramal || '—']);
    });
  });

  // Criar workbook via SheetJS (disponível via CDN no projeto)
  try {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{ wch: 20 }, { wch: 30 }, { wch: 12 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Ramais');
    XLSX.writeFile(wb, 'ramais_premovale.xlsx');
    showNotification('Ramais exportados! ✅', 'success');
  } catch (e) {
    // Fallback: CSV se SheetJS não estiver disponível
    const csv = rows.map(r => r.join(';')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'ramais_premovale.csv'; a.click();
    URL.revokeObjectURL(url);
    showNotification('Exportado como CSV! ✅', 'success');
  }
}
// ── Módulos Pai — funções globais (usadas em todas as páginas) ──
function toggleModPai(id) {
  const isCollapsed = document.getElementById('chamados-sidebar')?.classList.contains('collapsed');
  if (isCollapsed) {
    _toggleModPaiFloat(id);
  } else {
    _openModPai(id);
  }
}

function _openModPai(id) {
  const btn = document.getElementById('mod-pai-' + id + '-btn');
  const submenu = document.getElementById('mod-pai-' + id + '-submenu');
  if (!btn || !submenu) return;
  const isOpen = submenu.classList.contains('open');
  document.querySelectorAll('.mod-pai-submenu').forEach(s => s.classList.remove('open'));
  document.querySelectorAll('.mod-pai-btn').forEach(b => b.classList.remove('open'));
  if (!isOpen) {
    submenu.classList.add('open');
    btn.classList.add('open');
  }
}

function _toggleModPaiFloat(id) {
  const btn = document.getElementById('mod-pai-' + id + '-btn');
  const submenu = document.getElementById('mod-pai-' + id + '-submenu');
  if (!btn || !submenu) return;
  const rect = btn.getBoundingClientRect();
  submenu.style.top = rect.top + 'px';
  const isOpen = submenu.classList.contains('open-float');
  document.querySelectorAll('.mod-pai-submenu').forEach(s => s.classList.remove('open-float'));
  if (!isOpen) submenu.classList.add('open-float');
}

function initModPai(activeSubmod) {
  // Navegação nova (módulos pai sem submenu): se não há submenus na página, não faz nada.
  if (!document.querySelector('.mod-pai-submenu')) return;
  // Fecha submenu ao clicar fora
  document.addEventListener('click', e => {
    if (!e.target.closest('.chamados-sidebar')) {
      document.querySelectorAll('.mod-pai-submenu').forEach(s => {
        s.classList.remove('open-float');
        s.classList.remove('open');
      });
      document.querySelectorAll('.mod-pai-btn').forEach(b => b.classList.remove('open'));
    }
  });
  // Determinar qual módulo pai abrir com base no submódulo ativo
  const comercialSubs = ['comercial'];
  const tiSubs = ['chamados', 'materiais', 'inventario', 'rotinas'];
  if (activeSubmod && comercialSubs.includes(activeSubmod)) {
    _openModPai('comercial');
  } else {
    _openModPai('ti');
  }
  // Marcar submódulo ativo
  if (activeSubmod) {
    const el = document.getElementById('sub-' + activeSubmod);
    if (el) el.classList.add('active');
  }
}
// ===== NAVEGAÇÃO POR MÓDULOS PAI (chrome compartilhado — passo 2) =====
// montarSubmodTabs(): monta a barra de abas dos submódulos de um módulo pai.
// aplicarSidebarPai(): marca o pai ativo na sidebar e mostra/esconde o Comercial por acesso.
// Usado por index, materiais, inventario, rotinas e comercial.

const NAV_MODULOS = {
  geral: {
    tabs: [
      { label: 'Painel', href: 'dashboard.html?modulo=geral', ic: 'painel', pagina: 'painel' },
    ]
  },
  ti: {
    tabs: [
      { label: 'Painel', href: 'dashboard.html?modulo=ti', ic: 'painel', pagina: 'painel' },
      { label: 'Chamados', href: 'index.html', ic: 'ticket', pagina: 'chamados', mod: 'chamados' },
      { label: 'Materiais', href: 'materiais.html', ic: 'package', pagina: 'materiais', mod: 'materiais' },
      { label: 'Inventário', href: 'inventario.html', ic: 'inventario', pagina: 'inventario', mod: 'inventario' },
      { label: 'Rotinas', href: 'rotinas.html', ic: 'rotinas', pagina: 'rotinas', mod: 'rotinas' },
      { label: 'Infraestrutura', href: 'infraestrutura.html', ic: 'server', pagina: 'infraestrutura', mod: 'infraestrutura' },
      { label: 'Roadmap', href: 'roadmap.html', ic: 'route', pagina: 'roadmap', adminOnly: true },
    ]
  },
  comercial: {
    tabs: [
      { label: 'Painel', href: 'dashboard.html?modulo=comercial', ic: 'painel', pagina: 'painel' },
      { label: 'Controle de Obras', href: 'comercial.html', ic: 'briefcase', pagina: 'comercial', mod: 'comercial' },
    ]
  },
};

const _NAV_TAB_ICONS = {
  painel: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2M13 17v2M13 11v2"/>',
  package: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7"/>',
  inventario: '<path d="M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z"/><path d="m7 16.5-4.74-2.85"/><path d="m7 16.5 5-3"/><path d="M7 16.5v5.17"/><path d="M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z"/><path d="m17 16.5-5-3"/><path d="m17 16.5 4.74-2.85"/><path d="M17 16.5v5.17"/><path d="M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z"/><path d="M12 8 7.26 5.15"/><path d="m12 8 4.74-2.85"/><path d="M12 13.5V8"/>',
  rotinas: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8M13 12h8M13 18h8"/>',
  server: '<rect width="20" height="8" x="2" y="2" rx="2" ry="2"/><rect width="20" height="8" x="2" y="14" rx="2" ry="2"/><line x1="6" x2="6.01" y1="6" y2="6"/><line x1="6" x2="6.01" y1="18" y2="18"/>',
  briefcase: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>',
  route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
};
function _navTabIco(n) {
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${_NAV_TAB_ICONS[n] || ''}</svg>`;
}
function _navAcessos(user) {
  // Super Admin acessa todo o sistema, sem exceção.
  if (user.isSuperAdmin) {
    return [...ACESSOS_POR_MODULO.ti, ...ACESSOS_POR_MODULO.comercial];
  }
  return user.acessos || ['chamados'];
}

function montarSubmodTabs(containerId, moduloAtivo, paginaAtiva, user) {
  const cont = document.getElementById(containerId);
  if (!cont || !NAV_MODULOS[moduloAtivo] || !user) return;
  const acessos = _navAcessos(user);
  // Painel (sem t.mod) sempre visível a quem tem o módulo; cada aba é liberada
  // individualmente pelo admin do módulo (allow-list). Super Admin vê tudo.
  // Abas adminOnly (ex.: Roadmap) só aparecem para o admin do módulo.
  const tabs = NAV_MODULOS[moduloAtivo].tabs.filter(t =>
    t.adminOnly ? isAdminDoModulo(user, moduloAtivo)
      : (!t.mod || user.isSuperAdmin || acessos.includes(t.mod)));
  cont.innerHTML = tabs.map(t =>
    `<a class="submod-tab${t.pagina === paginaAtiva ? ' ativo' : ''}" href="${t.href}">${_navTabIco(t.ic)}<span>${t.label}</span></a>`
  ).join('');
}

/* ── MÓDULOS PAI: fonte única de quem enxerga o quê ──────────────────────────
 * Modelo de acesso em 2 níveis:
 *   1) MÓDULO  (user.modulos = ['ti','comercial'])  -> concedido pelo Super Admin
 *                                                      na tela do usuário (Configurações)
 *   2) ABAS    (user.acessos = ['chamados', ...])   -> Super Admin; admin do T.I.
 *                                                      edita as abas do T.I.
 * Ganhar o módulo dá acesso apenas ao Painel; cada aba é liberada uma a uma.
 * Super Admin acessa TUDO, sem exceção.
 * Regra: função nova sem módulo pai natural entra no T.I.
 * ------------------------------------------------------------------------- */
// Obra em estado terminal/pausado: concluída, em espera ou cancelada.
// (fica no ui.js para dashboard/widgets, que não carregam o comercial.js)
function _obraFinalizada(o) { return !!(o && (o.concluida || o.emEspera || o.cancelada)); }

// ── Contador de obra em espera (dias corridos) ──────────────────────────────
function _diasCorridos(de, ate) { return Math.round((new Date(ate + 'T00:00:00') - new Date(de + 'T00:00:00')) / 86400000); }
function _fmtDiaMes(d) { const p = String(d).split('-'); return p.length === 3 ? p[2] + '/' + p[1] : d; }
function _esperaPulsa(obra) {
  if (!obra.emEspera || !obra.dataLembrete) return false;
  return obra.dataLembrete <= new Date().toISOString().slice(0, 10);
}
function _esperaContadorHTML(obra) {
  const hoje = new Date().toISOString().slice(0, 10);
  const _ico = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  const _pause = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>';
  if (obra.dataLembrete) {
    const dias = _diasCorridos(hoje, obra.dataLembrete);
    if (dias > 0) return `<span class="obra-esp-cont esp-normal">${_ico} Retomar em ${_fmtDiaMes(obra.dataLembrete)} · faltam ${dias} dia${dias > 1 ? 's' : ''}</span>`;
    if (dias === 0) return `<span class="obra-esp-cont esp-vencido">${_ico} Retomada hoje · ${_fmtDiaMes(obra.dataLembrete)}</span>`;
    const at = -dias;
    return `<span class="obra-esp-cont esp-vencido">${_ico} Retomada vencida há ${at} dia${at > 1 ? 's' : ''} · era ${_fmtDiaMes(obra.dataLembrete)}</span>`;
  }
  const desde = obra.emEsperaDesde || hoje;
  const d = Math.max(0, _diasCorridos(desde, hoje));
  return `<span class="obra-esp-cont esp-discreto">${_pause} ${d} dia${d !== 1 ? 's' : ''} em espera</span>`;
}


const MODULOS_PAI = ['ti', 'comercial'];

// Abas/permissões que pertencem a cada módulo pai (usado no fallback e no modal)
const ACESSOS_POR_MODULO = {
  ti: ['chamados', 'materiais', 'inventario', 'rotinas', 'infraestrutura', 'pub_comunicados'],
  comercial: ['comercial', 'adminComercial', 'atribuivelComercial'],
};

// Deriva os módulos a partir dos acessos antigos (retrocompatibilidade:
// usuários gravados antes do campo `modulos` continuam funcionando).
function _derivarModulos(user) {
  const ac = user.acessos || ['chamados'];
  const mods = [];
  if (user.isAdmin || ACESSOS_POR_MODULO.ti.some(k => ac.includes(k))) mods.push('ti');
  if (user.isAdminComercial || user.isComercial ||
    ACESSOS_POR_MODULO.comercial.some(k => ac.includes(k))) mods.push('comercial');
  return mods;
}

// Módulos pai que o usuário possui. Super Admin sempre tem todos.
function modulosDoUsuario(user) {
  if (!user) return [];
  if (user.isSuperAdmin) return [...MODULOS_PAI];
  if (Array.isArray(user.modulos)) return user.modulos.filter(m => MODULOS_PAI.includes(m));
  return _derivarModulos(user);
}

function temModulo(user, modulo) {
  return modulosDoUsuario(user).includes(modulo);
}

// Admin de um módulo (nomeado pelo Super Admin, gerencia as abas dos usuários)
function isAdminDoModulo(user, modulo) {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  if (modulo === 'ti') return !!user.isAdmin;
  if (modulo === 'comercial') return !!user.isAdminComercial;
  return false;
}

function aplicarSidebarPai(moduloAtivo, user) {
  if (!user) return;
  ['ti', 'comercial', 'geral'].forEach(m => {
    const el = document.getElementById('navpai-' + m);
    if (el) el.classList.toggle('active', m === moduloAtivo);
  });
  MODULOS_PAI.forEach(m => {
    const el = document.getElementById('navpai-' + m);
    if (el) el.style.display = temModulo(user, m) ? 'flex' : 'none';
  });
}

// ===== BOOTSTRAP DE NAVEGAÇÃO (passo 2) =====
// Lê data-modulo/data-pagina do <body> e monta sidebar/abas em qualquer página,
// sem precisar editar o init de cada uma. Resolve o usuário pela sessão.
function _navResolveUser() {
  try {
    const id = localStorage.getItem('chamados-current-user-id');
    if (id && typeof users !== 'undefined' && Array.isArray(users)) {
      const u = users.find(x => x.id === id);
      if (u) return u;
    }
  } catch (e) { }
  return (typeof currentUser !== 'undefined' && currentUser) || null;
}

function initNavPai() {
  try {
    const modulo = document.body.getAttribute('data-modulo');
    const pagina = document.body.getAttribute('data-pagina');
    if (!modulo) return;
    const run = (user) => {
      if (!user) return;
      if (typeof aplicarSidebarPai === 'function') aplicarSidebarPai(modulo, user);
      if (typeof montarSubmodTabs === 'function') montarSubmodTabs('submod-tabs', modulo, pagina, user);
    };
    const user = _navResolveUser();
    if (user) run(user);
    else if (typeof loadUsers === 'function') loadUsers().then(() => run(_navResolveUser())).catch(() => { });
  } catch (e) { console.error('[NavPai]', e); }
}

document.addEventListener('DOMContentLoaded', initNavPai);

/* ============================================================================
 * showConfirm() — modal de confirmação GLOBAL (substitui o confirm() nativo)
 * Autossuficiente: injeta o próprio CSS e DOM, funciona em qualquer página
 * que carregue ui.js, sem exigir HTML/CSS dedicado.
 *
 *   if (!await showConfirm('Excluir item', 'Esta ação não pode ser desfeita.',
 *                          { okText: 'Excluir', danger: true })) return;
 *
 * Regra do sistema: NUNCA usar confirm/alert/prompt nativos.
 * ========================================================================== */
let _pmConfirmResolve = null;

function _pmConfirmCSS() {
  if (document.getElementById('pm-confirm-style')) return;
  const st = document.createElement('style');
  st.id = 'pm-confirm-style';
  st.textContent = `
.pm-confirm-ov{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:1rem;opacity:0;transition:opacity .16s}
.pm-confirm-ov.show{opacity:1}
.pm-confirm-box{background:var(--surface,#fff);border:1px solid var(--border2,#e5e7eb);border-radius:14px;width:min(420px,94vw);box-shadow:0 24px 64px rgba(0,0,0,.28);transform:translateY(8px) scale(.99);transition:transform .16s}
.pm-confirm-ov.show .pm-confirm-box{transform:none}
.pm-confirm-title{font-family:var(--font-display,'Plus Jakarta Sans',sans-serif);font-size:.95rem;font-weight:800;color:var(--text,#111);padding:1.15rem 1.3rem .35rem}
.pm-confirm-msg{font-family:var(--font-display,'Plus Jakarta Sans',sans-serif);font-size:.85rem;line-height:1.55;color:var(--muted,#6b7280);padding:0 1.3rem 1rem;margin:0;white-space:pre-line}
.pm-confirm-foot{display:flex;justify-content:flex-end;gap:.5rem;padding:0 1.3rem 1.2rem}
.pm-confirm-btn{font-family:var(--font-display,'Plus Jakarta Sans',sans-serif);font-size:.82rem;font-weight:700;padding:.55rem 1.15rem;border-radius:8px;cursor:pointer;border:1px solid transparent;transition:background .15s,transform .12s;white-space:nowrap}
.pm-confirm-btn:active{transform:translateY(1px)}
.pm-confirm-cancel{background:var(--surface2,#f3f4f6);border-color:var(--border2,#e5e7eb);color:var(--text,#111)}
.pm-confirm-cancel:hover{background:var(--surface3,#e5e7eb)}
.pm-confirm-ok{background:var(--accent,#3b82f6);color:#fff}
.pm-confirm-ok:hover{filter:brightness(.94)}
.pm-confirm-ok.danger{background:#ef4444}
.pm-confirm-ok.danger:hover{background:#dc2626}
`;
  document.head.appendChild(st);
}

function showConfirm(title, message, opts) {
  opts = opts || {};
  _pmConfirmCSS();
  return new Promise(resolve => {
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      document.removeEventListener('keydown', onKey);
      ov.classList.remove('show');
      setTimeout(() => ov.remove(), 160);
      _pmConfirmResolve = null;
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') finish(false);
      else if (e.key === 'Enter') finish(true);
    };

    const ov = document.createElement('div');
    ov.className = 'pm-confirm-ov';
    ov.innerHTML =
      '<div class="pm-confirm-box" role="alertdialog" aria-modal="true">' +
      '<div class="pm-confirm-title"></div>' +
      '<p class="pm-confirm-msg"></p>' +
      '<div class="pm-confirm-foot">' +
      '<button type="button" class="pm-confirm-btn pm-confirm-cancel"></button>' +
      '<button type="button" class="pm-confirm-btn pm-confirm-ok"></button>' +
      '</div></div>';

    ov.querySelector('.pm-confirm-title').textContent = title || 'Confirmar';
    ov.querySelector('.pm-confirm-msg').textContent = message || '';
    const btnCancel = ov.querySelector('.pm-confirm-cancel');
    const btnOk = ov.querySelector('.pm-confirm-ok');
    btnCancel.textContent = opts.cancelText || 'Cancelar';
    btnOk.textContent = opts.okText || 'Confirmar';
    if (opts.danger) btnOk.classList.add('danger');

    btnCancel.addEventListener('click', () => finish(false));
    btnOk.addEventListener('click', () => finish(true));
    ov.addEventListener('mousedown', e => { if (e.target === ov) finish(false); });
    document.addEventListener('keydown', onKey);

    document.body.appendChild(ov);
    _pmConfirmResolve = finish;
    requestAnimationFrame(() => { ov.classList.add('show'); btnOk.focus(); });
  });
}

/* ============================================================================
 * ABAS POR MÓDULO — usadas na tela do usuário (Configurações) para liberar
 * cada aba. O cargo de admin é só o do T.I. (campo user.isAdmin), concedido
 * pelo Super Admin. O admin do Comercial não é mais editável pela interface.
 * ========================================================================== */
const ABAS_MODULO = {
  ti: [
    { key: 'chamados', label: 'Chamados' },
    { key: 'materiais', label: 'Materiais' },
    { key: 'inventario', label: 'Inventário' },
    { key: 'rotinas', label: 'Rotinas' },
    { key: 'infraestrutura', label: 'Infraestrutura' },
    { key: 'pub_comunicados', label: 'Publicar Comunicados' },
  ],
  comercial: [
    { key: 'comercial', label: 'Controle de Obras' },
    { key: 'atribuivelComercial', label: 'Atribuível' },
  ],
};

function nomeModulo(m) { return m === 'ti' ? 'T.I' : m === 'comercial' ? 'Comercial' : m; }


/* ══════════════════════════════════════════════════════════════════════════
   VERSÃO DO SISTEMA — splash de atualização + "Gestão · vX.Y.Z" na navbar
   ──────────────────────────────────────────────────────────────────────────
   • Impressão digital = hash SHA-256 do CONTEÚDO de cada arquivo. Não usa
     ETag: no GitHub Pages a ETag carrega a hora da publicação, que varia 1 s
     entre os servidores da CDN para o mesmo arquivo (subia versão sem deploy).
     force-cache → o que ESTE navegador está rodando; no-store → o servidor.
   • Splash: compara JS + CSS + HTML da página atual (rodando × servidor).
   • Número: Firestore config/versao = { versao: "x.y.z", buildId }. O primeiro
     Super Admin que acessa após um deploy (impressão global ≠ buildId) sobe o
     patch (1.1.0 → 1.1.1) numa transação. Mudanças até 15 min depois de uma
     subida (CDN ainda propagando) só atualizam o buildId: 1 deploy = 1 versão.
     A checagem completa roda no máx. 1x a cada 10 min por navegador.
     Para marcar um marco (1.2.0, 2.0.0), edite o campo versao no console.
   >>> Arquivo novo no sistema? Inclua em ARQUIVOS_BUILD abaixo.
   ══════════════════════════════════════════════════════════════════════════ */
const VERSAO_INICIAL = '1.1.0';
const VERSAO_JANELA_MS = 15 * 60 * 1000;    // mudanças após uma subida contam como o mesmo deploy
const VERSAO_CHECAGEM_MS = 10 * 60 * 1000;  // checagem completa (57 arquivos) no máx. 1x / 10 min
const ARQUIVOS_BUILD = [
  // JS (sync.js fica de fora: não é usado por nenhuma página)
  'app-shell', 'auth', 'comercial', 'comunicados', 'configuracoes', 'dashboard', 'detail',
  'firebase', 'forms', 'history', 'infra_cftv', 'infra_mapa', 'infra_tecnica', 'infraestrutura', 'init', 'inventario', 'materials',
  'materials_new', 'menu', 'roadmap', 'rotinas', 'state', 'tickets', 'ui', 'widgets',
].map(n => 'assets/js/' + n + '.js').concat([
  // CSS
  'auth', 'base', 'comercial', 'comments', 'comunicados', 'configuracoes', 'detail', 'history',
  'infra_mapa', 'infraestrutura', 'inventario', 'layout', 'materials_page', 'materials', 'menu', 'modals',
  'nav', 'responsive', 'roadmap', 'rotinas', 'tickets', 'users', 'widgets',
].map(n => 'assets/css/' + n + '.css')).concat([
  // Páginas
  'comercial', 'configuracoes', 'dashboard', 'index', 'infraestrutura', 'inventario',
  'login', 'materiais', 'menu', 'roadmap', 'rotinas',
].map(n => n + '.html'));

let _versaoAtual = null;
let _unsubVersao = null;
let _monitorVersaoOn = false;
let _buildRodando = null;          // impressão da página como carregada neste navegador
let _splashAtualizacaoAberto = false;
let _ultimaChecagemVersao = 0;

function _versaoUsuario() {
  if (typeof currentUser !== 'undefined' && currentUser) return currentUser;
  if (typeof configCurrentUser !== 'undefined' && configCurrentUser) return configCurrentUser;
  const id = typeof _sessionGet === 'function' ? _sessionGet() : null;
  return (typeof users !== 'undefined' && Array.isArray(users)) ? users.find(u => u.id === id) || null : null;
}

// Arquivos locais da página atual: <script src>, <link rel=stylesheet> e o próprio HTML
function _arquivosDaPagina() {
  const urls = [];
  document.querySelectorAll('script[src]').forEach(s => {
    if (/assets\/js\/[^?]+\.js(\?|$)/.test(s.getAttribute('src') || '')) urls.push(s.src.split('?')[0]);
  });
  document.querySelectorAll('link[rel="stylesheet"][href]').forEach(l => {
    if (/assets\/css\/[^?]+\.css(\?|$)/.test(l.getAttribute('href') || '')) urls.push(l.href.split('?')[0]);
  });
  urls.push(location.origin + location.pathname);
  return Array.from(new Set(urls)).sort();
}

// Hash curto do conteúdo (SHA-256; sem crypto.subtle, cai para FNV-1a)
async function _hashConteudo(buf) {
  if (window.crypto && crypto.subtle) {
    const h = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(h)).slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 0x811c9dc5; const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 0x01000193) >>> 0; }
  return 'f' + h.toString(16).padStart(8, '0');
}

// Hash do conteúdo de uma URL. modo 'cache' = o que está rodando; 'servidor' = atual
async function _hashDe(url, modo) {
  try {
    const r = await fetch(url, { cache: modo === 'servidor' ? 'no-store' : 'force-cache' });
    if (!r.ok) return 'x' + r.status;
    return await _hashConteudo(await r.arrayBuffer());
  } catch (e) {
    return null;
  }
}

async function _impressao(urls, modo) {
  if (!urls.length) return null;
  const tags = await Promise.all(urls.map(u => _hashDe(u, modo)));
  if (tags.some(t => t === null)) return null; // falha de rede: não decide nada
  return tags.join('|');
}

function _bumpPatch(v) {
  const p = String(v || VERSAO_INICIAL).split('.').map(n => parseInt(n, 10) || 0);
  while (p.length < 3) p.push(0);
  p[2] += 1;
  return p.slice(0, 3).join('.');
}

async function _iniciarMonitorVersao() {
  if (_monitorVersaoOn) return;
  const user = _versaoUsuario();
  if (!user || typeof db === 'undefined' || !db) return;
  _monitorVersaoOn = true;
  _versaoCSS();

  _buildRodando = await _impressao(_arquivosDaPagina(), 'cache');

  // Super Admin publica a versão quando detecta um deploy (transação: 1 incremento por deploy)
  let ultChecagem = 0;
  try { ultChecagem = parseInt(localStorage.getItem('versao-checagem') || '0', 10) || 0; } catch (e) { }
  if (user.isSuperAdmin && Date.now() - ultChecagem >= VERSAO_CHECAGEM_MS) {
    try { localStorage.setItem('versao-checagem', String(Date.now())); } catch (e) { }
    const global = await _impressao(ARQUIVOS_BUILD.map(a => new URL(a, location.href).href), 'servidor');
    if (global) {
      const ref = db.collection('config').doc('versao');
      try {
        await db.runTransaction(async tx => {
          const snap = await tx.get(ref);
          const d = snap.exists ? (snap.data() || {}) : null;
          if (d && d.buildId === global) return;
          // CDN ainda propagando o último deploy: só acompanha o buildId, sem subir o número
          const ultSubida = d && d.publicadoEm ? Date.parse(d.publicadoEm) || 0 : 0;
          if (d && d.impressao === 'conteudo' && Date.now() - ultSubida < VERSAO_JANELA_MS) {
            tx.update(ref, { buildId: global });
            return;
          }
          tx.set(ref, {
            versao: d ? _bumpPatch(d.versao) : VERSAO_INICIAL,
            buildId: global,
            impressao: 'conteudo',
            publicadoPor: user.username || '',
            publicadoEm: new Date().toISOString(),
          });
        });
      } catch (e) { console.error('[versao] publicar', e); }
    }
  }

  // Número na navbar + checagem quando a versão muda
  _unsubVersao = db.collection('config').doc('versao').onSnapshot(snap => {
    const d = snap.exists ? (snap.data() || {}) : {};
    _versaoAtual = d.versao || null;
    _mostrarVersaoNav();
    _checarDefasagem(true);
  }, e => console.error('[versao] listener', e));

  // Ao voltar para a aba, confere de novo (no máx. 1x por minuto)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') _checarDefasagem(false);
  });
}

async function _checarDefasagem(forcar) {
  if (_splashAtualizacaoAberto || !_buildRodando) return;
  const agora = Date.now();
  if (!forcar && agora - _ultimaChecagemVersao < 60000) return;
  _ultimaChecagemVersao = agora;
  const servidor = await _impressao(_arquivosDaPagina(), 'servidor');
  if (servidor && servidor !== _buildRodando) _mostrarSplashAtualizacao();
}

function _mostrarVersaoNav() {
  if (!_versaoAtual) return;
  document.querySelectorAll('.nav-title-main').forEach(el => {
    let tag = el.parentElement && el.parentElement.querySelector('.nav-versao');
    if (!tag) {
      tag = document.createElement('span');
      tag.className = 'nav-versao';
      tag.title = 'Versão do sistema';
      el.insertAdjacentElement('afterend', tag);
    }
    tag.textContent = '· v' + _versaoAtual;
  });
}

function _mostrarSplashAtualizacao() {
  if (_splashAtualizacaoAberto) return;
  _splashAtualizacaoAberto = true;
  _versaoCSS();
  const ov = document.createElement('div');
  ov.id = 'splash-atualizacao';
  ov.innerHTML = `
    <div class="splash-atz-card">
      <div class="splash-atz-icone">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>
          <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 21v-5h5"/></svg>
      </div>
      <h2 class="splash-atz-titulo">Nova versão disponível</h2>
      <p class="splash-atz-texto">O sistema foi atualizado.<br>Atualize para continuar.</p>
      ${_versaoAtual ? `<div class="splash-atz-versao">v${_versaoAtual}</div>` : ''}
      <button class="splash-atz-btn" id="splash-atz-btn" onclick="_atualizarAgora()">Atualizar agora</button>
    </div>`;
  document.body.appendChild(ov);
}

// Baixa de novo os arquivos da página (atualiza o cache do navegador) e recarrega.
// Sem isso, o reload poderia reaproveitar o cache antigo e o splash voltaria.
async function _atualizarAgora() {
  const btn = document.getElementById('splash-atz-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Atualizando…'; }
  try {
    await Promise.all(_arquivosDaPagina().map(u => fetch(u, { cache: 'reload' }).catch(() => null)));
  } catch (e) { }
  location.reload();
}

function _versaoCSS() {
  if (document.getElementById('versao-style')) return;
  const st = document.createElement('style');
  st.id = 'versao-style';
  st.textContent = `
.nav-versao{font-family:var(--font-mono);font-size:.68rem;font-weight:500;color:var(--muted);letter-spacing:0;margin-left:.35rem;opacity:.85;white-space:nowrap}
#splash-atualizacao{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:rgba(15,15,20,.72);backdrop-filter:blur(4px)}
.splash-atz-card{background:var(--surface,#fff);color:var(--text,#111);border:1px solid var(--border2,#e5e7eb);border-radius:16px;padding:2rem 2.25rem;max-width:360px;width:calc(100% - 2rem);text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.3);display:flex;flex-direction:column;align-items:center;gap:.6rem}
.splash-atz-icone{width:64px;height:64px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--accent,#d32f2f) 12%,transparent);color:var(--accent,#d32f2f);margin-bottom:.25rem}
.splash-atz-titulo{font-size:1.15rem;font-weight:800;margin:0}
.splash-atz-texto{font-size:.85rem;color:var(--muted,#6b7280);margin:0;line-height:1.5}
.splash-atz-versao{font-family:var(--font-mono);font-size:.75rem;color:var(--muted,#6b7280);background:var(--surface2,#f3f4f6);border-radius:999px;padding:.15rem .6rem}
.splash-atz-btn{margin-top:.6rem;width:100%;padding:.7rem 1rem;border:none;border-radius:10px;background:var(--accent,#d32f2f);color:#fff;font-weight:800;font-size:.9rem;font-family:var(--font-display);cursor:pointer}
.splash-atz-btn:disabled{opacity:.7;cursor:wait}`;
  document.head.appendChild(st);
}
