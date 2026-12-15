// ===== SUBMÓDULO INFRAESTRUTURA (T.I) — Premovale =====
// Parque de máquinas (computadores, notebooks, impressoras, roteadores e TVs)
// do ADM e da Produção, e equipamentos CFTV. O Mapa fica em infra_mapa.js; a Vista Técnica em infra_tecnica.js.
// Padrões: modais custom (zero confirm/alert/prompt nativo), ícones Lucide inline.

function toggleMenuSidebar() {
    const sidebar = document.getElementById('chamados-sidebar');
    const icon = document.getElementById('sidebar-toggle-icon');
    if (!sidebar) return;
    sidebar.classList.toggle('collapsed');
    const collapsed = sidebar.classList.contains('collapsed');
    if (icon) icon.textContent = collapsed ? '\u203A' : '\u2039';
    try { localStorage.setItem('chamados-sidebar-collapsed', collapsed ? '1' : '0'); } catch (e) { }
}

function infraLogout() {
    if (typeof logout === 'function') logout();
    else {
        localStorage.removeItem('chamados-current-user-id');
        if (typeof broadcastLogout === 'function') broadcastLogout();
        window.location.href = 'login.html';
    }
}

// ── Categorias fixas do parque administrativo ────────────────────────────────
// Nova categoria = uma linha aqui (ícone precisa existir em INFRA_ICONES).
const INFRA_CATEGORIAS = [
    { key: 'computador', label: 'Computador', plural: 'Computadores', icone: 'monitor', cor: '#3b82f6' },
    { key: 'notebook', label: 'Notebook', plural: 'Notebooks', icone: 'laptop', cor: '#8b5cf6' },
    { key: 'impressora', label: 'Impressora', plural: 'Impressoras', icone: 'printer', cor: '#f59e0b' },
    { key: 'roteador', label: 'Roteador', plural: 'Roteadores', icone: 'router', cor: '#10b981' },
    { key: 'tv', label: 'TV', plural: 'TVs', icone: 'tv', cor: '#ec4899' },
];
function _infraCat(key) { return INFRA_CATEGORIAS.find(c => c.key === key) || null; }

// Catálogo de modelos de roteador: coleção infra_modelos_rede (tela "Modelos de roteador").
// A lista abaixo é o ponto de partida (gravada na 1ª abertura por um admin) e a reserva
// enquanto o Firestore não responde. Potência máx. EIRP padrão CE (dados TP-Link).
const INFRA_MODELOS_REDE_PADRAO = [
    { key: 'omada-eap610', nome: 'TP-Link Omada AX1800 (EAP610)', wifi: 'Wi-Fi 6', pot24: 20, pot5: 23, larg5: 80, maxClientes: 256, clientesRec: 50 },
    { key: 'deco-m4', nome: 'TP-Link Deco M4', wifi: 'Wi-Fi 5', pot24: 20, pot5: 23, larg5: 80, maxClientes: 100, clientesRec: 30 },
];
let _infraModelosRedeDb = null;
let _infraModelosSemeado = false;
function _infraModelosRede() { return (_infraModelosRedeDb && _infraModelosRedeDb.length) ? _infraModelosRedeDb : INFRA_MODELOS_REDE_PADRAO; }
function _infraModeloRede(key) { return _infraModelosRede().find(m => m.key === key) || null; }

const INFRA_CANAIS_24 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const INFRA_CANAIS_5 = [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 149, 153, 157, 161, 165];

// ── Estado ───────────────────────────────────────────────────────────────────
let _infraEquip = [];
let _infraSetores = [];
let _infraEquipEditId = null;
let _infraBusca = '';
let _infraFiltro = { categoria: '', local: '', setor: '', status: '', mapa: '' };
let _infraCanManage = false;
let _unsubInfraEquip = null;
let _infraFormCat = 'computador';
let _infraFormLocal = 'adm';

// Status possíveis do equipamento
const INFRA_STATUS = [
    { key: 'ativo', label: 'Ativo', cor: '#22c55e' },
    { key: 'inativo', label: 'Inativo', cor: '#ef4444' },
    { key: 'manutencao', label: 'Em manutenção', cor: '#f59e0b' },
    { key: 'reserva', label: 'Reserva', cor: '#9ca3af' },
];
function _infraStatus(key) { return INFRA_STATUS.find(s => s.key === key) || INFRA_STATUS[0]; }

// Onde o equipamento fica. Sem o campo: pelo prédio do andar em que está no mapa; senão ADM.
const INFRA_LOCAIS = [
    { key: 'adm', label: 'ADM', icone: 'building-2' },
    { key: 'producao', label: 'Produção', icone: 'factory' },
];
let _infraPredioAndar = {};   // andarId -> prédio ('adm' | 'producao')
function _infraLocal(e) {
    if (e && (e.local === 'adm' || e.local === 'producao')) return e.local;
    const andarId = e && e.pos && e.pos.andarId;
    if (andarId) {
        let pr = _infraPredioAndar[andarId];
        if (!pr && typeof _mpAndares !== 'undefined') pr = (_mpAndares.find(x => x.id === andarId) || {}).predio;
        if (pr === 'producao') return 'producao';
    }
    return 'adm';
}
async function _carregarPrediosInfra() {
    try {
        const snap = await db.collection('infra_andares').get();
        _infraPredioAndar = {};
        snap.docs.forEach(d => { _infraPredioAndar[d.id] = d.data().predio || 'adm'; });
        if (_infraParqueAtivo()) renderInfraEquip();
    } catch (err) { console.warn('[infra andares]', err); }
}
function _infraLocalInfo(key) { return INFRA_LOCAIS.find(l => l.key === key) || INFRA_LOCAIS[0]; }

