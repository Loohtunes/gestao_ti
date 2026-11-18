// ===== CONFIGURAÇÕES — Lógica das abas =====

let configCurrentUser = null;
let configEditingId = null;
let configUsersPage = 1;
const CONFIG_USERS_PER_PAGE = 30; // 10 por coluna × 3 colunas

// (A lista de módulos/abas vive em ui.js: MODULOS_PAI, ACESSOS_POR_MODULO e ABAS_MODULO —
//  fonte única, compartilhada com a navegação e a tela do usuário.)

// ── Inicializar ──
async function initConfiguracoes() {
  await loadUsers();
  const savedId = await ensureSession();
  if (!savedId) { window.location.href = 'index.html'; return; }
  const user = users.find(u => u.id === savedId);
  if (!user || (!user.isAdmin && !user.isSuperAdmin)) {
    window.location.href = 'menu.html'; return;
  }
  configCurrentUser = user;
  if (typeof initDarkMode === 'function') initDarkMode();
  if (typeof initSessionTimer === 'function') initSessionTimer(user.role);
  initConfigSidebar(user);

  // Preencher sidebar
  const avatar = document.getElementById('config-sidebar-avatar');
  if (avatar) avatar.textContent = user.username.charAt(0).toUpperCase();
  const nameEl = document.getElementById('config-sidebar-name');
  if (nameEl) nameEl.textContent = capitalizeName(user.username);
  const roleEl = document.getElementById('config-sidebar-role');
  if (roleEl) roleEl.innerHTML = getSectorBadge(user);

  // Firebase status
  const syncFab = document.getElementById('sync-fab-nav');
  if (syncFab) syncFab.style.display = user.isSuperAdmin ? 'inline-flex' : 'none';

  // Abas SLA / Servidores / Sistema — apenas SuperAdmin
  ['tab-sla', 'tab-servidores', 'tab-sistema'].forEach(id => {
    const t = document.getElementById(id);
    if (t) t.style.display = user.isSuperAdmin ? '' : 'none';
  });

  // Migração: grava o campo `modulos` para usuários antigos (derivado dos acessos).
  if (user.isSuperAdmin) _migrarModulosUsuarios();

  _uaCSS();
  _admCSS();

  openTab('usuarios');
}

// ── Abas ──
const _ABAS_SO_SA = ['sla', 'servidores', 'sistema'];

function openTab(tab) {
  // Abas SLA / Servidores / Sistema: só Super Admin
  if (_ABAS_SO_SA.includes(tab) && !configCurrentUser?.isSuperAdmin) return;

  document.querySelectorAll('.config-tab').forEach(t =>
    t.classList.toggle('active', t.dataset.tab === tab));
  document.querySelectorAll('.config-panel').forEach(p =>
    p.classList.toggle('active', p.id === 'panel-' + tab));

  if (tab === 'usuarios') renderConfigUsers();
  if (tab === 'setores') renderSetores();
  if (tab === 'templates') renderTemplates();
  if (tab === 'sla') renderSlaPanel();
  if (tab === 'servidores') renderServidoresAdmin();
  if (tab === 'sistema') renderFirebaseInfo();
}

// ── Ícones e cabeçalho de seção (abas do Super Admin) ──
const _ADM_ICO = {
  relogio: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/>',
  servidor: '<rect width="20" height="8" x="2" y="2" rx="2" ry="2"/><rect width="20" height="8" x="2" y="14" rx="2" ry="2"/><line x1="6" x2="6.01" y1="6" y2="6"/><line x1="6" x2="6.01" y1="18" y2="18"/>',
  disco: '<line x1="22" x2="2" y1="12" y2="12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><line x1="6" x2="6.01" y1="16" y2="16"/><line x1="10" x2="10.01" y1="16" y2="16"/>',
  lixo: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  mais: '<line x1="12" x2="12" y1="5" y2="19"/><line x1="5" x2="19" y1="12" y2="12"/>',
  salvar: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
  chama: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  banco: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
  frasco: '<path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/>',
  foguete: '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>',
  pessoas: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  link: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
};
function _admIco(nome, tam) {
  const t = tam || 14;
  return `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0">${_ADM_ICO[nome] || ''}</svg>`;
}
function _admEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function _admSecHead(ico, titulo, sub, acao) {
  return `
    <div class="adm-sec-head">
      <div>
        <div class="adm-sec-title">${_admIco(ico)} ${titulo}</div>
        ${sub ? `<div class="adm-sec-sub">${sub}</div>` : ''}
      </div>
      ${acao || ''}
    </div>`;
}

function _admCSS() {
  if (document.getElementById('adm-style')) return;
  const st = document.createElement('style');
  st.id = 'adm-style';
  st.textContent = `
.adm-sec{display:flex;flex-direction:column;gap:1rem;margin-bottom:2rem}
.adm-sec-head{display:flex;align-items:flex-end;justify-content:space-between;gap:1rem;flex-wrap:wrap;padding-bottom:.75rem;border-bottom:1px solid var(--border)}
.adm-sec-title{display:flex;align-items:center;gap:.5rem;font-size:.92rem;font-weight:800;color:var(--text)}
.adm-sec-sub{font-size:.72rem;font-family:var(--font-mono);color:var(--muted);margin-top:.2rem}
.adm-vazio{font-size:.78rem;font-family:var(--font-mono);color:var(--muted);padding:1.5rem;text-align:center;border:1px dashed var(--border2);border-radius:10px;grid-column:1/-1}
.adm-vazio-sm{font-size:.72rem;color:var(--muted)}
.adm-btn{display:inline-flex;align-items:center;gap:.4rem;padding:.45rem .9rem;border-radius:8px;font-size:.78rem;font-weight:700;font-family:var(--font-display);cursor:pointer;white-space:nowrap;text-decoration:none;transition:all .15s;border:1px solid transparent}
.adm-btn-pri{background:var(--accent);color:#fff}
.adm-btn-pri:hover{filter:brightness(1.08)}
.adm-btn-sec{background:var(--surface);color:var(--text);border-color:var(--border2)}
.adm-btn-sec:hover{border-color:var(--accent);color:var(--accent)}
.adm-icon-btn{display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:7px;border:1px solid transparent;background:transparent;color:var(--muted);cursor:pointer;transition:all .15s;flex-shrink:0}
.adm-icon-btn.adm-danger:hover{color:#ef4444;border-color:#ef444455;background:#ef444410}
.adm-novo{display:flex;gap:.5rem;align-items:center}
.adm-input{width:220px;height:36px;padding:.4rem .7rem;font-size:.8rem}
.adm-mono{font-family:var(--font-mono)}
/* SLA */
.adm-sla-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.75rem;max-width:900px}
.adm-sla-card{background:var(--surface);border:1px solid var(--border2);border-top:3px solid var(--sla-cor);border-radius:10px;padding:.85rem 1rem;display:flex;flex-direction:column;gap:.6rem}
.adm-sla-lbl{display:flex;align-items:center;gap:.45rem;font-size:.82rem;font-weight:700;color:var(--text)}
.adm-sla-val{display:flex;align-items:baseline;gap:.4rem}
.adm-sla-val span{font-size:.72rem;font-family:var(--font-mono);color:var(--muted)}
.adm-sla-input{width:80px;font-size:1.5rem;font-weight:800;font-family:var(--font-display);color:var(--text);background:transparent;border:none;border-bottom:2px solid var(--border2);padding:.1rem 0;outline:none;transition:border-color .15s}
.adm-sla-input:focus{border-bottom-color:var(--sla-cor)}
.adm-sla-input:disabled{opacity:.6}
/* Servidores */
.adm-srv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:1rem}
.adm-srv-card{background:var(--surface);border:1px solid var(--border2);border-radius:12px;padding:1rem;display:flex;flex-direction:column;gap:.85rem}
.adm-srv-head{display:flex;align-items:center;gap:.5rem}
.adm-srv-ico{display:flex;color:var(--accent)}
.adm-srv-nome{flex:1;min-width:0;font-size:.9rem;font-weight:800;font-family:var(--font-display);color:var(--text);background:transparent;border:1px solid transparent;border-radius:6px;padding:.25rem .45rem;outline:none;transition:all .15s}
.adm-srv-nome:hover{border-color:var(--border2)}
.adm-srv-nome:focus{border-color:var(--accent);background:var(--surface2)}
.adm-discos{display:flex;flex-wrap:wrap;gap:.4rem;min-height:28px;align-items:center}
.adm-disco{display:inline-flex;align-items:center;gap:.35rem;padding:.25rem .3rem .25rem .55rem;background:var(--surface2);border:1px solid var(--border2);border-radius:999px;font-size:.74rem;color:var(--text)}
.adm-disco b{font-family:var(--font-mono)}
.adm-disco span{color:var(--muted);font-family:var(--font-mono)}
.adm-disco-x{display:flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;border:none;background:transparent;color:var(--muted);cursor:pointer}
.adm-disco-x:hover{color:#ef4444;background:#ef444415}
.adm-disco-novo{display:flex;gap:.4rem;align-items:center;flex-wrap:wrap;padding-top:.75rem;border-top:1px dashed var(--border2)}
.adm-mini{height:32px;padding:0 .5rem;font-size:.76rem;font-family:var(--font-mono);background:var(--surface2);border:1px solid var(--border2);border-radius:7px;color:var(--text);outline:none}
.adm-mini:focus{border-color:var(--accent)}
.adm-mini-num{width:105px}
.adm-disco-novo .adm-btn{height:32px;padding:0 .75rem}
/* Sistema */
.adm-sis-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.75rem;max-width:900px}
.adm-sis-card{background:var(--surface);border:1px solid var(--border2);border-radius:10px;padding:.85rem 1rem;display:flex;flex-direction:column;gap:.45rem;min-width:0}
.adm-sis-lbl{display:flex;align-items:center;gap:.35rem;font-size:.65rem;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
.adm-sis-val{display:flex;align-items:center;gap:.5rem;font-size:.9rem;font-weight:700;color:var(--text);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.adm-sis-val .config-firebase-dot{margin:0;flex-shrink:0}
.adm-amb{display:inline-flex;align-items:center;gap:.35rem;font-size:.75rem;font-weight:700;padding:.2rem .55rem;border-radius:999px}
.adm-amb.dev{background:#f59e0b18;color:#d97706;border:1px solid #f59e0b55}
.adm-amb.prod{background:#22c55e18;color:#16a34a;border:1px solid #22c55e55}
@media (max-width:900px){
  .adm-sla-grid,.adm-sis-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .adm-input{width:100%}
  .adm-novo{width:100%}
}`;
  document.head.appendChild(st);
}

