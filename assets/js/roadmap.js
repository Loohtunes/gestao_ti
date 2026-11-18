// ===== SUBMÓDULO ROADMAP (T.I) — Premovale =====
// Lê o Roadmap.md da raiz e mostra: resumo com progresso geral + colunas por estágio.
// Fonte única: o próprio Roadmap.md (sem Firestore). Formato em "## Como editar" no MD.
// Acesso: somente admins do T.I. (isAdmin) e Super Admin.
// Padrões: modais custom (zero confirm/alert/prompt nativo), ícones Lucide inline.

function toggleMenuSidebar() {
  const sidebar = document.getElementById('chamados-sidebar');
  const icon = document.getElementById('sidebar-toggle-icon');
  if (!sidebar) return;
  sidebar.classList.toggle('collapsed');
  const collapsed = sidebar.classList.contains('collapsed');
  if (icon) icon.textContent = collapsed ? '›' : '‹';
  try { localStorage.setItem('chamados-sidebar-collapsed', collapsed ? '1' : '0'); } catch (e) { }
}

function rmLogout() {
  if (typeof logout === 'function') logout();
  else {
    localStorage.removeItem('chamados-current-user-id');
    if (typeof broadcastLogout === 'function') broadcastLogout();
    window.location.href = 'login.html';
  }
}

// ── Configuração ─────────────────────────────────────────────────────────────
const RM_ARQUIVO = 'Roadmap.md';

const _RM_ICO = {
  ideias: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  alinhamento: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  planejado: '<rect x="3" y="5" width="6" height="6" rx="1"/><path d="m3 17 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
  andamento: '<path d="m15 12-8.373 8.373a1 1 0 1 1-3-3L12 9"/><path d="m18 15 4-4"/><path d="m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172V7l-2.26-2.26a6 6 0 0 0-4.202-1.756L9 2.96l.92.82A6.18 6.18 0 0 1 12 8.4V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5"/>',
  concluido: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  feito: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="m9 12 2 2 4-4"/>',
  pendente: '<rect width="18" height="18" x="3" y="3" rx="2"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  alerta: '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
};

function _rmIco(nome, tam) {
  const t = tam || 14;
  return `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${_RM_ICO[nome] || ''}</svg>`;
}

// Ordem das colunas na tela. `chave` = título do "## " no MD, normalizado.
const RM_COLUNAS = [
  { chave: 'ideias', titulo: 'Ideias', ic: 'ideias', cls: 'rm-col-ideias' },
  { chave: 'em alinhamento', titulo: 'Em alinhamento', ic: 'alinhamento', cls: 'rm-col-alinhamento' },
  { chave: 'planejado', titulo: 'Planejado', ic: 'planejado', cls: 'rm-col-planejado' },
  { chave: 'em andamento', titulo: 'Em andamento', ic: 'andamento', cls: 'rm-col-andamento' },
  { chave: 'concluido', titulo: 'Concluído', ic: 'concluido', cls: 'rm-col-concluido' },
];

// Colunas que entram no progresso geral (ideias/alinhamento ainda não são compromisso)
const RM_CONTA_PROGRESSO = ['planejado', 'em andamento', 'concluido'];

// Etiquetas conhecidas ([tag] no fim do título do card)
const RM_TAGS = { bloqueado: 'rm-tag-bloq', pausado: 'rm-tag-paus', congelado: 'rm-tag-cong' };

// ── Estado ───────────────────────────────────────────────────────────────────
let _rmDados = null;
const _rmAbertos = new Set();