// Ícones Lucide (inner SVG apenas). Ampliável sob demanda.
const INFRA_ICONES = {
    'server': '<rect width="20" height="8" x="2" y="2" rx="2" ry="2"/><rect width="20" height="8" x="2" y="14" rx="2" ry="2"/><line x1="6" x2="6.01" y1="6" y2="6"/><line x1="6" x2="6.01" y1="18" y2="18"/>',
    'hard-drive': '<line x1="22" x2="2" y1="12" y2="12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><line x1="6" x2="6.01" y1="16" y2="16"/><line x1="10" x2="10.01" y1="16" y2="16"/>',
    'router': '<rect width="20" height="8" x="2" y="14" rx="2"/><path d="M6.01 18H6"/><path d="M10.01 18H10"/><path d="M15 10v4"/><path d="M17.84 7.17a4 4 0 0 0-5.66 0"/><path d="M20.66 4.34a8 8 0 0 0-11.31 0"/>',
    'network': '<rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/>',
    'video': '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    'cctv': '<path d="M16.75 12h3.632a1 1 0 0 1 .894 1.447l-2.034 4.069a1 1 0 0 1-1.708.134l-2.124-2.97"/><path d="M17.106 9.053a1 1 0 0 1 .447 1.341l-3.106 6.211a1 1 0 0 1-1.342.447L3.61 12.3a2.92 2.92 0 0 1-1.3-3.91L3.69 5.6a2.92 2.92 0 0 1 3.92-1.3z"/><path d="M2 19h3.76a2 2 0 0 0 1.8-1.1L9 15"/><path d="M2 21v-4"/><circle cx="9" cy="9" r="2"/>',
    'monitor': '<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>',
    'cpu': '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2"/><path d="M15 20v2"/><path d="M2 15h2"/><path d="M2 9h2"/><path d="M20 15h2"/><path d="M20 9h2"/><path d="M9 2v2"/><path d="M9 20v2"/>',
    'wifi': '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.859a10 10 0 0 1 14 0"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/>',
    'radio-tower': '<path d="M4.9 16.1C1 12.2 1 5.8 4.9 1.9"/><path d="M7.8 4.7a6.14 6.14 0 0 0-.8 7.5"/><circle cx="12" cy="9" r="2"/><path d="M16.2 4.8c2 2 2.26 5.11.8 7.47"/><path d="M19.1 1.9a9.96 9.96 0 0 1 0 14.1"/><path d="M9.5 18h5"/><path d="m8 22 4-11 4 11"/>',
    'database': '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
    'printer': '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/>',
    'phone': '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.99 15a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.92 4h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 11.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 18v-.08z"/>',
    'smartphone': '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
    'plug': '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
    'plug-zap': '<path d="M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z"/><path d="m2 22 3-3"/><path d="M7.5 13.5 10 11"/><path d="M10.5 16.5 13 14"/><path d="m18 3-4 4h6l-4 4"/>',
    'power': '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/>',
    'thermometer': '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>',
    'shield': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
    'box': '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    'boxes': '<path d="M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z"/><path d="m7 16.5-4.74-2.85"/><path d="m7 16.5 5-3"/><path d="M7 16.5v5.17"/><path d="M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z"/><path d="m17 16.5-5-3"/><path d="m17 16.5 4.74-2.85"/><path d="M17 16.5v5.17"/><path d="M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z"/><path d="M12 8 7.26 5.15"/><path d="m12 8 4.74-2.85"/><path d="M12 13.5V8"/>',
    'cable': '<path d="M4 9a2 2 0 0 1-2-2V5h6v2a2 2 0 0 1-2 2Z"/><path d="M3 5V3"/><path d="M7 5V3"/><path d="M19 15a2 2 0 0 0-2 2v2h6v-2a2 2 0 0 0-2-2Z"/><path d="M17 21v2"/><path d="M21 21v2"/><path d="M11 6h4a2 2 0 0 1 2 2v7"/><path d="M9 18H4a2 2 0 0 0-2 2v-3"/>',
    'ethernet-port': '<path d="m15 20 3-3h2a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h2l3 3z"/><path d="M6 8v1"/><path d="M10 8v1"/><path d="M14 8v1"/><path d="M18 8v1"/>',
    'antenna': '<path d="M2 12 7 2"/><path d="m7 12 5-10"/><path d="m12 12 5-10"/><path d="m17 12 5-10"/><path d="M4.5 7h15"/><path d="M12 16v6"/>',
    'lock': '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    'zap': '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    'laptop': '<path d="M18 5a2 2 0 0 1 2 2v8.526a2 2 0 0 0 .212.897l1.068 2.127a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45l1.068-2.127A2 2 0 0 0 4 15.526V7a2 2 0 0 1 2-2z"/><path d="M20.054 15.987H3.946"/>',
    'tv': '<path d="m17 2-5 5-5-5"/><rect width="20" height="15" x="2" y="7" rx="2"/>',
    'user': '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    'map-pin': '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    'building-2': '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    'factory': '<path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M17 18h1"/><path d="M12 18h1"/><path d="M7 18h1"/>',
    'image': '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
};
function _infraIco(nome, size) {
    size = size || 16;
    const inner = INFRA_ICONES[nome] || INFRA_ICONES['box'];
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
}
function _infraEsc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ── Bootstrap (padrão das páginas do sistema) ──────────────────────────────────
async function _initInfraPage() {
    await loadUsers();
    const savedId = await ensureSession();
    if (!savedId) { window.location.href = 'login.html'; return; }
    const user = users.find(u => u.id === savedId);
    if (!user) { window.location.href = 'login.html'; return; }
    currentUser = user;

    // Gate de acesso: restrito ao T.I (admins/superadmin ou acesso 'infraestrutura')
    const podeInfra = !!(user.isAdmin || user.isSuperAdmin || (user.acessos || []).includes('infraestrutura'));
    if (!podeInfra) { window.location.href = 'menu.html'; return; }
    _infraCanManage = !!(user.isAdmin || user.isSuperAdmin);

    if (typeof initDarkMode === 'function') initDarkMode();
    if (typeof initSessionTimer === 'function') initSessionTimer(user.role);

    // Sidebar retrátil
    const collapsed = localStorage.getItem('chamados-sidebar-collapsed') === '1';
    const sidebar = document.getElementById('chamados-sidebar');
    const icon = document.getElementById('sidebar-toggle-icon');
    if (sidebar) {
        sidebar.classList.add('no-transition');
        if (collapsed) { sidebar.classList.add('collapsed'); if (icon) icon.textContent = '\u203A'; }
        requestAnimationFrame(() => requestAnimationFrame(() => sidebar.classList.remove('no-transition')));
    }

    // Firebase btn — só superadmin
    const syncBtn = document.getElementById('sync-fab-nav');
    if (syncBtn) syncBtn.style.display = user.isSuperAdmin ? 'flex' : 'none';
    // Config btn — admins
    const configBtn = document.getElementById('sidebar-config-btn');
    if (configBtn) configBtn.style.display = (user.isAdmin || user.isSuperAdmin) ? 'flex' : 'none';

    initInfra();
}
document.addEventListener('DOMContentLoaded', _initInfraPage);