// ── Gerenciamento de Servidores (SuperAdmin) ──
let _adminServidores = [];

async function loadServidoresAdmin() {
  try {
    const snap = await db.collection('rotinas_config').doc('servidores').get();
    _adminServidores = snap.exists ? (snap.data().lista || []) : [];
  } catch (e) { _adminServidores = []; }
}

function renderServidoresAdmin() {
  const el = document.getElementById('panel-servidores');
  if (!el) return;
  el.innerHTML = `
    <div class="adm-sec">
      ${_admSecHead('servidor', 'Servidores monitorados', 'Usados no checklist de Rotinas',
    `<div class="adm-novo">
          <input type="text" id="new-srv-nome" class="form-input adm-input" placeholder="Nome do servidor"
            onkeydown="if(event.key==='Enter')addServidorAdmin()">
          <button class="adm-btn adm-btn-pri" onclick="addServidorAdmin()">${_admIco('mais', 13)} Adicionar</button>
        </div>`)}
      <div id="admin-servidores-list" class="adm-srv-grid">
        <div class="adm-vazio">Carregando…</div>
      </div>
    </div>`;
  loadServidoresAdmin().then(renderServidoresAdminList);
}

function renderServidoresAdminList() {
  const el = document.getElementById('admin-servidores-list');
  if (!el) return;
  if (!_adminServidores.length) {
    el.innerHTML = '<div class="adm-vazio">Nenhum servidor cadastrado.</div>';
    return;
  }
  const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l => l + ':');
  el.innerHTML = _adminServidores.map(s => {
    const discos = s.discos || [];
    return `
    <div class="adm-srv-card">
      <div class="adm-srv-head">
        <span class="adm-srv-ico">${_admIco('servidor', 15)}</span>
        <input id="srv-edit-nome-${s.id}" value="${_admEsc(s.nome || '')}" class="adm-srv-nome" title="Clique para renomear"
          onblur="saveServidorNome('${s.id}')" onkeydown="if(event.key==='Enter')this.blur()">
        <button class="adm-icon-btn adm-danger" onclick="removeServidorAdmin('${s.id}')" title="Remover servidor">${_admIco('lixo', 14)}</button>
      </div>
      <div class="adm-discos">
        ${discos.length ? discos.map(d => `
          <span class="adm-disco">
            ${_admIco('disco', 12)}
            <b>${_admEsc(d.nome || '')}</b>
            <span>${d.total} ${d.unidade || 'GB'}</span>
            <button class="adm-disco-x" onclick="removeDiscoAdmin('${s.id}','${d.id}')" title="Remover disco">${_admIco('x', 11)}</button>
          </span>`).join('') : '<span class="adm-vazio-sm">Nenhum disco cadastrado.</span>'}
      </div>
      <div class="adm-disco-novo">
        <select id="new-disco-nome-${s.id}" class="adm-mini">
          ${letras.map(l => `<option value="${l}"${l === 'C:' ? ' selected' : ''}>${l}</option>`).join('')}
        </select>
        <input type="number" min="1" placeholder="Capacidade" id="new-disco-total-${s.id}" class="adm-mini adm-mini-num">
        <select id="new-disco-unidade-${s.id}" class="adm-mini">
          <option value="GB">GB</option>
          <option value="TB">TB</option>
        </select>
        <button class="adm-btn adm-btn-sec" onclick="addDiscoAdmin('${s.id}')">${_admIco('mais', 12)} Disco</button>
      </div>
    </div>`;
  }).join('');
}

async function saveServidorNome(id) {
  const el = document.getElementById(`srv-edit-nome-${id}`);
  if (!el) return;
  const nome = el.value.trim();
  if (!nome) return;
  const srv = _adminServidores.find(s => s.id === id);
  if (srv && srv.nome !== nome) {
    srv.nome = nome;
    await db.collection('rotinas_config').doc('servidores').set({ lista: _adminServidores });
    showConfigNotification('Nome atualizado! ✅', 'success');
  }
}

async function addDiscoAdmin(srvId) {
  const nome = document.getElementById(`new-disco-nome-${srvId}`)?.value.trim();
  const total = parseFloat(document.getElementById(`new-disco-total-${srvId}`)?.value) || 0;
  const unidade = document.getElementById(`new-disco-unidade-${srvId}`)?.value || 'GB';
  if (!nome || !total) { showConfigNotification('Preencha nome e capacidade do disco.', 'error'); return; }
  const srv = _adminServidores.find(s => s.id === srvId);
  if (!srv) return;
  if (!srv.discos) srv.discos = [];
  srv.discos.push({ id: 'disco' + Date.now(), nome, total, unidade });
  await db.collection('rotinas_config').doc('servidores').set({ lista: _adminServidores });
  document.getElementById(`new-disco-total-${srvId}`).value = '';
  renderServidoresAdminList();
  showConfigNotification('Disco adicionado! ✅', 'success');
}

async function removeDiscoAdmin(srvId, discoId) {
  const srv = _adminServidores.find(s => s.id === srvId);
  if (!srv) return;
  srv.discos = (srv.discos || []).filter(d => d.id !== discoId);
  await db.collection('rotinas_config').doc('servidores').set({ lista: _adminServidores });
  renderServidoresAdminList();
  showConfigNotification('Disco removido.', 'success');
}

async function addServidorAdmin() {
  const nome = document.getElementById('new-srv-nome')?.value.trim();
  if (!nome) { showConfigNotification('Informe o nome do servidor.', 'error'); return; }
  _adminServidores.push({ id: 'srv' + Date.now(), nome, discos: [] });
  await db.collection('rotinas_config').doc('servidores').set({ lista: _adminServidores });
  document.getElementById('new-srv-nome').value = '';
  renderServidoresAdminList();
  showConfigNotification('Servidor adicionado! ✅', 'success');
}

async function removeServidorAdmin(id) {
  if (!await showConfirm('Remover servidor', 'Remover este servidor e todos os seus discos?', { okText: 'Remover', danger: true })) return;
  _adminServidores = _adminServidores.filter(s => s.id !== id);
  await db.collection('rotinas_config').doc('servidores').set({ lista: _adminServidores });
  renderServidoresAdminList();
  showConfigNotification('Servidor removido.', 'success');
}

