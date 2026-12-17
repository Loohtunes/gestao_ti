// ===== INFRAESTRUTURA — MAPA INTERATIVO (T.I) — Premovale =====
// Plantas por andar (imagem de fundo + paredes, salas, móveis e equipamentos em metros),
// com editor para admins do T.I. Coordenadas locais do andar em metros; "offset" alinha
// os andares entre si (coordenada global = local + offset), usado pela Vista Técnica.
// Depende de infraestrutura.js (helpers _infra*, _infraEquip, _infraCanManage).

// ── Catálogos ────────────────────────────────────────────────────────────────
const INFRA_PLANTAS = [
    { key: '1-pavimento', nome: '1º Pavimento' },
    { key: '2-pavimento', nome: '2º Pavimento' },
    { key: 'producao', nome: 'Produção', extra: true },   // área fabril (fica fora do "Criar 1º e 2º pavimento")
];
const INFRA_MATERIAIS = [
    { key: 'alvenaria', label: 'Alvenaria', esp: 0.15 },
    { key: 'concreto', label: 'Concreto', esp: 0.20 },
    { key: 'drywall', label: 'Drywall', esp: 0.10 },
    { key: 'divisoria', label: 'Divis\u00f3ria', esp: 0.05 },
    { key: 'vidro', label: 'Vidro', esp: 0.04 },
    { key: 'madeira', label: 'Madeira', esp: 0.04 },
    { key: 'metal', label: 'Metal', esp: 0.05 },
];
// Portas: ficam na lista de paredes com tipo 'porta' (aberta/fechada muda o mapa de calor)
const INFRA_PORTAS = [
    { key: 'porta-madeira', label: 'Madeira', esp: 0.04 },
    { key: 'porta-vidro', label: 'Vidro', esp: 0.02 },
    { key: 'porta-metal', label: 'Metal', esp: 0.05 },
    { key: 'porta-divisoria', label: 'Divisória', esp: 0.04 },
];
function _mpMaterial(k) { return INFRA_MATERIAIS.find(m => m.key === k) || INFRA_PORTAS.find(m => m.key === k) || INFRA_MATERIAIS[0]; }
function _mpEhPorta(w) { return !!w && w.tipo === 'porta'; }
function _mpEhTipoPorta(k) { return String(k || '').startsWith('porta-'); }
const INFRA_MOVEIS_LIB = [
    { key: 'lib:mesa', label: 'Mesa reta', w: 1.2, h: 0.6, d: 'M-0.6 -0.3L0.6 -0.3L0.6 0.3L-0.6 0.3Z' },
    { key: 'lib:mesa-l', label: 'Mesa em L', w: 1.5, h: 1.5, d: 'M-0.75 -0.75L0.75 -0.75L0.75 -0.15L-0.15 -0.15L-0.15 0.75L-0.75 0.75Z' },
    { key: 'lib:reuniao', label: 'Mesa de reuni\u00e3o', w: 2.4, h: 1, d: 'M-1.2 -0.5L1.2 -0.5L1.2 0.5L-1.2 0.5Z' },
    { key: 'lib:redonda', label: 'Mesa redonda', w: 1.2, h: 1.2, d: 'M0 -0.6C0.3314 -0.6 0.6 -0.3314 0.6 0C0.6 0.3314 0.3314 0.6 0 0.6C-0.3314 0.6 -0.6 0.3314 -0.6 0C-0.6 -0.3314 -0.3314 -0.6 0 -0.6Z' },
    { key: 'lib:cadeira', label: 'Cadeira', w: 0.5, h: 0.5, d: 'M-0.22 -0.18L0.22 -0.18L0.22 0.24L-0.22 0.24Z M-0.24 -0.26L0.24 -0.26' },
    { key: 'lib:armario', label: 'Arm\u00e1rio', w: 0.9, h: 0.5, d: 'M-0.45 -0.25L0.45 -0.25L0.45 0.25L-0.45 0.25Z M0 -0.25L0 0.25' },
    { key: 'lib:rack', label: 'Rack', w: 0.6, h: 0.8, d: 'M-0.3 -0.4L0.3 -0.4L0.3 0.4L-0.3 0.4Z M-0.3 -0.4L0.3 0.4' },
    { key: 'lib:reuleaux', label: 'Mesa Reuleaux', w: 1.6, h: 1.6, d: 'M0 -0.8C-0.495 -0.5142 -0.8 0.014 -0.8 0.5856C-0.305 0.8715 0.305 0.8715 0.8 0.5856C0.8 0.014 0.495 -0.5142 0 -0.8Z' },
    { key: 'lib:estacao-dupla', label: 'Esta\u00e7\u00e3o dupla', w: 2.4, h: 1.2, d: 'M-1.2 -0.6L1.2 -0.6L1.2 0.6L-1.2 0.6Z M-1.2 0L1.2 0 M0 -0.6L0 0.6' },
    { key: 'lib:mesa-u', label: 'Mesa em U', w: 2.4, h: 1.8, d: 'M-1.2 -0.9L1.2 -0.9L1.2 0.9L0.6 0.9L0.6 -0.3L-0.6 -0.3L-0.6 0.9L-1.2 0.9Z' },
    { key: 'lib:gaveteiro', label: 'Gaveteiro', w: 0.4, h: 0.5, d: 'M-0.2 -0.25L0.2 -0.25L0.2 0.25L-0.2 0.25Z M-0.2 -0.08L0.2 -0.08 M-0.2 0.08L0.2 0.08' },
    { key: 'lib:sofa', label: 'Sof\u00e1', w: 1.8, h: 0.8, d: 'M-0.9 -0.4L0.9 -0.4L0.9 0.4L-0.9 0.4Z M-0.9 -0.15L0.9 -0.15 M-0.72 -0.15L-0.72 0.4 M0.72 -0.15L0.72 0.4' },
    { key: 'lib:estante-piso', label: 'Estante com piso', w: 4.35, h: 0.85, alt: 4.3, d: 'M-2.175 -0.425L2.175 -0.425L2.175 0.425L-2.175 0.425Z M-2.175 0.125L-1.875 0.425 M-2.175 -0.175L-1.575 0.425 M-2.125 -0.425L-1.275 0.425 M-1.825 -0.425L-0.975 0.425 M-1.525 -0.425L-0.675 0.425 M-1.225 -0.425L-0.375 0.425 M-0.925 -0.425L-0.075 0.425 M-0.625 -0.425L0.225 0.425 M-0.325 -0.425L0.525 0.425 M-0.025 -0.425L0.825 0.425 M0.275 -0.425L1.125 0.425 M0.575 -0.425L1.425 0.425 M0.875 -0.425L1.725 0.425 M1.175 -0.425L2.025 0.425 M1.475 -0.425L2.175 0.275 M1.775 -0.425L2.175 -0.025 M2.075 -0.425L2.175 -0.325' },
    { key: 'lib:bancada', label: 'Bancada', w: 2, h: 0.6, d: 'M-1 -0.3L1 -0.3L1 0.3L-1 0.3Z M-1 -0.22L1 -0.22' },
    { key: 'lib:redonda-p', label: 'Mesa redonda pequena', w: 0.8, h: 0.8, d: 'M0 -0.4C0.2209 -0.4 0.4 -0.2209 0.4 0C0.4 0.2209 0.2209 0.4 0 0.4C-0.2209 0.4 -0.4 0.2209 -0.4 0C-0.4 -0.2209 -0.2209 -0.4 0 -0.4Z' },
    // Produção (alturas em metros; base = onde começa a parte que tapa a visão)
    // Pórtico: pernas do chão até o topo nas duas pontas + viga de "base" até o topo; encaixa nos trilhos
    { key: 'lib:portico', label: 'Pórtico rolante', grupo: 'producao', w: 20, h: 1.2, alt: 10, base: 8.5, pernas: 0.8, trilho: true, d: 'M-10 -0.6L10 -0.6L10 0.6L-10 0.6Z M-10 -0.6L-9.2 -0.6L-9.2 0.6L-10 0.6Z M9.2 -0.6L10 -0.6L10 0.6L9.2 0.6Z M-9.2 -0.6L9.2 0.6 M-9.2 0.6L9.2 -0.6 M-1 -0.6L-1 0.6L1 0.6L1 -0.6' },
    { key: 'lib:ponte', label: 'Ponte rolante', grupo: 'producao', w: 20, h: 1, alt: 9, base: 8, trilho: true, d: 'M-10 -0.5L10 -0.5L10 0.5L-10 0.5Z M-10 0L10 0 M-0.8 -0.5L-0.8 0.5L0.8 0.5L0.8 -0.5' },
    { key: 'lib:esteira', label: 'Esteira / correia', grupo: 'producao', w: 15, h: 1.2, alt: 4, base: 2.5, d: 'M-7.5 -0.6L7.5 -0.6L7.5 0.6L-7.5 0.6Z M-6 -0.6L-6 0.6 M-4.5 -0.6L-4.5 0.6 M-3 -0.6L-3 0.6 M-1.5 -0.6L-1.5 0.6 M0 -0.6L0 0.6 M1.5 -0.6L1.5 0.6 M3 -0.6L3 0.6 M4.5 -0.6L4.5 0.6 M6 -0.6L6 0.6' },
    { key: 'lib:silo', label: 'Silo', grupo: 'producao', w: 4, h: 4, alt: 15, d: 'M0 -2C1.1046 -2 2 -1.1046 2 0C2 1.1046 1.1046 2 0 2C-1.1046 2 -2 1.1046 -2 0C-2 -1.1046 -1.1046 -2 0 -2Z M-1.414 -1.414L1.414 1.414 M-1.414 1.414L1.414 -1.414' },
    { key: 'lib:reservatorio', label: 'Reservatório', grupo: 'producao', w: 5, h: 5, alt: 6, d: 'M0 -2.5C1.3807 -2.5 2.5 -1.3807 2.5 0C2.5 1.3807 1.3807 2.5 0 2.5C-1.3807 2.5 -2.5 1.3807 -2.5 0C-2.5 -1.3807 -1.3807 -2.5 0 -2.5Z M0 -1.5C0.8284 -1.5 1.5 -0.8284 1.5 0C1.5 0.8284 0.8284 1.5 0 1.5C-0.8284 1.5 -1.5 0.8284 -1.5 0C-1.5 -0.8284 -0.8284 -1.5 0 -1.5Z' },
    { key: 'lib:maquina', label: 'Máquina', grupo: 'producao', w: 3, h: 2, alt: 3, d: 'M-1.5 -1L1.5 -1L1.5 1L-1.5 1Z M-1.5 -1L1.5 1 M-1.5 1L1.5 -1' },
];
// Trilhos dos pórticos (vêm do JSON da planta): [{x1,y1,x2,y2}] em metros
function _mpTrilhos(a) { const j = a && a.planta ? _mpPlantaCache[a.planta] : null; return (j && j.trilhos) || []; }
// Pórtico/ponte: fica perpendicular aos trilhos, com o vão entre o trilho de cada lado, e só desliza ao longo deles
function _mpEncaixarTrilho(a, m) {
    const md = _mpModelo(a, m.m); if (!md || !md.trilho || m.livre) return false;
    const ts = _mpTrilhos(a); if (!ts.length) return false;
    let cima = null, baixo = null;
    ts.forEach(t => {
        let x1 = t.x1, y1 = t.y1, x2 = t.x2, y2 = t.y2; if (x2 < x1) { [x1, x2] = [x2, x1]; [y1, y2] = [y2, y1]; }
        const L = Math.hypot(x2 - x1, y2 - y1); if (L < 1) return;
        const ux = (x2 - x1) / L, uy = (y2 - y1) / L, u = (m.x - x1) * ux + (m.y - y1) * uy;
        if (u < 0 || u > L) return;
        const d = (m.y - y1) * ux - (m.x - x1) * uy;   // distância com sinal (normal "para baixo")
        const r = { t: { x1, y1, ux, uy }, d };
        if (d >= 0 && (!cima || d < cima.d)) cima = r;
        if (d < 0 && (!baixo || d > baixo.d)) baixo = r;
    });
    if (!cima || !baixo) return false;
    const vao = cima.d - baixo.d; if (vao < 3 || vao > 80) return false;
    const { ux, uy } = cima.t;
    // centro no meio do vão, mantendo a posição ao longo do trilho
    const meio = (cima.d + baixo.d) / 2;
    m.x = _mpR(m.x + uy * meio, 3); m.y = _mpR(m.y - ux * meio, 3);
    m.rot = _mpR(((Math.atan2(uy, ux) * 180 / Math.PI + 90) % 360 + 360) % 360, 2);
    m.sx = _mpR(vao / (md.w || 1), 4) * (m.sx < 0 ? -1 : 1);
    return true;
}
function _mpRackNorm(v) { v = String(v || '').trim().toUpperCase(); return /^\d$/.test(v) ? '0' + v : v; }
function _mpBaseModelo(a, key) { const md = _mpModelo(a, key); return (md && md.base) || 0; }
const MP_TOOLS = [
    { key: 'sel', label: 'Selecionar', ico: '<path d="M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z"/>' },
    { key: 'parede', label: 'Parede', ico: '<path d="M3 21 21 3"/><circle cx="3" cy="21" r="1.5"/><circle cx="21" cy="3" r="1.5"/>' },
    { key: 'sala', label: 'Sala', ico: '<path d="M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4"/><rect width="10" height="8" x="7" y="8" rx="1"/>' },
    { key: 'movel', label: 'Móvel', ico: '<path d="M3 10h18M5 10v10M19 10v10M7 10V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v4"/>' },
    { key: 'equip', label: 'Equipamento', ico: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>' },
    { key: 'camera', label: 'Câmera', ico: '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>' },
    { key: 'escala', label: 'Escala', ico: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2M11.5 9.5l2-2M8.5 6.5l2-2M17.5 15.5l2-2"/>' },
    { key: 'alinhar', label: 'Alinhar andar', ico: '<path d="M12 2v20M2 12h20"/><path d="m15 5-3-3-3 3M15 19l-3 3-3-3M5 9l-3 3 3 3M19 9l3 3-3 3"/>' },
];
const MP_SNAP = 0.05;           // grade de encaixe (m)
const MP_SNAP_PX = 10;          // raio de ímã em pontos existentes (px de tela)

// ── Estado ───────────────────────────────────────────────────────────────────
let _mpAndares = [];
let _mpAndarId = null;
let _mpUnsub = null;
let _mpIniciado = false;
let _mpPlantaCache = {};
let _mpView = null;              // viewBox {x,y,w,h} (m)
let _mpViewPorAndar = {};
let _mpEdit = false;
let _mpDraft = null;             // cópia editável do andar
let _mpBaseRev = 0;
let _mpEqPend = {};              // id equipamento -> pos | null (alterações não salvas)
let _mpUndo = [], _mpRedo = [];
let _mpDirty = false;
let _mpTool = 'sel';
let _mpSel = [];                 // [{k:'parede'|'sala'|'movel'|'equip', id}]
let _mpTab = 'sel';              // aba do painel lateral
let _mpLib = 'lib:mesa';
let _mpPiso = 't';                 // piso em edição/visão nas áreas com laje: 't' (térreo) ou 'sup' (superior)         // móvel escolhido na biblioteca
let _mpEqPlace = null;           // equipamento escolhido para posicionar
let _mpRefId = '';               // andar de referência (fantasma)
let _mpDrag = null;
let _mpTmp = null;               // estado temporário da ferramenta (parede/sala/escala/alinhar)
let _mpHover = null;
let _mpFoco = null;              // equipamento destacado ("Ver no mapa")
let _mpFocoPend = null;          // "Ver no mapa" pedido antes dos andares carregarem
let _mpCarregado = false;
let _mpBusca = '';
let _mpSpace = false;
let _mpUltClique = null;
let _mpVtxClique = null;          // último clique num ponto da sala (duplo clique remove o ponto)
let _mpPortaPrevInv = false;      // mouse sobre "Inverter lado": prévia do lado oposto
let _mpModo = 'planta';           // 'planta' | 'tecnica' | 'cftv' (Vista Técnica, infra_tecnica.js)
let _mpParedeTipo = 'alvenaria';  // tipo usado nas próximas paredes desenhadas
let _mpParedeEsp = 0.15;
let _mpGhostOp = 0.45;           // transparência do andar de referência (Alinhar)
const _mpMigrando = new Set();
let _mpCam = (() => {
    const def = { planta: true, paredes: true, moveis: true, salas: true, equip: true, cameras: true, dwg: true };
    try { return Object.assign(def, JSON.parse(localStorage.getItem('infra-mapa-camadas') || '{}')); } catch (e) { return def; }
})();

// ── Utilidades ───────────────────────────────────────────────────────────────
const _mpClone = o => JSON.parse(JSON.stringify(o));
const _mpId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const _mpR = (v, n) => { const f = Math.pow(10, n == null ? 3 : n); return Math.round(v * f) / f; };
const _mpSnapV = v => Math.round(v / MP_SNAP) * MP_SNAP;
function _mpIcoSvg(inner, s) { s = s || 16; return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`; }
function _mpAndarSalvo() { return _mpAndares.find(a => a.id === _mpAndarId) || null; }
function _mpAndar() { return _mpEdit ? _mpDraft : _mpAndarSalvo(); }
function _mpModelo(a, m) {
    if (m && m.startsWith('lib:')) return INFRA_MOVEIS_LIB.find(x => x.key === m) || INFRA_MOVEIS_LIB[0];
    return (a.modelos || {})[m] || null;
}
// Altura dos móveis (opcional): a partir de 1,50 m o móvel tapa a visão das câmeras.
// Altura padrão vem do modelo (ex.: Estante com piso 4,3 m); a do móvel (m.alt) tem prioridade.
const MP_ALT_BLOQUEIO = 1.5;
function _mpAltModelo(a, key) {
    const md = _mpModelo(a, key); if (!md) return null;
    if (md.alt) return md.alt;
    if (md.bloqueiaVisao) return 4.3;   // versões antigas
    if (Array.isArray(md.partes)) { const mx = Math.max(0, ...md.partes.map(p => _mpAltModelo(a, p.m) || 0)); return mx || null; }
    return null;
}
function _mpMovelBloqueiaVisao(a, key) { return (_mpAltModelo(a, key) || 0) >= MP_ALT_BLOQUEIO; }
function _mpMovelAlto(a, m) { return m.alt != null ? m.alt >= MP_ALT_BLOQUEIO : _mpMovelBloqueiaVisao(a, m.m); }
// Piso superior dentro da mesma área: uma sala do térreo com "laje" (altura em m) vira o piso de cima.
// Paredes, móveis, salas e câmeras desenhados com o "Superior" escolhido ficam com piso: 'sup'.
function _mpPisoDe(x) { return (x && x.piso) || 't'; }
function _mpLajes(a) { return (a && a.alturas) ? (a.salas || []).filter(sl => sl.laje > 0 && _mpPisoDe(sl) === 't' && (sl.pts || []).length >= 3) : []; }
function _mpTemPisos(a) { return _mpLajes(a).length > 0; }
function _mpPisoAtual(a) { return _mpTemPisos(a) ? _mpPiso : 't'; }
function _mpNoPiso(a, x) { return _mpPisoDe(x) === _mpPisoAtual(a); }
// o que aparece: o piso atual; no Superior, o térreo esmaecido por baixo
function _mpVisivelNoPiso(a, x) { return _mpPisoAtual(a) === 'sup' || _mpPisoDe(x) === 't'; }
function _mpClsPiso(a, x) { return _mpNoPiso(a, x) ? '' : 'outro-piso'; }
function _mpMarcarPiso(a, o) { if (_mpPisoAtual(a) === 'sup') o.piso = 'sup'; return o; }
function _mpSetPiso(p) {
    if (_mpPiso === p) return;
    _mpPiso = p; _mpSel = []; _mpTmp = null; _mpFecharPop();
    _mpRenderTopo(); _mpRenderPainel(); _mpRender();
}
// Prédio da área (o Wi-Fi não atravessa de um para o outro) e cálculo de visão com altura
function _mpPredio(a) { return (a && a.predio) || 'adm'; }
function _mpAlturas(a) { return !!(a && a.alturas); }
function _mpSetAlturas(v) {
    if (!_mpEdit) return;
    _mpPushUndo(); _mpDraft.alturas = !!v;
    _mpMarcarSujo(); _mpRenderPainel(); _mpRender();
}
function _mpSetAltCam(v) {
    if (!_mpEdit) return;
    const n = parseFloat(String(v).replace(',', '.'));
    _mpPushUndo();
    if (v === '' || v == null) delete _mpDraft.altCam; else if (n >= 0.5 && n <= 40) _mpDraft.altCam = _mpR(n, 2);
    _mpMarcarSujo(); _mpRenderPainel(); _mpRender();
}
// Campo numérico opcional (vazio = padrão) usado nas alturas
function _mpNumOpc(v, min, max) {
    if (v === '' || v == null) return null;
    const n = parseFloat(String(v).replace(',', '.'));
    return (n >= min && n <= max) ? _mpR(n, 2) : undefined;
}
function _mpSetDwg(v) {
    if (!_mpEdit) return;
    _mpPushUndo(); _mpDraft.usarDwg = !!v;
    if (v && typeof _vtMascara === 'function') _vtMascara(_mpDraft.planta);
    _mpMarcarSujo(); _mpRenderPainel(); _mpRender();
}
function _mpEqPos(e) { return Object.prototype.hasOwnProperty.call(_mpEqPend, e.id) ? _mpEqPend[e.id] : (e.pos || null); }
function _mpImg(a) {
    const j = a.planta ? _mpPlantaCache[a.planta] : null;
    const k = a.escalaImg || 1;
    if (j) return { href: a.imagem + '?v=' + (j.versao || 1), w: j.largura * k, h: j.altura * k };
    return { href: a.imagem, w: a.largura, h: a.altura };
}
// Tamanho atual de um móvel (m), já com a escala
function _mpTamMovel(a, m) {
    const md = _mpModelo(a, m.m) || { w: 1, h: 1 };
    return { w: (md.w || 1) * Math.abs(m.sx || 1), h: (md.h || 1) * Math.abs(m.sy || 1), mw: md.w || 1, mh: md.h || 1 };
}
// Ícone de equipamento: 40 cm de diâmetro na planta (acompanha o zoom), entre 5 e 26 px na tela
const MP_EQ_RAIO_M = 0.2;
function _mpEqRaioPx(s) { return Math.max(5, Math.min(26, MP_EQ_RAIO_M / s)); }
function _mpEquipDoAndar(id) { return (_infraEquip || []).filter(e => { const p = _mpEqPos(e); return p && p.andarId === id; }); }
function _mpSvg() { return document.getElementById('mp-svg'); }
function _mpPxM() {   // metros por pixel de tela
    const svg = _mpSvg(); if (!svg || !_mpView) return 0.05;
    const r = svg.getBoundingClientRect();
    if (!r.width || !r.height) return 0.05;
    return Math.max(_mpView.w / r.width, _mpView.h / r.height);
}
function _mpPt(ev) {
    const svg = _mpSvg(); const p = svg.createSVGPoint();
    p.x = ev.clientX; p.y = ev.clientY;
    const r = p.matrixTransform(svg.getScreenCTM().inverse());
    return { x: r.x, y: r.y };
}
function _mpDist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function _mpDistSeg(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
    let t = L ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
function _mpCentroide(pts) {
    let x = 0, y = 0; pts.forEach(p => { x += p[0]; y += p[1]; });
    return { x: x / pts.length, y: y / pts.length };
}
// Ponto para o nome da sala: o mais distante das bordas, sempre dentro da área
// (em retângulo é o centro; em L fica no meio da parte mais larga).
const _mpRotuloCache = new Map();
function _mpDistPoligono(x, y, pts) {
    let dentro = false, min = Infinity;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xa, ya] = pts[i], [xb, yb] = pts[j];
        if ((ya > y) !== (yb > y) && x < (xb - xa) * (y - ya) / (yb - ya) + xa) dentro = !dentro;
        const dx = xb - xa, dy = yb - ya, L2 = dx * dx + dy * dy || 1e-12;
        const t = Math.max(0, Math.min(1, ((x - xa) * dx + (y - ya) * dy) / L2));
        min = Math.min(min, Math.hypot(xa + t * dx - x, ya + t * dy - y));
    }
    return dentro ? min : -min;
}
function _mpCentroRotulo(pts) {
    if (!pts || pts.length < 3) return _mpCentroide(pts || [[0, 0]]);
    const key = pts.map(p => p[0].toFixed(3) + ',' + p[1].toFixed(3)).join(';');
    const hit = _mpRotuloCache.get(key); if (hit) return hit;
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys);
    const lado = Math.min(x1 - x0, y1 - y0) || 0.1, prec = 0.02;
    const cel = (x, y, h) => { const d = _mpDistPoligono(x, y, pts); return { x, y, h, d, max: d + h * Math.SQRT2 }; };
    // começa pelo centro de área (bom palpite)
    let A = 0, cx = 0, cy = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const f = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
        A += f; cx += (pts[j][0] + pts[i][0]) * f; cy += (pts[j][1] + pts[i][1]) * f;
    }
    let best = A ? cel(cx / (3 * A), cy / (3 * A), 0) : cel((x0 + x1) / 2, (y0 + y1) / 2, 0);
    const fila = [];
    for (let x = x0; x < x1; x += lado) for (let y = y0; y < y1; y += lado) fila.push(cel(x + lado / 2, y + lado / 2, lado / 2));
    let it = 0;
    while (fila.length && it++ < 4000) {
        let bi = 0; for (let i = 1; i < fila.length; i++) if (fila[i].max > fila[bi].max) bi = i;
        const c = fila.splice(bi, 1)[0];
        if (c.d > best.d) best = c;
        if (c.max - best.d <= prec) continue;
        const h = c.h / 2;
        fila.push(cel(c.x - h, c.y - h, h), cel(c.x + h, c.y - h, h), cel(c.x - h, c.y + h, h), cel(c.x + h, c.y + h, h));
    }
    const r = { x: best.x, y: best.y };
    if (_mpRotuloCache.size > 300) _mpRotuloCache.clear();
    _mpRotuloCache.set(key, r);
    return r;
}
// Ímã: pontas de paredes e vértices de salas; senão grade. Shift trava ortogonal em relação a "de".
function _mpSnap(p, de, ev, ignorar) {
    const a = _mpAndar(); const lim = MP_SNAP_PX * _mpPxM();
    let best = null, bd = lim;
    if (a) {
        (a.paredes || []).forEach(w => {
            if (ignorar && ignorar === w.id) return;
            [[w.x1, w.y1], [w.x2, w.y2]].forEach(q => {
                const d = Math.hypot(p.x - q[0], p.y - q[1]); if (d < bd) { bd = d; best = { x: q[0], y: q[1] }; }
            });
        });
        (a.salas || []).forEach(s => { if (ignorar && ignorar === 'sala:' + s.id) return; s.pts.forEach(q => {
            const d = Math.hypot(p.x - q[0], p.y - q[1]); if (d < bd) { bd = d; best = { x: q[0], y: q[1] }; }
        }); });
    }
    let r = best || { x: _mpSnapV(p.x), y: _mpSnapV(p.y) };
    if (de && ev && ev.shiftKey) {
        if (Math.abs(r.x - de.x) > Math.abs(r.y - de.y)) r = { x: r.x, y: de.y }; else r = { x: de.x, y: r.y };
    }
    return { x: _mpR(r.x), y: _mpR(r.y) };
}

// O Firestore não aceita lista dentro de lista: os cantos das salas são gravados
// como [{x,y}] e convertidos para [[x,y]] na memória.
function _mpLerAndar(a) {
    // paredes antigas do tipo "Porta de madeira" viram portas de madeira fechadas
    if (Array.isArray(a.paredes)) a.paredes = a.paredes.map(w => (w.mat === 'madeira' && !w.tipo)
        ? Object.assign({}, w, { tipo: 'porta', mat: 'porta-madeira', aberta: false, lado: 1 }) : w);
    if (Array.isArray(a.salas)) a.salas = a.salas.map(sl => Object.assign({}, sl, {
        pts: (sl.pts || []).map(q => Array.isArray(q) ? q : [q.x, q.y]),
    }));
    return a;
}
function _mpGravarAndar(a) {
    a.salas = (a.salas || []).map(sl => Object.assign({}, sl, { pts: (sl.pts || []).map(q => ({ x: q[0], y: q[1] })) }));
    return a;
}

// ── Entrada na aba ───────────────────────────────────────────────────────────
function infraMapaAbrir() {
    if (!_mpIniciado) {
        _mpIniciado = true;
        _mpMontarEstrutura();
        _mpUnsub = db.collection('infra_andares').onSnapshot(snap => {
            _mpAndares = snap.docs.map(d => _mpLerAndar({ id: d.id, ...d.data() }))
                .sort((a, b) => (a.ordem || 0) - (b.ordem || 0) || (a.nome || '').localeCompare(b.nome || ''));
            if (!_mpAndares.find(a => a.id === _mpAndarId)) _mpAndarId = _mpAndares[0]?.id || null;
            _mpCarregado = true;
            _mpAtualizarTudo();
            const faltam = [...new Set(_mpAndares.map(a => a.planta).filter(k => k && !_mpPlantaCache[k]))];
            if (faltam.length) Promise.all(faltam.map(k => _mpCarregarPlanta(k).catch(() => null))).then(() => { _mpView = null; _mpAtualizarTudo(); _mpAtualizarPlantas(); });
            else _mpAtualizarPlantas();
            if (_mpFocoPend) { const id = _mpFocoPend; _mpFocoPend = null; infraMapaFocar(id); }
        }, err => { console.error('[infra_andares]', err); showNotification('Erro ao carregar o mapa. Verifique as regras do Firestore.', 'error'); });
        window.addEventListener('resize', () => { if (_mpVisivel()) _mpRender(); });
        window.addEventListener('beforeunload', ev => { if (_mpEdit && _mpDirty) { ev.preventDefault(); ev.returnValue = ''; } });
        document.addEventListener('keydown', _mpKey);
        document.addEventListener('keyup', ev => { if (ev.code === 'Space') { _mpSpace = false; } });
    } else _mpAtualizarTudo();
}
function _mpVisivel() { return !!document.getElementById('panel-mapa')?.classList.contains('active'); }

// Chamado ao sair da aba Mapa: protege alterações não salvas
function infraMapaPodeSair() {
    if (_mpModo === 'tecnica' && typeof _vtSimSujo === 'function' && _vtSimSujo()) {
        return _infraConfirm('Sair da simulação?', 'As posições e canais simulados serão perdidos.', { ok: 'Descartar', danger: true })
            .then(ok => { if (ok) { _vtSair(); _mpRenderPainel(); _mpRender(); } return ok; });
    }
    if (!(_mpEdit && _mpDirty)) { return Promise.resolve(true); }
    return _infraConfirm('Sair sem salvar?', 'As alterações do mapa serão perdidas.', { ok: 'Descartar', danger: true })
        .then(ok => { if (ok) _mpSairEdicao(); return ok; });
}

// "Ver no mapa" a partir do Parque
function infraMapaFocar(eqId) {
    const go = () => {
        const e = (_infraEquip || []).find(x => x.id === eqId); const p = e && _mpEqPos(e);
        if (!p) return;
        if (p.andarId !== _mpAndarId) { if (_mpEdit) return; _mpAndarId = p.andarId; _mpView = null; }
        _mpFoco = eqId;
        _mpAtualizarTudo();
        _mpView = { x: p.x - 6, y: p.y - 4, w: 12, h: 8 };
        _mpRender();
        setTimeout(() => { if (_mpFoco === eqId) { _mpFoco = null; _mpRender(); } }, 4000);
    };
    if (!_mpCarregado) { _mpFocoPend = eqId; if (!_mpIniciado) infraMapaAbrir(); } else go();
}

// Parque avisa quando equipamentos mudam
function onInfraEquipChange() { if (_mpIniciado && _mpVisivel()) { _mpRenderPainel(); _mpRender(); } }

// ── Estrutura da tela ────────────────────────────────────────────────────────
function _mpMontarEstrutura() {
    const root = document.getElementById('infra-mapa-root'); if (!root) return;
    root.innerHTML = `
    <div class="mp-top">
      <div class="mp-andares" id="mp-andares"></div>
      <div class="mp-modo">
        <button type="button" id="mp-modo-planta" class="on" onclick="_mpSetModo('planta')">Planta</button>
        <button type="button" id="mp-modo-tec" onclick="_mpSetModo('tecnica')">Vista Técnica</button>
        <button type="button" id="mp-modo-cftv" onclick="_mpSetModo('cftv')">CFTV</button>
      </div>
      <div class="mp-top-r" id="mp-top-r"></div>
    </div>
    <div class="mp-tools" id="mp-tools" style="display:none;"></div>
    <div class="mp-body">
      <div class="mp-canvas" id="mp-canvas">
        <svg id="mp-svg" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
          <defs><filter id="mp-roxo" color-interpolation-filters="sRGB"><feFlood flood-color="#8b5cf6"/><feComposite in2="SourceAlpha" operator="in"/></filter></defs>
          <g id="mp-content"></g>
        </svg>
        <div class="mp-zoom">
          <button type="button" title="Aproximar" onclick="_mpZoomBtn(1/1.3)">+</button>
          <button type="button" title="Afastar" onclick="_mpZoomBtn(1.3)">−</button>
          <button type="button" title="Ajustar à tela" onclick="_mpFit(true)">${_mpIcoSvg('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>', 14)}</button>
        </div>
        <div class="mp-hint" id="mp-hint"></div>
        <div class="mp-pop" id="mp-pop" style="display:none;"></div>
        <div class="mp-empty" id="mp-empty" style="display:none;"></div>
      </div>
      <aside class="mp-side" id="mp-side"></aside>
    </div>`;
    const svg = _mpSvg();
    svg.addEventListener('pointerdown', _mpDown);
    svg.addEventListener('pointermove', _mpMove);
    svg.addEventListener('pointerup', _mpUp);
    svg.addEventListener('pointerleave', () => { if (_mpTmp && _mpTmp.cursor) { _mpTmp.cursor = null; _mpRender(); } });
    svg.addEventListener('contextmenu', ev => { if (_mpEdit) { ev.preventDefault(); _mpEncerrarFerramenta(); } });
    svg.addEventListener('wheel', _mpWheel, { passive: false });
    svg.addEventListener('dragover', ev => { if (_mpEdit) ev.preventDefault(); });
    svg.addEventListener('drop', ev => {
        if (!_mpEdit) return; ev.preventDefault();
        const id = ev.dataTransfer.getData('text/infra-equip'); if (id) _mpColocarEquip(id, _mpPt(ev));
    });
}

function _mpAtualizarTudo() {
    if (!document.getElementById('mp-svg')) return;
    _mpRenderTopo();
    _mpRenderTools();
    _mpRenderPainel();
    const empty = document.getElementById('mp-empty');
    const temAndar = !!_mpAndar();
    if (empty) {
        empty.style.display = temAndar ? 'none' : 'flex';
        if (!temAndar) empty.innerHTML = `
        <div class="infra-empty">
          <div class="infra-empty-ico">${_infraIco('map-pin', 30)}</div>
          <div class="infra-empty-title">Nenhum andar ainda</div>
          <div class="infra-empty-msg">${_infraCanManage ? 'Crie os andares a partir das plantas do administrativo.' : 'O mapa ainda não foi montado.'}</div>
          ${_infraCanManage ? `<button class="btn-primary" style="margin-top:1rem;" onclick="_mpCriarAndaresPadrao()">Criar 1º e 2º pavimento</button>` : ''}
        </div>`;
    }
    if (!_mpView && temAndar) _mpFit(false); else _mpRender();
}

function _mpSetModo(m) {
    if (m === _mpModo || typeof _vtEntrar !== 'function') return;
    if (m !== 'planta' && _mpEdit) return;
    const troca = () => {
        const ant = _mpModo;
        _mpModo = m; _mpFecharPop();
        if (ant === 'tecnica') _vtSair();
        if (m === 'tecnica') { _mpTab = 'vt'; _vtEntrar(); }
        else if (m === 'cftv') { _mpTab = 'cf'; _cfEntrar(); }
        else _mpTab = 'busca';
        _mpAtualizarTudo();
    };
    if (_mpModo === 'tecnica' && _vtSimSujo()) {
        _infraConfirm('Sair da simulação?', 'As posições e canais simulados serão perdidos.', { ok: 'Descartar', danger: true }).then(ok => { if (ok) troca(); });
    } else troca();
}
function _mpRenderTopo() {
    const bp = document.getElementById('mp-modo-planta'), bt = document.getElementById('mp-modo-tec'), bc = document.getElementById('mp-modo-cftv');
    if (bp && bt) {
        bp.classList.toggle('on', _mpModo === 'planta'); bt.classList.toggle('on', _mpModo === 'tecnica');
        [bt, bc].forEach(b => { if (b) { b.disabled = _mpEdit || !_mpAndar(); b.title = _mpEdit ? 'Salve ou cancele a edição' : ''; } });
        if (bc) bc.classList.toggle('on', _mpModo === 'cftv');
        // editando a partir do CFTV: o editor fica em "Planta" visualmente
        if (_mpEdit) { bp.classList.add('on'); bt.classList.remove('on'); if (bc) bc.classList.remove('on'); }
    }
    const box = document.getElementById('mp-andares'); if (!box) return;
    box.innerHTML = _mpAndares.map(a =>
        `<button type="button" class="mp-andar ${a.id === _mpAndarId ? 'on' : ''}" onclick="_mpTrocarAndar('${a.id}')">${_infraEsc(a.nome || 'Andar')}</button>`).join('')
        + (_mpEdit ? `<button type="button" class="mp-andar mp-andar-add" title="Novo andar" onclick="_mpNovoAndarForm()">+</button>` : '')
        + (_mpTemPisos(_mpAndar()) ? `<span class="mp-pisos" title="Piso da área"><span>Piso</span>
            <button type="button" class="${_mpPisoAtual(_mpAndar()) === 't' ? 'on' : ''}" onclick="_mpSetPiso('t')">Térreo</button>
            <button type="button" class="${_mpPisoAtual(_mpAndar()) === 'sup' ? 'on' : ''}" onclick="_mpSetPiso('sup')">Superior</button></span>` : '');
    const r = document.getElementById('mp-top-r'); if (!r) return;
    if (_mpEdit) {
        r.innerHTML = `
        <button type="button" class="mp-ibtn" title="Desfazer (Ctrl+Z)" onclick="_mpDesfazer()" ${_mpUndo.length ? '' : 'disabled'}>${_mpIcoSvg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', 15)}</button>
        <button type="button" class="mp-ibtn" title="Refazer (Ctrl+Y)" onclick="_mpRefazer()" ${_mpRedo.length ? '' : 'disabled'}>${_mpIcoSvg('<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>', 15)}</button>
        <button type="button" class="mp-ibtn" title="Configurar andar" onclick="_mpAndarForm()">${_mpIcoSvg('<path d="M20 7h-9M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>', 15)}</button>
        <button type="button" class="btn-secondary" onclick="_mpCancelarEdicao()">Cancelar</button>
        <button type="button" class="btn-primary" onclick="_mpSalvar()" ${_mpDirty ? '' : 'disabled'}>Salvar</button>`;
    } else {
        r.innerHTML = (_infraCanManage && _mpAndar()) ? `<button type="button" class="btn-primary" onclick="_mpEntrarEdicao()">${_mpIcoSvg('<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/>', 14)} Editar mapa</button>` : '';
    }
}

function _mpRenderTools() {
    const box = document.getElementById('mp-tools'); if (!box) return;
    box.style.display = _mpEdit ? 'flex' : 'none';
    if (!_mpEdit) { _mpHint(); return; }
    box.innerHTML = MP_TOOLS.map(t =>
        `<button type="button" class="mp-tool ${_mpTool === t.key ? 'on' : ''}" onclick="_mpSetTool('${t.key}')" title="${t.label}">${_mpIcoSvg(t.ico, 15)}<span>${t.label}</span></button>`).join('');
    _mpHint();
}

function _mpHint() {
    const h = document.getElementById('mp-hint'); if (!h) return;
    const t = {
        sel: 'Clique para selecionar · Shift soma · arraste no vazio para selecionar vários · R gira 90°',
        parede: () => _mpEhTipoPorta(_mpParedeTipo) ? `Porta de ${_mpMaterial(_mpParedeTipo).label.toLowerCase()} \u00b7 clique nas duas pontas do vão \u00b7 Esc encerra` : `${_mpMaterial(_mpParedeTipo).label} \u00b7 ${Math.round(_mpParedeEsp * 100)} cm \u00b7 clique no in\u00edcio e no fim \u00b7 Shift trava reto \u00b7 Esc encerra`,
        sala: 'Clique nos cantos · duplo clique ou clique no 1º ponto fecha',
        movel: 'Escolha o móvel no painel e clique no mapa',
        equip: 'Arraste da lista ou escolha e clique no mapa',
        camera: () => _cfPlace ? 'Clique no mapa para posicionar a câmera \u00b7 Esc cancela' : 'Escolha a câmera na lista',
        escala: _mpTmp && _mpTmp.a ? 'Clique no segundo ponto da medida' : 'Clique no primeiro ponto de uma medida conhecida',
        alinhar: !_mpRefId ? 'Escolha o andar de refer\u00eancia no painel' : 'Arraste a planta roxa at\u00e9 encaixar \u00b7 setas: 5 cm \u00b7 Shift+setas: 50 cm',
    };
    const tt = t[_mpTool];
    if (!_mpEdit && _mpModo === 'tecnica') { h.textContent = _vtHint(); return; }
    if (!_mpEdit && _mpModo === 'cftv') { h.textContent = 'Clique numa câmera para ver os dados · arraste para mover · roda do mouse para zoom'; return; }
    h.textContent = _mpEdit ? (typeof tt === 'function' ? tt() : (tt || '')) : 'Arraste para mover · roda do mouse para zoom · clique num equipamento para ver os dados';
}

// ── Painel lateral ───────────────────────────────────────────────────────────
function _mpRenderPainel() {
    const side = document.getElementById('mp-side'); if (!side) return;
    const a = _mpAndar();
    if (!a) { side.innerHTML = ''; return; }
    const tec = !_mpEdit && _mpModo === 'tecnica';
    const cftv = !_mpEdit && _mpModo === 'cftv';
    const tabs = _mpEdit
        ? [['sel', 'Seleção'], ['equip', 'Equipamentos'], ['cam', 'Camadas']]
        : (tec ? [['vt', 'Sinal'], ['rel', 'Relatório'], ['cam', 'Camadas']]
            : (cftv ? [['cf', 'Câmeras'], ['cam', 'Camadas']] : [['busca', 'Equipamentos'], ['cam', 'Camadas']]));
    if (!tabs.some(t => t[0] === _mpTab)) _mpTab = tabs[0][0];
    let corpo = '';
    if (tec && _mpTab !== 'cam') corpo = _vtPainel(_mpTab);
    else if (cftv && _mpTab === 'cf') corpo = _cfPainel();
    else if (_mpTab === 'cam') corpo = _mpPainelCamadas();
    else if (_mpTab === 'equip' || _mpTab === 'busca') corpo = _mpPainelEquip();
    else corpo = _mpPainelSel();
    side.innerHTML = `<div class="mp-side-tabs">${tabs.map(t => `<button type="button" class="${_mpTab === t[0] ? 'on' : ''}" onclick="_mpSetTab('${t[0]}')">${t[1]}</button>`).join('')}</div><div class="mp-side-body">${corpo}</div>`;
}
function _mpSetTab(t) { _mpTab = t; _mpRenderPainel(); }

// Porta: fechada = folha no vão; aberta = folha girada 90° + arco de abertura
function _mpDesenhoPorta(w, s, aberta, selecionada, hit, clicavel) {
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L = Math.hypot(dx, dy) || 0.01;
    const ux = dx / L, uy = dy / L, lado = w.lado || 1, nx = -uy * lado, ny = ux * lado;
    const j = Math.max(0.08, 5 * s), sw = Math.max(w.esp || 0.04, 2.5 * s);
    const cl = `mp-porta mp-mat-${w.mat} ${selecionada ? 'sel' : ''} ${aberta ? 'aberta' : ''}`;
    let g = `<g class="${cl}">`;
    // batentes
    [[w.x1, w.y1], [w.x2, w.y2]].forEach(([x, y]) => { g += `<line class="mp-porta-bat" x1="${x - nx * j}" y1="${y - ny * j}" x2="${x + nx * j}" y2="${y + ny * j}" stroke-width="${Math.max(1.5 * s, 0.02)}"/>`; });
    if (aberta) {
        const fx = w.x1 + nx * L, fy = w.y1 + ny * L;
        g += `<line class="mp-porta-folha" x1="${w.x1}" y1="${w.y1}" x2="${fx}" y2="${fy}" stroke-width="${sw}"/>
          <path class="mp-porta-arco" d="M${w.x2} ${w.y2} A${L} ${L} 0 0 ${lado > 0 ? 1 : 0} ${fx} ${fy}" stroke-width="${Math.max(1.2 * s, 0.015)}" stroke-dasharray="${4 * s} ${3 * s}"/>`;
    } else {
        g += `<line class="mp-porta-folha" x1="${w.x1}" y1="${w.y1}" x2="${w.x2}" y2="${w.y2}" stroke-width="${sw}"/>`;
    }
    g += `</g>`;
    // editor: porta selecionada mostra, pontilhado, para onde ela abre (ou abriria, com o mouse em "Inverter lado")
    if (_mpEdit && selecionada && _mpSel.length === 1 && (!aberta || _mpPortaPrevInv)) {
        const pl = _mpPortaPrevInv ? -lado : lado, px = -uy * pl, py = ux * pl;
        const fx = w.x1 + px * L, fy = w.y1 + py * L, sp = Math.max(1.5 * s, 0.02);
        g += `<g class="mp-porta-prev"><line x1="${w.x1}" y1="${w.y1}" x2="${fx}" y2="${fy}" stroke-width="${sp}" stroke-dasharray="${3 * s} ${3 * s}"/>
          <path d="M${w.x2} ${w.y2} A${L} ${L} 0 0 ${pl > 0 ? 1 : 0} ${fx} ${fy}" stroke-width="${sp}" stroke-dasharray="${3 * s} ${3 * s}"/></g>`;
    }
    if (hit || clicavel) {
        g += `<line class="mp-hit mp-porta-hit" data-k="${clicavel ? 'porta' : 'parede'}" data-id="${w.id}" x1="${w.x1}" y1="${w.y1}" x2="${w.x2}" y2="${w.y2}" stroke-width="${Math.max(hit || 0, 10 * s, 0.15)}"><title>Porta ${_infraEsc(_mpMaterial(w.mat).label.toLowerCase())} · ${aberta ? 'aberta' : 'fechada'}</title></line>`;
    }
    return g;
}

// depois do clique, mostra o lado novo até o mouse sair do botão
let _mpPortaPrevTrava = false;
function _mpPortaPrev(v) {
    if (!v) _mpPortaPrevTrava = false;
    if (v && _mpPortaPrevTrava) return;
    if (_mpPortaPrevInv === v) return;
    _mpPortaPrevInv = v; _mpRender();
}

function _mpCampoAlt(lbl, val, ph, campo) {
    return `<label class="infra-lbl">${lbl} <span class="infra-lbl-opt">opcional</span></label>
      <input class="infra-inp infra-mono" type="number" step="0.05" value="${val != null ? val : ''}" placeholder="${ph}" onchange="_mpSetProp('${campo}', this.value)">`;
}
function _mpPainelCamadas() {
    const item = (k, lbl) => `<label class="mp-chk"><input type="checkbox" ${_mpCam[k] ? 'checked' : ''} onchange="_mpCamada('${k}', this.checked)"> ${lbl}</label>`;
    const leg = INFRA_MATERIAIS.map(m => `<span class="mp-leg"><i class="mp-mat-${m.key}"></i>${m.label}</span>`).join('')
        + INFRA_PORTAS.map(m => `<span class="mp-leg"><i class="mp-mat-${m.key} mp-tipo-porta"></i>Porta ${m.label.toLowerCase()}</span>`).join('');
    const a = _mpAndar();
    return `<div class="mp-sec">Mostrar</div>
      ${item('planta', 'Planta (imagem)')}${item('paredes', 'Paredes')}${item('salas', 'Salas')}${item('moveis', 'Móveis')}${item('equip', 'Equipamentos')}${(_mpEdit || _mpModo === 'cftv') ? item('cameras', 'Câmeras') : ''}${a.usarDwg ? item('dwg', 'Paredes do DWG (cálculo)') : ''}
      <div class="mp-sec">Materiais das paredes</div><div class="mp-legs">${leg}</div>
      <div class="mp-sec">Andar</div>
      <div class="mp-kv"><span>Tamanho</span><b>${_mpR(a.largura || 0, 1)} × ${_mpR(a.altura || 0, 1)} m</b></div>
      <div class="mp-kv"><span>Paredes</span><b>${(a.paredes || []).length}</b></div>
      <div class="mp-kv"><span>Móveis</span><b>${(a.moveis || []).length}</b></div>
      <div class="mp-kv"><span>Equipamentos</span><b>${_mpEquipDoAndar(a.id).length}</b></div>
      ${_mpEdit
        ? `<label class="mp-chk"><input type="checkbox" ${a.usarDwg ? 'checked' : ''} onchange="_mpSetDwg(this.checked)"> Usar paredes do DWG no cálculo</label>
           <div class="mp-dica">Desligado: Wi-Fi e câmeras consideram só as paredes e portas desenhadas e os móveis altos.</div>`
        : `<div class="mp-kv"><span>Paredes do DWG no cálculo</span><b>${a.usarDwg ? 'Sim' : 'Não'}</b></div>`}
      ${_mpEdit
        ? `<label class="mp-chk"><input type="checkbox" ${a.alturas ? 'checked' : ''} onchange="_mpSetAlturas(this.checked)"> Câmeras: cálculo com altura</label>
           ${a.alturas ? `<label class="infra-lbl">Altura padrão das câmeras (m)</label><input class="infra-inp infra-mono" type="number" step="0.1" value="${a.altCam != null ? a.altCam : ''}" placeholder="${CF_ALT_CAM}" onchange="_mpSetAltCam(this.value)">` : ''}
           <div class="mp-dica">Ligado: considera a altura da câmera, das paredes e móveis e o nível do piso das salas.</div>`
        : `<div class="mp-kv"><span>Câmeras: cálculo com altura</span><b>${a.alturas ? 'Sim · ' + String(a.altCam || CF_ALT_CAM).replace('.', ',') + ' m' : 'Não'}</b></div>`}
      ${a.atualizadoPor ? `<div class="mp-kv"><span>Atualizado por</span><b>${_infraEsc(a.atualizadoPor)}</b></div>` : ''}`;
}
function _mpCamada(k, v) {
    _mpCam[k] = !!v;
    try { localStorage.setItem('infra-mapa-camadas', JSON.stringify(_mpCam)); } catch (e) { }
    _mpRender();
}

function _mpPainelEquip() {
    const a = _mpAndar();
    const b = (_mpBusca || '').toLowerCase();
    const filtra = e => !b || [e.identificacao, e.ip, e.responsavel, e.setor].some(x => (x || '').toLowerCase().includes(b));
    const linha = (e, arrastavel) => {
        const c = _infraCat(e.categoria);
        return `<div class="mp-eq-row ${_mpEqPlace === e.id ? 'on' : ''}" ${arrastavel ? `draggable="true" ondragstart="event.dataTransfer.setData('text/infra-equip','${e.id}')" onclick="_mpEscolherEquip('${e.id}')"` : `onclick="_mpIrEquip('${e.id}')"`} style="--cat:${c.cor};">
        <span class="mp-eq-ico">${_infraIco(c.icone, 14)}</span>
        <span class="mp-eq-nome">${_infraEsc(e.identificacao)}<small>${_infraEsc(e.ip || c.label)}</small></span>
      </div>`;
    };
    const busca = `<input class="infra-inp mp-busca" type="text" placeholder="Buscar equipamento…" value="${_infraEsc(_mpBusca)}" oninput="_mpBuscar(this.value)">`;
    const noAndar = _mpEquipDoAndar(a.id).filter(filtra).sort((x, y) => (x.identificacao || '').localeCompare(y.identificacao || '', 'pt-BR', { numeric: true }));
    if (!_mpEdit) {
        return busca + `<div class="mp-sec">Neste andar (${noAndar.length})</div>` +
            (noAndar.length ? noAndar.map(e => linha(e, false)).join('') : '<div class="mp-vazio">Nenhum equipamento posicionado.</div>');
    }
    const fora = (_infraEquip || []).filter(e => !_mpEqPos(e)).filter(filtra).sort((x, y) => (x.identificacao || '').localeCompare(y.identificacao || '', 'pt-BR', { numeric: true }));
    return busca + `<div class="mp-sec">Fora do mapa (${fora.length})</div>` +
        (fora.length ? fora.map(e => linha(e, true)).join('') : '<div class="mp-vazio">Todos estão no mapa. \u{1F44C}</div>') +
        `<div class="mp-sec">Neste andar (${noAndar.length})</div>` + noAndar.map(e => linha(e, false)).join('');
}
function _mpBuscar(v) {
    _mpBusca = v || '';
    const side = document.getElementById('mp-side');
    const pos = side?.querySelector('.mp-busca')?.selectionStart;
    _mpRenderPainel();
    const inp = side?.querySelector('.mp-busca'); if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (e) { } }
}
function _mpEscolherEquip(id) {
    _mpEqPlace = _mpEqPlace === id ? null : id;
    if (_mpTool !== 'equip') { _mpTool = 'equip'; _mpRenderTools(); }
    _mpRenderPainel();
}
function _mpIrEquip(id) {
    const e = (_infraEquip || []).find(x => x.id === id); const p = e && _mpEqPos(e); if (!p) return;
    _mpView = { x: p.x - 5, y: p.y - 3.5, w: 10, h: 7 };
    if (_mpEdit) { _mpSel = [{ k: 'equip', id }]; _mpTab = 'sel'; _mpRenderPainel(); } else _mpAbrirPop(id);
    _mpRender();
}

function _mpPainelSel() {
    const a = _mpDraft;
    if (_mpTool === 'parede') {
        return `<div class="mp-sec">Tipo de parede</div><div class="mp-tipos">` + INFRA_MATERIAIS.map(m =>
            `<button type="button" class="mp-tipo ${_mpParedeTipo === m.key ? 'on' : ''}" onclick="_mpEscolherTipoParede('${m.key}')">
              <i class="mp-mat-${m.key}"></i><span>${m.label}</span><small>${Math.round(m.esp * 100)} cm</small></button>`).join('') +
            `</div><div class="mp-sec">Portas</div><div class="mp-tipos">` + INFRA_PORTAS.map(m =>
            `<button type="button" class="mp-tipo ${_mpParedeTipo === m.key ? 'on' : ''}" onclick="_mpEscolherTipoParede('${m.key}')">
              <i class="mp-mat-${m.key} mp-tipo-porta"></i><span>${m.label}</span><small>porta</small></button>`).join('') +
            (_mpEhTipoPorta(_mpParedeTipo)
                ? `</div><div class="mp-dica">Clique nas duas pontas do vão. A porta nasce fechada; mude o padrão em Selecionar.</div>`
                : `</div><label class="infra-lbl">Espessura (cm)</label>
            <input class="infra-inp infra-mono" type="number" min="1" max="100" step="1" value="${Math.round(_mpParedeEsp * 100)}" onchange="_mpEspParede(this.value)">
            <div class="mp-dica">Clique no in\u00edcio e no fim de cada parede. Para trocar o tipo de uma parede pronta, use Selecionar e clique nela.</div>`);
    }
    if (_mpTool === 'camera') return _cfPainelFerramenta();
    if (_mpTool === 'movel') {
        const it = m => `<button type="button" class="mp-lib-it ${_mpLib === m.key ? 'on' : ''}" onclick="_mpLib='${m.key}';_mpRenderPainel()">
              <svg viewBox="${-Math.max(m.w, m.h) / 2 - 0.1} ${-Math.max(m.w, m.h) / 2 - 0.1} ${Math.max(m.w, m.h) + 0.2} ${Math.max(m.w, m.h) + 0.2}" width="46" height="46"><path d="${m.d}" fill="none" stroke="currentColor" stroke-width="${Math.max(m.w, m.h) * 0.035}"/></svg><span>${m.label}</span></button>`;
        const prod = INFRA_MOVEIS_LIB.filter(m => m.grupo === 'producao'), esc = INFRA_MOVEIS_LIB.filter(m => !m.grupo);
        const secProd = `<div class="mp-sec">Produção</div><div class="mp-lib">${prod.map(it).join('')}</div>
            <div class="mp-dica">Pórtico e ponte rolante encaixam sozinhos entre os trilhos ao serem colocados ou arrastados.</div>`;
        const secEsc = `<div class="mp-sec">${_mpPredio(a) === 'producao' ? 'Escritório' : 'Biblioteca de móveis'}</div><div class="mp-lib">${esc.map(it).join('')}</div>`;
        return (_mpPredio(a) === 'producao' ? secProd + secEsc : secEsc + secProd) +
            `<div class="mp-dica">Os móveis importados da planta podem ser duplicados com Ctrl+D.</div>`;
    }
    if (_mpTool === 'alinhar') {
        const outros = _mpAndares.filter(x => x.id !== a.id);
        const off = a.offset || { x: 0, y: 0 };
        return `<div class="mp-sec">Andar de refer\u00eancia</div>
          <select class="infra-inp" onchange="_mpSetRef(this.value)"><option value="">Nenhum</option>${outros.map(o => `<option value="${o.id}" ${_mpRefId === o.id ? 'selected' : ''}>${_infraEsc(o.nome)}</option>`).join('')}</select>
          <label class="infra-lbl">Transpar\u00eancia</label>
          <input type="range" min="0.1" max="0.9" step="0.05" value="${_mpGhostOp}" oninput="_mpGhostOp=parseFloat(this.value);_mpRender()" style="width:100%;accent-color:#8b5cf6;">
          <div class="mp-sec">Deslocamento deste andar (m)</div>
          <div class="infra-grid2">
            <div><label class="infra-lbl">X</label><input class="infra-inp infra-mono" type="number" step="0.05" value="${_mpR(off.x || 0, 2)}" onchange="_mpSetOffset('x', this.value)"></div>
            <div><label class="infra-lbl">Y</label><input class="infra-inp infra-mono" type="number" step="0.05" value="${_mpR(off.y || 0, 2)}" onchange="_mpSetOffset('y', this.value)"></div>
          </div>
          <div class="mp-acts"><button type="button" class="btn-secondary" onclick="_mpZerarOffset()">Zerar</button></div>
          <div class="mp-dica">A planta do andar de refer\u00eancia aparece em roxo. Arraste com o mouse at\u00e9 encaixar (escadas e pilares ajudam). Setas fazem o ajuste fino: 5 cm, ou 50 cm com Shift.</div>`;
    }
    if (!_mpSel.length) return `<div class="mp-vazio">Nada selecionado.</div><div class="mp-dica">Atalhos: Delete exclui \u00b7 Ctrl+D duplica \u00b7 Ctrl+G agrupa \u00b7 R gira 90\u00b0 · Ctrl+Z desfaz · Espaço + arrastar move a vista</div>`;
    if (_mpSel.length > 1) {
        const nMov = _mpSel.filter(x => x.k === 'movel').length;
        const temGrupo = _mpSel.some(x => x.k === 'movel' && _mpEhGrupo(a, x.id));
        return `<div class="mp-sec">${_mpSel.length} itens selecionados</div>
          <div class="mp-acts"><button type="button" class="btn-secondary" onclick="_mpDuplicar()">Duplicar</button><button type="button" class="btn-danger" onclick="_mpExcluirSel()">Excluir</button></div>` +
            (nMov >= 2 || temGrupo ? `<div class="mp-acts">${nMov >= 2 ? `<button type="button" class="btn-secondary" onclick="_mpAgrupar()" title="Ctrl+G">Agrupar m\u00f3veis</button>` : ''}${temGrupo ? `<button type="button" class="btn-secondary" onclick="_mpDesagrupar()" title="Ctrl+Shift+G">Desagrupar</button>` : ''}</div>` : '') +
            (() => {
                if (!_mpSel.every(s => s.k === 'parede')) return '';
                const ws = _mpSel.map(s => a.paredes.find(x => x.id === s.id)).filter(Boolean);
                const lista = ws.every(_mpEhPorta) ? INFRA_PORTAS : (ws.some(_mpEhPorta) ? null : INFRA_MATERIAIS);
                return lista ? `<label class="infra-lbl">${lista === INFRA_PORTAS ? 'Tipo de porta' : 'Material'}</label><select class="infra-inp" onchange="_mpSetProp('mat', this.value)"><option value="">—</option>${lista.map(m => `<option value="${m.key}">${m.label}</option>`).join('')}</select>` : '';
            })();
    }
    const s = _mpSel[0];
    if (s.k === 'parede') {
        const w = a.paredes.find(x => x.id === s.id); if (!w) return '';
        const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
        if (_mpEhPorta(w)) return `<div class="mp-sec">Porta</div>
          <div class="mp-kv"><span>Largura do vão</span><b>${_mpR(L, 2)} m</b></div>
          <label class="infra-lbl">Tipo</label>
          <select class="infra-inp" onchange="_mpSetProp('mat', this.value)">${INFRA_PORTAS.map(m => `<option value="${m.key}" ${w.mat === m.key ? 'selected' : ''}>${m.label}</option>`).join('')}</select>
          <label class="infra-lbl">Normalmente</label>
          <div class="vt-seg"><button type="button" class="${w.aberta ? '' : 'on'}" onclick="_mpSetProp('aberta', false)">Fechada</button><button type="button" class="${w.aberta ? 'on' : ''}" onclick="_mpSetProp('aberta', true)">Aberta</button></div>
          ${_mpAlturas(a) ? _mpCampoAlt('Altura (m)', w.alt, 'padrão ' + String(CF_ALT_PORTA).replace('.', ','), 'altp') : ''}
          <div class="mp-acts"><button type="button" class="btn-secondary" onmouseenter="_mpPortaPrev(true)" onmouseleave="_mpPortaPrev(false)" onclick="_mpPortaPrevInv=false;_mpPortaPrevTrava=true;_mpSetProp('lado')">Inverter lado da abertura</button></div>
          <div class="mp-acts"><button type="button" class="btn-danger" onclick="_mpExcluirSel()">Excluir porta</button></div>
          <div class="mp-dica">Na Vista Técnica, clique na porta para abrir ou fechar (só para análise).</div>`;
        return `<div class="mp-sec">Parede</div>
          <div class="mp-kv"><span>Comprimento</span><b>${_mpR(L, 2)} m</b></div>
          <label class="infra-lbl">Material</label>
          <select class="infra-inp" onchange="_mpSetProp('mat', this.value)">${INFRA_MATERIAIS.map(m => `<option value="${m.key}" ${w.mat === m.key ? 'selected' : ''}>${m.label}</option>`).join('')}</select>
          <label class="infra-lbl">Espessura (m)</label>
          <input class="infra-inp infra-mono" type="number" step="0.01" min="0.02" max="1" value="${w.esp}" onchange="_mpSetProp('esp', this.value)">
          ${_mpAlturas(a) ? _mpCampoAlt('Altura (m)', w.alt, 'padrão ' + CF_ALT_PAREDE, 'altp') : ''}
          <div class="mp-acts"><button type="button" class="btn-danger" onclick="_mpExcluirSel()">Excluir parede</button></div>`;
    }
    if (s.k === 'sala') {
        const sl = a.salas.find(x => x.id === s.id); if (!sl) return '';
        const setores = (_infraSetores || []).map(x => `<option value="${_infraEsc(x.nome)}" ${sl.setor === x.nome ? 'selected' : ''}>${_infraEsc(x.nome)}</option>`).join('');
        return `<div class="mp-sec">Sala</div>
          <label class="infra-lbl">Nome</label>
          <input class="infra-inp" type="text" maxlength="40" value="${_infraEsc(sl.nome || '')}" onchange="_mpSetProp('nome', this.value)">
          <label class="infra-lbl">Setor</label>
          <select class="infra-inp" onchange="_mpSetProp('setor', this.value)"><option value="">—</option>${setores}</select>
          <div class="mp-kv"><span>Área</span><b>${_mpR(_mpArea(sl.pts), 1)} m²</b></div>
          <div class="mp-dica">Contorno: arraste os pontos. O quadrado no meio do lado cria um ponto; duplo clique no ponto remove.</div>
          ${_mpAlturas(a) ? _mpCampoAlt('Nível do piso (m)', sl.nivel, 'sem nível', 'nivel') + '<div class="mp-dica">Cota do piso (como no projeto). Fora das salas vale o nível da sala mais próxima.</div>' : ''}
          ${_mpAlturas(a) && _mpPisoDe(sl) === 't' ? _mpCampoAlt('Piso superior a (m)', sl.laje, 'sem piso superior', 'laje') + '<div class="mp-dica">Com altura: a sala ganha um piso superior (laje). Use "Piso: Superior" no topo para desenhar paredes e câmeras lá em cima.</div>' : ''}
          ${_mpPisoDe(sl) === 'sup' ? '<div class="mp-kv"><span>Piso</span><b>Superior</b></div>' : ''}
          <div class="mp-acts"><button type="button" class="btn-danger" onclick="_mpExcluirSel()">Excluir sala</button></div>`;
    }
    if (s.k === 'movel') {
        const m = a.moveis.find(x => x.id === s.id); if (!m) return '';
        const lib = m.m.startsWith('lib:') ? INFRA_MOVEIS_LIB.find(x => x.key === m.m) : null;
        const grupo = _mpEhGrupo(a, m.id);
        return `<div class="mp-sec">${lib ? lib.label : (grupo ? 'Grupo de m\u00f3veis' : 'M\u00f3vel da planta')}</div>
          <div class="infra-grid2">
            <div><label class="infra-lbl">Largura (m)</label><input class="infra-inp infra-mono" type="number" step="0.05" min="0.1" value="${_mpR(_mpTamMovel(a, m).w, 2)}" onchange="_mpSetProp('largura', this.value)"></div>
            <div><label class="infra-lbl">Profundidade (m)</label><input class="infra-inp infra-mono" type="number" step="0.05" min="0.1" value="${_mpR(_mpTamMovel(a, m).h, 2)}" onchange="_mpSetProp('profundidade', this.value)"></div>
          </div>
          <div class="infra-grid2">
            <div><label class="infra-lbl">Rota\u00e7\u00e3o (\u00b0)</label><input class="infra-inp infra-mono" type="number" step="15" value="${m.rot || 0}" onchange="_mpSetProp('rot', this.value)"></div>
            <div><label class="infra-lbl">Altura (m) <span class="infra-lbl-opt">opcional</span></label><input class="infra-inp infra-mono" type="number" step="0.05" min="0.1" max="20" value="${m.alt != null ? m.alt : ''}" placeholder="${(() => { const d = grupo ? null : _mpAltModelo(a, m.m); return d ? 'padrão ' + d : '—'; })()}" onchange="_mpSetProp('alt', this.value)"></div>
          </div>
          ${m.m === 'lib:rack' ? `<label class="infra-lbl">Número do rack</label>
            <input class="infra-inp infra-mono" list="mp-racks-dl" value="${_infraEsc(m.rack || '')}" placeholder="ex.: 05" onchange="_mpSetProp('rack', this.value)">
            <datalist id="mp-racks-dl">${(typeof _cfRacksCad === 'function' ? _cfRacksCad() : []).map(r => `<option value="${_infraEsc(r)}">`).join('')}</datalist>
            <div class="mp-dica">No modo CFTV, o rack mostra as câmeras ligadas a ele.</div>` : ''}
          ${lib && lib.trilho ? `<label class="mp-chk"><input type="checkbox" ${m.livre ? '' : 'checked'} onchange="_mpSetProp('livre', !this.checked)"> Encaixar nos trilhos</label>` : ''}
          ${_mpAlturas(a)
            ? _mpCampoAlt(lib && lib.pernas ? 'Viga começa a (m) do chão' : 'Começa a (m) do chão', m.base, lib && lib.base ? 'padrão ' + String(lib.base).replace('.', ',') : '0 (no chão)', 'base') + `<div class="mp-dica">${lib && lib.pernas ? 'As pernas tapam a visão do chão até a altura; a viga, só na faixa dela.' : 'Tapa a visão das câmeras só na faixa de altura que ocupa (base até a altura).'}</div>`
            : (_mpMovelAlto(a, m) ? '<div class="mp-dica">Com 1,50 m ou mais: tapa a visão das câmeras.</div>' : '')}
          <div class="mp-acts"><button type="button" class="btn-secondary" onclick="_mpSetProp('espelhar')">Espelhar</button><button type="button" class="btn-secondary" onclick="_mpSetProp('original')">Tamanho original</button></div>
          <div class="mp-acts"><button type="button" class="btn-secondary" onclick="_mpDuplicar()">Duplicar</button><button type="button" class="btn-danger" onclick="_mpExcluirSel()">Excluir</button></div>
          <div class="mp-dica">Arraste as al\u00e7as quadradas para mudar o tamanho (Shift mant\u00e9m a propor\u00e7\u00e3o).</div>
          ${grupo ? `<div class="mp-acts"><button type="button" class="btn-secondary" onclick="_mpDesagrupar()" title="Ctrl+Shift+G">Desagrupar</button></div>` : ''}
          <div class="mp-dica">Para juntar pe\u00e7as soltas: selecione todas (arraste uma caixa) e use Agrupar (Ctrl+G).</div>`;
    }
    if (s.k === 'camera') return _cfPainelSel(a, s.id);
    if (s.k === 'equip') {
        const e = (_infraEquip || []).find(x => x.id === s.id); if (!e) return '';
        const c = _infraCat(e.categoria); const p = _mpEqPos(e) || {};
        return `<div class="mp-sec">${_infraEsc(c.label)}</div>
          <div class="mp-kv"><span>Nome</span><b>${_infraEsc(e.identificacao)}</b></div>
          ${e.ip ? `<div class="mp-kv"><span>IP</span><b class="infra-mono">${_infraEsc(e.ip)}</b></div>` : ''}
          <label class="infra-lbl">Rotação (°)</label>
          <input class="infra-inp infra-mono" type="number" step="15" value="${p.rot || 0}" onchange="_mpSetProp('rot', this.value)">
          <div class="mp-acts"><button type="button" class="btn-secondary" onclick="_mpRemoverDoMapa('${e.id}')">Tirar do mapa</button></div>`;
    }
    return '';
}
// Nome da sala quebrado em linhas dentro da largura da sala (recalcula a cada zoom)
function _mpTextoSala(sl, c, s) {
    const nome = (sl.nome || '').trim(); if (!nome) return '';
    const xs = sl.pts.map(q => q[0]);
    let larg = (Math.max(...xs) - Math.min(...xs)) * 0.88;
    // largura da sala na linha do nome (sala em L não "vaza")
    const cortes = [];
    for (let i = 0, j = sl.pts.length - 1; i < sl.pts.length; j = i++) {
        const [xa, ya] = sl.pts[i], [xb, yb] = sl.pts[j];
        if ((ya > c.y) !== (yb > c.y)) cortes.push(xa + (c.y - ya) * (xb - xa) / (yb - ya));
    }
    cortes.sort((p, q) => p - q);
    for (let i = 0; i + 1 < cortes.length; i += 2) if (c.x >= cortes[i] && c.x <= cortes[i + 1]) { larg = Math.min(larg, 2 * Math.min(c.x - cortes[i], cortes[i + 1] - c.x) * 0.88); break; }
    let fs = Math.max(0.28, 13 * s);
    const CH = 0.6;                                    // largura média de um caractere (em "fs")
    const palavras = nome.split(/\s+/);
    const maior = Math.max(...palavras.map(p => p.length));
    if (maior * fs * CH > larg) fs = Math.max(fs * 0.55, larg / (maior * CH));   // palavra longa: letra menor
    const porLinha = Math.max(1, Math.floor(larg / (fs * CH)));
    const linhas = [];
    palavras.forEach(p => {
        const ult = linhas[linhas.length - 1];
        if (ult && (ult + ' ' + p).length <= porLinha) linhas[linhas.length - 1] = ult + ' ' + p;
        else linhas.push(p);
    });
    const ini = -(linhas.length - 1) / 2 * 1.15;
    return `<text x="${c.x}" y="${c.y}" font-size="${fs}" style="stroke-width:${fs * 0.22}px">` + linhas.map((l, i) =>
        `<tspan x="${c.x}" dy="${i === 0 ? ini : 1.15}em">${_infraEsc(l)}</tspan>`).join('') + `</text>`;
}
function _mpArea(pts) {
    let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; }
    return Math.abs(s / 2);
}

// ── Render do SVG ────────────────────────────────────────────────────────────
function _mpRender() {
    const svg = _mpSvg(); if (!svg) return;
    const a = _mpAndar();
    const g = document.getElementById('mp-content');
    if (!a) { g.innerHTML = ''; return; }
    if (!_mpView) _mpView = { x: 0, y: 0, w: a.largura || 30, h: a.altura || 20 };
    svg.setAttribute('viewBox', `${_mpView.x} ${_mpView.y} ${_mpView.w} ${_mpView.h}`);
    const s = _mpPxM();
    const sel = (k, id) => _mpSel.some(x => x.k === k && x.id === id);
    let h = '';

    const tec = !_mpEdit && _mpModo === 'tecnica';
    if (tec) h += _vtCamadaCalor(a, s);
    const dwg = a.usarDwg && _mpCam.dwg && typeof _vtMascaraCamada === 'function' ? _vtMascaraCamada(a) : '';
    const pisoSup = _mpPisoAtual(a) === 'sup';
    if (_mpCam.planta && a.imagem) { const im = _mpImg(a); h += `<image href="${_infraEsc(im.href)}" x="0" y="0" width="${im.w}" height="${im.h}" preserveAspectRatio="none" class="mp-img ${pisoSup ? 'mp-img-fraca' : ''}"/>`; }

    // Andar de referência (planta inteira em roxo) — só na ferramenta Alinhar
    if (_mpEdit && _mpTool === 'alinhar' && _mpRefId) {
        const ref = _mpAndares.find(x => x.id === _mpRefId);
        if (ref) {
            const ro = ref.offset || { x: 0, y: 0 }, to = a.offset || { x: 0, y: 0 };
            const dx = (ro.x || 0) - (to.x || 0), dy = (ro.y || 0) - (to.y || 0);
            const ri = _mpImg(ref);
            h += `<g class="mp-ghost" transform="translate(${dx} ${dy})" opacity="${_mpGhostOp}">` +
                (ref.imagem ? `<image href="${_infraEsc(ri.href)}" x="0" y="0" width="${ri.w}" height="${ri.h}" preserveAspectRatio="none" filter="url(#mp-roxo)"/>` : '') +
                (ref.paredes || []).map(w => `<line x1="${w.x1}" y1="${w.y1}" x2="${w.x2}" y2="${w.y2}"/>`).join('') +
                `<rect x="0" y="0" width="${ri.w}" height="${ri.h}" class="mp-ghost-box"/></g>`;
        }
    }

    h += dwg;
    if (_mpCam.salas) {
        h += (a.salas || []).filter(sl => _mpVisivelNoPiso(a, sl)).map(sl => {
            const c = _mpCentroRotulo(sl.pts);
            const laje = sl.laje > 0 && _mpTemPisos(a) ? (pisoSup ? 'laje laje-on' : 'laje') : '';
            const rotLaje = laje && !pisoSup ? `<text class="mp-laje-rot" x="${c.x}" y="${Math.max(...sl.pts.map(q => q[1])) - 4 * s}" font-size="${10 * s}" text-anchor="middle">piso superior · ${String(sl.laje).replace('.', ',')} m</text>` : '';
            // no Superior, a sala da laje é o chão do andar de cima: fica em destaque, mas quem se edita lá são as salas de cima
            const cls = laje && pisoSup ? 'outro-piso-laje' : _mpClsPiso(a, sl);
            return `<g class="mp-sala ${laje} ${cls} ${sel('sala', sl.id) ? 'sel' : ''}" data-k="sala" data-id="${sl.id}">
              <polygon points="${sl.pts.map(p => p.join(',')).join(' ')}"/>
              ${_mpTextoSala(sl, c, s)}${rotLaje}</g>`;
        }).join('');
    }
    if (_mpCam.moveis) {
        h += (a.moveis || []).filter(m => _mpVisivelNoPiso(a, m)).map(m => {
            const md = _mpModelo(a, m.m); if (!md) return '';
            const op = _mpClsPiso(a, m);
            const alto = (_mpEdit || _mpModo === 'cftv') && _mpMovelAlto(a, m);
            const rot = m.rack ? `<text class="mp-rack-rot ${typeof _cfRackSel !== 'undefined' && _cfRackSel === m.rack && _mpModo === 'cftv' && !_mpEdit ? 'on' : ''}" x="${m.x}" y="${m.y - _mpTamMovel(a, m).h / 2 - 4 * s}" font-size="${11 * s}" text-anchor="middle">Rack ${_infraEsc(m.rack)}</text>` : '';
            return `<path class="mp-movel ${op} ${m.m === 'lib:rack' ? 'rack' : ''} ${sel('movel', m.id) ? 'sel' : ''} ${alto ? 'alto' : ''}" data-k="movel" data-id="${m.id}" transform="translate(${m.x} ${m.y}) rotate(${m.rot || 0}) scale(${m.sx || 1} ${m.sy || 1})" d="${md.d}" vector-effect="non-scaling-stroke"/>` + rot;
        }).join('');
    }
    if (_mpCam.paredes) {
        const hit = _mpEdit ? Math.max(8 * s, 0.1) : 0;
        const tecP = !_mpEdit && _mpModo === 'tecnica' && typeof _vtPortaAberta === 'function';
        h += (a.paredes || []).filter(w => _mpVisivelNoPiso(a, w)).map(w => {
            const op = _mpClsPiso(a, w), env = t => op ? `<g class="${op}">${t}</g>` : t;
            if (_mpEhPorta(w)) return env(_mpDesenhoPorta(w, s, tecP ? _vtPortaAberta(w) : !!w.aberta, sel('parede', w.id), op ? 0 : hit, tecP));
            const cl = `mp-parede mp-mat-${w.mat || 'alvenaria'} ${sel('parede', w.id) ? 'sel' : ''}`;
            const vis = `<line class="${cl}" x1="${w.x1}" y1="${w.y1}" x2="${w.x2}" y2="${w.y2}" stroke-width="${Math.max(w.esp || 0.1, 2 * s)}"/>`;
            const ht = hit && !op ? `<line class="mp-hit" data-k="parede" data-id="${w.id}" x1="${w.x1}" y1="${w.y1}" x2="${w.x2}" y2="${w.y2}" stroke-width="${Math.max(hit, w.esp || 0)}"/>` : '';
            return env(vis + ht);
        }).join('');
    }
    if (tec) h += _vtCamadaTopo(a, s);
    else if (_mpCam.equip) {
        h += _mpEquipDoAndar(a.id).map(e => {
            const p = _mpEqPos(e); const c = _infraCat(e.categoria); const st = _infraStatus(e.status);
            const inner = INFRA_ICONES[c.icone] || INFRA_ICONES['box'];
            const foco = _mpFoco === e.id ? `<circle r="22" class="mp-foco"/>` : '';
            const rpx = _mpEqRaioPx(s), sc = s * rpx / 12, comIcone = rpx >= 10;
            return `<g class="mp-eq ${sel('equip', e.id) ? 'sel' : ''}" data-k="equip" data-id="${e.id}" transform="translate(${p.x} ${p.y}) scale(${sc})">
              ${foco}<circle r="12" fill="${c.cor}" stroke="${st.key === 'ativo' ? '#fff' : st.cor}" stroke-width="${comIcone ? 2.5 : 1.5}"/>
              ${comIcone ? `<g transform="rotate(${p.rot || 0}) translate(-7 -7) scale(0.5833)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${inner}</g>` : ''}
              <title>${_infraEsc(e.identificacao)}${e.ip ? ' · ' + _infraEsc(e.ip) : ''}</title></g>`;
        }).join('');
    }

    // Câmeras: no editor e no modo CFTV
    if ((_mpEdit || _mpModo === 'cftv') && _mpCam.cameras && typeof _cfCamada === 'function') h += _cfCamada(a, s);

    // Alças da seleção
    if (_mpEdit && _mpTool === 'sel' && _mpSel.length === 1) {
        const it = _mpSel[0];
        if (it.k === 'camera') h += _cfAlcas(a, s, it.id);
        else if (it.k === 'sala') {
            // contorno editável: arrastar ponto move; arrastar o meio de um lado cria ponto; duplo clique no ponto remove
            const sl = a.salas.find(x => x.id === it.id);
            if (sl && (sl.pts || []).length >= 3 && _mpNoPiso(a, sl)) {
                const n = sl.pts.length;
                h += sl.pts.map((q, i) => {
                    const r = sl.pts[(i + 1) % n];
                    return `<rect class="mp-handle mp-mid" data-k="h-mid" data-i="${i}" x="${(q[0] + r[0]) / 2 - 4.5 * s}" y="${(q[1] + r[1]) / 2 - 4.5 * s}" width="${9 * s}" height="${9 * s}"><title>Arraste para criar um ponto</title></rect>`;
                }).join('');
                h += sl.pts.map((q, i) => `<circle class="mp-handle mp-vtx" data-k="h-vtx" data-i="${i}" cx="${q[0]}" cy="${q[1]}" r="${5.5 * s}"><title>Arraste para mover · duplo clique remove</title></circle>`).join('');
            }
        }
        else if (it.k === 'parede') {
            const w = a.paredes.find(x => x.id === it.id);
            if (w) h += [1, 2].map(i => `<circle class="mp-handle" data-k="h-end" data-i="${i}" cx="${w['x' + i]}" cy="${w['y' + i]}" r="${6 * s}"/>`).join('');
        } else if (it.k === 'movel' || it.k === 'equip') {
            const o = it.k === 'movel' ? a.moveis.find(x => x.id === it.id) : _mpEqPos((_infraEquip || []).find(x => x.id === it.id) || {});
            if (o) {
                const tm = it.k === 'movel' ? _mpTamMovel(a, o) : null;
                const raio = (tm ? Math.max(Math.max(tm.w, tm.h) / 2, 12 * s) : _mpEqRaioPx(s) * s) + 14 * s;
                if (tm) {
                    // 8 alças de tamanho, no sistema do próprio móvel (giram junto)
                    const r = (o.rot || 0) * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r);
                    [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].forEach(([ux, uy]) => {
                        const lx = ux * tm.w / 2, ly = uy * tm.h / 2;
                        h += `<rect class="mp-handle mp-res" data-k="h-res" data-i="${ux},${uy}" x="${o.x + lx * c - ly * sn - 4.5 * s}" y="${o.y + lx * sn + ly * c - 4.5 * s}" width="${9 * s}" height="${9 * s}"/>`;
                    });
                }
                const ang = ((o.rot || 0) - 90) * Math.PI / 180;
                const hx = o.x + Math.cos(ang) * raio, hy = o.y + Math.sin(ang) * raio;
                h += `<line class="mp-handle-ln" x1="${o.x}" y1="${o.y}" x2="${hx}" y2="${hy}" stroke-width="${1.2 * s}"/>
                  <circle class="mp-handle rot" data-k="h-rot" cx="${hx}" cy="${hy}" r="${6 * s}"/>`;
            }
        }
    }

    // Prévias das ferramentas
    const T = _mpTmp || {};
    if (_mpEdit && _mpTool === 'parede' && T.a && T.cursor) {
        const L = _mpDist(T.a, T.cursor);
        h += `<line class="mp-prev mp-mat-${_mpParedeTipo}" x1="${T.a.x}" y1="${T.a.y}" x2="${T.cursor.x}" y2="${T.cursor.y}" stroke-width="${Math.max(_mpParedeEsp, 2 * s)}"/>
          <text class="mp-medida" x="${(T.a.x + T.cursor.x) / 2}" y="${(T.a.y + T.cursor.y) / 2 - 8 * s}" font-size="${12 * s}">${_mpR(L, 2)} m</text>`;
    }
    if (_mpEdit && _mpTool === 'sala' && T.pts && T.pts.length) {
        const pts = T.pts.concat(T.cursor ? [[T.cursor.x, T.cursor.y]] : []);
        h += `<polyline class="mp-prev-sala" points="${pts.map(p => p.join(',')).join(' ')}" stroke-width="${2 * s}"/>`;
        h += T.pts.map((p, i) => `<circle class="mp-handle ${i === 0 ? 'rot' : ''}" cx="${p[0]}" cy="${p[1]}" r="${4 * s}"/>`).join('');
    }
    if (_mpEdit && _mpTool === 'escala' && T.a) {
        const b = T.cursor || T.a;
        h += `<line class="mp-prev-med" x1="${T.a.x}" y1="${T.a.y}" x2="${b.x}" y2="${b.y}" stroke-width="${2 * s}"/><circle class="mp-handle" cx="${T.a.x}" cy="${T.a.y}" r="${5 * s}"/>`;
        h += `<text class="mp-medida" x="${(T.a.x + b.x) / 2}" y="${(T.a.y + b.y) / 2 - 8 * s}" font-size="${12 * s}">${_mpR(_mpDist(T.a, b), 2)} m</text>`;
    }
    if (_mpEdit && (_mpTool === 'movel' || (_mpTool === 'equip' && _mpEqPlace)) && T.cursor) {
        if (_mpTool === 'movel') { const md = _mpModelo(a, _mpLib); h += `<path class="mp-movel mp-fantasma" transform="translate(${T.cursor.x} ${T.cursor.y})" d="${md.d}" vector-effect="non-scaling-stroke"/>`; }
        else h += `<circle class="mp-fantasma-eq" cx="${T.cursor.x}" cy="${T.cursor.y}" r="${_mpEqRaioPx(s) * s}"/>`;
    }
    if (_mpEdit && _mpTool === 'camera' && _cfPlace && T.cursor) h += `<circle class="mp-fantasma-eq" cx="${T.cursor.x}" cy="${T.cursor.y}" r="${Math.max(7, Math.min(16, 0.22 / s)) * s}"/>`;
    if (_mpDrag && _mpDrag.mode === 'band' && _mpDrag.cur) {
        const b0 = _mpDrag.p0, b1 = _mpDrag.cur;
        h += `<rect class="mp-band" x="${Math.min(b0.x, b1.x)}" y="${Math.min(b0.y, b1.y)}" width="${Math.abs(b1.x - b0.x)}" height="${Math.abs(b1.y - b0.y)}" stroke-width="${s}"/>`;
    }
    g.innerHTML = h;
    svg.classList.toggle('mp-editando', _mpEdit);
    svg.dataset.tool = _mpEdit ? _mpTool : (tec ? (_vt.medir || _vt.colocar ? 'vt-marcar' : 'vt') : 'ver');
}

// ── Vista (zoom / pan / ajustar) ─────────────────────────────────────────────
function _mpFit(render) {
    const a = _mpAndar(); if (!a) return;
    const svg = _mpSvg(); const r = svg.getBoundingClientRect();
    const im = _mpImg(a);
    let W = im.w || 30, H = im.h || 20;
    const pad = 0.04;
    let x = -W * pad, y = -H * pad; W *= 1 + 2 * pad; H *= 1 + 2 * pad;
    if (r.width && r.height) {
        const ar = r.width / r.height;
        if (W / H > ar) { const nh = W / ar; y -= (nh - H) / 2; H = nh; } else { const nw = H * ar; x -= (nw - W) / 2; W = nw; }
    }
    _mpView = { x, y, w: W, h: H };
    _mpRender();
}
function _mpZoomEm(p, f) {
    const v = _mpView; const nw = Math.min(Math.max(v.w * f, 1.5), 400); f = nw / v.w;
    _mpView = { x: p.x - (p.x - v.x) * f, y: p.y - (p.y - v.y) * f, w: v.w * f, h: v.h * f };
    _mpRender();
}
function _mpZoomBtn(f) { if (!_mpView) return; _mpZoomEm({ x: _mpView.x + _mpView.w / 2, y: _mpView.y + _mpView.h / 2 }, f); }
function _mpWheel(ev) {
    if (!_mpView) return; ev.preventDefault();
    _mpZoomEm(_mpPt(ev), ev.deltaY > 0 ? 1.15 : 1 / 1.15);
}

// ── Ponteiro ─────────────────────────────────────────────────────────────────
function _mpAlvo(ev) {
    const el = ev.target.closest && ev.target.closest('[data-k]');
    return el ? { k: el.dataset.k, id: el.dataset.id, i: el.dataset.i } : null;
}

function _mpDown(ev) {
    if (!_mpAndar()) return;
    _mpFecharPop();
    const p = _mpPt(ev);
    // Vista Técnica: clique (isolar, medir, simulado) ou arrastar roteador na simulação
    if (!_mpEdit && _mpModo === 'tecnica' && ev.button === 0 && !_mpSpace) {
        const al = _mpAlvo(ev);
        _mpDrag = _vtPodeArrastar(al) ? { mode: 'vt-mover', id: al.id } : { mode: 'vt-click', alvo: al, p, sx: ev.clientX, sy: ev.clientY };
        _mpSvg().setPointerCapture(ev.pointerId); return;
    }
    // Pan: botão do meio, Espaço+arrastar ou fora da edição
    if (ev.button === 1 || _mpSpace || (!_mpEdit && ev.button === 0)) {
        const alvo = _mpAlvo(ev);
        if (!_mpEdit && alvo && (alvo.k === 'equip' || alvo.k === 'camera')) { _mpDrag = { mode: 'click-eq', id: alvo.id, k: alvo.k, sx: ev.clientX, sy: ev.clientY }; return; }
        _mpDrag = { mode: 'pan', sx: ev.clientX, sy: ev.clientY, v: Object.assign({}, _mpView), m: _mpPxM() };
        _mpSvg().setPointerCapture(ev.pointerId); return;
    }
    if (ev.button !== 0 || !_mpEdit) return;
    const T = _mpTmp || (_mpTmp = {});
    // Duplo clique detectado à mão: o SVG é redesenhado entre os cliques e o
    // navegador nem sempre dispara "dblclick" nesse caso.
    const agora = Date.now(), ult = _mpUltClique;
    _mpUltClique = { t: agora, x: ev.clientX, y: ev.clientY };
    if (ult && agora - ult.t < 380 && Math.hypot(ev.clientX - ult.x, ev.clientY - ult.y) < 6 && (_mpTool === 'sala' || _mpTool === 'parede')) {
        _mpUltClique = null; _mpDbl(ev); return;
    }

    if (_mpTool === 'parede') {
        const q = _mpSnap(p, T.a, ev);
        if (!T.a) { T.a = q; }
        else if (_mpDist(T.a, q) > 0.05) {
            _mpPushUndo();
            if (_mpEhTipoPorta(_mpParedeTipo)) {
                _mpDraft.paredes.push(_mpMarcarPiso(_mpDraft, { id: _mpId('p'), x1: T.a.x, y1: T.a.y, x2: q.x, y2: q.y, esp: _mpMaterial(_mpParedeTipo).esp, mat: _mpParedeTipo, tipo: 'porta', aberta: false, lado: 1 }));
                T.a = null;
            } else {
                _mpDraft.paredes.push(_mpMarcarPiso(_mpDraft, { id: _mpId('p'), x1: T.a.x, y1: T.a.y, x2: q.x, y2: q.y, esp: _mpParedeEsp, mat: _mpParedeTipo }));
                T.a = q;
            }
            _mpMarcarSujo();
        }
        _mpRender(); return;
    }
    if (_mpTool === 'sala') {
        const q = _mpSnap(p, T.pts && T.pts.length ? { x: T.pts[T.pts.length - 1][0], y: T.pts[T.pts.length - 1][1] } : null, ev);
        T.pts = T.pts || [];
        if (T.pts.length >= 3 && Math.hypot(q.x - T.pts[0][0], q.y - T.pts[0][1]) < 10 * _mpPxM()) { _mpFecharSala(); return; }
        T.pts.push([q.x, q.y]); _mpRender(); return;
    }
    if (_mpTool === 'camera') {
        const ja = _mpAlvo(ev);
        if (ja && ja.k === 'camera') { _mpTool = 'sel'; _mpTmp = null; _cfPlace = null; _mpRenderTools(); }   // segue para "Selecionar"
        else { if (_cfPlace) _cfColocar(_cfPlace, { x: _mpSnapV(p.x), y: _mpSnapV(p.y) }); return; }
    }
    if (_mpTool === 'movel' || _mpTool === 'equip') {
        const ja = _mpAlvo(ev);
        // equipamento já no mapa: sempre move. Móvel: só move se não há nada escolhido para colocar
        // (equipamentos costumam ir em cima de mesas; a biblioteca de móveis coloca peça nova).
        if (ja && (ja.k === 'equip' || (ja.k === 'movel' && _mpTool === 'equip' && !_mpEqPlace))) {
            _mpTool = 'sel'; _mpTmp = null; _mpEqPlace = null; _mpRenderTools();   // segue para "Selecionar" abaixo
        }
    }
    if (_mpTool === 'movel') {
        const q = { x: _mpSnapV(p.x), y: _mpSnapV(p.y) };
        _mpPushUndo();
        const id = _mpId('m');
        const nm = _mpMarcarPiso(_mpDraft, { id, m: _mpLib, x: q.x, y: q.y, rot: 0 });
        _mpEncaixarTrilho(_mpDraft, nm);
        _mpDraft.moveis.push(nm);
        _mpMarcarSujo(); _mpRender(); return;
    }
    if (_mpTool === 'equip') { if (_mpEqPlace) _mpColocarEquip(_mpEqPlace, p); return; }
    if (_mpTool === 'escala') {
        const q = _mpSnap(p, T.a, ev);
        if (!T.a) { T.a = q; _mpHint(); _mpRender(); }
        else { const med = _mpDist(T.a, q); _mpTmp = null; _mpHint(); _mpRender(); if (med > 0.05) _mpEscalaForm(med); }
        return;
    }
    if (_mpTool === 'alinhar') {
        if (!_mpRefId) { showNotification('Escolha o andar de refer\u00eancia.', 'warn'); return; }
        const off = _mpDraft.offset || { x: 0, y: 0 };
        _mpDrag = { mode: 'ghost', p0: p, off0: { x: off.x || 0, y: off.y || 0 }, undo: false };
        _mpSvg().setPointerCapture(ev.pointerId);
        return;
    }

    // Ferramenta Selecionar
    const alvo = _mpAlvo(ev);
    if (alvo && (alvo.k === 'h-vtx' || alvo.k === 'h-mid')) {
        const sl = _mpDraft.salas.find(x => x.id === _mpSel[0].id);
        const i = Number(alvo.i);
        if (!sl) return;
        if (alvo.k === 'h-vtx') {
            const u = _mpVtxClique, agora = Date.now();
            _mpVtxClique = { t: agora, id: sl.id, i };
            if (u && u.id === sl.id && u.i === i && agora - u.t < 380) {
                _mpVtxClique = null;
                if (sl.pts.length > 3) { _mpPushUndo(); sl.pts.splice(i, 1); _mpMarcarSujo(); _mpRenderPainel(); _mpRender(); }
                return;
            }
            _mpDrag = { mode: 'vtx', sl, i, undo: false };
        } else {
            _mpDrag = { mode: 'vtx', sl, i: i + 1, ins: true, undo: false };   // o ponto só nasce ao arrastar
        }
    } else if (alvo && alvo.k === 'h-end') {
        const w = _mpDraft.paredes.find(x => x.id === _mpSel[0].id);
        _mpDrag = { mode: 'end', w, i: alvo.i, undo: false };
    } else if (alvo && alvo.k === 'h-res') {
        const m = _mpDraft.moveis.find(x => x.id === _mpSel[0].id);
        const tm = _mpTamMovel(_mpDraft, m);
        const [ux, uy] = alvo.i.split(',').map(Number);
        _mpDrag = { mode: 'res', m, ux, uy, W: tm.w, H: tm.h, mw: tm.mw, mh: tm.mh, cx: m.x, cy: m.y, rot: m.rot || 0, sgx: Math.sign(m.sx || 1), sgy: Math.sign(m.sy || 1), undo: false };
    } else if (alvo && alvo.k === 'h-rot') {
        const it = _mpSel[0];
        _mpDrag = { mode: 'rot', it, undo: false };
    } else if (alvo && (alvo.k === 'h-ab' || alvo.k === 'h-lim')) {
        _mpDrag = { mode: 'cf', k: alvo.k, i: Number(alvo.i), c: (_mpDraft.cameras || []).find(x => x.camId === _mpSel[0].id), undo: false };
    } else if (alvo && alvo.k === 'h-alc') {
        _mpDrag = { mode: 'alc', c: (_mpDraft.cameras || []).find(x => x.camId === _mpSel[0].id), undo: false };
    } else if (alvo && ['parede', 'sala', 'movel', 'equip', 'camera'].includes(alvo.k)) {
        const ja = _mpSel.some(x => x.k === alvo.k && x.id === alvo.id);
        if (ev.shiftKey) { _mpSel = ja ? _mpSel.filter(x => !(x.k === alvo.k && x.id === alvo.id)) : _mpSel.concat([{ k: alvo.k, id: alvo.id }]); }
        else if (!ja) _mpSel = [{ k: alvo.k, id: alvo.id }];
        _mpTab = 'sel';
        _mpDrag = { mode: 'move', p0: p, orig: _mpSnapshotSel(), undo: false };
        _mpRenderPainel();
    } else {
        if (!ev.shiftKey) _mpSel = [];
        _mpDrag = { mode: 'band', p0: p, cur: null, add: ev.shiftKey };
        _mpRenderPainel();
    }
    _mpSvg().setPointerCapture(ev.pointerId);
    _mpRender();
}

function _mpMove(ev) {
    if (!_mpView) return;
    const D = _mpDrag;
    if (D && D.mode === 'pan') {
        _mpView = Object.assign({}, D.v, { x: D.v.x - (ev.clientX - D.sx) * D.m, y: D.v.y - (ev.clientY - D.sy) * D.m });
        _mpRender(); return;
    }
    if (D && D.mode === 'vt-click') {
        if (Math.hypot(ev.clientX - D.sx, ev.clientY - D.sy) > 4) { _mpDrag = { mode: 'pan', sx: D.sx, sy: D.sy, v: Object.assign({}, _mpView), m: _mpPxM() }; }
        return;
    }
    if (D && D.mode === 'vt-mover') { _vtMover(D.id, _mpPt(ev)); return; }
    if (D && D.mode === 'click-eq') {
        if (Math.hypot(ev.clientX - D.sx, ev.clientY - D.sy) > 4) { _mpDrag = { mode: 'pan', sx: D.sx, sy: D.sy, v: Object.assign({}, _mpView), m: _mpPxM() }; }
        return;
    }
    const p = _mpPt(ev);
    if (!D) {
        if (_mpEdit && ['parede', 'sala', 'movel', 'equip', 'escala', 'camera'].includes(_mpTool)) {
            const T = _mpTmp || (_mpTmp = {});
            const de = T.a || (T.pts && T.pts.length ? { x: T.pts[T.pts.length - 1][0], y: T.pts[T.pts.length - 1][1] } : null);
            T.cursor = (_mpTool === 'movel' || _mpTool === 'equip' || _mpTool === 'camera') ? { x: _mpSnapV(p.x), y: _mpSnapV(p.y) } : _mpSnap(p, de, ev);
            _mpRender();
        }
        return;
    }
    if (D.mode === 'band') { D.cur = p; _mpRender(); return; }
    if (D.mode === 'ghost') {
        // arrastar a referência = deslocar este andar no sentido oposto
        if (!D.undo) { _mpPushUndo(); D.undo = true; }
        let dx = p.x - D.p0.x, dy = p.y - D.p0.y;
        if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
        _mpDraft.offset = { x: _mpR(D.off0.x - dx, 2), y: _mpR(D.off0.y - dy, 2) };
        _mpMarcarSujo(); _mpRender(); return;
    }
    if (!D.undo) { _mpPushUndo(); D.undo = true; }
    if (D.mode === 'move') {
        let dx = p.x - D.p0.x, dy = p.y - D.p0.y;
        if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
        dx = _mpSnapV(dx); dy = _mpSnapV(dy);
        _mpAplicarMove(D.orig, dx, dy);
    } else if (D.mode === 'vtx') {
        if (D.ins) { D.sl.pts.splice(D.i, 0, [p.x, p.y]); D.ins = false; }
        const n = D.sl.pts.length, ant = D.sl.pts[(D.i - 1 + n) % n];
        const q = _mpSnap(p, { x: ant[0], y: ant[1] }, ev, 'sala:' + D.sl.id);
        D.sl.pts[D.i] = [_mpR(q.x), _mpR(q.y)];
    } else if (D.mode === 'end') {
        const o = D.i === '1' ? { x: D.w.x2, y: D.w.y2 } : { x: D.w.x1, y: D.w.y1 };
        const q = _mpSnap(p, o, ev, D.w.id);
        D.w['x' + D.i] = q.x; D.w['y' + D.i] = q.y;
    } else if (D.mode === 'res') {
        // lado oposto fica parado; Shift (ou canto com Shift) mantém a proporção
        const r = D.rot * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r);
        const dx = p.x - D.cx, dy = p.y - D.cy;
        const lx = dx * c + dy * sn, ly = -dx * sn + dy * c;
        const ax = -D.ux * D.W / 2, ay = -D.uy * D.H / 2;
        const MIN = 0.1;
        let W = D.W, H = D.H;
        if (D.ux) W = Math.max(MIN, D.ux * (lx - ax));
        if (D.uy) H = Math.max(MIN, D.uy * (ly - ay));
        if (ev.shiftKey) {
            const f = D.ux && D.uy ? Math.max(W / D.W, H / D.H) : (D.ux ? W / D.W : H / D.H);
            W = Math.max(MIN, D.W * f); H = Math.max(MIN, D.H * f);
        }
        W = Math.round(W * 100) / 100; H = Math.round(H * 100) / 100;
        // novo centro local: âncora + metade do novo tamanho (eixos sem alça ficam no centro)
        const ncx = D.ux ? ax + D.ux * W / 2 : (ev.shiftKey && D.uy ? 0 : 0);
        const ncy = D.uy ? ay + D.uy * H / 2 : 0;
        D.m.x = _mpR(D.cx + ncx * c - ncy * sn); D.m.y = _mpR(D.cy + ncx * sn + ncy * c);
        D.m.sx = _mpR(D.sgx * W / D.mw, 4); D.m.sy = _mpR(D.sgy * H / D.mh, 4);
    } else if (D.mode === 'cf') {
        _cfArrastar(D, p, ev);
    } else if (D.mode === 'alc') {
        if (!D.c) return;
        const t = (D.c.dir || 0) * Math.PI / 180;
        const d = (p.x - D.c.x) * Math.sin(t) - (p.y - D.c.y) * Math.cos(t);
        D.c.alc = Math.max(1, Math.min(120, Math.round(d * 2) / 2)); D.c.lente = 'outra';
    } else if (D.mode === 'rot' && D.it.k === 'camera') {
        const c = (_mpDraft.cameras || []).find(x => x.camId === D.it.id); if (!c) return;
        let ang = Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI + 90;
        const passo = ev.shiftKey ? 15 : 1;
        c.dir = ((Math.round(ang / passo) * passo) % 360 + 360) % 360;
    } else if (D.mode === 'rot') {
        const it = D.it;
        const o = it.k === 'movel' ? _mpDraft.moveis.find(x => x.id === it.id) : _mpEqPos((_infraEquip || []).find(x => x.id === it.id));
        if (!o) return;
        let ang = Math.atan2(p.y - o.y, p.x - o.x) * 180 / Math.PI + 90;
        const passo = ev.shiftKey ? 90 : 15;
        ang = ((Math.round(ang / passo) * passo) % 360 + 360) % 360;
        if (it.k === 'movel') o.rot = ang; else _mpEqPend[it.id] = Object.assign({}, o, { rot: ang });
    }
    _mpMarcarSujo(); _mpRender();
}

function _mpUp(ev) {
    const D = _mpDrag; _mpDrag = null;
    try { _mpSvg().releasePointerCapture(ev.pointerId); } catch (e) { }
    if (!D) return;
    if (D.mode === 'click-eq') { if (D.k === 'camera') _cfPop(D.id, ev); else _mpAbrirPop(D.id, ev); return; }
    if (D.mode === 'vt-click') { _vtClique(D.alvo, D.p, ev); return; }
    if (D.mode === 'vt-mover') { _vtSoltar(D.id); return; }
    if (D.mode === 'band' && D.cur) {
        const x0 = Math.min(D.p0.x, D.cur.x), x1 = Math.max(D.p0.x, D.cur.x), y0 = Math.min(D.p0.y, D.cur.y), y1 = Math.max(D.p0.y, D.cur.y);
        const den = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
        const a = _mpDraft, novos = [];
        const np = x => _mpNoPiso(a, x);
        if (_mpCam.paredes) a.paredes.forEach(w => { if (np(w) && den(w.x1, w.y1) && den(w.x2, w.y2)) novos.push({ k: 'parede', id: w.id }); });
        if (_mpCam.moveis) a.moveis.forEach(m => { if (np(m) && den(m.x, m.y)) novos.push({ k: 'movel', id: m.id }); });
        if (_mpCam.salas) a.salas.forEach(s => { if (np(s) && s.pts.every(q => den(q[0], q[1]))) novos.push({ k: 'sala', id: s.id }); });
        if (_mpCam.equip) _mpEquipDoAndar(a.id).forEach(e => { const q = _mpEqPos(e); if (den(q.x, q.y)) novos.push({ k: 'equip', id: e.id }); });
        if (_mpCam.cameras) (a.cameras || []).forEach(c => { if (np(c) && den(c.x, c.y)) novos.push({ k: 'camera', id: c.camId }); });
        _mpSel = D.add ? _mpSel.concat(novos.filter(n => !_mpSel.some(s => s.k === n.k && s.id === n.id))) : novos;
        _mpRenderPainel();
    }
    if (D.undo || D.mode === 'ghost') _mpRenderPainel();
    _mpRender();
}

function _mpDbl(ev) {
    if (!_mpEdit) return;
    if (_mpTool === 'sala' && _mpTmp && _mpTmp.pts && _mpTmp.pts.length >= 3) { _mpFecharSala(); return; }
    if (_mpTool === 'parede') _mpEncerrarFerramenta();
}

function _mpFecharSala() {
    const pts = _mpTmp.pts;
    // o duplo clique adiciona um ponto repetido: remove duplicados no fim
    while (pts.length > 3 && Math.hypot(pts[pts.length - 1][0] - pts[pts.length - 2][0], pts[pts.length - 1][1] - pts[pts.length - 2][1]) < 0.01) pts.pop();
    _mpPushUndo();
    const id = _mpId('s');
    _mpDraft.salas.push(_mpMarcarPiso(_mpDraft, { id, nome: 'Sala ' + (_mpDraft.salas.length + 1), setor: '', pts }));
    _mpTmp = null; _mpTool = 'sel'; _mpSel = [{ k: 'sala', id }]; _mpTab = 'sel';
    _mpMarcarSujo(); _mpRenderTools(); _mpRenderPainel(); _mpRender();
    setTimeout(() => { const i = document.querySelector('#mp-side input[type=text]'); if (i) { i.focus(); i.select(); } }, 30);
}

function _mpEncerrarFerramenta() {
    if (_mpTmp && (_mpTmp.a || (_mpTmp.pts && _mpTmp.pts.length))) { _mpTmp = null; _mpHint(); _mpRender(); return; }
    if (_mpTool !== 'sel') { _mpSetTool('sel'); return; }
    if (_mpSel.length) { _mpSel = []; _mpRenderPainel(); _mpRender(); }
}

function _mpSnapshotSel() {
    const a = _mpDraft;
    return _mpSel.map(s => {
        if (s.k === 'parede') { const w = a.paredes.find(x => x.id === s.id); return { s, w, o: { x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 } }; }
        if (s.k === 'sala') { const sl = a.salas.find(x => x.id === s.id); return { s, sl, o: _mpClone(sl.pts) }; }
        if (s.k === 'movel') { const m = a.moveis.find(x => x.id === s.id); return { s, m, o: { x: m.x, y: m.y } }; }
        if (s.k === 'camera') { const c = (a.cameras || []).find(x => x.camId === s.id); return { s, c, o: c ? { x: c.x, y: c.y } : null }; }
        const e = (_infraEquip || []).find(x => x.id === s.id); return { s, o: Object.assign({}, _mpEqPos(e)) };
    }).filter(x => x.w || x.sl || x.m || x.c || (x.s.k === 'equip' && x.o && x.o.andarId));
}
function _mpAplicarMove(orig, dx, dy) {
    orig.forEach(it => {
        if (it.w) { it.w.x1 = _mpR(it.o.x1 + dx); it.w.y1 = _mpR(it.o.y1 + dy); it.w.x2 = _mpR(it.o.x2 + dx); it.w.y2 = _mpR(it.o.y2 + dy); }
        else if (it.sl) it.sl.pts = it.o.map(q => [_mpR(q[0] + dx), _mpR(q[1] + dy)]);
        else if (it.m) { it.m.x = _mpR(it.o.x + dx); it.m.y = _mpR(it.o.y + dy); _mpEncaixarTrilho(_mpDraft, it.m); }
        else if (it.c) { it.c.x = _mpR(it.o.x + dx, 2); it.c.y = _mpR(it.o.y + dy, 2); }
        else _mpEqPend[it.s.id] = Object.assign({}, it.o, { x: _mpR(it.o.x + dx), y: _mpR(it.o.y + dy) });
    });
}

// ── Teclado ──────────────────────────────────────────────────────────────────
function _mpKey(ev) {
    if (!_mpVisivel() || !_mpAndar()) return;
    const tag = (ev.target.tagName || '').toLowerCase();
    if (['input', 'textarea', 'select'].includes(tag) || document.querySelector('.infra-overlay')) return;
    if (ev.code === 'Space') { _mpSpace = true; if (_mpEdit) ev.preventDefault(); return; }
    if (!_mpEdit && _mpModo === 'tecnica' && ev.key === 'Escape') { _vtEsc(); return; }
    if (!_mpEdit && ev.key === 'Escape') { _mpFecharPop(); return; }
    if (!_mpEdit) return;
    const k = ev.key.toLowerCase();
    if ((ev.ctrlKey || ev.metaKey) && k === 'z') { ev.preventDefault(); ev.shiftKey ? _mpRefazer() : _mpDesfazer(); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === 'y') { ev.preventDefault(); _mpRefazer(); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === 'd') { ev.preventDefault(); _mpDuplicar(); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === 'g') { ev.preventDefault(); ev.shiftKey ? _mpDesagrupar() : _mpAgrupar(); return; }
    if (k === 'escape') { _mpEncerrarFerramenta(); return; }
    if (_mpTool === 'alinhar' && _mpRefId && k.startsWith('arrow')) {
        ev.preventDefault();
        const st = ev.shiftKey ? 0.5 : 0.05;
        const d = { arrowleft: [-st, 0], arrowright: [st, 0], arrowup: [0, -st], arrowdown: [0, st] }[k];
        if (d) { _mpPushUndo(); const o = _mpDraft.offset || { x: 0, y: 0 }; _mpDraft.offset = { x: _mpR((o.x || 0) - d[0], 2), y: _mpR((o.y || 0) - d[1], 2) }; _mpMarcarSujo(); _mpRenderPainel(); _mpRender(); }
        return;
    }
    if ((k === 'delete' || k === 'backspace') && _mpSel.length) { ev.preventDefault(); _mpExcluirSel(); return; }
    if (k === 'r' && _mpSel.length) { _mpGirarSel(ev.shiftKey ? -90 : 90); return; }
    if (k === 'enter' && _mpTool === 'sala' && _mpTmp && _mpTmp.pts && _mpTmp.pts.length >= 3) { _mpFecharSala(); return; }
}

// ── Ações de edição ──────────────────────────────────────────────────────────
function _mpEscolherTipoParede(k) { _mpParedeTipo = k; _mpParedeEsp = _mpMaterial(k).esp; _mpRenderPainel(); _mpHint(); _mpRender(); }
function _mpEspParede(v) { const n = parseFloat(v); if (n > 0) _mpParedeEsp = _mpR(n / 100, 3); _mpRenderPainel(); _mpHint(); }
function _mpSetTool(t) {
    _mpTool = t; _mpTmp = null;
    if (t !== 'equip') _mpEqPlace = null;
    if (t !== 'camera' && typeof _cfPlace !== 'undefined') _cfPlace = null;
    if (t === 'equip') _mpTab = 'equip';
    else if (['movel', 'alinhar', 'sel', 'parede', 'camera'].includes(t)) _mpTab = 'sel';
    if (t !== 'sel') _mpSel = [];
    if (t === 'alinhar' && !_mpRefId) { const o = _mpAndares.find(x => x.id !== _mpAndarId); if (o) _mpRefId = o.id; }
    _mpRenderTools(); _mpRenderPainel(); _mpRender();
}
function _mpSetRef(id) { _mpRefId = id || ''; _mpTmp = null; _mpHint(); _mpRender(); }
function _mpSetOffset(eixo, v) {
    const n = parseFloat(v); if (isNaN(n)) return;
    _mpPushUndo(); const o = Object.assign({ x: 0, y: 0 }, _mpDraft.offset || {}); o[eixo] = _mpR(n, 2);
    _mpDraft.offset = o; _mpMarcarSujo(); _mpRenderPainel(); _mpRender();
}
function _mpZerarOffset() { _mpPushUndo(); _mpDraft.offset = { x: 0, y: 0 }; _mpMarcarSujo(); _mpRenderPainel(); _mpRender(); }

function _mpSetProp(campo, v) {
    if (!_mpSel.length) return;
    _mpPushUndo();
    const a = _mpDraft;
    _mpSel.forEach(s => {
        if (s.k === 'parede') {
            const w = a.paredes.find(x => x.id === s.id); if (!w) return;
            if (campo === 'mat' && v && _mpEhPorta(w) === _mpEhTipoPorta(v)) { w.mat = v; w.esp = _mpMaterial(v).esp; }
            if (campo === 'aberta' && _mpEhPorta(w)) w.aberta = !!v;
            if (campo === 'lado' && _mpEhPorta(w)) w.lado = -(w.lado || 1);
            if (campo === 'esp') { const n = parseFloat(v); if (n > 0) w.esp = _mpR(n, 3); }
            if (campo === 'altp') { const n = _mpNumOpc(v, 0.1, 40); if (n === null) delete w.alt; else if (n !== undefined) w.alt = n; }
        } else if (s.k === 'sala') {
            const sl = a.salas.find(x => x.id === s.id); if (!sl) return;
            if (campo === 'nome') sl.nome = (v || '').trim();
            if (campo === 'setor') sl.setor = v || '';
            if (campo === 'nivel') { const n = _mpNumOpc(v, -1000, 3000); if (n === null) delete sl.nivel; else if (n !== undefined) sl.nivel = n; }
            if (campo === 'laje') { const n = _mpNumOpc(v, 1, 60); if (n === null) delete sl.laje; else if (n !== undefined) sl.laje = n; }
        } else if (s.k === 'movel' && campo === 'alt') {
            const m = a.moveis.find(x => x.id === s.id); if (!m) return;
            const n = parseFloat(String(v).replace(',', '.'));
            if (v === '' || v == null) delete m.alt; else if (n > 0 && n <= 20) m.alt = _mpR(n, 2);
        } else if (s.k === 'movel' && campo === 'rack') {
            const m = a.moveis.find(x => x.id === s.id); if (!m) return;
            const r = _mpRackNorm(v); if (r) m.rack = r; else delete m.rack;
        } else if (s.k === 'movel' && campo === 'livre') {
            const m = a.moveis.find(x => x.id === s.id); if (!m) return;
            if (v) m.livre = true; else { delete m.livre; _mpEncaixarTrilho(a, m); }
        } else if (s.k === 'movel' && campo === 'base') {
            const m = a.moveis.find(x => x.id === s.id); if (!m) return;
            const n = _mpNumOpc(v, 0, 40); if (n === null) delete m.base; else if (n !== undefined) m.base = n;
        } else if (s.k === 'movel' && campo === 'rot') {
            const m = a.moveis.find(x => x.id === s.id); if (m) m.rot = ((parseFloat(v) || 0) % 360 + 360) % 360;
        } else if (s.k === 'movel' && ['largura', 'profundidade', 'espelhar', 'original'].includes(campo)) {
            const m = a.moveis.find(x => x.id === s.id); if (!m) return;
            const tm = _mpTamMovel(a, m); const n = parseFloat(v);
            if (campo === 'largura' && n > 0) m.sx = _mpR(Math.sign(m.sx || 1) * n / tm.mw, 4);
            if (campo === 'profundidade' && n > 0) m.sy = _mpR(Math.sign(m.sy || 1) * n / tm.mh, 4);
            if (campo === 'espelhar') m.sx = -(m.sx || 1);
            if (campo === 'original') { m.sx = Math.sign(m.sx || 1); m.sy = 1; }
        } else if (s.k === 'camera') {
            const c = (a.cameras || []).find(x => x.camId === s.id); if (c) _cfSetProp(c, campo, v);
        } else if (s.k === 'equip' && campo === 'rot') {
            const e = (_infraEquip || []).find(x => x.id === s.id); const p = e && _mpEqPos(e);
            if (p) _mpEqPend[s.id] = Object.assign({}, p, { rot: ((parseFloat(v) || 0) % 360 + 360) % 360 });
        }
    });
    _mpMarcarSujo(); _mpRenderPainel(); _mpRender();
}

function _mpGirarSel(graus) {
    _mpPushUndo();
    const a = _mpDraft;
    _mpSel.forEach(s => {
        if (s.k === 'movel') { const m = a.moveis.find(x => x.id === s.id); if (m) m.rot = (((m.rot || 0) + graus) % 360 + 360) % 360; }
        if (s.k === 'equip') { const e = (_infraEquip || []).find(x => x.id === s.id); const p = e && _mpEqPos(e); if (p) _mpEqPend[s.id] = Object.assign({}, p, { rot: (((p.rot || 0) + graus) % 360 + 360) % 360 }); }
        if (s.k === 'camera') { const c = (a.cameras || []).find(x => x.camId === s.id); if (c) c.dir = (((c.dir || 0) + graus) % 360 + 360) % 360; }
    });
    _mpMarcarSujo(); _mpRenderPainel(); _mpRender();
}

function _mpDuplicar() {
    const a = _mpDraft; if (!_mpSel.length) return;
    _mpPushUndo();
    const novos = [], d = 0.3;
    _mpSel.forEach(s => {
        if (s.k === 'parede') { const w = a.paredes.find(x => x.id === s.id); if (w) { const n = Object.assign({}, w, { id: _mpId('p'), x1: w.x1 + d, y1: w.y1 + d, x2: w.x2 + d, y2: w.y2 + d }); a.paredes.push(n); novos.push({ k: 'parede', id: n.id }); } }
        if (s.k === 'movel') { const m = a.moveis.find(x => x.id === s.id); if (m) { const n = Object.assign({}, m, { id: _mpId('m'), x: m.x + d, y: m.y + d }); a.moveis.push(n); novos.push({ k: 'movel', id: n.id }); } }
        if (s.k === 'sala') { const sl = a.salas.find(x => x.id === s.id); if (sl) { const n = { id: _mpId('s'), nome: (sl.nome || 'Sala') + ' (cópia)', setor: sl.setor, pts: sl.pts.map(q => [q[0] + d, q[1] + d]), ...(sl.piso ? { piso: sl.piso } : {}) }; a.salas.push(n); novos.push({ k: 'sala', id: n.id }); } }
    });
    _mpSel = novos; _mpMarcarSujo(); _mpRenderPainel(); _mpRender();
}

// ── Agrupar / desagrupar ─────────────────────────────────────────────────────
// Os desenhos usam só M/L/C/Z absolutos: dá para girar e deslocar número a número.
function _mpPathTransform(d, rot, dx, dy, sx, sy) {
    const r = (rot || 0) * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r);
    const kx = sx == null ? 1 : sx, ky = sy == null ? 1 : sy;
    const tk = d.match(/[MLCZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) || [];
    const out = []; let par = null;
    tk.forEach(t => {
        if (/^[MLCZ]$/i.test(t)) { out.push(t.toUpperCase()); par = null; return; }
        const v = parseFloat(t);
        if (par === null) { par = v; return; }
        const x = par * kx, y = v * ky; par = null;
        out.push(_mpR(x * c - y * sn + dx) + ' ' + _mpR(x * sn + y * c + dy));
    });
    return out.join(' ').replace(/ ?([MLCZ]) ?/g, '$1');
}
function _mpPathBBox(d) {
    const n = (d.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) || []).map(parseFloat);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i + 1 < n.length; i += 2) { x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]); y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]); }
    return { x0, y0, x1, y1 };
}
function _mpEhGrupo(a, movelId) {
    const m = (a.moveis || []).find(x => x.id === movelId);
    const md = m && !m.m.startsWith('lib:') ? (a.modelos || {})[m.m] : null;
    return !!(md && Array.isArray(md.partes) && md.partes.length);
}
function _mpAgrupar() {
    const a = _mpDraft; if (!a) return;
    const ms = _mpSel.filter(s => s.k === 'movel').map(s => a.moveis.find(x => x.id === s.id)).filter(Boolean);
    if (ms.length < 2) { showNotification('Selecione ao menos 2 móveis para agrupar.', 'warn'); return; }
    _mpPushUndo();
    const pecas = ms.map(m => ({ m, d: _mpPathTransform(_mpModelo(a, m.m).d, m.rot || 0, m.x, m.y, m.sx || 1, m.sy || 1) }));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pecas.forEach(p => { const b = _mpPathBBox(p.d); x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); });
    const cx = _mpR((x0 + x1) / 2), cy = _mpR((y0 + y1) / 2);
    const gid = _mpId('g');
    a.modelos = a.modelos || {};
    a.modelos[gid] = {
        d: pecas.map(p => _mpPathTransform(p.d, 0, -cx, -cy)).join(' '),
        w: _mpR(x1 - x0, 2), h: _mpR(y1 - y0, 2),
        partes: ms.map(m => ({ m: m.m, x: _mpR(m.x - cx), y: _mpR(m.y - cy), rot: m.rot || 0, sx: m.sx || 1, sy: m.sy || 1 })),
    };
    const ids = new Set(ms.map(m => m.id));
    a.moveis = a.moveis.filter(m => !ids.has(m.id));
    const novo = { id: _mpId('m'), m: gid, x: cx, y: cy, rot: 0 };
    a.moveis.push(novo);
    _mpSel = _mpSel.filter(s => s.k !== 'movel').concat([{ k: 'movel', id: novo.id }]);
    _mpMarcarSujo(); _mpRenderPainel(); _mpRender();
    showNotification(`${ms.length} peças agrupadas. ✅`, 'success');
}
function _mpDesagrupar() {
    const a = _mpDraft; if (!a) return;
    const grupos = _mpSel.filter(s => s.k === 'movel' && _mpEhGrupo(a, s.id)).map(s => a.moveis.find(x => x.id === s.id));
    if (!grupos.length) { showNotification('Selecione um grupo de móveis.', 'warn'); return; }
    _mpPushUndo();
    const novos = [];
    grupos.forEach(g => {
        const md = a.modelos[g.m]; const r = (g.rot || 0) * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r);
        const gx = g.sx || 1, gy = g.sy || 1;
        const simples = gx === 1 && gy === 1;
        md.partes.forEach(p => {
            const px = p.x * gx, py = p.y * gy;   // posição da peça dentro do grupo, já com a escala do grupo
            const n = { id: _mpId('m'), m: p.m, x: _mpR(g.x + px * c - py * sn), y: _mpR(g.y + px * sn + py * c), rot: (((p.rot || 0) + (g.rot || 0)) % 360 + 360) % 360 };
            if (simples) { if ((p.sx || 1) !== 1) n.sx = p.sx; if ((p.sy || 1) !== 1) n.sy = p.sy; }
            else {
                // grupo redimensionado: o desenho da peça é "assado" com a escala do grupo
                const base = _mpModelo(a, p.m);
                const bid = _mpId('b');
                const dd = _mpPathTransform(_mpPathTransform(base.d, p.rot || 0, 0, 0, p.sx || 1, p.sy || 1), 0, 0, 0, gx, gy);
                const bb = _mpPathBBox(dd);
                a.modelos[bid] = { d: dd, w: _mpR(bb.x1 - bb.x0, 2), h: _mpR(bb.y1 - bb.y0, 2) };
                const alt = _mpAltModelo(a, p.m); if (alt) a.modelos[bid].alt = alt;
                n.m = bid; n.rot = g.rot || 0;
            }
            a.moveis.push(n); novos.push({ k: 'movel', id: n.id });
        });
    });
    const ids = new Set(grupos.map(g => g.id));
    a.moveis = a.moveis.filter(m => !ids.has(m.id));
    _mpSel = novos; _mpMarcarSujo(); _mpRenderPainel(); _mpRender();
}
// Remove desenhos que nenhum móvel (nem grupo) usa mais
function _mpPodarModelos(a) {
    const usados = new Set(), fila = (a.moveis || []).map(m => m.m);
    while (fila.length) {
        const k = fila.pop(); if (!k || k.startsWith('lib:') || usados.has(k)) continue;
        usados.add(k); const md = (a.modelos || {})[k];
        if (md && Array.isArray(md.partes)) md.partes.forEach(p => fila.push(p.m));
    }
    const out = {}; usados.forEach(k => { if (a.modelos[k]) out[k] = a.modelos[k]; });
    a.modelos = out; return a;
}

function _mpExcluirSel() {
    if (!_mpSel.length) return;
    const n = _mpSel.length;
    const soEquip = _mpSel.every(s => s.k === 'equip'), soCam = _mpSel.every(s => s.k === 'camera');
    const msg = soEquip ? 'O(s) equipamento(s) sairão do mapa (o cadastro continua no Parque).'
        : (soCam ? 'A(s) câmera(s) sairão do mapa (o cadastro continua na Rotinas).' : `${n} item(ns) serão removidos do mapa. Use Ctrl+Z para desfazer.`);
    _infraConfirm((soEquip || soCam) ? 'Tirar do mapa?' : 'Excluir do mapa?', msg, { ok: (soEquip || soCam) ? 'Tirar' : 'Excluir', danger: true }).then(ok => {
        if (!ok) return;
        _mpPushUndo();
        const a = _mpDraft;
        const ids = k => new Set(_mpSel.filter(s => s.k === k).map(s => s.id));
        const P = ids('parede'), S = ids('sala'), M = ids('movel'), E = ids('equip'), C = ids('camera');
        a.cameras = (a.cameras || []).filter(x => !C.has(x.camId));
        a.paredes = a.paredes.filter(x => !P.has(x.id));
        a.salas = a.salas.filter(x => !S.has(x.id));
        a.moveis = a.moveis.filter(x => !M.has(x.id));
        E.forEach(id => { _mpEqPend[id] = null; });
        _mpSel = []; _mpMarcarSujo(); _mpRenderPainel(); _mpRender();
    });
}

function _mpRemoverDoMapa(id) { _mpSel = [{ k: 'equip', id }]; _mpExcluirSel(); }

function _mpColocarEquip(id, p) {
    const e = (_infraEquip || []).find(x => x.id === id); if (!e) return;
    _mpPushUndo();
    _mpEqPend[id] = { andarId: _mpDraft.id, x: _mpR(_mpSnapV(p.x)), y: _mpR(_mpSnapV(p.y)), rot: 0 };
    _mpEqPlace = null; _mpSel = [{ k: 'equip', id }];
    _mpTool = 'sel'; _mpTmp = null;   // a lista continua aberta para o próximo
    _mpMarcarSujo(); _mpRenderTools(); _mpRenderPainel(); _mpRender();
}

// "Mover" no cartão do equipamento: entra na edição com ele selecionado
function _mpMoverEquip(id) {
    _mpFecharPop();
    if (!_infraCanManage) return;
    if (!_mpEdit) _mpEntrarEdicao();
    _mpTool = 'sel'; _mpTab = 'sel'; _mpTmp = null; _mpSel = [{ k: 'equip', id }];
    _mpRenderTools(); _mpRenderPainel(); _mpRender();
}

// Escala: mede um trecho conhecido e reescala o andar inteiro
function _mpEscalaForm(medido) {
    const html = `
    <div class="infra-modal-head"><div class="infra-modal-title">Calibrar escala</div></div>
    <div class="infra-modal-body">
      <div class="mp-kv"><span>Medido no mapa</span><b>${_mpR(medido, 2)} m</b></div>
      <label class="infra-lbl">Medida real (m)</label>
      <input id="mp-esc-real" class="infra-inp infra-mono" type="number" step="0.01" min="0.1" value="${_mpR(medido, 2)}">
      <div class="mp-dica">Tudo neste andar (paredes, móveis, salas, equipamentos e a imagem) será reescalado.</div>
    </div>
    <div class="infra-modal-foot"><button class="btn-secondary" id="mp-esc-no">Cancelar</button><button class="btn-primary" id="mp-esc-ok">Aplicar</button></div>`;
    const { ov, close } = _infraOverlay(html, { width: 'min(380px,92vw)', noBackdropClose: true });
    setTimeout(() => { const i = ov.querySelector('#mp-esc-real'); i.focus(); i.select(); }, 40);
    ov.querySelector('#mp-esc-no').onclick = close;
    ov.querySelector('#mp-esc-ok').onclick = () => {
        const real = parseFloat(ov.querySelector('#mp-esc-real').value);
        if (!(real > 0)) { showNotification('Informe a medida real.', 'error'); return; }
        close(); _mpReescalar(real / medido);
    };
}
function _mpEscalarPath(d, f) { return d.replace(/-?\d*\.?\d+(?:e-?\d+)?/gi, n => String(_mpR(parseFloat(n) * f, 3))); }
function _mpReescalar(f) {
    if (!(f > 0) || Math.abs(f - 1) < 1e-4) return;
    _mpPushUndo();
    const a = _mpDraft;
    a.paredes.forEach(w => { w.x1 = _mpR(w.x1 * f); w.y1 = _mpR(w.y1 * f); w.x2 = _mpR(w.x2 * f); w.y2 = _mpR(w.y2 * f); });
    a.salas.forEach(s => { s.pts = s.pts.map(q => [_mpR(q[0] * f), _mpR(q[1] * f)]); });
    a.moveis.forEach(m => { m.x = _mpR(m.x * f); m.y = _mpR(m.y * f); });
    Object.keys(a.modelos || {}).forEach(k => {
        const md = a.modelos[k]; md.d = _mpEscalarPath(md.d, f); md.w = _mpR(md.w * f, 2); md.h = _mpR(md.h * f, 2);
    });
    a.largura = _mpR(a.largura * f); a.altura = _mpR(a.altura * f); a.escalaImg = _mpR((a.escalaImg || 1) * f, 5);
    if (a.pxPorMetro) a.pxPorMetro = _mpR(a.pxPorMetro / f, 3);
    _mpEquipDoAndar(a.id).forEach(e => { const p = _mpEqPos(e); _mpEqPend[e.id] = Object.assign({}, p, { x: _mpR(p.x * f), y: _mpR(p.y * f) }); });
    _mpView = { x: _mpView.x * f, y: _mpView.y * f, w: _mpView.w * f, h: _mpView.h * f };
    _mpMarcarSujo(); _mpRenderPainel(); _mpRender();
    showNotification(`Escala ajustada (×${_mpR(f, 3)}). ✅`, 'success');
}

// ── Desfazer / refazer ───────────────────────────────────────────────────────
function _mpEstado() { return JSON.stringify({ d: _mpDraft, e: _mpEqPend }); }
function _mpPushUndo() { _mpUndo.push(_mpEstado()); if (_mpUndo.length > 80) _mpUndo.shift(); _mpRedo = []; }
function _mpRestaurar(s) { const o = JSON.parse(s); _mpDraft = o.d; _mpEqPend = o.e; _mpSel = []; _mpTmp = null; }
function _mpDesfazer() { if (!_mpUndo.length) return; _mpRedo.push(_mpEstado()); _mpRestaurar(_mpUndo.pop()); _mpMarcarSujo(); _mpRenderPainel(); _mpRender(); }
function _mpRefazer() { if (!_mpRedo.length) return; _mpUndo.push(_mpEstado()); _mpRestaurar(_mpRedo.pop()); _mpMarcarSujo(); _mpRenderPainel(); _mpRender(); }
function _mpMarcarSujo() { _mpDirty = true; _mpRenderTopo(); }

// ── Modo edição ──────────────────────────────────────────────────────────────
function _mpEntrarEdicao() {
    if (!_infraCanManage) return;
    const a = _mpAndarSalvo(); if (!a) return;
    if (_mpModo === 'tecnica') {
        if (_vtSimSujo()) { showNotification('Aplique ou descarte a simulação antes de editar.', 'warn'); return; }
        _mpModo = 'planta'; _vtSair();
    }
    if (typeof _cfIniciar === 'function') _cfIniciar();
    _mpDraft = _mpClone(a);
    ['paredes', 'salas', 'moveis', 'cameras'].forEach(k => { if (!Array.isArray(_mpDraft[k])) _mpDraft[k] = []; });
    if (!_mpDraft.modelos) _mpDraft.modelos = {};
    _mpBaseRev = a.rev || 0;
    _mpEdit = true; _mpEqPend = {}; _mpUndo = []; _mpRedo = []; _mpDirty = false;
    _mpTool = 'sel'; _mpSel = []; _mpTmp = null; _mpTab = 'sel';
    _mpAtualizarTudo();
}
function _mpSairEdicao() {
    _mpEdit = false; _mpDraft = null; _mpEqPend = {}; _mpUndo = []; _mpRedo = []; _mpDirty = false;
    _mpSel = []; _mpTmp = null; _mpEqPlace = null; _mpTab = _mpModo === 'cftv' ? 'cf' : 'busca';
    if (typeof _cfPlace !== 'undefined') _cfPlace = null;
    _mpAtualizarTudo();
}
function _mpCancelarEdicao() {
    if (!_mpDirty) { _mpSairEdicao(); return; }
    _infraConfirm('Descartar alterações?', 'Tudo o que foi feito no mapa desde a última gravação será perdido.', { ok: 'Descartar', danger: true })
        .then(ok => { if (ok) _mpSairEdicao(); });
}

function _mpTrocarAndar(id) {
    if (id === _mpAndarId) return;
    const troca = () => {
        _mpViewPorAndar[_mpAndarId] = _mpView;
        _mpAndarId = id; _mpView = _mpViewPorAndar[id] || null; _mpSel = []; _mpTmp = null; _mpFecharPop();
        if (_mpEdit) { _mpSairEdicao(); _mpEntrarEdicao(); } else _mpAtualizarTudo();
    };
    if (_mpEdit && _mpDirty) {
        _infraConfirm('Trocar de andar?', 'As alterações deste andar ainda não foram salvas.', { ok: 'Descartar e trocar', danger: true })
            .then(ok => { if (ok) troca(); });
    } else troca();
}

async function _mpSalvar() {
    if (!_mpEdit || !_mpDirty) return;
    const ref = db.collection('infra_andares').doc(_mpDraft.id);
    try {
        const snap = await ref.get();
        const cur = snap.exists ? snap.data() : {};
        if ((cur.rev || 0) !== (_mpBaseRev || 0)) {
            let quando = '';
            try { const d = cur.atualizadoEm?.toDate ? cur.atualizadoEm.toDate() : null; if (d) quando = ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); } catch (e) { }
            const ok = await _infraConfirm('Mapa alterado por outra pessoa', `Este andar foi salvo por ${cur.atualizadoPor || 'outro usuário'}${quando} depois que você abriu. Salvar e sobrescrever?`, { ok: 'Sobrescrever', danger: true });
            if (!ok) return;
        }
        const data = _mpPodarModelos(_mpGravarAndar(_mpClone(_mpDraft))); delete data.id;
        // datas originais seguem como Timestamp (o clone viraria um mapa comum)
        const orig = _mpAndarSalvo();
        if (orig && orig.criadoEm) data.criadoEm = orig.criadoEm; else delete data.criadoEm;
        data.rev = (cur.rev || 0) + 1;
        data.atualizadoEm = firebase.firestore.FieldValue.serverTimestamp();
        data.atualizadoPor = currentUser?.username || '';
        const batch = db.batch();
        // cópia da versão anterior (o que está no servidor agora) para o histórico
        if (snap.exists) batch.set(ref.collection('historico').doc(), _mpRegistroHistorico(cur, 'Antes de salvar'));
        batch.set(ref, data);
        Object.keys(_mpEqPend).forEach(id => {
            batch.update(db.collection('infra_equipamentos').doc(id), { pos: _mpEqPend[id] || null });
        });
        await batch.commit();
        _mpPodarHistorico(ref);
        _mpBaseRev = data.rev;
        showNotification('Mapa salvo! ✅', 'success');
        _mpSairEdicao();
    } catch (err) {
        console.error('[mapa salvar]', err);
        showNotification('Erro ao salvar o mapa. Verifique as regras do Firestore.', 'error');
    }
}

// ── Histórico do andar (últimas 15 versões salvas) ───────────────────────────
const MP_HIST_MAX = 15;
function _mpRegistroHistorico(dados, motivo) {
    const d = Object.assign({}, dados); delete d.id;
    return {
        dados: d, motivo: motivo || '',
        rev: d.rev || 0, versaoPor: d.atualizadoPor || '', versaoEm: d.atualizadoEm || null,
        criadoEm: firebase.firestore.FieldValue.serverTimestamp(), criadoPor: currentUser?.username || '',
    };
}
async function _mpGuardarHistorico(andarId, motivo) {
    const ref = db.collection('infra_andares').doc(andarId);
    const snap = await ref.get(); if (!snap.exists) return;
    await ref.collection('historico').add(_mpRegistroHistorico(snap.data(), motivo));
    _mpPodarHistorico(ref);
}
function _mpMs(t) { return t && t.toMillis ? t.toMillis() : (t && t.seconds ? t.seconds * 1000 : (t && t.__ts) || 0); }
async function _mpPodarHistorico(ref) {
    try {
        const snap = await ref.collection('historico').get();
        const docs = snap.docs.slice().sort((a, b) => _mpMs(b.data().criadoEm) - _mpMs(a.data().criadoEm));
        const sobra = docs.slice(MP_HIST_MAX);
        if (sobra.length) { const b = db.batch(); sobra.forEach(d => b.delete(d.ref)); await b.commit(); }
    } catch (e) { console.error('[historico podar]', e); }
}
async function _mpHistoricoForm() {
    const a = _mpDraft; if (!a) return;
    let docs = [];
    try {
        const snap = await db.collection('infra_andares').doc(a.id).collection('historico').get();
        docs = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((x, y) => _mpMs(y.criadoEm) - _mpMs(x.criadoEm));
    } catch (e) { console.error('[historico]', e); showNotification('Erro ao ler o hist\u00f3rico. Verifique as regras do Firestore.', 'error'); return; }
    const fmt = t => { const ms = _mpMs(t); return ms ? new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '\u2014'; };
    const linhas = docs.length ? docs.map(h => `
      <div class="mp-hist-it">
        <div class="mp-hist-info"><b>${fmt(h.versaoEm || h.criadoEm)}</b><small>${_infraEsc(h.versaoPor || '\u2014')} \u00b7 ${(h.dados?.moveis || []).length} m\u00f3veis \u00b7 ${(h.dados?.paredes || []).length} paredes${h.motivo ? ' \u00b7 ' + _infraEsc(h.motivo) : ''}</small></div>
        <button type="button" class="btn-secondary" data-h="${h.id}">Restaurar</button>
      </div>`).join('') : '<div class="mp-vazio">Ainda n\u00e3o h\u00e1 vers\u00f5es guardadas. Cada Salvar guarda a anterior.</div>';
    const html = `
    <div class="infra-modal-head"><div class="infra-modal-title">Hist\u00f3rico \u00b7 ${_infraEsc(a.nome || '')}</div><button class="infra-x" id="mp-hi-x">\u00d7</button></div>
    <div class="infra-modal-body"><div class="mp-dica" style="margin-top:0;">As \u00faltimas ${MP_HIST_MAX} vers\u00f5es salvas. Restaurar traz a vers\u00e3o para a edi\u00e7\u00e3o; nada \u00e9 gravado at\u00e9 voc\u00ea Salvar.</div>${linhas}</div>
    <div class="infra-modal-foot"><button class="btn-secondary" id="mp-hi-no">Fechar</button></div>`;
    const { ov, close } = _infraOverlay(html, { width: 'min(480px,94vw)', noBackdropClose: true });
    ov.querySelector('#mp-hi-x').onclick = close; ov.querySelector('#mp-hi-no').onclick = close;
    ov.querySelectorAll('[data-h]').forEach(btn => btn.onclick = () => {
        const h = docs.find(x => x.id === btn.dataset.h); if (!h || !h.dados) return;
        _mpPushUndo();
        const d = _mpLerAndar(_mpClone(h.dados));
        ['paredes', 'salas', 'moveis', 'modelos', 'offset', 'escalaImg', 'largura', 'altura', 'pxPorMetro', 'imagem', 'versaoPlanta'].forEach(k => {
            if (d[k] !== undefined) _mpDraft[k] = d[k];
        });
        ['paredes', 'salas', 'moveis'].forEach(k => { if (!Array.isArray(_mpDraft[k])) _mpDraft[k] = []; });
        _mpSel = []; _mpMarcarSujo(); close(); _mpAtualizarTudo();
        showNotification('Vers\u00e3o restaurada na edi\u00e7\u00e3o. Confira e clique em Salvar.', 'success');
    });
}

// ── Andares ──────────────────────────────────────────────────────────────────
async function _mpCarregarPlanta(key) {
    if (_mpPlantaCache[key]) return _mpPlantaCache[key];
    const r = await fetch('img/plantas/' + key + '.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('planta ' + key + ' ' + r.status);
    const j = await r.json(); _mpPlantaCache[key] = j; return j;
}
function _mpDadosDaPlanta(key, j) {
    return {
        planta: key, imagem: 'img/plantas/' + key + '.png', versaoPlanta: j.versao || 1,
        largura: j.largura, altura: j.altura, pxPorMetro: j.pxPorMetro,
        paredes: _mpClone(j.paredes || []), moveis: _mpClone(j.moveis || []), modelos: _mpClone(j.modelos || {}),
        salas: _mpClone(j.salas || []),
        ...(j.predio ? { predio: j.predio } : {}), ...(j.alturas ? { alturas: true } : {}), ...(j.altCam ? { altCam: j.altCam } : {}),
    };
}
// Andares de uma versão antiga da planta: sai só o que veio da importação antiga de paredes
// ("p<número>"). Móveis, salas, paredes desenhadas à mão e equipamentos não são tocados.
function _mpAtualizarPlantas() {
    if (!_infraCanManage) return;
    _mpAndares.forEach(a => {
        const j = a.planta ? _mpPlantaCache[a.planta] : null;
        if (!j || (a.versaoPlanta || 1) >= (j.versao || 1) || _mpMigrando.has(a.id)) return;
        if (_mpEdit && _mpDraft && _mpDraft.id === a.id) return;
        _mpMigrando.add(a.id);
        const manuais = (a.paredes || []).filter(w => !/^p\d+$/.test(w.id));
        const ref = db.collection('infra_andares').doc(a.id);
        const upd = { versaoPlanta: j.versao || 1 };
        const tirou = manuais.length !== (a.paredes || []).length;
        if (tirou) Object.assign(upd, {
            paredes: manuais, rev: (a.rev || 0) + 1,
            atualizadoEm: firebase.firestore.FieldValue.serverTimestamp(), atualizadoPor: currentUser?.username || '',
        });
        // Móveis NUNCA são trocados aqui: só pelo botão "Reimportar móveis", com confirmação
        (tirou ? _mpGuardarHistorico(a.id, 'Antes de remover paredes autom\u00e1ticas') : Promise.resolve())
            .then(() => ref.update(upd))
            .then(() => { if (tirou) showNotification(`${a.nome}: paredes autom\u00e1ticas antigas removidas. \u2705`, 'success'); })
            .catch(err => { console.error('[atualizar planta]', err); _mpMigrando.delete(a.id); });
    });
}

async function _mpCriarAndar(nome, plantaKey, importar, ordem) {
    let base = { planta: '', imagem: '', largura: 30, altura: 20, pxPorMetro: 0, paredes: [], moveis: [], modelos: {} };
    if (plantaKey) {
        const j = await _mpCarregarPlanta(plantaKey);
        base = _mpDadosDaPlanta(plantaKey, j);
        if (!importar) { base.paredes = []; base.moveis = []; base.modelos = {}; }
    }
    const doc = Object.assign(base, {
        nome, ordem, salas: base.salas || [], offset: { x: 0, y: 0 }, rev: 1,
        criadoEm: firebase.firestore.FieldValue.serverTimestamp(), criadoPor: currentUser?.username || '',
        atualizadoEm: firebase.firestore.FieldValue.serverTimestamp(), atualizadoPor: currentUser?.username || '',
    });
    const r = await db.collection('infra_andares').add(doc);
    return r.id;
}
async function _mpCriarAndaresPadrao() {
    if (!_infraCanManage) return;
    try {
        let ordem = 1, primeiro = null;
        for (const p of INFRA_PLANTAS.filter(x => !x.extra)) { const id = await _mpCriarAndar(p.nome, p.key, true, ordem++); if (!primeiro) primeiro = id; }
        _mpAndarId = primeiro; _mpView = null;
        showNotification('Andares criados a partir das plantas! ✅', 'success');
    } catch (err) { console.error('[criar andares]', err); showNotification('Erro ao criar os andares. Verifique as regras do Firestore.', 'error'); }
}

function _mpNovoAndarForm() {
    if (_mpDirty) { showNotification('Salve ou cancele as alterações antes de criar um andar.', 'warn'); return; }
    const html = `
    <div class="infra-modal-head"><div class="infra-modal-title">Novo andar</div><button class="infra-x" id="mp-na-x">×</button></div>
    <div class="infra-modal-body">
      <label class="infra-lbl">Nome</label>
      <input id="mp-na-nome" class="infra-inp" type="text" maxlength="40" placeholder="Ex.: 3º Pavimento">
      <label class="infra-lbl">Planta</label>
      <select id="mp-na-planta" class="infra-inp"><option value="">Sem planta (desenhar do zero)</option>${INFRA_PLANTAS.map(p => `<option value="${p.key}">${p.nome}</option>`).join('')}</select>
      <label class="mp-chk" style="margin-top:0.7rem;"><input id="mp-na-imp" type="checkbox" checked> Importar paredes e móveis da planta</label>
    </div>
    <div class="infra-modal-foot"><button class="btn-secondary" id="mp-na-no">Cancelar</button><button class="btn-primary" id="mp-na-ok">Criar</button></div>`;
    const { ov, close } = _infraOverlay(html, { width: 'min(400px,92vw)', noBackdropClose: true });
    ov.querySelector('#mp-na-x').onclick = close; ov.querySelector('#mp-na-no').onclick = close;
    setTimeout(() => ov.querySelector('#mp-na-nome').focus(), 40);
    ov.querySelector('#mp-na-ok').onclick = async () => {
        const nome = ov.querySelector('#mp-na-nome').value.trim();
        if (!nome) { showNotification('Informe o nome do andar.', 'error'); return; }
        const pk = ov.querySelector('#mp-na-planta').value; const imp = ov.querySelector('#mp-na-imp').checked;
        try {
            const ordem = _mpAndares.length ? Math.max(..._mpAndares.map(a => a.ordem || 0)) + 1 : 1;
            const id = await _mpCriarAndar(nome, pk, imp, ordem);
            close(); _mpSairEdicao(); _mpAndarId = id; _mpView = null;
            showNotification('Andar criado! ✅', 'success');
        } catch (err) { console.error('[novo andar]', err); showNotification('Erro ao criar o andar.', 'error'); }
    };
}

function _mpAndarForm() {
    const a = _mpDraft; if (!a) return;
    const idx = _mpAndares.findIndex(x => x.id === a.id);
    const html = `
    <div class="infra-modal-head"><div class="infra-modal-title">Configurar andar</div><button class="infra-x" id="mp-af-x">×</button></div>
    <div class="infra-modal-body">
      <label class="infra-lbl">Nome</label>
      <input id="mp-af-nome" class="infra-inp" type="text" maxlength="40" value="${_infraEsc(a.nome || '')}">
      <label class="infra-lbl">Ordem</label>
      <div class="mp-acts" style="margin-top:0;">
        <button type="button" class="btn-secondary" id="mp-af-up" ${idx <= 0 ? 'disabled' : ''}>↑ Subir</button>
        <button type="button" class="btn-secondary" id="mp-af-down" ${idx >= _mpAndares.length - 1 ? 'disabled' : ''}>↓ Descer</button>
      </div>
      ${a.planta ? `<label class="infra-lbl">Planta</label>
      <button type="button" class="btn-secondary" id="mp-af-reimp" style="width:100%;">Reimportar m\u00f3veis da planta</button>` : ''}
      <label class="infra-lbl">Vers\u00f5es anteriores</label>
      <button type="button" class="btn-secondary" id="mp-af-hist" style="width:100%;">Hist\u00f3rico e restaura\u00e7\u00e3o</button>
      <label class="infra-lbl">Zona de perigo</label>
      <button type="button" class="btn-danger" id="mp-af-del" style="width:100%;">Excluir andar</button>
    </div>
    <div class="infra-modal-foot"><button class="btn-secondary" id="mp-af-no">Fechar</button><button class="btn-primary" id="mp-af-ok">Aplicar nome</button></div>`;
    const { ov, close } = _infraOverlay(html, { width: 'min(400px,92vw)', noBackdropClose: true });
    ov.querySelector('#mp-af-x').onclick = close; ov.querySelector('#mp-af-no').onclick = close;
    ov.querySelector('#mp-af-ok').onclick = () => {
        const n = ov.querySelector('#mp-af-nome').value.trim();
        if (!n) { showNotification('Informe o nome.', 'error'); return; }
        if (n !== a.nome) { _mpPushUndo(); a.nome = n; _mpMarcarSujo(); _mpAtualizarTudo(); }
        close();
    };
    const mover = async dir => {
        const j = idx + dir; if (j < 0 || j >= _mpAndares.length) return;
        const outro = _mpAndares[j];
        try {
            const b = db.batch();
            b.update(db.collection('infra_andares').doc(a.id), { ordem: outro.ordem || j + 1 });
            b.update(db.collection('infra_andares').doc(outro.id), { ordem: _mpAndares[idx].ordem || idx + 1 });
            await b.commit(); close();
        } catch (err) { console.error('[ordem andar]', err); showNotification('Erro ao reordenar.', 'error'); }
    };
    ov.querySelector('#mp-af-up').onclick = () => mover(-1);
    ov.querySelector('#mp-af-down').onclick = () => mover(1);
    ov.querySelector('#mp-af-hist').onclick = () => { close(); _mpHistoricoForm(); };
    const reimp = ov.querySelector('#mp-af-reimp');
    if (reimp) reimp.onclick = () => {
        _infraConfirm('Reimportar m\u00f3veis?', 'Os m\u00f3veis deste andar voltam a ser os da planta e as paredes importadas antes saem. Paredes desenhadas \u00e0 m\u00e3o, salas e equipamentos continuam. D\u00e1 para desfazer antes de salvar.', { ok: 'Reimportar', danger: true })
            .then(async ok => {
                if (!ok) return;
                try {
                    const j = await _mpCarregarPlanta(a.planta); const d = _mpDadosDaPlanta(a.planta, j);
                    _mpPushUndo();
                    // paredes da importação antiga têm id "p<número>"; as desenhadas à mão, não
                    const manuais = (a.paredes || []).filter(w => !/^p\d+$/.test(w.id));
                    Object.assign(a, { paredes: manuais, moveis: d.moveis, modelos: d.modelos, largura: d.largura, altura: d.altura, pxPorMetro: d.pxPorMetro, imagem: d.imagem, escalaImg: 1, versaoPlanta: d.versaoPlanta });
                    _mpSel = []; _mpMarcarSujo(); close(); _mpAtualizarTudo();
                } catch (err) { console.error('[reimportar]', err); showNotification('Erro ao ler a planta.', 'error'); }
            });
    };
    ov.querySelector('#mp-af-del').onclick = () => {
        const n = _mpEquipDoAndar(a.id).length;
        _infraConfirm('Excluir andar?', `"${a.nome}" será excluído permanentemente.${n ? ` ${n} equipamento(s) voltam para "Fora do mapa".` : ''}`, { ok: 'Excluir', danger: true })
            .then(async ok => {
                if (!ok) return;
                try {
                    const b = db.batch();
                    b.delete(db.collection('infra_andares').doc(a.id));
                    (_infraEquip || []).filter(e => e.pos && e.pos.andarId === a.id).forEach(e => b.update(db.collection('infra_equipamentos').doc(e.id), { pos: null }));
                    await b.commit();
                    close(); _mpSairEdicao(); _mpAndarId = null; _mpView = null;
                    showNotification('Andar excluído.', 'success');
                } catch (err) { console.error('[excluir andar]', err); showNotification('Erro ao excluir o andar.', 'error'); }
            });
    };
}

// ── Cartão do equipamento (modo visualização) ────────────────────────────────
function _mpAbrirPop(id, ev) {
    const e = (_infraEquip || []).find(x => x.id === id); if (!e) return;
    const pop = document.getElementById('mp-pop'); const cv = document.getElementById('mp-canvas'); if (!pop || !cv) return;
    const c = _infraCat(e.categoria); const st = _infraStatus(e.status);
    const linhas = [
        e.ip ? `<div class="mp-kv"><span>IP</span><b class="infra-mono">${_infraEsc(e.ip)}</b></div>` : '',
        e.hostname ? `<div class="mp-kv"><span>Hostname</span><b>${_infraEsc(e.hostname)}</b></div>` : '',
        e.responsavel ? `<div class="mp-kv"><span>Usuário</span><b>${_infraEsc(e.responsavel)}</b></div>` : '',
        e.setor ? `<div class="mp-kv"><span>Setor</span><b>${_infraEsc(e.setor)}</b></div>` : '',
        e.categoria === 'roteador' && e.ssid ? `<div class="mp-kv"><span>SSID</span><b>${_infraEsc(e.ssid)}</b></div>` : '',
    ].join('');
    pop.innerHTML = `<div class="mp-pop-head" style="--cat:${c.cor};"><span class="mp-eq-ico">${_infraIco(c.icone, 15)}</span><div><b>${_infraEsc(e.identificacao)}</b><small>${_infraEsc([e.marca, e.modelo].filter(Boolean).join(' ') || c.label)}</small></div><button class="infra-x" onclick="_mpFecharPop()">×</button></div>
      ${linhas}<div class="mp-pop-foot"><span class="infra-status-badge" style="--st:${st.cor};">${st.label}</span>${_infraCanManage ? `<span class="mp-pop-acts"><button class="btn-secondary" onclick="_mpMoverEquip('${e.id}')">Mover</button><button class="btn-secondary" onclick="_mpFecharPop();openInfraEquipForm('${e.id}')">Editar</button></span>` : ''}</div>`;
    pop.style.display = 'block';
    const r = cv.getBoundingClientRect();
    let x = ev ? ev.clientX - r.left + 14 : r.width / 2, y = ev ? ev.clientY - r.top + 14 : r.height / 2;
    x = Math.min(x, r.width - pop.offsetWidth - 10); y = Math.min(y, r.height - pop.offsetHeight - 10);
    pop.style.left = Math.max(10, x) + 'px'; pop.style.top = Math.max(10, y) + 'px';
}
function _mpFecharPop() { const p = document.getElementById('mp-pop'); if (p) p.style.display = 'none'; }