function initInfra() {
    // Avatar/nome/setor na sidebar
    const avatar = document.getElementById('cs-sidebar-avatar');
    const name = document.getElementById('cs-sidebar-name');
    const role = document.getElementById('cs-sidebar-role');
    if (avatar) avatar.textContent = (currentUser?.username?.[0] || '?').toUpperCase();
    if (name && typeof capitalizeName === 'function') name.textContent = capitalizeName(currentUser?.username || '—');
    else if (name) name.textContent = currentUser?.username || '—';
    if (role && typeof getSectorBadge === 'function') role.innerHTML = getSectorBadge(currentUser);

    // Botão "Novo equipamento" só p/ quem gerencia
    const nb = document.getElementById('infra-btn-novo');
    if (nb) nb.style.display = _infraCanManage ? 'inline-flex' : 'none';
    const mb = document.getElementById('infra-btn-modelos');
    if (mb) mb.style.display = _infraCanManage ? 'inline-flex' : 'none';

    _preencherFiltrosFixos();
    _carregarSetoresInfra();
    _carregarPrediosInfra();
    _initInfraListeners();
    openInfraTab('parque');
}

async function openInfraTab(tab) {
    // Saindo do Mapa com edição pendente: confirma antes
    const atual = document.querySelector('.config-tab.active')?.dataset.tab;
    if (atual === 'mapa' && tab !== 'mapa' && typeof infraMapaPodeSair === 'function') {
        if (!(await infraMapaPodeSair())) return;
    }
    document.querySelectorAll('.config-tab').forEach(t =>
        t.classList.toggle('active', t.dataset.tab === tab));
    document.querySelectorAll('.config-panel').forEach(p =>
        p.classList.toggle('active', p.id === 'panel-' + tab));
    if (tab === 'parque') renderInfraEquip();
    if (tab === 'mapa' && typeof infraMapaAbrir === 'function') infraMapaAbrir();
}

// ── Listeners / cargas ─────────────────────────────────────────────────────────
function _initInfraListeners() {
    if (_unsubInfraEquip) { _unsubInfraEquip(); _unsubInfraEquip = null; }
    _unsubInfraEquip = db.collection('infra_equipamentos').onSnapshot(snap => {
        // Registros sem categoria são da Fase 1 (câmeras etc.) e ficam de fora
        _infraEquip = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(e => _infraCat(e.categoria));
        if (_infraParqueAtivo()) renderInfraEquip();
        if (typeof onInfraEquipChange === 'function') onInfraEquipChange();
    }, err => { console.error('[infra_equipamentos]', err); showNotification('Erro ao carregar equipamentos.', 'error'); });
    // Catálogo de modelos de roteador (sem regra publicada: segue com a lista padrão)
    db.collection('infra_modelos_rede').onSnapshot(snap => {
        _infraModelosRedeDb = snap.docs.map(d => ({ ...d.data(), key: d.id }))
            .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
        if (snap.empty && _infraCanManage && !_infraModelosSemeado) {
            _infraModelosSemeado = true;
            const b = db.batch();
            INFRA_MODELOS_REDE_PADRAO.forEach(m => {
                const { key, ...dados } = m;
                b.set(db.collection('infra_modelos_rede').doc(key), Object.assign(dados, { criadoEm: firebase.firestore.FieldValue.serverTimestamp(), criadoPor: currentUser?.username || '' }));
            });
            b.commit().catch(err => console.warn('[infra_modelos_rede] semente', err));
        }
        if (_infraParqueAtivo()) renderInfraEquip();
        if (typeof onInfraEquipChange === 'function') onInfraEquipChange();
        if (_infraModelosOv) _infraModelosRender();
    }, err => console.warn('[infra_modelos_rede]', err));
}

function _infraParqueAtivo() {
    return !!document.getElementById('panel-parque')?.classList.contains('active');
}

async function _carregarSetoresInfra() {
    try {
        const snap = await db.collection('setores').get();
        _infraSetores = snap.docs.map(d => ({ id: d.id, ...d.data() }))
            .filter(s => s.ativo !== false && s.nome)
            .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
    } catch (e) { console.error('[infra setores]', e); _infraSetores = []; }
    const sel = document.getElementById('infra-filtro-setor');
    if (sel) {
        const atual = sel.value;
        sel.innerHTML = '<option value="">Todos os setores</option>' +
            _infraSetores.map(s => `<option value="${_infraEsc(s.nome)}">${_infraEsc(s.nome)}</option>`).join('');
        sel.value = atual;
    }
}

function _preencherFiltrosFixos() {
    const cat = document.getElementById('infra-filtro-cat');
    if (cat) cat.innerHTML = '<option value="">Todas as categorias</option>' +
        INFRA_CATEGORIAS.map(c => `<option value="${c.key}">${c.plural}</option>`).join('');
    const st = document.getElementById('infra-filtro-status');
    if (st) st.innerHTML = '<option value="">Todos os status</option>' +
        INFRA_STATUS.map(s => `<option value="${s.key}">${s.label}</option>`).join('');
}

// ── Filtros ────────────────────────────────────────────────────────────────────
function filterInfraEquip(v) { _infraBusca = (v || '').trim().toLowerCase(); renderInfraEquip(); }
function setInfraFiltro(campo, v) {
    _infraFiltro[campo] = v || '';
    if (campo === 'categoria') {
        const sel = document.getElementById('infra-filtro-cat');
        if (sel && sel.value !== _infraFiltro.categoria) sel.value = _infraFiltro.categoria;
    }
    renderInfraEquip();
}
function toggleInfraCatChip(key) {
    setInfraFiltro('categoria', _infraFiltro.categoria === key ? '' : key);
}

function _infraFiltrar() {
    const f = _infraFiltro;
    const b = _infraBusca;
    return _infraEquip.filter(e => {
        if (f.categoria && e.categoria !== f.categoria) return false;
        if (f.local && _infraLocal(e) !== f.local) return false;
        if (f.setor && (e.setor || '') !== f.setor) return false;
        if (f.status && (e.status || 'ativo') !== f.status) return false;
        if (f.mapa === 'no' && !e.pos) return false;
        if (f.mapa === 'fora' && e.pos) return false;
        if (b) {
            const alvo = [e.identificacao, e.ip, e.hostname, e.responsavel, e.setor, e.marca, e.modelo, e.patrimonio, e.mac, e.ssid]
                .map(x => (x || '').toString().toLowerCase()).join(' ');
            if (!alvo.includes(b)) return false;
        }
        return true;
    });
}