// ══════════════════════════════
// ABA SLA
// ══════════════════════════════
const SLA_DEFAULTS = {
  urgent: { label: 'Urgente', color: '#ef4444', hours: 2, icon: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" x2="12" y1="9" y2="13"/><line x1="12" x2="12.01" y1="17" y2="17"/></svg>' },
  high: { label: 'Alta', color: '#ff7b00', hours: 4, icon: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ff7b00" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>' },
  medium: { label: 'Média', color: '#f59e0b', hours: 8, icon: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>' },
  low: { label: 'Baixa', color: '#22c55e', hours: 24, icon: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m16 12-4-4-4 4"/><path d="M12 16V8"/></svg>' },
};

async function renderSlaPanel() {
  const panel = document.getElementById('panel-sla');
  if (!panel) return;
  const isSuperAdmin = !!configCurrentUser?.isSuperAdmin;

  // Carregar config atual do Firestore (ou usar defaults)
  let slaConfig = {};
  try {
    const doc = await db.collection('config').doc('sla').get();
    slaConfig = doc.exists ? doc.data() : {};
  } catch (e) { slaConfig = {}; }

  const cards = Object.entries(SLA_DEFAULTS).map(([key, def]) => {
    const hours = (slaConfig[key] || {}).hours ?? def.hours;
    return `
      <div class="adm-sla-card" style="--sla-cor:${def.color}">
        <div class="adm-sla-lbl">${def.icon} ${def.label}</div>
        <div class="adm-sla-val">
          <input type="number" id="sla-input-${key}" class="adm-sla-input" value="${hours}" min="1" max="720" ${isSuperAdmin ? '' : 'disabled'}>
          <span>horas</span>
        </div>
      </div>`;
  }).join('');

  panel.innerHTML = `
    <div class="adm-sec">
      ${_admSecHead('relogio', 'Tempos por prioridade', 'Prazo de resolução dos chamados',
    isSuperAdmin ? `<button class="adm-btn adm-btn-pri" onclick="saveSlaConfig()">${_admIco('salvar', 13)} Salvar</button>` : '')}
      <div class="adm-sla-grid">${cards}</div>
    </div>
    <div class="adm-sec">
      ${_admSecHead('doc', 'Justificativas de estouro', 'Chamados que passaram do prazo')}
      <div id="sla-justificativas-list"><div class="adm-vazio">Carregando…</div></div>
    </div>`;

  await renderSlaJustificativas();
}

// Estado de paginação das justificativas
let _slaJustPage = 1;
const _SLA_JUST_PER_PAGE = 6; // 2 colunas x 3 linhas
let _slaJustDocs = [];

async function renderSlaJustificativas() {
  const container = document.getElementById('sla-justificativas-list');
  if (!container) return;
  try {
    // Busca sem orderBy para compatibilidade com registros antigos (campo createdAt)
    // e novos (campo data) — ordenação feita no cliente
    const snap = await db.collection('sla_justificativas').limit(100).get();

    if (snap.empty) {
      container.innerHTML = `<div class="sla-empty">Nenhum estouro registrado.</div>`;
      return;
    }

    _slaJustDocs = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => {
        // Suporta campo 'data' (novo) e 'createdAt' (antigo)
        const da = a.data || a.createdAt || '';
        const db_ = b.data || b.createdAt || '';
        return db_.localeCompare(da);
      });

    _slaJustPage = 1;
    _renderSlaJustPage(container);
  } catch (e) {
    console.error('[SLA] Erro ao carregar justificativas:', e);
    container.innerHTML = `<div class="sla-empty">Erro ao carregar justificativas.</div>`;
  }
}

function _renderSlaJustPage(container) {
  const total = _slaJustDocs.length;
  const totalPages = Math.max(1, Math.ceil(total / _SLA_JUST_PER_PAGE));
  if (_slaJustPage > totalPages) _slaJustPage = totalPages;

  const start = (_slaJustPage - 1) * _SLA_JUST_PER_PAGE;
  const paged = _slaJustDocs.slice(start, start + _SLA_JUST_PER_PAGE);

  const cards = paged.map(j => {
    const dt = j.data ? new Date(j.data).toLocaleString('pt-BR', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
    }) : '—';
    const def = SLA_DEFAULTS[j.priority] || {};
    const tipo = j.tipo === 'sobrevida' ? 'Sobrevida'
      : j.tipo === 'escalacao_admin' ? 'Escalação'
        : j.tipo === 'bloqueio_superadmin' ? 'Bloqueio'
          : j.tipo === 'vencimento_admin' ? 'SLA Admin'
            : 'SLA';
    return `
      <div class="sla-just-card">
        <div class="sla-just-header">
          <span class="sla-just-ticket">#${j.ticketNumber || j.ticketNum || j.ticketId || '—'}</span>
          <span class="sla-just-prio" style="color:${def.color || 'var(--muted)'};">${def.label || j.priority || '—'}</span>
          <span class="sla-just-tipo">${tipo}</span>
          <span class="sla-just-date">${dt}</span>
        </div>
        <div class="sla-just-atendente">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
          </svg>
          ${j.responsavel || j.attendantName || '—'}
        </div>
        <div class="sla-just-text">"${_admEsc(j.justificativa || '')}"</div>
      </div>`;
  }).join('');

  const hasPrev = _slaJustPage > 1;
  const hasNext = _slaJustPage < totalPages;
  const pagination = totalPages > 1 ? `
    <div class="sla-just-pagination">
      <button class="sla-just-page-btn" onclick="_slaJustGoTo(${_slaJustPage - 1})" ${hasPrev ? '' : 'disabled'}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
      </button>
      <span class="sla-just-page-info">${start + 1}–${Math.min(start + _SLA_JUST_PER_PAGE, total)} de ${total}</span>
      <button class="sla-just-page-btn" onclick="_slaJustGoTo(${_slaJustPage + 1})" ${hasNext ? '' : 'disabled'}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
      </button>
    </div>` : '';

  container.innerHTML = `<div class="sla-just-grid">${cards}</div>${pagination}`;
}

function _slaJustGoTo(page) {
  const container = document.getElementById('sla-justificativas-list');
  if (!container) return;
  _slaJustPage = page;
  _renderSlaJustPage(container);
}

async function saveSlaConfig() {
  const config = {};
  let valid = true;
  Object.keys(SLA_DEFAULTS).forEach(key => {
    const val = parseInt(document.getElementById(`sla-input-${key}`)?.value);
    if (!val || val < 1) { valid = false; return; }
    config[key] = { hours: val };
  });

  if (!valid) { showConfigNotification('Informe tempos válidos (mín. 1h).', 'error'); return; }

  try {
    await db.collection('config').doc('sla').set(config);
    showConfigNotification('Configuração de SLA salva! ✅', 'success');
  } catch (e) {
    showConfigNotification('Erro ao salvar configuração.', 'error');
  }
}

// ══════════════════════════════
// ABA SETORES
// ══════════════════════════════
let _setorEditingId = null;
let _setores = [];

async function renderSetores() {
  const panel = document.getElementById('panel-setores');
  if (!panel) return;

  const canManage = currentUser?.isAdmin || currentUser?.isSuperAdmin;

  panel.innerHTML = `
    <div class="config-users-header">
      <div class="config-users-title">Setores Cadastrados</div>
      ${canManage ? `<button class="config-new-user-btn" onclick="openSetorForm()">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" x2="12" y1="5" y2="19"/><line x1="5" x2="19" y1="12" y2="12"/></svg>
        Novo Setor
      </button>` : ''}
    </div>
    <div id="setores-list" style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;align-items:start;"></div>
    <div id="setores-pagination" style="margin-top:0.75rem;"></div>
  `;

  try {
    const snap = await db.collection('setores').get();
    _setores = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
    renderSetoresList(canManage);
  } catch (e) {
    document.getElementById('setores-list').innerHTML =
      '<div style="color:var(--muted);font-size:0.8rem;">Erro ao carregar setores.</div>';
  }
}

const SETORES_PER_PAGE = 6; // 3 por coluna × 2 colunas
let _setoresPage = 1;

function renderSetoresList(canManage) {
  const container = document.getElementById('setores-list');
  const pagEl = document.getElementById('setores-pagination');
  if (!container) return;

  if (_setores.length === 0) {
    container.innerHTML = `<div style="grid-column:1/-1;color:var(--muted);font-size:0.82rem;padding:1rem 0;">Nenhum setor cadastrado ainda.</div>`;
    if (pagEl) pagEl.innerHTML = '';
    return;
  }

  const totalPages = Math.ceil(_setores.length / SETORES_PER_PAGE);
  if (_setoresPage > totalPages) _setoresPage = 1;
  const start = (_setoresPage - 1) * SETORES_PER_PAGE;
  const paged = _setores.slice(start, start + SETORES_PER_PAGE);

  const RAMAIS_VISIVEIS = 3; // máx de ramais visíveis no card

  container.innerHTML = paged.map(s => {
    const ramais = [...(s.ramais || [])].sort((a, b) =>
      (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));

    const ramaisVisiveis = ramais.slice(0, RAMAIS_VISIVEIS);
    const temMais = ramais.length > RAMAIS_VISIVEIS;

    const ramalRow = r => `
      <div style="display:flex;align-items:center;gap:0.5rem;font-size:0.72rem;color:var(--muted);font-family:var(--font-mono);">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.99 15a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.92 4h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 11.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 18v-.08z"/></svg>
        <span style="flex:1">${r.nome}</span>
        <span style="font-weight:700;color:var(--text)">${r.ramal}</span>
      </div>`;

    const ramaisHtml = ramaisVisiveis.length
      ? ramaisVisiveis.map(ramalRow).join('')
      : `<div style="font-size:0.7rem;color:var(--muted);">Sem ramais cadastrados</div>`;

    const verMaisBtn = temMais ? `
      <button onclick="openSetorDetail('${s.id}')" class="setor-ver-mais">
        +${ramais.length - RAMAIS_VISIVEIS} ver todos
      </button>` : '';

    const badgeAtivo = s.ativo === false
      ? `<span class="setor-badge setor-badge--inativo">Inativo</span>`
      : `<span class="setor-badge setor-badge--ativo">Ativo</span>`;

    return `
      <div class="setor-card${s.ativo === false ? ' setor-card--inactive' : ''}" onclick="openSetorDetail('${s.id}')" style="cursor:pointer;">
        <div class="setor-card-header">
          <div style="display:flex;align-items:center;gap:0.5rem;flex:1;min-width:0;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;color:var(--accent)"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/></svg>
            <span class="setor-card-nome">${s.nome}</span>
            ${badgeAtivo}
          </div>
          ${canManage ? `
          <div style="display:flex;gap:0.25rem;flex-shrink:0;" onclick="event.stopPropagation()">
            <button class="config-user-edit-btn" onclick="openSetorForm('${s.id}')" title="Editar setor">✎</button>
            <button class="config-user-del-btn" onclick="toggleSetorAtivo('${s.id}', ${s.ativo !== false})" title="${s.ativo === false ? 'Ativar' : 'Desativar'} setor" style="${s.ativo === false ? 'border-color:#16a34a;color:#16a34a;' : ''}">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" x2="12" y1="2" y2="12"/></svg>
            </button>
          </div>` : ''}
        </div>
        <div class="setor-card-body">
          ${s.responsavel ? `
          <div style="display:flex;align-items:center;gap:0.4rem;font-size:0.75rem;color:var(--muted);margin-bottom:0.5rem;">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            <strong style="color:var(--text)">${s.responsavel}</strong>
          </div>` : ''}
          <div class="setor-ramais-list">${ramaisHtml}</div>
          ${verMaisBtn}
        </div>
      </div>`;
  }).join('');

  // Paginação
  if (pagEl) {
    if (totalPages <= 1) { pagEl.innerHTML = ''; return; }
    const prev = _setoresPage > 1;
    const next = _setoresPage < totalPages;
    pagEl.innerHTML = `
      <div class="config-users-pagination">
        <span class="config-page-info">${start + 1}–${Math.min(start + SETORES_PER_PAGE, _setores.length)} de ${_setores.length} setores</span>
        <div class="config-page-btns">
          <button class="config-page-btn" onclick="changeSetoresPage(${_setoresPage - 1})" ${!prev ? 'disabled' : ''}>‹</button>
          ${Array.from({ length: totalPages }, (_, i) => `
            <button class="config-page-btn ${i + 1 === _setoresPage ? 'active' : ''}" onclick="changeSetoresPage(${i + 1})">${i + 1}</button>`).join('')}
          <button class="config-page-btn" onclick="changeSetoresPage(${_setoresPage + 1})" ${!next ? 'disabled' : ''}>›</button>
        </div>
      </div>`;
  }
}

function changeSetoresPage(page) {
  const totalPages = Math.ceil(_setores.length / SETORES_PER_PAGE);
  if (page < 1 || page > totalPages) return;
  _setoresPage = page;
  renderSetoresList(configCurrentUser?.isAdmin || configCurrentUser?.isSuperAdmin);
}

// ── Modal de detalhe do Setor ──────────────────────────────────────────────
function openSetorDetail(id) {
  const s = _setores.find(x => x.id === id);
  if (!s) return;
  const ramais = [...(s.ramais || [])].sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));

  document.getElementById('setor-detail-title').textContent = s.nome;
  document.getElementById('setor-detail-body').innerHTML = `
    <div style="display:flex;flex-direction:column;gap:0;">
      ${s.responsavel ? `
      <div style="display:flex;align-items:center;gap:0.75rem;padding:0.75rem 0;border-bottom:0.5px solid var(--border);">
        <div style="width:32px;height:32px;border-radius:8px;background:var(--surface2);border:1px solid var(--border2);display:flex;align-items:center;justify-content:center;flex-shrink:0;color:var(--accent);">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        </div>
        <div>
          <div style="font-size:0.68rem;font-family:var(--font-mono);color:var(--muted);text-transform:uppercase;letter-spacing:0.06em;">Responsável</div>
          <div style="font-size:0.9rem;font-weight:700;color:var(--text);">${s.responsavel}</div>
        </div>
      </div>` : ''}
      <div style="padding:0.75rem 0;">
        <div style="font-size:0.68rem;font-family:var(--font-mono);color:var(--muted);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:0.5rem;">
          Ramais (${ramais.length})
        </div>
        ${ramais.length ? `
        <div style="display:flex;flex-direction:column;gap:0.3rem;max-height:360px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--border2) transparent;">
          ${ramais.map(r => `
          <div style="display:flex;align-items:center;gap:0.75rem;padding:0.4rem 0.6rem;background:var(--surface2);border-radius:7px;font-size:0.78rem;">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;color:var(--accent)"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.99 15a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.92 4h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 11.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 18v-.08z"/></svg>
            <span style="flex:1;color:var(--text);font-weight:500;">${r.nome}</span>
            <span style="font-family:var(--font-mono);font-weight:700;color:var(--accent);">${r.ramal}</span>
          </div>`).join('')}
        </div>` : `<div style="font-size:0.78rem;color:var(--muted);">Nenhum ramal cadastrado.</div>`}
      </div>
    </div>`;

  document.getElementById('setor-detail-modal').classList.add('open');
}