// ── Utilitários ──────────────────────────────────────────────────────────────
function _rmEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Formatação inline mínima: `código` e **negrito** (sempre depois do escape)
function _rmInline(s) {
  return _rmEsc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

function _rmNorm(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

function _rmPct(feitas, total) {
  return total ? Math.round((feitas / total) * 100) : 0;
}

// ── Leitor do Roadmap.md ─────────────────────────────────────────────────────
// # Título · > meta (antes do 1º ##) · ## Coluna · ### Card [tag]
// > descrição · - [x]/- [ ] subtarefa · - texto = anotação
function _rmParse(md) {
  const linhas = String(md || '').replace(/\r\n?/g, '\n').split('\n');
  const cols = {};
  RM_COLUNAS.forEach(c => { cols[c.chave] = []; });
  const meta = [];
  let titulo = '';
  let antesDoH2 = true;
  let col = null;
  let card = null;

  linhas.forEach(raw => {
    const l = raw.trim();
    if (!l) return;

    if (/^#\s/.test(l)) { titulo = l.replace(/^#\s+/, ''); return; }

    if (/^##\s/.test(l)) {
      antesDoH2 = false;
      const k = _rmNorm(l.replace(/^##\s+/, ''));
      col = Object.prototype.hasOwnProperty.call(cols, k) ? k : null;
      card = null;
      return;
    }

    if (antesDoH2) {
      if (l.startsWith('>')) meta.push(l.replace(/^>\s?/, ''));
      return;
    }
    if (!col) return;

    if (/^###\s/.test(l)) {
      let t = l.replace(/^###\s+/, '');
      const tags = [];
      let m;
      while ((m = t.match(/\s*\[([^\]]+)\]\s*$/))) {
        tags.unshift(m[1].trim());
        t = t.slice(0, m.index);
      }
      card = { id: col + '::' + cols[col].length, titulo: t.trim(), tags, desc: [], tarefas: [], notas: [] };
      cols[col].push(card);
      return;
    }
    if (!card) return;

    let m;
    if (l.startsWith('>')) { card.desc.push(l.replace(/^>\s?/, '')); return; }
    if ((m = l.match(/^[-*]\s+\[([ xX])\]\s+(.*)$/))) {
      card.tarefas.push({ feito: m[1].toLowerCase() === 'x', texto: m[2] });
      return;
    }
    if ((m = l.match(/^[-*]\s+(.*)$/))) { card.notas.push(m[1]); return; }
  });

  // Progresso por card e geral
  let feitas = 0, total = 0;
  Object.keys(cols).forEach(k => {
    cols[k].forEach(c => {
      c.feitas = c.tarefas.filter(t => t.feito).length;
      c.total = c.tarefas.length;
      if (RM_CONTA_PROGRESSO.includes(k)) { feitas += c.feitas; total += c.total; }
    });
  });

  return { titulo, meta, cols, feitas, total };
}

// ── Carregamento ─────────────────────────────────────────────────────────────
async function carregarRoadmap() {
  const root = document.getElementById('rm-root');
  if (!root) return;
  root.innerHTML = '<div class="rm-estado">Carregando…</div>';
  try {
    const res = await fetch(RM_ARQUIVO, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    _rmDados = _rmParse(await res.text());
    renderRoadmap();
  } catch (e) {
    console.error('[Roadmap] Falha ao ler o ' + RM_ARQUIVO + ':', e);
    root.innerHTML = `
      <div class="rm-estado rm-estado-erro">
        ${_rmIco('alerta', 22)}
        <span>Não foi possível ler o ${RM_ARQUIVO}.</span>
        <button class="btn-secondary rm-btn" onclick="carregarRoadmap()">${_rmIco('refresh')} Tentar de novo</button>
      </div>`;
  }
}

// ── Render ───────────────────────────────────────────────────────────────────
function _rmBarra(feitas, total, extraCls) {
  const pct = _rmPct(feitas, total);
  return `<div class="rm-barra ${extraCls || ''}${pct === 100 ? ' completa' : ''}"><div class="rm-barra-fill" style="width:${pct}%"></div></div>`;
}

function _rmResumoHTML(d) {
  const pct = _rmPct(d.feitas, d.total);
  const revisao = d.meta.find(x => /revis/i.test(x)) || '';
  const chips = RM_COLUNAS.map(c =>
    `<span class="rm-chip ${c.cls}">${_rmIco(c.ic, 12)} ${c.titulo} <b>${d.cols[c.chave].length}</b></span>`).join('');
  return `
    <div class="rm-resumo">
      <div class="rm-resumo-topo">
        <div>
          <div class="rm-resumo-lbl">Progresso geral</div>
          <div class="rm-resumo-pct">${pct}%</div>
        </div>
        <div class="rm-resumo-acoes">
          ${revisao ? `<span class="rm-resumo-rev">${_rmInline(revisao)}</span>` : ''}
          <button class="btn-secondary rm-btn" onclick="carregarRoadmap()" title="Ler o Roadmap.md de novo">${_rmIco('refresh')} Atualizar</button>
        </div>
      </div>
      ${_rmBarra(d.feitas, d.total, 'rm-barra-grande')}
      <div class="rm-resumo-sub">${d.feitas} de ${d.total} subtarefas</div>
      <div class="rm-chips">${chips}</div>
    </div>`;
}

function _rmCardHTML(c) {
  const aberto = _rmAbertos.has(c.id);
  const temDetalhe = c.tarefas.length || c.notas.length;
  const tags = c.tags.map(t =>
    `<span class="rm-tag ${RM_TAGS[_rmNorm(t)] || ''}">${_rmEsc(t)}</span>`).join('');
  const desc = c.desc.length ? `<div class="rm-card-desc">${c.desc.map(_rmInline).join('<br>')}</div>` : '';
  const prog = c.total ? `
    <div class="rm-card-prog">
      ${_rmBarra(c.feitas, c.total)}
      <span class="rm-card-cont">${c.feitas}/${c.total}</span>
    </div>` : '';
  const detalhe = temDetalhe ? `
    <div class="rm-card-det"${aberto ? '' : ' hidden'}>
      ${c.tarefas.map(t => `
        <div class="rm-tarefa${t.feito ? ' feito' : ''}">${_rmIco(t.feito ? 'feito' : 'pendente', 14)}<span>${_rmInline(t.texto)}</span></div>`).join('')}
      ${c.notas.map(n => `<div class="rm-nota"><span class="rm-nota-dot"></span><span>${_rmInline(n)}</span></div>`).join('')}
    </div>` : '';
  const acao = temDetalhe
    ? ` role="button" tabindex="0" aria-expanded="${aberto}" onclick="toggleRmCard('${c.id}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleRmCard('${c.id}');}"`
    : '';
  return `
    <div class="rm-card${aberto ? ' aberto' : ''}${temDetalhe ? ' clicavel' : ''}" data-id="${_rmEsc(c.id)}"${acao}>
      <div class="rm-card-topo">
        <div class="rm-card-titulo">${_rmInline(c.titulo)}</div>
        ${temDetalhe ? `<span class="rm-card-chev">${_rmIco('chevron', 14)}</span>` : ''}
      </div>
      ${tags ? `<div class="rm-card-tags">${tags}</div>` : ''}
      ${desc}
      ${prog}
      ${detalhe}
    </div>`;
}

function renderRoadmap() {
  const root = document.getElementById('rm-root');
  if (!root || !_rmDados) return;
  const d = _rmDados;
  const colunas = RM_COLUNAS.map(c => {
    const cards = d.cols[c.chave];
    return `
      <section class="rm-col ${c.cls}">
        <div class="rm-col-topo">
          <span class="rm-col-ico">${_rmIco(c.ic, 15)}</span>
          <span class="rm-col-titulo">${c.titulo}</span>
          <span class="rm-col-cont">${cards.length}</span>
        </div>
        <div class="rm-col-cards">
          ${cards.length ? cards.map(_rmCardHTML).join('') : '<div class="rm-col-vazia">Nada aqui.</div>'}
        </div>
      </section>`;
  }).join('');
  root.innerHTML = _rmResumoHTML(d) + `<div class="rm-board">${colunas}</div>`;
}

function toggleRmCard(id) {
  if (_rmAbertos.has(id)) _rmAbertos.delete(id); else _rmAbertos.add(id);
  const el = Array.from(document.querySelectorAll('.rm-card')).find(x => x.dataset.id === id);
  if (!el) { renderRoadmap(); return; }
  const aberto = _rmAbertos.has(id);
  el.classList.toggle('aberto', aberto);
  el.setAttribute('aria-expanded', String(aberto));
  const det = el.querySelector('.rm-card-det');
  if (det) det.hidden = !aberto;
}

// ── Bootstrap (padrão das páginas do sistema) ────────────────────────────────
async function _initRoadmapPage() {
  await loadUsers();
  const savedId = await ensureSession();
  if (!savedId) { window.location.href = 'login.html'; return; }
  const user = users.find(u => u.id === savedId);
  if (!user) { window.location.href = 'login.html'; return; }
  currentUser = user;

  // Gate de acesso: somente admins do T.I. e Super Admin
  if (!(user.isAdmin || user.isSuperAdmin)) { window.location.href = 'menu.html'; return; }

  if (typeof initDarkMode === 'function') initDarkMode();
  if (typeof initSessionTimer === 'function') initSessionTimer(user.role);

  // Sidebar retrátil
  const collapsed = localStorage.getItem('chamados-sidebar-collapsed') === '1';
  const sidebar = document.getElementById('chamados-sidebar');
  const icon = document.getElementById('sidebar-toggle-icon');
  if (sidebar) {
    sidebar.classList.add('no-transition');
    if (collapsed) { sidebar.classList.add('collapsed'); if (icon) icon.textContent = '›'; }
    requestAnimationFrame(() => requestAnimationFrame(() => sidebar.classList.remove('no-transition')));
  }

  // Firebase btn — só superadmin
  const syncBtn = document.getElementById('sync-fab-nav');
  if (syncBtn) syncBtn.style.display = user.isSuperAdmin ? 'flex' : 'none';
  // Config btn — admins
  const configBtn = document.getElementById('sidebar-config-btn');
  if (configBtn) configBtn.style.display = (user.isAdmin || user.isSuperAdmin) ? 'flex' : 'none';

  carregarRoadmap();
}
document.addEventListener('DOMContentLoaded', _initRoadmapPage);