// ── Render ─────────────────────────────────────────────────────────────────────
function renderInfraEquip() {
    _renderInfraContadores();
    const grid = document.getElementById('infra-equip-grid');
    if (!grid) return;

    if (!_infraEquip.length) {
        grid.innerHTML = _infraEmptyState('monitor', 'Nenhum equipamento ainda',
            _infraCanManage ? 'Cadastre o primeiro equipamento.' : 'Ainda não há equipamentos cadastrados.');
        return;
    }
    const lista = _infraFiltrar();
    if (!lista.length) {
        grid.innerHTML = _infraEmptyState('box', 'Nada encontrado', 'Ajuste a busca ou os filtros.');
        return;
    }
    const ordena = (a, b) => (a.identificacao || '').localeCompare(b.identificacao || '', 'pt-BR', { numeric: true });
    grid.innerHTML = INFRA_CATEGORIAS.map(c => {
        const itens = lista.filter(e => e.categoria === c.key).sort(ordena);
        if (!itens.length) return '';
        return `<section class="infra-group">
      <div class="infra-group-head" style="--cat:${c.cor};">
        <span class="infra-group-ico">${_infraIco(c.icone, 15)}</span>
        <span class="infra-group-name">${c.plural}</span>
        <span class="infra-group-count">${itens.length}</span>
      </div>
      <div class="infra-group-grid">${itens.map(_infraEquipCard).join('')}</div>
    </section>`;
    }).join('');
}

function _renderInfraContadores() {
    const box = document.getElementById('infra-cats');
    if (!box) return;
    const total = _infraEquip.length;
    const foraMapa = _infraEquip.filter(e => !e.pos).length;
    box.innerHTML = INFRA_CATEGORIAS.map(c => {
        const n = _infraEquip.filter(e => e.categoria === c.key).length;
        const on = _infraFiltro.categoria === c.key;
        return `<button type="button" class="infra-cat-chip ${on ? 'on' : ''}" style="--cat:${c.cor};" onclick="toggleInfraCatChip('${c.key}')" title="Filtrar ${c.plural}">
      <span class="infra-cat-chip-ico">${_infraIco(c.icone, 15)}</span>
      <span class="infra-cat-chip-n">${n}</span>
      <span class="infra-cat-chip-lbl">${c.plural}</span>
    </button>`;
    }).join('') + `<div class="infra-cat-total"><span>${total}</span> no total · <span>${foraMapa}</span> fora do mapa</div>`;
}

function _infraEmptyState(ico, titulo, msg) {
    return `<div class="infra-empty">
    <div class="infra-empty-ico">${_infraIco(ico, 30)}</div>
    <div class="infra-empty-title">${_infraEsc(titulo)}</div>
    <div class="infra-empty-msg">${_infraEsc(msg)}</div>
  </div>`;
}

function _infraEquipCard(e) {
    const cat = _infraCat(e.categoria);
    const st = _infraStatus(e.status);
    const loc = _infraLocalInfo(_infraLocal(e));
    const acoes = _infraCanManage ? `
    <div class="infra-card-actions">
      <button class="infra-icon-btn" title="Editar" onclick="openInfraEquipForm('${e.id}')">${_infraPencil(14)}</button>
      <button class="infra-icon-btn danger" title="Excluir" onclick="askDeleteInfraEquip('${e.id}')">${_infraTrash(14)}</button>
    </div>` : '';
    const sub = [e.marca, e.modelo].filter(Boolean).join(' ') || cat.label;
    const linhas = [];
    if (e.ip || e.hostname) {
        linhas.push(`<div class="infra-card-line">${_infraIco('network', 13)}<span><b class="infra-mono">${_infraEsc(e.ip || '—')}</b>${e.hostname ? ' · ' + _infraEsc(e.hostname) : ''}</span></div>`);
    }
    if (e.categoria === 'roteador') {
        const m = _infraModeloRede(e.modeloRede);
        const canais = [e.canal24 ? '2.4: ' + e.canal24 : '', e.canal5 ? '5: ' + e.canal5 : ''].filter(Boolean).join(' · ');
        linhas.push(`<div class="infra-card-line">${_infraIco('wifi', 13)}<span>${_infraEsc(e.ssid || 'SSID não informado')}${canais ? ' · canais ' + canais : ''}</span></div>`);
        if (m) linhas.push(`<div class="infra-card-line">${_infraIco('radio-tower', 13)}<span>${_infraEsc(m.nome)}</span></div>`);
    } else if (e.conexao) {
        linhas.push(`<div class="infra-card-line">${_infraIco(e.conexao === 'wifi' ? 'wifi' : 'cable', 13)}<span>${e.conexao === 'wifi' ? 'Wi-Fi' : 'Cabo'}</span></div>`);
    }
    if (e.responsavel || e.setor) {
        linhas.push(`<div class="infra-card-line">${_infraIco('user', 13)}<span>${_infraEsc(e.responsavel || '—')}${e.setor ? ' · ' + _infraEsc(e.setor) : ''}</span></div>`);
    }
    if (e.observacoes) linhas.push(`<div class="infra-card-line obs">${_infraEsc(e.observacoes)}</div>`);

    const mapa = e.pos
        ? `<button type="button" class="infra-mapa-chip no" onclick="verInfraNoMapa('${e.id}')" title="Ver no mapa">${_infraIco('map-pin', 12)} Ver no mapa</button>`
        : `<span class="infra-mapa-chip fora" title="Ainda não posicionado no mapa">${_infraIco('map-pin', 12)} Fora do mapa</span>`;
    const foto = e.fotoUrl ? `<a class="infra-card-foto" href="${_infraEsc(e.fotoUrl)}" target="_blank" rel="noopener" title="Abrir foto">${_infraIco('image', 13)}</a>` : '';

    return `<div class="infra-card" style="--cat:${cat.cor};">
    <div class="infra-card-top">
      <div class="infra-card-ico">${_infraIco(cat.icone, 22)}</div>
      <div class="infra-card-head">
        <div class="infra-card-id" title="${_infraEsc(e.identificacao || '')}">${_infraEsc(e.identificacao || '—')}</div>
        <div class="infra-card-tipo">${_infraEsc(sub)}${e.patrimonio ? ' · ' + _infraEsc(e.patrimonio) : ''}</div>
      </div>
      ${acoes}
    </div>
    <div class="infra-card-body">${linhas.join('')}</div>
    <div class="infra-card-foot">
      <span class="infra-card-foot-l">
        <span class="infra-status-badge" style="--st:${st.cor};">${st.label}</span>
        <span class="infra-local-badge ${loc.key}" title="Local: ${loc.label}">${_infraIco(loc.icone, 12)}${loc.label}</span>
      </span>
      <span class="infra-card-foot-r">${foto}${mapa}</span>
    </div>
  </div>`;
}

// "Ver no mapa": abre a aba Mapa no andar do equipamento e destaca o ponto
async function verInfraNoMapa(id) {
    await openInfraTab('mapa');
    if (typeof infraMapaFocar === 'function') infraMapaFocar(id);
}