function closeSetorDetail() {
  document.getElementById('setor-detail-modal').classList.remove('open');
}

// ── Dirty check modal setor ────────────────────────────────────────────────
let _setorFormDirty = false;

function _watchSetorForm() {
  ['setor-nome-input', 'setor-responsavel-input', 'setor-ativo-input'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', () => { _setorFormDirty = true; });
    if (el && el.type !== 'checkbox') el.addEventListener('input', () => { _setorFormDirty = true; });
  });
  // Ramais
  const container = document.getElementById('setor-ramais-container');
  if (container) {
    const obs = new MutationObserver(() => { _setorFormDirty = true; });
    obs.observe(container, { childList: true, subtree: true, characterData: true });
  }
}

function tryCloseSetorForm() {
  if (_setorFormDirty) {
    document.getElementById('setor-discard-warning').classList.add('open');
  } else {
    closeSetorForm();
  }
}

function closeSetorDiscardWarning() {
  document.getElementById('setor-discard-warning').classList.remove('open');
}

function confirmSetorDiscard() {
  closeSetorDiscardWarning();
  closeSetorForm();
}

function openSetorForm(id = null) {
  _setorEditingId = id;
  _setorFormDirty = false;
  const title = id ? 'Editar Setor' : 'Novo Setor';
  document.getElementById('setor-form-title').textContent = title;

  const setor = id ? _setores.find(s => s.id === id) : null;

  document.getElementById('setor-nome-input').value = setor?.nome || '';
  document.getElementById('setor-responsavel-input').value = setor?.responsavel || '';
  document.getElementById('setor-ativo-input').checked = setor ? setor.ativo !== false : true;

  // Montar ramais
  const container = document.getElementById('setor-ramais-container');
  container.innerHTML = '';
  const ramais = setor?.ramais || [];
  if (ramais.length === 0) addRamalRow();
  else ramais.forEach(r => addRamalRow(r.nome, r.ramal));

  document.getElementById('setor-form-modal').classList.add('open');
  const overlay = document.getElementById('setor-form-modal');
  overlay.onclick = (e) => { if (e.target === overlay) tryCloseSetorForm(); };
  setTimeout(_watchSetorForm, 100);
}

function closeSetorForm() {
  document.getElementById('setor-form-modal').classList.remove('open');
  _setorEditingId = null;
  _setorFormDirty = false;
}

function addRamalRow(nome = '', ramal = '') {
  const container = document.getElementById('setor-ramais-container');
  const row = document.createElement('div');
  row.className = 'setor-ramal-row';
  row.innerHTML = `
    <input type="text" class="form-input setor-ramal-nome" placeholder="Nome da pessoa" value="${nome}" style="flex:1;">
    <input type="text" class="form-input setor-ramal-num"  placeholder="Ramal" value="${ramal}" style="width:90px;">
    <button type="button" class="config-user-del-btn" onclick="this.parentElement.remove()" title="Remover ramal" style="flex-shrink:0;">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" x2="6" y1="6" y2="18"/><line x1="6" x2="18" y1="6" y2="18"/></svg>
    </button>`;
  container.appendChild(row);
}

async function saveSetor() {
  const nome = document.getElementById('setor-nome-input').value.trim();
  const responsavel = document.getElementById('setor-responsavel-input').value.trim();
  const ativo = document.getElementById('setor-ativo-input').checked;

  if (!nome) { showConfigNotification('Informe o nome do setor.', 'error'); return; }

  // Coletar ramais
  const ramais = [];
  document.querySelectorAll('.setor-ramal-row').forEach(row => {
    const n = row.querySelector('.setor-ramal-nome').value.trim();
    const r = row.querySelector('.setor-ramal-num').value.trim();
    if (n || r) ramais.push({ nome: n, ramal: r });
  });

  const data = { nome, responsavel, ramais, ativo, updatedAt: new Date().toISOString() };

  try {
    if (_setorEditingId) {
      await db.collection('setores').doc(_setorEditingId).update(data);
      showConfigNotification('Setor atualizado! ✅', 'success');
    } else {
      data.createdAt = new Date().toISOString();
      await db.collection('setores').add(data);
      showConfigNotification('Setor criado! ✅', 'success');
    }
    closeSetorForm();
    renderSetores();
  } catch (e) {
    showConfigNotification('Erro ao salvar setor.', 'error');
  }
}

async function toggleSetorAtivo(id, currentAtivo) {
  const acao = currentAtivo ? 'desativar' : 'ativar';
  if (!await showConfirm('Alterar setor', `Deseja ${acao} este setor?`, { okText: 'Confirmar' })) return;
  try {
    await db.collection('setores').doc(id).update({ ativo: !currentAtivo });
    showConfigNotification(`Setor ${currentAtivo ? 'desativado' : 'ativado'}! ✅`, 'success');
    renderSetores();
  } catch (e) {
    showConfigNotification('Erro ao atualizar setor.', 'error');
  }
}

// ══════════════════════════════
let _configUserSearch = '';

function filterConfigUsers(q) {
  _configUserSearch = (q || '').toLowerCase().trim();
  configUsersPage = 1;
  renderConfigUsers();
}

// ABA USUÁRIOS
// ══════════════════════════════
function renderConfigUsers() {
  showUserList();
  const container = document.getElementById('config-user-list');
  const paginationEl = document.getElementById('config-users-pagination');
  if (!container) return;

  // Filtrar por busca
  const filtered = _configUserSearch
    ? users.filter(u =>
      (u.nome || '').toLowerCase().includes(_configUserSearch) ||
      (u.username || '').toLowerCase().includes(_configUserSearch) ||
      (u.setor || '').toLowerCase().includes(_configUserSearch) ||
      (u.email || '').toLowerCase().includes(_configUserSearch))
    : users;

  // Ordenar alfabeticamente
  const sorted = [...filtered].sort((a, b) =>
    a.username.localeCompare(b.username, 'pt-BR', { sensitivity: 'base' })
  );

  const total = sorted.length;
  const totalPages = Math.ceil(total / CONFIG_USERS_PER_PAGE);
  if (configUsersPage > totalPages) configUsersPage = 1;

  const start = (configUsersPage - 1) * CONFIG_USERS_PER_PAGE;
  const page = sorted.slice(start, start + CONFIG_USERS_PER_PAGE);

  if (!total) {
    container.innerHTML = '<div style="color:var(--muted);font-size:0.82rem;padding:1rem;grid-column:span 2;">Nenhum usuário cadastrado.</div>';
    if (paginationEl) paginationEl.innerHTML = '';
    return;
  }

  container.innerHTML = page.map(u => {
    const role = u.isSuperAdmin ? 'Super Admin' : u.isAdmin ? 'Admin' : u.role === 'attendant' ? 'Atendente' : 'Solicitante';
    const meta = [u.nome ? '@' + u.username : null, u.setor, role].filter(Boolean).join(' · ');
    const superBadge = u.isSuperAdmin ? '<span class="config-user-badge super">★</span>' : '';
    const adminBadge = !u.isSuperAdmin && u.isAdmin ? '<span class="config-user-badge admin">Admin</span>' : '';
    const vipBadge = u.isVip ? '<span class="config-user-badge vip">⭐</span>' : '';
    const canEdit = configCurrentUser.isSuperAdmin || (!u.isSuperAdmin && configCurrentUser.isAdmin);
    const canRemove = configCurrentUser.isSuperAdmin && !u.isSuperAdmin;
    return `
      <div class="config-user-card${canEdit ? ' ua-clicavel' : ''}"${canEdit ? ` onclick="openConfigEditUser('${u.id}')" title="Abrir usuário"` : ''}>
        <div class="config-user-avatar">${(u.nome || u.username).charAt(0).toUpperCase()}</div>
        <div class="config-user-info">
          <div class="config-user-name-row">
            <span class="config-user-name">${capitalizeName(u.nome || u.username)}</span>
            <span class="config-user-badges-inline">${superBadge}${adminBadge}${vipBadge}</span>
          </div>
          <div class="config-user-meta">${meta}</div>
        </div>
        <div class="config-user-actions">
          ${canRemove ? `<button class="config-user-del-btn" title="Remover usuário" onclick="event.stopPropagation();removeUser('${u.id}')">✕</button>` : ''}
        </div>
      </div>`;
  }).join('');

  // Paginação
  if (paginationEl) {
    if (totalPages <= 1) { paginationEl.innerHTML = ''; return; }
    const pages = Array.from({ length: totalPages }, (_, i) => i + 1);
    paginationEl.innerHTML = `
      <span class="config-page-info">${total} usuários</span>
      <div class="config-page-btns">
        <button class="config-page-btn" onclick="changeConfigPage(${configUsersPage - 1})"
          ${configUsersPage === 1 ? 'disabled' : ''}>‹</button>
        ${pages.map(p => `
          <button class="config-page-btn ${p === configUsersPage ? 'active' : ''}"
            onclick="changeConfigPage(${p})">${p}</button>`).join('')}
        <button class="config-page-btn" onclick="changeConfigPage(${configUsersPage + 1})"
          ${configUsersPage === totalPages ? 'disabled' : ''}>›</button>
      </div>`;
  }
}