// ── Validações ─────────────────────────────────────────────────────────────────
function _infraIpValido(ip) {
    const p = ip.split('.');
    return p.length === 4 && p.every(x => /^\d{1,3}$/.test(x) && +x <= 255);
}
function _infraMacNormalizar(mac) {
    const hex = mac.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
    if (hex.length !== 12) return null;
    return hex.match(/.{2}/g).join(':');
}

// ── Formulário de Equipamento ──────────────────────────────────────────────────
let _infraEquipFormOv = null, _infraEquipFormClose = null, _infraEquipDirty = false;

function openInfraEquipForm(id) {
    if (!_infraCanManage) return;
    _infraEquipEditId = id || null;
    const e = id ? _infraEquip.find(x => x.id === id) : null;
    _infraFormCat = e?.categoria || _infraFiltro.categoria || 'computador';
    _infraFormLocal = e ? _infraLocal(e) : (_infraFiltro.local || 'adm');
    const localBtns = INFRA_LOCAIS.map(l =>
        `<button type="button" class="infra-local-opt ${l.key} ${l.key === _infraFormLocal ? 'sel' : ''}" data-local="${l.key}" onclick="_infraPickLocal('${l.key}')">${_infraIco(l.icone, 15)}<span>${l.label}</span></button>`).join('');

    const catBtns = INFRA_CATEGORIAS.map(c =>
        `<button type="button" class="infra-catpick ${c.key === _infraFormCat ? 'sel' : ''}" data-cat="${c.key}" style="--cat:${c.cor};" onclick="_infraPickCat('${c.key}')">${_infraIco(c.icone, 18)}<span>${c.label}</span></button>`).join('');
    const stOpts = INFRA_STATUS.map(s =>
        `<option value="${s.key}" ${(e?.status || 'ativo') === s.key ? 'selected' : ''}>${s.label}</option>`).join('');
    const setorAtual = e?.setor || '';
    const setores = _infraSetores.slice();
    if (setorAtual && !setores.some(s => s.nome === setorAtual)) setores.push({ nome: setorAtual });
    const setorOpts = '<option value="">Selecione…</option>' + setores.map(s =>
        `<option value="${_infraEsc(s.nome)}" ${s.nome === setorAtual ? 'selected' : ''}>${_infraEsc(s.nome)}</option>`).join('');
    const modelos = _infraModelosRede();
    const modeloSel = e?.modeloRede || modelos[0].key;
    const modeloOpts = modelos.map(m =>
        `<option value="${m.key}" ${modeloSel === m.key ? 'selected' : ''}>${_infraEsc(m.nome)}</option>`).join('')
        + (e?.modeloRede && !_infraModeloRede(e.modeloRede) ? `<option value="${_infraEsc(e.modeloRede)}" selected>Modelo removido</option>` : '');
    const canalOpts = (lista, atual) => '<option value="">Auto</option>' + lista.map(n =>
        `<option value="${n}" ${String(atual || '') === String(n) ? 'selected' : ''}>${n}</option>`).join('');
    const mIni = _infraModeloRede(e?.modeloRede) || modelos[0];
    const conexao = e?.conexao || 'cabo';

    const html = `
    <div class="infra-modal-head">
      <div class="infra-modal-title">${id ? 'Editar equipamento' : 'Novo equipamento'}</div>
      <button class="infra-x" onclick="_infraTryCloseEquipForm()">×</button>
    </div>
    <div class="infra-modal-body infra-form">
      <div class="infra-catpick-row">${catBtns}</div>

      <div class="infra-sec">Identificação</div>
      <div class="infra-grid2">
        <div class="infra-span2">
          <label class="infra-lbl">Nome</label>
          <input id="infra-f-id" class="infra-inp" type="text" maxlength="80" placeholder="Ex.: PC-RH-01" value="${_infraEsc(e?.identificacao || '')}">
        </div>
        <div>
          <label class="infra-lbl">Marca</label>
          <input id="infra-f-marca" class="infra-inp" type="text" maxlength="40" placeholder="Ex.: Dell" value="${_infraEsc(e?.marca || '')}">
        </div>
        <div>
          <label class="infra-lbl">Modelo</label>
          <input id="infra-f-modelo" class="infra-inp" type="text" maxlength="60" placeholder="Ex.: OptiPlex 3080" value="${_infraEsc(e?.modelo || '')}">
        </div>
        <div class="infra-span2">
          <label class="infra-lbl">Local</label>
          <div class="infra-local-seg">${localBtns}</div>
        </div>
        <div>
          <label class="infra-lbl">Patrimônio</label>
          <input id="infra-f-patr" class="infra-inp" type="text" maxlength="30" value="${_infraEsc(e?.patrimonio || '')}">
        </div>
        <div>
          <label class="infra-lbl">Status</label>
          <select id="infra-f-status" class="infra-inp">${stOpts}</select>
        </div>
      </div>

      <div class="infra-sec">Rede</div>
      <div class="infra-grid2">
        <div>
          <label class="infra-lbl">IP</label>
          <input id="infra-f-ip" class="infra-inp infra-mono" type="text" maxlength="15" placeholder="192.168.0.10" value="${_infraEsc(e?.ip || '')}">
        </div>
        <div>
          <label class="infra-lbl">Hostname</label>
          <input id="infra-f-host" class="infra-inp" type="text" maxlength="60" value="${_infraEsc(e?.hostname || '')}">
        </div>
        <div>
          <label class="infra-lbl">MAC</label>
          <input id="infra-f-mac" class="infra-inp infra-mono" type="text" maxlength="17" placeholder="AA:BB:CC:DD:EE:FF" value="${_infraEsc(e?.mac || '')}">
        </div>
        <div data-cats="computador notebook impressora tv">
          <label class="infra-lbl">Conexão</label>
          <select id="infra-f-conexao" class="infra-inp">
            <option value="cabo" ${conexao === 'cabo' ? 'selected' : ''}>Cabo</option>
            <option value="wifi" ${conexao === 'wifi' ? 'selected' : ''}>Wi-Fi</option>
          </select>
        </div>
      </div>

      <div class="infra-sec" data-cats="roteador">Wi-Fi</div>
      <div class="infra-grid2" data-cats="roteador">
        <div class="infra-span2">
          <label class="infra-lbl">Modelo do roteador${_infraCanManage ? ' <a href="#" class="infra-lbl-link" onclick="event.preventDefault();infraModelosRedeAbrir()">Gerenciar</a>' : ''}</label>
          <select id="infra-f-modrede" class="infra-inp" onchange="_infraModeloRedeChange()">${modeloOpts}</select>
        </div>
        <div class="infra-span2">
          <label class="infra-lbl">SSID</label>
          <input id="infra-f-ssid" class="infra-inp" type="text" maxlength="40" value="${_infraEsc(e?.ssid || '')}">
        </div>
        <div>
          <label class="infra-lbl">Canal 2.4 GHz</label>
          <select id="infra-f-c24" class="infra-inp">${canalOpts(INFRA_CANAIS_24, e?.canal24)}</select>
        </div>
        <div>
          <label class="infra-lbl">Canal 5 GHz</label>
          <select id="infra-f-c5" class="infra-inp">${canalOpts(INFRA_CANAIS_5, e?.canal5)}</select>
        </div>
        <div>
          <label class="infra-lbl">Potência 2.4 GHz <span class="infra-lbl-opt">(dBm)</span></label>
          <input id="infra-f-p24" class="infra-inp infra-mono" type="number" min="1" max="30" step="1" value="${e?.potencia24 ?? mIni.pot24}">
        </div>
        <div>
          <label class="infra-lbl">Potência 5 GHz <span class="infra-lbl-opt">(dBm)</span></label>
          <input id="infra-f-p5" class="infra-inp infra-mono" type="number" min="1" max="30" step="1" value="${e?.potencia5 ?? mIni.pot5}">
        </div>
      </div>

      <div class="infra-sec">Responsável</div>
      <div class="infra-grid2">
        <div>
          <label class="infra-lbl">Usuário</label>
          <input id="infra-f-resp" class="infra-inp" type="text" maxlength="60" value="${_infraEsc(e?.responsavel || '')}">
        </div>
        <div>
          <label class="infra-lbl">Setor</label>
          <select id="infra-f-setor" class="infra-inp">${setorOpts}</select>
        </div>
        <div class="infra-span2">
          <label class="infra-lbl">Foto <span class="infra-lbl-opt">(link, opcional)</span></label>
          <input id="infra-f-foto" class="infra-inp" type="url" placeholder="https://…" value="${_infraEsc(e?.fotoUrl || '')}">
        </div>
        <div class="infra-span2">
          <label class="infra-lbl">Observações</label>
          <textarea id="infra-f-obs" class="infra-inp" rows="2" maxlength="500">${_infraEsc(e?.observacoes || '')}</textarea>
        </div>
      </div>
    </div>
    <div class="infra-modal-foot">
      <button class="btn-secondary" onclick="_infraTryCloseEquipForm()">Cancelar</button>
      <button class="btn-primary" onclick="saveInfraEquip()">${id ? 'Salvar' : 'Cadastrar'}</button>
    </div>`;
    const { ov, close } = _infraOverlay(html, { width: 'min(560px,94vw)', noBackdropClose: true });
    _infraEquipFormOv = ov; _infraEquipFormClose = close;
    _infraEquipDirty = false;
    ov.querySelectorAll('.infra-inp').forEach(el => el.addEventListener('input', () => { _infraEquipDirty = true; }));
    _infraAplicarCatForm();
    setTimeout(() => ov.querySelector('#infra-f-id')?.focus(), 40);
}

function _infraPickLocal(key) {
    if (!INFRA_LOCAIS.some(l => l.key === key)) return;
    if (_infraFormLocal !== key) _infraEquipDirty = true;
    _infraFormLocal = key;
    _infraEquipFormOv?.querySelectorAll('.infra-local-opt').forEach(b => b.classList.toggle('sel', b.dataset.local === key));
}

function _infraPickCat(key) {
    if (_infraFormCat !== key) _infraEquipDirty = true;
    _infraFormCat = key;
    _infraAplicarCatForm();
}

function _infraAplicarCatForm() {
    const ov = _infraEquipFormOv;
    if (!ov) return;
    ov.querySelectorAll('.infra-catpick').forEach(b => b.classList.toggle('sel', b.dataset.cat === _infraFormCat));
    ov.querySelectorAll('[data-cats]').forEach(el => {
        el.style.display = el.dataset.cats.split(' ').includes(_infraFormCat) ? '' : 'none';
    });
}

// Trocar o modelo preenche as potências com o máximo do modelo
function _infraModeloRedeChange() {
    const m = _infraModeloRede(document.getElementById('infra-f-modrede')?.value);
    if (!m) return;
    const p24 = document.getElementById('infra-f-p24');
    const p5 = document.getElementById('infra-f-p5');
    if (p24) p24.value = m.pot24;
    if (p5) p5.value = m.pot5;
}

function _infraTryCloseEquipForm() {
    if (!_infraEquipFormClose) return;
    const fechar = () => { _infraEquipFormClose(); _infraEquipFormClose = null; _infraEquipFormOv = null; };
    if (_infraEquipDirty) {
        _infraConfirm('Descartar alterações?', 'As alterações deste equipamento serão perdidas.', { ok: 'Descartar', danger: true })
            .then(ok => { if (ok) fechar(); });
    } else fechar();
}