function changeConfigPage(page) {
  const filtered = _configUserSearch
    ? users.filter(u =>
      (u.nome || '').toLowerCase().includes(_configUserSearch) ||
      (u.username || '').toLowerCase().includes(_configUserSearch) ||
      (u.setor || '').toLowerCase().includes(_configUserSearch))
    : users;
  const totalPages = Math.ceil(filtered.length / CONFIG_USERS_PER_PAGE);
  if (page < 1 || page > totalPages) return;
  configUsersPage = page;
  renderConfigUsers();
}

function showUserList() {
  document.getElementById('config-user-form-modal').classList.remove('open');
  configEditingId = null;
}

function closeConfigUserForm() {
  document.getElementById('config-user-form-modal').classList.remove('open');
  configEditingId = null;
  resetConfigUserForm();
}

function showNewUserForm() {
  configEditingId = null;
  resetConfigUserForm();
  document.getElementById('config-form-title').textContent = 'Novo Usuário';
  document.getElementById('config-user-pass-input').placeholder = 'Senha (obrigatória)';
  toggleConfigAdminCheckbox();
  _uaIniciar(null);
  document.getElementById('config-user-form-modal').classList.add('open');
}

function openConfigEditUser(userId) {
  const user = users.find(u => u.id === userId);
  if (!user) return;
  if (user.isSuperAdmin && !configCurrentUser.isSuperAdmin) {
    showNotification('Apenas o Super Admin pode editar esta conta.', 'error');
    return;
  }
  configEditingId = userId;
  document.getElementById('config-form-title').textContent = 'Editar Usuário';
  document.getElementById('config-user-name-input').value = user.username;
  document.getElementById('config-user-nome-input').value = user.nome || '';
  document.getElementById('config-user-pass-input').value = '';
  document.getElementById('config-user-pass-input').placeholder = 'Deixe vazio para manter a senha atual';
  document.getElementById('config-user-role-input').value = user.role;
  // (admin do T.I. é concedido na coluna Acessos desta tela — só Super Admin)
  document.getElementById('config-user-email-input').value = user.email || '';
  document.getElementById('config-user-whatsapp-input').value = user.whatsapp || '';
  document.getElementById('config-user-setor-input').value = user.setor || '';
  const hasAnydesk = !!user.anydesk;
  document.getElementById(hasAnydesk ? 'config-anydesk-yes' : 'config-anydesk-no').checked = true;
  document.getElementById('config-user-anydesk-input').value = user.anydesk || '';
  document.getElementById('config-user-anydesk-input').style.display = hasAnydesk ? 'block' : 'none';
  const vipInput = document.getElementById('config-user-vip-input');
  if (vipInput) vipInput.checked = !!user.isVip;
  // SuperAdmin: bloquear campos imutáveis
  const isSA = !!user.isSuperAdmin;
  const lockFields = ['config-user-name-input', 'config-user-role-input', 'config-user-setor-input', 'config-user-vip-input'];
  lockFields.forEach(id => { const el = document.getElementById(id); if (el) { el.disabled = isSA; el.style.opacity = isSA ? '0.5' : ''; el.title = isSA ? 'Campo imutável para SuperAdmin' : ''; } });
  // Aviso visual
  const notice = document.getElementById('superadmin-lock-notice');
  if (notice) notice.style.display = isSA ? 'flex' : 'none';
  toggleConfigAdminCheckbox();
  _uaIniciar(user);
  document.getElementById('config-user-form-modal').classList.add('open');
}