async function saveInfraEquip() {
    const val = id => (document.getElementById(id)?.value || '').trim();
    const categoria = _infraFormCat;
    const identificacao = val('infra-f-id');
    const ip = val('infra-f-ip');
    const macBruto = val('infra-f-mac');

    if (!_infraCat(categoria)) { showNotification('Selecione a categoria.', 'error'); return; }
    if (!identificacao) { showNotification('Informe o nome.', 'error'); return; }
    if (ip && !_infraIpValido(ip)) { showNotification('IP inválido.', 'error'); return; }
    let mac = '';
    if (macBruto) {
        mac = _infraMacNormalizar(macBruto);
        if (!mac) { showNotification('MAC inválido.', 'error'); return; }
    }

    const data = {
        categoria, identificacao,
        local: _infraFormLocal === 'producao' ? 'producao' : 'adm',
        marca: val('infra-f-marca'),
        modelo: val('infra-f-modelo'),
        patrimonio: val('infra-f-patr'),
        status: val('infra-f-status') || 'ativo',
        ip, mac,
        hostname: val('infra-f-host'),
        responsavel: val('infra-f-resp'),
        setor: val('infra-f-setor'),
        fotoUrl: val('infra-f-foto'),
        observacoes: val('infra-f-obs'),
    };
    if (categoria === 'roteador') {
        const p24 = parseInt(val('infra-f-p24'), 10);
        const p5 = parseInt(val('infra-f-p5'), 10);
        if (!(p24 >= 1 && p24 <= 30) || !(p5 >= 1 && p5 <= 30)) { showNotification('Potência entre 1 e 30 dBm.', 'error'); return; }
        Object.assign(data, {
            modeloRede: val('infra-f-modrede'),
            ssid: val('infra-f-ssid'),
            canal24: val('infra-f-c24') ? parseInt(val('infra-f-c24'), 10) : null,
            canal5: val('infra-f-c5') ? parseInt(val('infra-f-c5'), 10) : null,
            potencia24: p24, potencia5: p5,
        });
    } else {
        data.conexao = val('infra-f-conexao') || 'cabo';
    }
    // Campos que não pertencem à categoria escolhida (limpos ao editar)
    const limpar = categoria === 'roteador'
        ? ['conexao']
        : ['modeloRede', 'ssid', 'canal24', 'canal5', 'potencia24', 'potencia5'];

    // Aviso de IP / MAC repetido (não bloqueia: pode ser reserva ou troca)
    const outros = _infraEquip.filter(x => x.id !== _infraEquipEditId);
    const dupIp = ip && outros.find(x => x.ip === ip);
    const dupMac = mac && outros.find(x => x.mac === mac);
    if (dupIp || dupMac) {
        const qual = dupIp ? `O IP ${ip} já está em "${dupIp.identificacao}".` : `O MAC ${mac} já está em "${dupMac.identificacao}".`;
        const ok = await _infraConfirm('Endereço repetido', qual + ' Salvar mesmo assim?', { ok: 'Salvar' });
        if (!ok) return;
    }

    try {
        if (_infraEquipEditId) {
            data.atualizadoEm = firebase.firestore.FieldValue.serverTimestamp();
            data.atualizadoPor = currentUser?.username || '';
            limpar.forEach(k => { data[k] = firebase.firestore.FieldValue.delete(); });
            await db.collection('infra_equipamentos').doc(_infraEquipEditId).update(data);
            showNotification('Equipamento atualizado! ✅', 'success');
        } else {
            data.pos = null;
            data.criadoEm = firebase.firestore.FieldValue.serverTimestamp();
            data.criadoPor = currentUser?.username || '';
            await db.collection('infra_equipamentos').add(data);
            showNotification('Equipamento cadastrado! ✅', 'success');
        }
        _infraEquipDirty = false;
        if (_infraEquipFormClose) { _infraEquipFormClose(); _infraEquipFormClose = null; _infraEquipFormOv = null; }
    } catch (err) {
        console.error('[saveInfraEquip]', err);
        showNotification('Erro ao salvar. Verifique as regras do Firestore.', 'error');
    }
}

function askDeleteInfraEquip(id) {
    if (!_infraCanManage) return;
    const e = _infraEquip.find(x => x.id === id);
    _infraConfirm('Excluir equipamento?', `"${e?.identificacao || 'Este equipamento'}" será removido permanentemente.`, { ok: 'Excluir', danger: true })
        .then(async ok => {
            if (!ok) return;
            try {
                await db.collection('infra_equipamentos').doc(id).delete();
                showNotification('Equipamento excluído.', 'success');
            } catch (err) { console.error('[delInfraEquip]', err); showNotification('Erro ao excluir.', 'error'); }
        });
}

// ── Overlay helper ─────────────────────────────────────────────────────────────
// ── Modelos de roteador (catálogo no Firestore) ────────────────────────────────
let _infraModelosOv = null;
let _infraModelosClose = null;
let _infraModeloEdit = null;    // null = lista · '' = novo · id = editando
function infraModelosRedeAbrir() {
    if (!_infraCanManage || _infraModelosOv) return;
    _infraModeloEdit = null;
    const { ov, close } = _infraOverlay('<div id="infra-modelos-box"></div>', { width: 'min(560px,94vw)' });
    _infraModelosOv = ov;
    _infraModelosClose = () => { close(); _infraModelosOv = null; _infraModelosClose = null; };
    ov.addEventListener('mousedown', ev => { if (ev.target === ov) { _infraModelosOv = null; _infraModelosClose = null; } });
    _infraModelosRender();
}
function _infraModelosEmUso(key) { return (_infraEquip || []).filter(e => e.categoria === 'roteador' && e.modeloRede === key).length; }
function _infraModelosRender() {
    const box = _infraModelosOv && _infraModelosOv.querySelector('#infra-modelos-box'); if (!box) return;
    const lista = _infraModelosRede();
    const salvo = !!(_infraModelosRedeDb && _infraModelosRedeDb.length);
    if (_infraModeloEdit === null) {
        box.innerHTML = `
        <div class="infra-modal-head"><div class="infra-modal-title">Modelos de roteador</div><button class="infra-x" onclick="_infraModelosClose()">×</button></div>
        <div class="infra-modal-body">
          ${lista.map(m => {
            const uso = _infraModelosEmUso(m.key);
            return `<div class="infra-modelo-row">
              <div class="infra-modelo-info"><b>${_infraEsc(m.nome)}</b>
                <small>${_infraEsc(m.wifi || '')} · ${m.pot24} / ${m.pot5} dBm · 5 GHz ${m.larg5 || 80} MHz · ${m.clientesRec || '—'} clientes recomendados · ${uso} em uso</small></div>
              ${salvo ? `<button class="infra-icon-btn" title="Editar" onclick="_infraModeloForm('${m.key}')">${_infraPencil(14)}</button>
              <button class="infra-icon-btn danger" title="${uso ? 'Em uso' : 'Excluir'}" ${uso ? 'disabled' : ''} onclick="_infraModeloExcluir('${m.key}')">${_infraTrash(14)}</button>` : ''}
            </div>`;
        }).join('')}
          ${salvo ? '' : '<div class="infra-confirm-msg">Gravando o catálogo no Firestore…</div>'}
        </div>
        <div class="infra-modal-foot"><button class="btn-secondary" onclick="_infraModelosClose()">Fechar</button><button class="btn-primary" ${salvo ? '' : 'disabled'} onclick="_infraModeloForm('')">Novo modelo</button></div>`;
        return;
    }
    const m = _infraModeloEdit ? (_infraModeloRede(_infraModeloEdit) || {}) : { wifi: 'Wi-Fi 6', pot24: 20, pot5: 23, larg5: 80, maxClientes: 100, clientesRec: 30 };
    const op = (lista, atual) => lista.map(v => `<option value="${v}" ${String(atual) === String(v) ? 'selected' : ''}>${v}</option>`).join('');
    box.innerHTML = `
    <div class="infra-modal-head"><div class="infra-modal-title">${_infraModeloEdit ? 'Editar modelo' : 'Novo modelo'}</div><button class="infra-x" onclick="_infraModeloEdit=null;_infraModelosRender()">×</button></div>
    <div class="infra-modal-body infra-form"><div class="infra-grid2">
      <div class="infra-span2"><label class="infra-lbl">Nome</label><input id="im-nome" class="infra-inp" type="text" maxlength="80" placeholder="Ex.: TP-Link Omada EAP650" value="${_infraEsc(m.nome || '')}"></div>
      <div><label class="infra-lbl">Padrão</label><select id="im-wifi" class="infra-inp">${op(['Wi-Fi 4', 'Wi-Fi 5', 'Wi-Fi 6', 'Wi-Fi 6E', 'Wi-Fi 7'], m.wifi)}</select></div>
      <div><label class="infra-lbl">Largura 5 GHz <span class="infra-lbl-opt">(MHz)</span></label><select id="im-larg" class="infra-inp">${op([20, 40, 80, 160], m.larg5 || 80)}</select></div>
      <div><label class="infra-lbl">Potência 2.4 GHz <span class="infra-lbl-opt">(dBm)</span></label><input id="im-p24" class="infra-inp infra-mono" type="number" min="1" max="30" step="1" value="${m.pot24 ?? 20}"></div>
      <div><label class="infra-lbl">Potência 5 GHz <span class="infra-lbl-opt">(dBm)</span></label><input id="im-p5" class="infra-inp infra-mono" type="number" min="1" max="30" step="1" value="${m.pot5 ?? 23}"></div>
      <div><label class="infra-lbl">Clientes máx. <span class="infra-lbl-opt">(fabricante)</span></label><input id="im-max" class="infra-inp infra-mono" type="number" min="1" max="2000" step="1" value="${m.maxClientes ?? 100}"></div>
      <div><label class="infra-lbl">Clientes recomendados</label><input id="im-rec" class="infra-inp infra-mono" type="number" min="1" max="500" step="1" value="${m.clientesRec ?? 30}"></div>
    </div></div>
    <div class="infra-modal-foot"><button class="btn-secondary" onclick="_infraModeloEdit=null;_infraModelosRender()">Voltar</button><button class="btn-primary" onclick="_infraModeloSalvar()">Salvar</button></div>`;
    setTimeout(() => box.querySelector('#im-nome')?.focus(), 30);
}
function _infraModeloForm(key) { _infraModeloEdit = key; _infraModelosRender(); }
async function _infraModeloSalvar() {
    const box = _infraModelosOv; if (!box) return;
    const v = id => (box.querySelector('#' + id)?.value || '').trim();
    const n = id => parseInt(v(id), 10);
    const dados = { nome: v('im-nome'), wifi: v('im-wifi'), larg5: n('im-larg'), pot24: n('im-p24'), pot5: n('im-p5'), maxClientes: n('im-max'), clientesRec: n('im-rec') };
    if (!dados.nome) { showNotification('Informe o nome.', 'error'); return; }
    if (!(dados.pot24 >= 1 && dados.pot24 <= 30) || !(dados.pot5 >= 1 && dados.pot5 <= 30)) { showNotification('Potência entre 1 e 30 dBm.', 'error'); return; }
    if (!(dados.maxClientes >= 1) || !(dados.clientesRec >= 1)) { showNotification('Informe os clientes.', 'error'); return; }
    if (_infraModelosRede().some(m => m.key !== _infraModeloEdit && (m.nome || '').toLowerCase() === dados.nome.toLowerCase())) { showNotification('Já existe um modelo com esse nome.', 'error'); return; }
    try {
        if (_infraModeloEdit) {
            await db.collection('infra_modelos_rede').doc(_infraModeloEdit).update(Object.assign(dados, { atualizadoEm: firebase.firestore.FieldValue.serverTimestamp(), atualizadoPor: currentUser?.username || '' }));
        } else {
            await db.collection('infra_modelos_rede').add(Object.assign(dados, { criadoEm: firebase.firestore.FieldValue.serverTimestamp(), criadoPor: currentUser?.username || '' }));
        }
        showNotification('Modelo salvo! ✅', 'success');
        _infraModeloEdit = null; _infraModelosRender();
    } catch (err) { console.error('[infra_modelos_rede]', err); showNotification('Erro ao salvar. Verifique as regras do Firestore.', 'error'); }
}
function _infraModeloExcluir(key) {
    if (_infraModelosEmUso(key)) return;
    const m = _infraModeloRede(key);
    _infraConfirm('Excluir modelo?', `"${m?.nome || 'Este modelo'}" sai do catálogo.`, { ok: 'Excluir', danger: true }).then(async ok => {
        if (!ok) return;
        try { await db.collection('infra_modelos_rede').doc(key).delete(); showNotification('Modelo excluído.', 'success'); }
        catch (err) { console.error('[infra_modelos_rede]', err); showNotification('Erro ao excluir.', 'error'); }
    });
}

function _infraOverlay(html, opts) {
    opts = opts || {};
    const ov = document.createElement('div');
    ov.className = 'infra-overlay';
    ov.innerHTML = `<div class="infra-modal" style="${opts.width ? 'width:' + opts.width + ';' : ''}">${html}</div>`;
    document.body.appendChild(ov);
    const close = () => ov.remove();
    ov.addEventListener('mousedown', ev => { if (ev.target === ov && !opts.noBackdropClose) close(); });
    requestAnimationFrame(() => ov.classList.add('show'));
    return { ov, close };
}

// ── Ícones de ação (lápis/lixeira) ─────────────────────────────────────────────
function _infraPencil(s) { s = s || 14; return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`; }
function _infraTrash(s) { s = s || 14; return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>`; }

// ── Confirmação genérica (modal custom, nunca confirm nativo) ──────────────────
function _infraConfirm(title, msg, opts) {
    opts = opts || {};
    return new Promise(resolve => {
        const okLabel = opts.ok || 'Confirmar';
        const danger = !!opts.danger;
        const solo = !!opts.soloOk;
        const html = `
      <div class="infra-modal-head">
        <div class="infra-modal-title">${_infraEsc(title)}</div>
      </div>
      <div class="infra-modal-body"><p class="infra-confirm-msg">${_infraEsc(msg)}</p></div>
      <div class="infra-modal-foot">
        ${solo ? '' : '<button class="btn-secondary" id="_infra-cf-no">Cancelar</button>'}
        <button class="${danger ? 'btn-danger' : 'btn-primary'}" id="_infra-cf-yes">${_infraEsc(okLabel)}</button>
      </div>`;
        const { ov, close } = _infraOverlay(html, { width: 'min(400px,92vw)', noBackdropClose: true });
        ov.querySelector('#_infra-cf-yes').onclick = () => { close(); resolve(true); };
        const no = ov.querySelector('#_infra-cf-no');
        if (no) no.onclick = () => { close(); resolve(false); };
    });
}