function resetConfigUserForm() {
  ['config-user-nome-input', 'config-user-name-input', 'config-user-pass-input', 'config-user-email-input',
    'config-user-whatsapp-input', 'config-user-anydesk-input'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
  document.getElementById('config-user-role-input').value = 'requester';
  document.getElementById('config-user-setor-input').value = '';
  document.getElementById('config-anydesk-no').checked = true;
  document.getElementById('config-user-anydesk-input').style.display = 'none';
  const vipInput = document.getElementById('config-user-vip-input');
  if (vipInput) vipInput.checked = false;
}

function toggleConfigAdminCheckbox() {
  const vipGroup = document.getElementById('config-user-vip-group');
  // (grupo 'admin' removido no P3 — admin do T.I. é concedido na coluna Acessos)
  if (vipGroup) vipGroup.style.display = configCurrentUser.isSuperAdmin ? 'flex' : 'none';
}

function toggleConfigAnydeskInput() {
  const hasAnydesk = document.getElementById('config-anydesk-yes').checked;
  const input = document.getElementById('config-user-anydesk-input');
  input.style.display = hasAnydesk ? 'block' : 'none';
  if (!hasAnydesk) input.value = '';
}

function _acessosPadraoPorSetor(setor) {
  const mapa = {
    'T.I': ['chamados', 'materiais', 'inventario', 'rotinas', 'infraestrutura'],
    'TI': ['chamados', 'materiais', 'inventario', 'rotinas', 'infraestrutura'],
    'Comercial': ['comercial'],
    'Engenharia': ['chamados'],
  };
  return mapa[setor] || ['chamados'];
}

async function saveConfigUser() {
  const name = document.getElementById('config-user-name-input').value.trim();
  const nome = document.getElementById('config-user-nome-input').value.trim();
  const passRaw = document.getElementById('config-user-pass-input').value.trim();
  const role = document.getElementById('config-user-role-input').value;
  const email = document.getElementById('config-user-email-input').value.trim();
  const whatsapp = document.getElementById('config-user-whatsapp-input').value.trim();
  const setor = document.getElementById('config-user-setor-input').value;
  const hasAnydesk = document.getElementById('config-anydesk-yes').checked;
  const anydesk = hasAnydesk ? document.getElementById('config-user-anydesk-input').value.trim() : '';
  const isVip = configCurrentUser.isSuperAdmin ? (document.getElementById('config-user-vip-input')?.checked || false) : false;

  if (!name) { showNotification('Preencha o nome de usuário', 'error'); return; }
  if (!configEditingId && !passRaw) { showNotification('Preencha a senha para criar o usuário', 'error'); return; }
  if (hasAnydesk && !anydesk) { showNotification('Digite o ID do AnyDesk ou selecione "Não tenho AnyDesk"', 'error'); return; }

  if (configEditingId) {
    const dup = users.find(u => u.username === name && u.id !== configEditingId);
    if (dup) { showNotification('Esse nome de usuário já existe!', 'error'); return; }
    const idx = users.findIndex(u => u.id === configEditingId);
    if (idx !== -1) {
      const user = users[idx];
      const wasSuperAdmin = user.isSuperAdmin;
      const finalPass = passRaw ? await hashPassword(passRaw) : user.password;

      if (wasSuperAdmin) {
        // SuperAdmin: imutável — só atualiza senha, email, whatsapp, anydesk
        users[idx] = { ...user, password: finalPass, email, whatsapp, anydesk };
      } else {
        // Dados + acessos do rascunho (respeitando o que quem edita pode mudar)
        users[idx] = { ...user, username: name, password: finalPass, role, email, whatsapp, anydesk, setor, isVip, ..._uaPatchFinal(user) };
      }
    }
    if (idx !== -1 && users[idx]) users[idx].nome = nome;
    saveUsers();
    showUserList();
    resetConfigUserForm();
    renderConfigUsers();
    showConfigNotification('Usuário atualizado! ✅', 'success');
  } else {
    if (users.find(u => u.username === name)) { showNotification('Esse nome de usuário já existe!', 'error'); return; }
    const hashedPass = await hashPassword(passRaw);
    users.push({ id: Date.now().toString(), username: name, password: hashedPass, role, isAdmin: false, isSuperAdmin: false, email, whatsapp, anydesk, setor, isVip, nome, ..._uaPatchFinal(null) });
    saveUsers();
    showUserList();
    resetConfigUserForm();
    renderConfigUsers();
    showConfigNotification('Usuário criado! ✅', 'success');
  }
}

// ══════════════════════════════
// TELA DO USUÁRIO — ACESSOS
// ══════════════════════════════
// Rascunho dos acessos do usuário aberto. Só vai para o Firestore no "Salvar".
// Regras: Super Admin concede módulos, abas e Admin do T.I.; o admin do T.I.
// edita só as abas do T.I.; ninguém altera os próprios acessos; o Super Admin
// é intocável. O admin do Comercial não é editado aqui (fica como está).
let _ua = null;

function _uaIniciar(alvo) {
  if (alvo) {
    _ua = {
      alvo,
      modulos: modulosDoUsuario(alvo),
      acessos: [...(alvo.acessos || ['chamados'])],
      isAdmin: !!alvo.isAdmin,
    };
  } else {
    const padrao = _acessosPadraoPorSetor(document.getElementById('config-user-setor-input')?.value || '');
    _ua = { alvo: null, modulos: _uaModulosDe(padrao), acessos: [...padrao], isAdmin: false };
  }
  renderUserAcessos();
}

function _uaModulosDe(acessos) {
  return MODULOS_PAI.filter(m => (ACESSOS_POR_MODULO[m] || []).some(k => acessos.includes(k)));
}

function _uaTravado() {
  if (!_ua) return 'sem';
  if (_ua.alvo?.isSuperAdmin) return 'sa';
  if (_ua.alvo && _ua.alvo.id === configCurrentUser?.id) return 'self';
  return '';
}
function _uaPodeModulo() { return !_uaTravado() && !!configCurrentUser?.isSuperAdmin; }
function _uaPodeAbas(m) {
  if (_uaTravado()) return false;
  return !!configCurrentUser?.isSuperAdmin || (m === 'ti' && !!configCurrentUser?.isAdmin);
}
function _uaPodeAdmin() { return !_uaTravado() && !!configCurrentUser?.isSuperAdmin; }

function renderUserAcessos() {
  const el = document.getElementById('config-user-acessos');
  if (!el || !_ua) return;
  const trava = _uaTravado();
  const ehSA = trava === 'sa';
  const aviso = ehSA ? 'Super Admin acessa todo o sistema.'
    : trava === 'self' ? 'Você não pode alterar os próprios acessos.'
      : !configCurrentUser?.isSuperAdmin ? 'Você edita só as abas do T.I.' : '';

  const blocos = MODULOS_PAI.map(m => {
    const on = ehSA || _ua.modulos.includes(m);
    const podeMod = _uaPodeModulo();
    const podeAbas = _uaPodeAbas(m);
    const chips = (ABAS_MODULO[m] || []).map(a => {
      const ativo = ehSA || _ua.acessos.includes(a.key);
      return `<label class="ua-chip ${ativo ? 'on' : ''} ${podeAbas ? '' : 'lock'}">
        <input type="checkbox" ${ativo ? 'checked' : ''} ${podeAbas ? '' : 'disabled'}
          onchange="uaToggleAba('${m}','${a.key}',this.checked)"><span>${a.label}</span></label>`;
    }).join('');
    const admin = m === 'ti' ? (() => {
      const ativo = ehSA || _ua.isAdmin;
      const pode = _uaPodeAdmin();
      return `<label class="ua-chip adm ${ativo ? 'on' : ''} ${pode ? '' : 'lock'}" title="${pode ? '' : 'Somente o Super Admin define admins'}">
        <input type="checkbox" ${ativo ? 'checked' : ''} ${pode ? '' : 'disabled'}
          onchange="uaToggleAdmin(this.checked)"><span>Admin do T.I.</span></label>`;
    })() : '';
    return `
      <div class="ua-mod ${on ? 'on' : ''}">
        <div class="ua-mod-head">
          <span class="ua-mod-nome">${_moduloIco(m)} ${_moduloNome(m)}</span>
          <label class="access-toggle" title="${podeMod ? '' : 'Somente o Super Admin concede módulos'}">
            <input type="checkbox" ${on ? 'checked' : ''} ${podeMod ? '' : 'disabled'}
              onchange="uaToggleModulo('${m}',this.checked)">
            <span class="access-toggle-slider"></span>
          </label>
        </div>
        ${on ? `<div class="ua-chips">${chips}${admin}</div>` : '<div class="ua-off">Sem acesso</div>'}
      </div>`;
  }).join('');

  const podePadrao = MODULOS_PAI.some(m => _uaPodeAbas(m)) || _uaPodeModulo();
  el.innerHTML = `
    ${aviso ? `<div class="ua-aviso">${aviso}</div>` : ''}
    <div class="ua-mods">${blocos}</div>
    ${podePadrao ? `<button type="button" class="ua-padrao" onclick="uaAplicarPadrao()">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>
      Aplicar padrão do setor</button>` : ''}`;
}

function uaToggleModulo(m, on) {
  if (!_uaPodeModulo()) return;
  if (on) {
    if (!_ua.modulos.includes(m)) _ua.modulos.push(m);
  } else {
    _ua.modulos = _ua.modulos.filter(x => x !== m);
    // Revogar o módulo remove as abas e o cargo de admin dele (sem permissões órfãs)
    const doModulo = ACESSOS_POR_MODULO[m] || [];
    _ua.acessos = _ua.acessos.filter(a => !doModulo.includes(a));
    if (m === 'ti') _ua.isAdmin = false;
  }
  renderUserAcessos();
}

function uaToggleAba(m, chave, on) {
  if (!_uaPodeAbas(m)) return;
  if (on && !_ua.acessos.includes(chave)) _ua.acessos.push(chave);
  if (!on) _ua.acessos = _ua.acessos.filter(a => a !== chave);
  renderUserAcessos();
}

function uaToggleAdmin(on) {
  if (!_uaPodeAdmin()) return;
  _ua.isAdmin = !!on;
  renderUserAcessos();
}

// Aplica o padrão do setor selecionado — só no que quem edita pode mudar
function uaAplicarPadrao() {
  if (!_ua) return;
  const setor = document.getElementById('config-user-setor-input')?.value || '';
  const padrao = _acessosPadraoPorSetor(setor);
  const modsPadrao = _uaModulosDe(padrao);
  MODULOS_PAI.forEach(m => {
    if (_uaPodeModulo()) {
      if (modsPadrao.includes(m) && !_ua.modulos.includes(m)) _ua.modulos.push(m);
      if (!modsPadrao.includes(m) && _ua.modulos.includes(m)) {
        _ua.modulos = _ua.modulos.filter(x => x !== m);
        _ua.acessos = _ua.acessos.filter(a => !(ACESSOS_POR_MODULO[m] || []).includes(a));
        if (m === 'ti') _ua.isAdmin = false;
      }
    }
    if (_uaPodeAbas(m) && (_ua.modulos.includes(m) || !_uaPodeModulo())) {
      const abas = (ABAS_MODULO[m] || []).map(a => a.key);
      _ua.acessos = _ua.acessos.filter(a => !abas.includes(a)).concat(padrao.filter(a => abas.includes(a)));
    }
  });
  renderUserAcessos();
  showConfigNotification(`Padrão do setor ${setor || 'geral'} aplicado.`, 'success');
}

// Campos de acesso a gravar no usuário, conforme a permissão de quem edita.
// alvo = usuário original (edição) ou null (novo usuário).
function _uaPatchFinal(alvo) {
  if (!_ua || _uaTravado()) return {};
  const tiKeys = (ABAS_MODULO.ti || []).map(a => a.key);
  if (configCurrentUser?.isSuperAdmin) {
    const patch = { modulos: [..._ua.modulos], acessos: [..._ua.acessos], isAdmin: _ua.isAdmin && _ua.modulos.includes('ti') };
    // Comercial revogado: o admin do Comercial sai junto
    if (alvo && !_ua.modulos.includes('comercial')) patch.isAdminComercial = false;
    return patch;
  }
  // Admin do T.I.: só as abas do T.I.; o resto do usuário fica como estava
  const base = alvo ? (alvo.acessos || ['chamados']) : [];
  if (alvo && !temModulo(alvo, 'ti')) return {};
  return { acessos: base.filter(a => !tiKeys.includes(a)).concat(_ua.acessos.filter(a => tiKeys.includes(a))) };
}

function _uaCSS() {
  if (document.getElementById('ua-style')) return;
  const st = document.createElement('style');
  st.id = 'ua-style';
  st.textContent = `
.config-user-card.ua-clicavel{cursor:pointer}
.ua-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:1.5rem;align-items:start}
.ua-dados{display:flex;flex-direction:column;gap:1rem;min-width:0}
.ua-acessos{display:flex;flex-direction:column;gap:.75rem;min-width:0;padding-left:1.5rem;border-left:1px solid var(--border)}
.ua-sec-title{font-size:.7rem;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.1em;color:var(--muted);font-weight:700}
.ua-aviso{font-size:.75rem;color:#92400e;background:#fef3c7;border:1px solid #f59e0b;border-radius:8px;padding:.5rem .75rem}
body.dark-mode .ua-aviso{background:#f59e0b18;color:#fbbf24}
.ua-mods{display:flex;flex-direction:column;gap:.6rem}
.ua-mod{border:1px solid var(--border2);border-radius:10px;padding:.7rem .8rem;background:var(--surface2);display:flex;flex-direction:column;gap:.6rem}
.ua-mod.on{background:var(--surface)}
.ua-mod-head{display:flex;align-items:center;justify-content:space-between;gap:.75rem}
.ua-mod-nome{display:inline-flex;align-items:center;gap:6px;font-size:.85rem;font-weight:700;color:var(--text)}
.ua-off{font-size:.72rem;font-family:var(--font-mono);color:var(--muted)}
.ua-chips{display:flex;flex-wrap:wrap;gap:.35rem}
.ua-chip{display:inline-flex;align-items:center;cursor:pointer;user-select:none;position:relative}
.ua-chip input{position:absolute;opacity:0;width:0;height:0}
.ua-chip span{font-size:.72rem;font-weight:600;padding:.3rem .6rem;border-radius:999px;border:1px solid var(--border2);background:var(--surface2);color:var(--muted);transition:all .13s}
.ua-chip:hover span{border-color:var(--accent)}
.ua-chip.on span{background:var(--accent);border-color:var(--accent);color:#fff}
.ua-chip.adm.on span{background:#f59e0b;border-color:#f59e0b}
.ua-chip.lock{cursor:not-allowed;opacity:.55}
.ua-chip.lock:hover span{border-color:var(--border2)}
.ua-padrao{align-self:flex-start;display:inline-flex;align-items:center;gap:.4rem;font-size:.74rem;font-weight:600;padding:.4rem .75rem;border-radius:8px;border:1px solid var(--border2);background:var(--surface);color:var(--text);cursor:pointer;transition:all .15s}
.ua-padrao:hover{border-color:var(--accent);color:var(--accent)}
@media (max-width:820px){
  .ua-grid{grid-template-columns:1fr}
  .ua-acessos{padding-left:0;border-left:none;padding-top:1rem;border-top:1px solid var(--border)}
}`;
  document.head.appendChild(st);
}

function _moduloNome(m) { return m === 'ti' ? 'T.I' : m === 'comercial' ? 'Comercial' : m; }
function _moduloIco(m) {
  const ic = m === 'ti'
    ? '<rect width="18" height="12" x="3" y="4" rx="2"/><path d="M8 20h8M12 16v4"/>'
    : '<rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>';
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;vertical-align:middle">${ic}</svg>`;
}

// ══════════════════════════════
// ABA SISTEMA (Firebase)
// ══════════════════════════════
let _cfgFbUnsub = null;  // um único monitor de conexão, reaproveitado entre aberturas da aba
let _cfgFbOnline = null;

function renderFirebaseInfo() {
  const panel = document.getElementById('panel-sistema');
  if (!panel) return;
  const projectId = _isTestEnv ? 'chamados-dev-1650a' : 'chamados-p';
  const consoleUrl = `https://console.firebase.google.com/project/${projectId}/firestore`;
  const amb = _isTestEnv
    ? `<span class="adm-amb dev">${_admIco('frasco', 13)} Desenvolvimento</span>`
    : `<span class="adm-amb prod">${_admIco('foguete', 13)} Produção</span>`;

  panel.innerHTML = `
    <div class="adm-sec">
      ${_admSecHead('chama', 'Firebase', 'Conexão e ambiente do sistema',
    `<a href="${consoleUrl}" target="_blank" rel="noopener" class="adm-btn adm-btn-sec">${_admIco('link', 13)} Abrir console</a>`)}
      <div class="adm-sis-grid">
        <div class="adm-sis-card">
          <div class="adm-sis-lbl">Conexão</div>
          <div class="adm-sis-val"><span class="config-firebase-dot" id="config-fb-dot"></span><span id="config-fb-status">Verificando…</span></div>
        </div>
        <div class="adm-sis-card">
          <div class="adm-sis-lbl">${_admIco('banco', 12)} Projeto</div>
          <div class="adm-sis-val adm-mono">${projectId}</div>
        </div>
        <div class="adm-sis-card">
          <div class="adm-sis-lbl">Ambiente</div>
          <div class="adm-sis-val">${amb}</div>
        </div>
        <div class="adm-sis-card">
          <div class="adm-sis-lbl">${_admIco('pessoas', 12)} Usuários</div>
          <div class="adm-sis-val adm-mono">${users.length}</div>
        </div>
      </div>
    </div>`;

  // Monitorar status — mesmo sinal do monitor global (metadados do Firestore).
  // Cria o monitor só uma vez; ao reabrir a aba, reaproveita o último estado.
  if (_cfgFbOnline !== null) updateConfigFirebase(_cfgFbOnline);
  if (!_cfgFbUnsub) {
    _cfgFbUnsub = db.collection('users').limit(1).onSnapshot(
      { includeMetadataChanges: true },
      snap => { _cfgFbOnline = !snap.metadata.fromCache; updateConfigFirebase(_cfgFbOnline); },
      () => { _cfgFbOnline = false; updateConfigFirebase(false); }
    );
  }
}

function updateConfigFirebase(online) {
  const statusEl = document.getElementById('config-fb-status');
  const dotEl = document.getElementById('config-fb-dot');
  if (statusEl) statusEl.textContent = online ? 'Conectado' : 'Sem conexão';
  if (dotEl) {
    dotEl.className = 'config-firebase-dot ' + (online ? 'online' : 'offline');
  }
  // Atualizar status global também
  if (typeof updateFirebaseStatus === 'function') updateFirebaseStatus(online);
}

// ── Notificação ──
function showConfigNotification(msg, type) {
  const el = document.createElement('div');
  el.textContent = msg;
  el.style.cssText = `position:fixed;bottom:1.5rem;right:1.5rem;z-index:9999;
    padding:0.7rem 1.2rem;border-radius:10px;font-size:0.82rem;font-weight:700;
    font-family:var(--font-display);box-shadow:0 4px 16px rgba(0,0,0,0.15);
    background:${type === 'success' ? '#16a34a' : '#dc2626'};color:#fff;`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

// ── Logout ──
async function configLogout() {
  if (!await showConfirm('Sair do sistema', 'Deseja realmente sair do sistema?', { okText: 'Sair' })) return;
  if (typeof stopSessionTimer === 'function') stopSessionTimer();
  localStorage.removeItem('chamados-current-user-id'); if (typeof broadcastLogout === 'function') broadcastLogout();
  window.location.href = 'index.html';
}

document.addEventListener('DOMContentLoaded', initConfiguracoes);

// ── Sidebar retrátil — Configurações ──
function initConfigSidebar(user) {
  const collapsed = localStorage.getItem('chamados-sidebar-collapsed') === '1';
  const sidebar = document.getElementById('chamados-sidebar');
  const icon = document.getElementById('sidebar-toggle-icon');

  // Suprimir transição no carregamento
  if (sidebar) {
    sidebar.classList.add('no-transition');
    if (collapsed) {
      sidebar.classList.add('collapsed');
      if (icon) icon.textContent = '›';
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        sidebar.classList.remove('no-transition');
      });
    });
  }

  // Avatar e nome
  const avatar = document.getElementById('config-sidebar-avatar');
  const nameEl = document.getElementById('config-sidebar-name');
  const roleEl = document.getElementById('config-sidebar-role');
  if (avatar) avatar.textContent = user.username.charAt(0).toUpperCase();
  if (nameEl) nameEl.textContent = capitalizeName(user.username);
  if (roleEl) roleEl.innerHTML = getSectorBadge(user);

  // Módulos por acessos
  const acessos = user.isSuperAdmin
    ? ['chamados', 'materiais', 'inventario', 'rotinas']
    : (user.acessos || ['chamados']);

  ['materiais', 'inventario', 'rotinas'].forEach(mod => {
    const el = document.getElementById('cs-mod-' + mod);
    const elSub = document.getElementById('sub-' + mod);
    const show = acessos.includes(mod) ? 'flex' : 'none';
    if (el) el.style.display = show;
    if (elSub) elSub.style.display = show;
  });

  // Módulo Comercial — visibilidade na sidebar
  const canComercial = user.isSuperAdmin || user.isAdminComercial || user.isComercial ||
    (user.acessos || []).includes('comercial') || (user.acessos || []).includes('adminComercial');
  const modComercialBtn = document.getElementById('mod-pai-comercial-btn');
  if (modComercialBtn) modComercialBtn.style.display = canComercial ? 'flex' : 'none';

  if (typeof initModPai === 'function') initModPai(null);
}

function toggleMenuSidebar() {
  const sidebar = document.getElementById('chamados-sidebar');
  const icon = document.getElementById('sidebar-toggle-icon');
  if (!sidebar) return;
  const isCollapsed = sidebar.classList.toggle('collapsed');
  if (icon) icon.textContent = isCollapsed ? '›' : '‹';
  localStorage.setItem('chamados-sidebar-collapsed', isCollapsed ? '1' : '0');
}

// ══════════════════════════════════════════════════════════════════
// ABA TEMPLATES
// ══════════════════════════════════════════════════════════════════
const TEMPLATES_PER_PAGE = 8; // 4 por coluna × 2 colunas
let _templatesPage = 1;
let _templateEditingId = null;
let _templateFormDirty = false;
let _templates = [];
let _setoresTmpl = [];

const TIPO_LABEL = { error: 'Erro / Suporte', material: 'Material' };
const PRIO_LABEL = { none: 'Nenhuma', low: 'Baixa', medium: 'Média', high: 'Alta', urgent: 'Urgente' };
const PRIO_COLOR = { none: '#9ca3af', low: '#36fa00', medium: '#f59e0b', high: '#ff7b00', urgent: '#ff0000' };

async function renderTemplates() {
  const panel = document.getElementById('panel-templates');
  if (!panel) return;

  const canManage = configCurrentUser?.isAdmin || configCurrentUser?.isSuperAdmin;

  panel.innerHTML = `
    <div class="config-users-header">
      <div class="config-users-title">Templates de Chamado</div>
      ${canManage ? `
      <div style="display:flex;align-items:center;gap:0.5rem;">
        <div style="position:relative;">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="position:absolute;left:8px;top:50%;transform:translateY(-50%);color:var(--muted);pointer-events:none"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <input type="text" id="tmpl-search" class="form-input" placeholder="Buscar template..."
            oninput="filterTemplates(this.value)"
            style="padding-left:28px;font-size:0.8rem;width:200px;">
        </div>
        <button class="config-new-user-btn" onclick="openTemplateForm()">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" x2="12" y1="5" y2="19"/><line x1="5" x2="19" y1="12" y2="12"/></svg>
          Novo Template
        </button>
      </div>` : ''}
    </div>
    <div id="templates-list" style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;align-items:start;"></div>
    <div id="templates-pagination" style="margin-top:0.75rem;"></div>`;

  try {
    const snap = await db.collection('setores').get();
    _setoresTmpl = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(s => s.ativo !== false)
      .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
  } catch (e) { _setoresTmpl = []; }

  await loadTemplates(canManage);
}

async function loadTemplates(canManage) {
  try {
    const snap = await db.collection('templates').get();
    _templates = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
    renderTemplatesList(_templates, canManage);
  } catch (e) {
    const el = document.getElementById('templates-list');
    if (el) el.innerHTML = '<div style="color:var(--muted);font-size:0.82rem;padding:1rem 0;">Erro ao carregar templates.</div>';
  }
}

function renderTemplatesList(list, canManage) {
  const container = document.getElementById('templates-list');
  const pagEl = document.getElementById('templates-pagination');
  if (!container) return;

  if (!list.length) {
    container.innerHTML = `<div style="grid-column:1/-1;color:var(--muted);font-size:0.82rem;padding:1rem 0;">Nenhum template cadastrado ainda.</div>`;
    if (pagEl) pagEl.innerHTML = '';
    return;
  }

  const totalPages = Math.ceil(list.length / TEMPLATES_PER_PAGE);
  if (_templatesPage > totalPages) _templatesPage = 1;
  const start = (_templatesPage - 1) * TEMPLATES_PER_PAGE;
  const paged = list.slice(start, start + TEMPLATES_PER_PAGE);

  container.innerHTML = paged.map(t => {
    const prioColor = PRIO_COLOR[t.prioridade] || '#9ca3af';
    const badgeAtivo = t.ativo === false
      ? `<span class="tmpl-badge tmpl-badge--inativo">Inativo</span>`
      : `<span class="tmpl-badge tmpl-badge--ativo">Ativo</span>`;
    const badgeTipo = `<span class="tmpl-badge" style="background:var(--surface2);color:var(--muted);border:1px solid var(--border2);">${TIPO_LABEL[t.tipo] || t.tipo}</span>`;
    const badgePrio = `<span class="tmpl-badge" style="background:${prioColor}22;color:${prioColor};border:1px solid ${prioColor}44;">${PRIO_LABEL[t.prioridade] || t.prioridade}</span>`;

    return `
      <div class="tmpl-card${t.ativo === false ? ' tmpl-card--inativo' : ''}" onclick="openTemplateDetail('${t.id}')" style="cursor:pointer;">
        <div class="tmpl-card-header">
          <div style="display:flex;align-items:center;gap:0.5rem;flex:1;min-width:0;flex-wrap:wrap;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;color:var(--accent)"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h8"/><path d="M8 17h5"/></svg>
            <span class="tmpl-card-nome">${t.nome}</span>
            ${badgeAtivo}${badgeTipo}${badgePrio}
          </div>
          ${canManage ? `
          <div style="display:flex;gap:0.25rem;flex-shrink:0;" onclick="event.stopPropagation()">
            <button class="config-user-edit-btn" onclick="openTemplateForm('${t.id}')" title="Editar">✎</button>
            <button class="config-user-edit-btn" onclick="toggleTemplateAtivo('${t.id}',${t.ativo !== false})"
              title="${t.ativo === false ? 'Ativar' : 'Desativar'}"
              style="${t.ativo === false ? 'border-color:#16a34a;color:#16a34a;' : 'border-color:#f59e0b;color:#f59e0b;'}">
              ${t.ativo === false ? '▶' : '⏸'}
            </button>
            <button class="config-user-del-btn" onclick="deleteTemplate('${t.id}')" title="Excluir">✕</button>
          </div>` : ''}
        </div>
        <div class="tmpl-card-body">
          <div class="tmpl-card-row">
            <span class="tmpl-label">Título:</span>
            <span class="tmpl-value">${t.titulo || '—'}</span>
          </div>
          ${t.ativoVinculado && t.ativoVinculado !== 'none' ? `<div class="tmpl-card-row">
            <span class="tmpl-label">Ativo:</span>
            <span class="tmpl-value">Setor do solicitante</span>
          </div>` : `<div class="tmpl-card-row">
            <span class="tmpl-label">Ativo:</span>
            <span class="tmpl-value" style="color:var(--muted);">Nenhum</span>
          </div>`}
        </div>
      </div>`;
  }).join('');

  // Paginação
  if (pagEl) {
    if (totalPages <= 1) { pagEl.innerHTML = ''; return; }
    const prev = _templatesPage > 1;
    const next = _templatesPage < totalPages;
    pagEl.innerHTML = `
      <div class="config-users-pagination">
        <span class="config-page-info">${start + 1}–${Math.min(start + TEMPLATES_PER_PAGE, list.length)} de ${list.length} templates</span>
        <div class="config-page-btns">
          <button class="config-page-btn" onclick="changeTemplatesPage(${_templatesPage - 1})" ${!prev ? 'disabled' : ''}>‹</button>
          ${Array.from({ length: totalPages }, (_, i) => `
            <button class="config-page-btn ${i + 1 === _templatesPage ? 'active' : ''}" onclick="changeTemplatesPage(${i + 1})">${i + 1}</button>`).join('')}
          <button class="config-page-btn" onclick="changeTemplatesPage(${_templatesPage + 1})" ${!next ? 'disabled' : ''}>›</button>
        </div>
      </div>`;
  }
}

function changeTemplatesPage(page) {
  const canManage = configCurrentUser?.isAdmin || configCurrentUser?.isSuperAdmin;
  const q = document.getElementById('tmpl-search')?.value || '';
  const list = q ? _templates.filter(t =>
    (t.nome || '').toLowerCase().includes(q.toLowerCase()) ||
    (t.titulo || '').toLowerCase().includes(q.toLowerCase())) : _templates;
  const totalPages = Math.ceil(list.length / TEMPLATES_PER_PAGE);
  if (page < 1 || page > totalPages) return;
  _templatesPage = page;
  renderTemplatesList(list, canManage);
}

function filterTemplates(q) {
  const query = (q || '').toLowerCase().trim();
  const canManage = configCurrentUser?.isAdmin || configCurrentUser?.isSuperAdmin;
  _templatesPage = 1;
  const filtered = !query ? _templates : _templates.filter(t =>
    (t.nome || '').toLowerCase().includes(query) ||
    (t.titulo || '').toLowerCase().includes(query));
  renderTemplatesList(filtered, canManage);
}

function openTemplateForm(id = null) {
  _templateEditingId = id;
  _templateFormDirty = false;
  const t = id ? _templates.find(x => x.id === id) : null;
  document.getElementById('template-form-title').textContent = id ? 'Editar Template' : 'Novo Template';
  document.getElementById('tmpl-nome-input').value = t?.nome || '';
  document.getElementById('tmpl-tipo-input').value = t?.tipo || 'error';
  document.getElementById('tmpl-prioridade-input').value = t?.prioridade || 'medium';
  document.getElementById('tmpl-ativo-tipo-input').value = t?.ativoVinculado || 'none';
  document.getElementById('tmpl-titulo-input').value = t?.titulo || '';
  document.getElementById('tmpl-descricao-input').value = t?.descricao || '';
  document.getElementById('tmpl-ativo-input').checked = t ? t.ativo !== false : true;
  document.getElementById('template-form-modal').classList.add('open');
  const overlay = document.getElementById('template-form-modal');
  overlay.onclick = (e) => { if (e.target === overlay) tryCloseTemplateForm(); };
  setTimeout(_watchTemplateForm, 100);
}

function _watchTemplateForm() {
  ['tmpl-nome-input', 'tmpl-tipo-input', 'tmpl-prioridade-input', 'tmpl-ativo-tipo-input',
    'tmpl-titulo-input', 'tmpl-descricao-input', 'tmpl-ativo-input'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', () => { _templateFormDirty = true; });
        el.addEventListener('change', () => { _templateFormDirty = true; });
      }
    });
}

function tryCloseTemplateForm() {
  if (_templateFormDirty) {
    document.getElementById('template-discard-warning').classList.add('open');
  } else {
    closeTemplateForm();
  }
}
function closeTemplateDiscardWarning() {
  document.getElementById('template-discard-warning').classList.remove('open');
}
function confirmTemplateDiscard() {
  closeTemplateDiscardWarning();
  closeTemplateForm();
}
function closeTemplateForm() {
  document.getElementById('template-form-modal').classList.remove('open');
  _templateEditingId = null;
  _templateFormDirty = false;
}

async function saveTemplate() {
  const nome = document.getElementById('tmpl-nome-input').value.trim();
  const tipo = document.getElementById('tmpl-tipo-input').value;
  const prioridade = document.getElementById('tmpl-prioridade-input').value;
  const ativoVinculado = document.getElementById('tmpl-ativo-tipo-input').value;
  const titulo = document.getElementById('tmpl-titulo-input').value.trim();
  const descricao = document.getElementById('tmpl-descricao-input').value.trim();
  const ativo = document.getElementById('tmpl-ativo-input').checked;

  if (!nome) { showConfigNotification('Informe o nome do template.', 'error'); return; }
  if (!titulo) { showConfigNotification('Informe o título do template.', 'error'); return; }

  const data = {
    nome, tipo, prioridade, ativoVinculado, titulo, descricao, ativo,
    updatedAt: new Date().toISOString()
  };

  try {
    if (_templateEditingId) {
      await db.collection('templates').doc(_templateEditingId).update(data);
      showConfigNotification('Template atualizado! ✅', 'success');
    } else {
      data.createdAt = new Date().toISOString();
      await db.collection('templates').add(data);
      showConfigNotification('Template criado! ✅', 'success');
    }
    closeTemplateForm();
    await renderTemplates();
  } catch (e) {
    showConfigNotification('Erro ao salvar template.', 'error');
  }
}

async function toggleTemplateAtivo(id, currentAtivo) {
  try {
    await db.collection('templates').doc(id).update({ ativo: !currentAtivo });
    showConfigNotification(`Template ${currentAtivo ? 'desativado' : 'ativado'}! ✅`, 'success');
    await renderTemplates();
  } catch (e) {
    showConfigNotification('Erro ao atualizar template.', 'error');
  }
}

async function deleteTemplate(id) {
  const t = _templates.find(x => x.id === id);
  if (!t) return;
  if (!await showConfirm('Excluir template', `Excluir o template "${t.nome}"?\nEsta ação não pode ser desfeita.`, { okText: 'Excluir', danger: true })) return;
  try {
    await db.collection('templates').doc(id).delete();
    showConfigNotification('Template excluído.', 'success');
    await renderTemplates();
  } catch (e) {
    showConfigNotification('Erro ao excluir template.', 'error');
  }
}

// ── Modal de detalhe do Template ──────────────────────────────────────────
function openTemplateDetail(id) {
  const t = _templates.find(x => x.id === id);
  if (!t) return;

  const prioColor = PRIO_COLOR[t.prioridade] || '#9ca3af';

  const row = (label, value, mono) => value ? `
    <div class="tmpl-detail-row">
      <span class="tmpl-detail-label">${label}</span>
      <span class="tmpl-detail-value${mono ? ' tmpl-detail-mono' : ''}">${value}</span>
    </div>` : '';

  document.getElementById('template-detail-title').textContent = t.nome;
  document.getElementById('template-detail-body').innerHTML = `
    <div style="display:flex;flex-direction:column;gap:0.5rem;">
      <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.25rem;">
        ${t.ativo === false
      ? '<span class="tmpl-badge tmpl-badge--inativo">Inativo</span>'
      : '<span class="tmpl-badge tmpl-badge--ativo">Ativo</span>'}
        <span class="tmpl-badge" style="background:var(--surface2);color:var(--muted);border:1px solid var(--border2);">${TIPO_LABEL[t.tipo] || t.tipo}</span>
        <span class="tmpl-badge" style="background:${prioColor}22;color:${prioColor};border:1px solid ${prioColor}44;">${PRIO_LABEL[t.prioridade] || t.prioridade}</span>
      </div>
      ${row('Título', t.titulo)}
      ${t.ativoVinculado && t.ativoVinculado !== 'none'
      ? row('Ativo', 'Usa ativo do setor do solicitante') : ''}
      ${t.descricao ? `
      <div class="tmpl-detail-row" style="align-items:flex-start;">
        <span class="tmpl-detail-label" style="padding-top:2px;">Descrição</span>
        <span class="tmpl-detail-value" style="white-space:pre-wrap;line-height:1.5;">${t.descricao}</span>
      </div>` : ''}
    </div>`;

  document.getElementById('template-detail-modal').classList.add('open');
}

function closeTemplateDetail() {
  document.getElementById('template-detail-modal').classList.remove('open');
}

/* ── Migração para o modelo de acesso em 2 níveis ────────────────────────────
 * Usuários criados antes do campo `modulos` têm os módulos derivados dos seus
 * acessos antigos e gravados uma única vez. Não-destrutivo: ninguém perde nada.
 * ------------------------------------------------------------------------- */
async function _migrarModulosUsuarios() {
  const pendentes = users.filter(u => !Array.isArray(u.modulos) && !u.isSuperAdmin);
  if (!pendentes.length) return;
  let ok = 0;
  for (const u of pendentes) {
    const mods = _derivarModulos(u);
    try {
      await db.collection('users').doc(u.id).update({ modulos: mods });
      const idx = users.findIndex(x => x.id === u.id);
      if (idx !== -1) users[idx] = { ...users[idx], modulos: mods };  // usa o objeto atual (evita sobrescrever edição feita no meio da migração)
      ok++;
    } catch (e) { console.error('[migrarModulos]', u.username, e); }
  }
  if (ok) console.log(`[Acessos] Migração concluída: ${ok} usuário(s) receberam o campo 'modulos'.`);
}