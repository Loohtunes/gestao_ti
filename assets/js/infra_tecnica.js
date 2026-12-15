// ===== INFRAESTRUTURA — VISTA TÉCNICA (T.I) — Premovale =====
// Mapa de calor dos roteadores por banda (vista conjunta, por modelo ou isolada),
// simulação de posição (antes × depois), medições reais com calibração e relatório
// de áreas críticas, interferência e carga. Depende de infraestrutura.js e infra_mapa.js.
//
// Estimativa: sinal = potência − perda no espaço livre (expoente indoor) − paredes
// atravessadas (por material) − laje entre andares (+ ajuste pelas medições reais).
// Paredes da planta vêm de img/plantas/<planta>-paredes.png (R = pesada, G = leve);
// paredes desenhadas no editor substituem as da planta no mesmo lugar.

const VT_MASCARA_V = 1;            // versão das máscaras de paredes
const VT_CEL = 0.25;               // célula do mapa de calor (m)
const VT_PASSO = 0.05;             // passo do raio = resolução da grade de paredes (m)
const VT_PE_DIREITO = 3;           // distância entre andares (m)
const VT_LIMIAR_INTERF = -82;      // a partir daqui outro roteador no mesmo canal disputa o ar (dBm)
const VT_BANDAS = {
    '24': { label: '2.4 GHz', f: c => c ? 2407 + 5 * c : 2437, n: 2.2, laje: 15, canais: () => INFRA_CANAIS_24 },
    '5': { label: '5 GHz', f: c => c ? 5000 + 5 * c : 5250, n: 2.4, laje: 20, canais: () => INFRA_CANAIS_5 },
};
// Perda por parede atravessada (dB): [2.4 GHz, 5 GHz]
const VT_ATEN = {
    alvenaria: [8, 12], concreto: [12, 18], drywall: [3, 5], divisoria: [3, 4], vidro: [2, 3], madeira: [3, 4], metal: [20, 30],
    'porta-madeira': [3, 4], 'porta-vidro': [2, 3], 'porta-metal': [15, 20], 'porta-divisoria': [3, 4],
};
// Classes da grade: 0 livre · 1 parede pesada da planta · 2 parede leve da planta · 3+ paredes desenhadas
const VT_CLASSES = [null, 'alvenaria', 'divisoria'].concat(INFRA_MATERIAIS.map(m => m.key), INFRA_PORTAS.map(m => m.key));
const VT_A24 = VT_CLASSES.map(k => k ? (VT_ATEN[k] || VT_ATEN.alvenaria)[0] : 0);
const VT_A5 = VT_CLASSES.map(k => k ? (VT_ATEN[k] || VT_ATEN.alvenaria)[1] : 0);
const VT_FAIXAS = [
    { min: -60, label: 'Ótimo', cor: '#16a34a' },
    { min: -67, label: 'Bom', cor: '#84cc16' },
    { min: -72, label: 'Regular', cor: '#facc15' },
    { min: -80, label: 'Fraco', cor: '#f97316' },
    { min: -Infinity, label: 'Crítico', cor: '#ef4444' },
];
const VT_GRAD = [[-45, [21, 128, 61]], [-55, [34, 197, 94]], [-63, [163, 230, 53]], [-69, [250, 204, 21]], [-75, [251, 146, 60]], [-82, [239, 68, 68]], [-92, [153, 27, 27]]];

// ── Estado ───────────────────────────────────────────────────────────────────
let _vt = { banda: '5', vista: 'todos', modelo: '', rot: '', interf: true, med: true, calib: true };
try { Object.assign(_vt, JSON.parse(localStorage.getItem('infra-vt') || '{}')); } catch (e) { }
Object.assign(_vt, { sim: false, antes: false, medir: false, colocar: '' });
let _vtSim = { pos: {}, cfg: {}, virt: [] };
let _vtPortas = {};                // porta id -> aberta (só para análise; não salva)
let _vtMed = [];
let _vtMedUnsub = null;
let _vtRaf = 0;
const _vtMasc = {};                // planta -> {w,h,g} | false (carregando) | null (sem máscara)
const _vtGrades = {};              // andarId -> grade de paredes
const _vtPerdasCache = new Map();  // posição do roteador -> distâncias e perdas por célula
const _vtCampos = new Map();       // configuração -> sinal de cada roteador por célula
const _vtSalasCache = {};
let _vtImgCache = { key: '' };

function _vtGuardarPrefs() {
    try { const { banda, vista, modelo, rot, interf, med, calib } = _vt; localStorage.setItem('infra-vt', JSON.stringify({ banda, vista, modelo, rot, interf, med, calib })); } catch (e) { }
}
function _vtRedesenhar() { if ((_mpModo === 'tecnica' || _mpModo === 'cftv' || _mpEdit) && _mpVisivel()) { _mpRenderPainel(); _mpRender(); } }

// ── Entrada / saída ──────────────────────────────────────────────────────────
function _vtEntrar() {
    if (!_vtMedUnsub) {
        _vtMedUnsub = db.collection('infra_medicoes').onSnapshot(snap => {
            _vtMed = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            _vtRedesenhar();
        }, err => { console.warn('[infra_medicoes]', err); _vtMed = []; });
    }
    _mpAndares.forEach(a => { if (a.usarDwg) _vtMascara(a.planta); });   // paredes do DWG só onde a chave estiver ligada
}
function _vtSair() { _vtPortas = {}; _vt.medir = false; _vt.colocar = ''; _vt.sim = false; _vt.antes = false; _vtSim = { pos: {}, cfg: {}, virt: [] }; }
function _vtEsc() {
    if (_vt.medir || _vt.colocar) { _vt.medir = false; _vt.colocar = ''; _mpHint(); _mpRenderPainel(); return; }
    _mpFecharPop();
}
function _vtHint() {
    if (_vt.colocar) return 'Clique no mapa para posicionar o roteador simulado · Esc cancela';
    if (_vt.medir) return 'Clique no ponto onde o sinal foi medido · Esc cancela';
    if (_vt.sim) return 'Arraste os roteadores para simular · nada é salvo até aplicar';
    return 'Clique num roteador para isolar ou numa porta para abrir/fechar · roda do mouse para zoom';
}

// ── Máscara e grade de paredes ───────────────────────────────────────────────
function _vtMascara(planta) {
    if (!planta) return null;
    if (planta in _vtMasc) return _vtMasc[planta];
    _vtMasc[planta] = false;
    const img = new Image();
    img.onload = () => {
        try {
            const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
            const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
            const d = x.getImageData(0, 0, c.width, c.height).data; const g = new Uint8Array(c.width * c.height);
            for (let i = 0; i < g.length; i++) g[i] = d[i * 4] > 127 ? 1 : (d[i * 4 + 1] > 127 ? 2 : 0);
            _vtMasc[planta] = { w: c.width, h: c.height, g };
        } catch (e) { console.warn('[vista técnica] máscara', e); _vtMasc[planta] = null; }
        _vtRedesenhar();
    };
    img.onerror = () => { _vtMasc[planta] = null; _vtRedesenhar(); };
    img.src = 'img/plantas/' + planta + '-paredes.png?v=' + VT_MASCARA_V;
    return false;
}

// Desenho das paredes do DWG que entram no cálculo (camada opcional, quando a chave do andar está ligada)
const _vtMascUrl = {};
function _vtMascaraCamada(a) {
    const msk = _vtMascara(a.planta); if (!msk) return '';
    let url = _vtMascUrl[a.planta];
    if (!url) {
        const cv = document.createElement('canvas'); cv.width = msk.w; cv.height = msk.h;
        const ctx = cv.getContext('2d'), im = ctx.createImageData(msk.w, msk.h), d = im.data;
        for (let k = 0; k < msk.g.length; k++) if (msk.g[k]) { d[k * 4] = 219; d[k * 4 + 1] = 39; d[k * 4 + 2] = 119; d[k * 4 + 3] = msk.g[k] === 1 ? 200 : 140; }
        ctx.putImageData(im, 0, 0); url = _vtMascUrl[a.planta] = cv.toDataURL();
    }
    const im = _mpImg(a);
    return `<image href="${url}" x="0" y="0" width="${im.w}" height="${im.h}" preserveAspectRatio="none" class="vt-dwg"/>`;
}
// Passo da grade proporcional ao tamanho da área: 5 cm no administrativo; maior em áreas grandes
// (a produção tem ~600 × 390 m), para o cálculo continuar rápido.
const VT_PASSOS = [0.05, 0.1, 0.2, 0.25, 0.5, 1];
function _vtPassoDe(W, H) { return VT_PASSOS.find(p => (W / p) * (H / p) <= 1.6e6) || 1; }
// Roteadores só contam no mesmo prédio (administrativo × produção)
function _vtMesmoPredio(A, andarId) { return _mpPredio(A) === _mpPredio(_mpAndares.find(x => x.id === andarId)); }
function _vtGrade(a0) {
    // paredes do piso superior ficam fora da grade do térreo (Wi-Fi e câmeras do térreo)
    const a = (a0.paredes || []).some(w => w.piso === 'sup') ? Object.assign({}, a0, { paredes: a0.paredes.filter(w => w.piso !== 'sup') }) : a0;
    // Só a planta configurada (paredes/portas desenhadas); paredes do DWG apenas com a chave do andar ligada
    const msk = a.usarDwg ? _vtMascara(a.planta) : null;
    if (msk === false) return null;   // ainda carregando
    const im = _mpImg(a);
    const W = im.w || a.largura || 30, H = im.h || a.altura || 20;
    const portas = (a.paredes || []).filter(_mpEhPorta);
    const key = [a.id, _mpR(W, 3), _mpR(H, 3), msk ? msk.w : 0, JSON.stringify(a.paredes || []), portas.map(w => _vtPortaAberta(w) ? 1 : 0).join('')].join('|');
    const c = _vtGrades[a.id]; if (c && c.key === key) return c;
    const P = _vtPassoDe(W, H), cel = Math.max(VT_CEL, P * 2);
    const cols = Math.ceil(W / P), rows = Math.ceil(H / P), g = new Uint8Array(cols * rows);
    if (msk) {
        const fx = msk.w / W, fy = msk.h / H;
        for (let j = 0; j < rows; j++) {
            const my = Math.min(msk.h - 1, Math.floor((j + 0.5) * P * fy));
            for (let i = 0; i < cols; i++) {
                const mx = Math.min(msk.w - 1, Math.floor((i + 0.5) * P * fx));
                g[j * cols + i] = msk.g[my * msk.w + mx];
            }
        }
        // engrossa 1 célula: raio na diagonal não "pula" parede fina
        const o = g.slice();
        for (let j = 1; j < rows - 1; j++) for (let i = 1; i < cols - 1; i++) {
            const k = j * cols + i; if (o[k]) continue;
            const v = o[k - 1] || o[k + 1] || o[k - cols] || o[k + cols];
            if (v) g[k] = v;
        }
    }
    // paredes desenhadas: apagam a parede da planta em volta e entram com o material escolhido
    const ps = (a.paredes || []).filter(w => !_mpEhPorta(w));
    ps.forEach(w => _vtPintarSeg(g, cols, rows, w, Math.max((w.esp || 0.1) / 2, P) + 0.12, v => (v === 1 || v === 2) ? 0 : v, false, P));
    ps.forEach(w => {
        const cl = Math.max(3, VT_CLASSES.indexOf(w.mat || 'alvenaria', 3));
        _vtPintarSeg(g, cols, rows, w, Math.max((w.esp || 0.1) / 2, P * 0.75), () => cl, false, P);
    });
    // portas: abrem o vão (planta ou parede desenhada) e, fechadas, entram com a perda do tipo
    portas.forEach(w => {
        _vtPintarSeg(g, cols, rows, w, Math.max(0.25, P), () => 0, true, P);
        if (!_vtPortaAberta(w)) { const cl = VT_CLASSES.indexOf(w.mat, 3); if (cl > 0) _vtPintarSeg(g, cols, rows, w, Math.max((w.esp || 0.04) / 2, P * 0.75), () => cl, true, P); }
    });
    return (_vtGrades[a.id] = { key, W, H, cols, rows, g, passo: P, cel });
}
function _vtPortaAberta(w) { return Object.prototype.hasOwnProperty.call(_vtPortas, w.id) ? _vtPortas[w.id] : !!w.aberta; }
function _vtPintarSeg(g, cols, rows, w, r, f, plano, P) {
    P = P || VT_PASSO;
    const i0 = Math.max(0, Math.floor((Math.min(w.x1, w.x2) - r) / P)), i1 = Math.min(cols - 1, Math.floor((Math.max(w.x1, w.x2) + r) / P));
    const j0 = Math.max(0, Math.floor((Math.min(w.y1, w.y2) - r) / P)), j1 = Math.min(rows - 1, Math.floor((Math.max(w.y1, w.y2) + r) / P));
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy || 1e-9, r2 = r * r;
    for (let j = j0; j <= j1; j++) {
        const py = (j + 0.5) * P;
        for (let i = i0; i <= i1; i++) {
            const px = (i + 0.5) * P;
            const t0 = ((px - w.x1) * dx + (py - w.y1) * dy) / L2;
            if (plano && (t0 < 0 || t0 > 1)) continue;   // ponta reta: não come a parede ao lado do vão
            const t = Math.max(0, Math.min(1, t0));
            const qx = w.x1 + t * dx - px, qy = w.y1 + t * dy - py;
            if (qx * qx + qy * qy <= r2) { const k = j * cols + i; g[k] = f(g[k], k); }
        }
    }
}

// Percorre o raio somando a perda de cada parede atravessada. Retorna a distância.
function _vtRaio(G, x0, y0, x1, y1, acc) {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
    let l24 = 0, l5 = 0;
    const P = G.passo || VT_PASSO, n = Math.ceil(L / P);
    if (n > 0) {
        const sx = dx / n, sy = dy / n;
        const k0 = Math.ceil(0.2 / P);       // ignora a parede onde o roteador está fixado
        let x = x0 + sx * k0, y = y0 + sy * k0, prev = 0;
        const cols = G.cols, rows = G.rows, g = G.g;
        for (let k = k0; k <= n; k++, x += sx, y += sy) {
            const gi = Math.floor(x / P), gj = Math.floor(y / P);
            const c = (gi >= 0 && gj >= 0 && gi < cols && gj < rows) ? g[gj * cols + gi] : 0;
            if (c !== prev) { if (c) { l24 += VT_A24[c]; l5 += VT_A5[c]; } prev = c; }
        }
    }
    acc[0] = l24; acc[1] = l5;
    return L;
}

// ── Roteadores ───────────────────────────────────────────────────────────────
function _vtOrdem(andarId) { const i = _mpAndares.findIndex(a => a.id === andarId); return i < 0 ? 0 : i; }
function _vtPosLocal(A, pos) {
    const oa = A.offset || {}, ob = (_mpAndares.find(x => x.id === pos.andarId) || {}).offset || {};
    return { x: pos.x + (ob.x || 0) - (oa.x || 0), y: pos.y + (ob.y || 0) - (oa.y || 0) };
}
function _vtRoteadores(comSim) {
    const sim = comSim && _vt.sim;
    const out = [];
    (_infraEquip || []).forEach(e => {
        if (e.categoria !== 'roteador' || (e.status || 'ativo') !== 'ativo') return;
        const pos = (sim && _vtSim.pos[e.id]) || e.pos;
        if (!pos || !pos.andarId || !_mpAndares.some(a => a.id === pos.andarId)) return;
        const cfg = (sim && _vtSim.cfg[e.id]) || {};
        const v = k => Object.prototype.hasOwnProperty.call(cfg, k) ? cfg[k] : e[k];
        const m = _infraModeloRede(e.modeloRede) || {};
        out.push({
            id: e.id, nome: e.identificacao || 'Roteador', modelo: e.modeloRede || '', m, pos,
            c24: v('canal24') || null, c5: v('canal5') || null,
            p24: v('potencia24') ?? m.pot24 ?? 20, p5: v('potencia5') ?? m.pot5 ?? 23, virt: false,
        });
    });
    if (sim) _vtSim.virt.forEach(r => out.push(Object.assign({}, r, { m: _infraModeloRede(r.modelo) || {} })));
    return out;
}
function _vtAssin(r) { return [r.id, r.pos.andarId, _mpR(r.pos.x, 2), _mpR(r.pos.y, 2), r.c24 || 0, r.c5 || 0, r.p24, r.p5].join(','); }
function _vtCanal(r, banda) { return banda === '24' ? r.c24 : r.c5; }
function _vtPot(r, banda) { return banda === '24' ? r.p24 : r.p5; }

function _vtGrupo5(c) { return c <= 64 ? 36 : (c <= 144 ? 100 : 149); }
// Dois roteadores disputam o mesmo canal? (2.4: canais a menos de 5 de distância; 5: blocos da largura)
function _vtSobrepoe(banda, c1, c2, l1, l2) {
    if (!c1 || !c2) return false;
    if (banda === '24') return Math.abs(c1 - c2) < 5;
    const g = _vtGrupo5(c1); if (g !== _vtGrupo5(c2)) return false;
    const faixa = (c, l) => { const k = Math.max(1, Math.round((l || 20) / 20)); const b = Math.floor(Math.round((c - g) / 4) / k) * k; return [b, b + k - 1]; };
    const [a0, a1] = faixa(c1, l1), [b0, b1] = faixa(c2, l2);
    return a0 <= b1 && b0 <= a1;
}

// ── Cálculo ──────────────────────────────────────────────────────────────────
function _vtPerdas(A, G, pos) {
    const q = _vtPosLocal(A, pos), df = Math.abs(_vtOrdem(A.id) - _vtOrdem(pos.andarId));
    const key = G.key + '#' + q.x.toFixed(2) + ',' + q.y.toFixed(2) + ',' + df;
    let r = _vtPerdasCache.get(key);
    if (r) { _vtPerdasCache.delete(key); _vtPerdasCache.set(key, r); return r; }
    const cel = G.cel || VT_CEL, cols = Math.ceil(G.W / cel), rows = Math.ceil(G.H / cel), n = cols * rows;
    const D = new Float32Array(n), L24 = new Float32Array(n), L5 = new Float32Array(n), acc = [0, 0], dz = df * VT_PE_DIREITO;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        const d = _vtRaio(G, q.x, q.y, (i + 0.5) * cel, (j + 0.5) * cel, acc);
        D[k] = Math.max(1, Math.hypot(d, dz));
        L24[k] = acc[0] + df * VT_BANDAS['24'].laje; L5[k] = acc[1] + df * VT_BANDAS['5'].laje;
    }
    r = { cols, rows, D, L: { '24': L24, '5': L5 } };
    _vtPerdasCache.set(key, r);
    while (_vtPerdasCache.size > 40) _vtPerdasCache.delete(_vtPerdasCache.keys().next().value);
    return r;
}
function _vtK0(r, banda) { return _vtPot(r, banda) - (20 * Math.log10(VT_BANDAS[banda].f(_vtCanal(r, banda))) - 27.55); }
function _vtSinalArr(P, r, banda) {
    const k0 = _vtK0(r, banda), n10 = 10 * VT_BANDAS[banda].n, L = P.L[banda], D = P.D;
    const out = new Float32Array(D.length);
    for (let k = 0; k < out.length; k++) out[k] = k0 - n10 * Math.log10(D[k]) - L[k];
    return out;
}
function _vtCampo(A, banda, comSim) {
    const G = _vtGrade(A); if (!G) return null;
    const rots = _vtRoteadores(comSim).filter(r => _vtMesmoPredio(A, r.pos.andarId));
    const key = G.key + '|' + banda + '|' + rots.map(_vtAssin).join(';');
    let c = _vtCampos.get(key);
    if (c) return c;
    const cel = G.cel || VT_CEL;
    c = { key, cel, cols: Math.ceil(G.W / cel), rows: Math.ceil(G.H / cel), rots, arrs: rots.map(r => _vtSinalArr(_vtPerdas(A, G, r.pos), r, banda)) };
    _vtCampos.set(key, c);
    while (_vtCampos.size > 8) _vtCampos.delete(_vtCampos.keys().next().value);
    return c;
}
// Sinal de um roteador num ponto do andar A (raio único, sem grade de células)
function _vtSinalPonto(A, G, r, x, y, banda) {
    const q = _vtPosLocal(A, r.pos), df = Math.abs(_vtOrdem(A.id) - _vtOrdem(r.pos.andarId)), acc = [0, 0];
    const d = Math.max(1, Math.hypot(_vtRaio(G, q.x, q.y, x, y, acc), df * VT_PE_DIREITO));
    const b = VT_BANDAS[banda];
    return _vtK0(r, banda) - 10 * b.n * Math.log10(d) - (banda === '24' ? acc[0] : acc[1]) - df * b.laje;
}
function _vtMelhorPonto(A, x, y, banda, rots, soId) {
    const G = _vtGrade(A); if (!G) return null;
    let best = null, id = null;
    rots.forEach(r => { if ((soId && r.id !== soId) || !_vtMesmoPredio(A, r.pos.andarId)) return; const v = _vtSinalPonto(A, G, r, x, y, banda); if (best === null || v > best) { best = v; id = r.id; } });
    return best === null ? null : { v: best, id };
}

// Ajuste pelas medições: mediana de (medido − estimado), por banda
function _vtAjuste(banda) {
    const rots = _vtRoteadores(false);
    const itens = [];
    _vtMed.filter(m => m.banda === banda).forEach(m => {
        const A = _mpAndares.find(a => a.id === m.andarId); if (!A) return;
        const p = _vtMelhorPonto(A, m.x, m.y, banda, rots, m.roteadorId || ''); if (!p) return;
        itens.push({ m, prev: p.v, dif: m.rssi - p.v });
    });
    if (!itens.length) return { off: 0, n: 0, erro: null, itens };
    const d = itens.map(i => i.dif).sort((a, b) => a - b), h = d.length >> 1;
    const med = d.length % 2 ? d[h] : (d[h - 1] + d[h]) / 2;
    const off = Math.max(-15, Math.min(15, Math.round(med)));
    return { off, n: itens.length, erro: itens.reduce((s, i) => s + Math.abs(i.dif - off), 0) / itens.length, itens };
}
function _vtOff(banda) { return _vt.calib ? _vtAjuste(banda).off : 0; }

function _vtFaixaIdx(v) { return VT_FAIXAS.findIndex(f => v >= f.min); }
function _vtFaixa(v) { return VT_FAIXAS[_vtFaixaIdx(v)]; }
function _vtCor(v) {
    if (v >= VT_GRAD[0][0]) return VT_GRAD[0][1].concat(255);
    for (let i = 1; i < VT_GRAD.length; i++) {
        if (v >= VT_GRAD[i][0]) {
            const [v0, c0] = VT_GRAD[i - 1], [v1, c1] = VT_GRAD[i], t = (v0 - v) / (v0 - v1);
            return c0.map((c, k) => Math.round(c + (c1[k] - c) * t)).concat(255);
        }
    }
    return VT_GRAD[VT_GRAD.length - 1][1].concat(Math.round(255 * Math.max(0, Math.min(1, (v + 99) / 7))));
}

function _vtSelecao(rots) {
    const idx = rots.map((r, i) => i);
    if (_vt.vista === 'isolado') return idx.filter(i => rots[i].id === _vt.rot);
    if (_vt.vista === 'modelo') return idx.filter(i => rots[i].modelo === _vt.modelo);
    return idx;
}
function _vtPares(c, banda) {
    const out = [];
    for (let i = 0; i < c.rots.length; i++) for (let j = i + 1; j < c.rots.length; j++) {
        const a = c.rots[i], b = c.rots[j];
        if (_vtSobrepoe(banda, _vtCanal(a, banda), _vtCanal(b, banda), a.m.larg5, b.m.larg5)) out.push([i, j]);
    }
    return out;
}
function _vtImagens(c, sel, off, banda) {
    const key = c.key + '|' + sel.join(',') + '|' + off + '|' + _vt.interf;
    if (_vtImgCache.key === key) return _vtImgCache;
    const n = c.cols * c.rows;
    const mk = () => { const cv = document.createElement('canvas'); cv.width = c.cols; cv.height = c.rows; const ctx = cv.getContext('2d'); return { cv, ctx, im: ctx.createImageData(c.cols, c.rows) }; };
    const A = mk(), px = A.im.data;
    const best = new Float32Array(n).fill(-999);
    for (let k = 0; k < n; k++) for (let s = 0; s < sel.length; s++) { const v = c.arrs[sel[s]][k]; if (v > best[k]) best[k] = v; }
    // suavização leve (3×3) só no desenho: o sinal real não muda em degraus
    for (let j = 0; j < c.rows; j++) for (let i = 0; i < c.cols; i++) {
        let soma = 0, q = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
            const ii = i + di, jj = j + dj;
            if (ii >= 0 && jj >= 0 && ii < c.cols && jj < c.rows) { soma += best[jj * c.cols + ii]; q++; }
        }
        const k = j * c.cols + i, col = _vtCor(soma / q + off);
        px[k * 4] = col[0]; px[k * 4 + 1] = col[1]; px[k * 4 + 2] = col[2]; px[k * 4 + 3] = col[3];
    }
    A.ctx.putImageData(A.im, 0, 0);
    let interf = '';
    const pares = _vt.interf ? _vtPares(c, banda) : [];
    if (pares.length) {
        const B = mk(), q = B.im.data, lim = VT_LIMIAR_INTERF - off; let tem = false;
        for (let j = 0; j < c.rows; j++) for (let i = 0; i < c.cols; i++) {
            if ((i + j) % 4 > 1) continue;   // listras diagonais
            const k = j * c.cols + i;
            if (pares.some(([a, b]) => c.arrs[a][k] >= lim && c.arrs[b][k] >= lim)) { q[k * 4] = 147; q[k * 4 + 1] = 51; q[k * 4 + 2] = 234; q[k * 4 + 3] = 230; tem = true; }
        }
        if (tem) { B.ctx.putImageData(B.im, 0, 0); interf = B.cv.toDataURL(); }
    }
    _vtImgCache = { key, calor: A.cv.toDataURL(), interf };
    return _vtImgCache;
}

// ── Camadas do mapa ──────────────────────────────────────────────────────────
function _vtCamadaCalor(a, s) {
    const c = _vtCampo(a, _vt.banda, _vt.sim && !_vt.antes);
    if (!c || !c.rots.length) return '';
    const sel = _vtSelecao(c.rots); if (!sel.length) return '';
    const im = _vtImagens(c, sel, _vtOff(_vt.banda), _vt.banda);
    const w = c.cols * c.cel, h = c.rows * c.cel;
    return `<image href="${im.calor}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" class="vt-calor"/>` +
        (im.interf ? `<image href="${im.interf}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" class="vt-interf"/>` : '');
}

function _vtCamadaTopo(a, s) {
    const banda = _vt.banda, off = _vtOff(banda);
    const rots = _vtRoteadores(_vt.sim && !_vt.antes);
    const sel = new Set(_vtSelecao(rots).map(i => rots[i].id));
    let h = '';
    // Outros equipamentos: Wi-Fi com a cor do sinal recebido; cabo discretos
    if (_mpCam.equip) {
        const G = _vtGrade(a);
        _mpEquipDoAndar(a.id).forEach(e => {
            if (e.categoria === 'roteador') return;
            const p = _mpEqPos(e); const wifi = e.conexao === 'wifi';
            const r = Math.max(3.5 * s, Math.min(9 * s, 0.14));
            let cor = '#94a3b8', tit = _infraEsc(e.identificacao);
            if (wifi && G && rots.length) {
                const b = _vtMelhorPonto(a, p.x, p.y, banda, rots);
                if (b) { cor = _vtFaixa(b.v + off).cor; tit += ` · ${Math.round(b.v + off)} dBm`; }
            }
            h += `<g class="vt-dev ${wifi ? 'wifi' : ''}" data-k="equip" data-id="${e.id}"><circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${cor}" stroke-width="${1.2 * s}"/><title>${tit}</title></g>`;
        });
    }
    // Medições
    if (_vt.med) {
        const aj = _vtAjuste(banda);
        _vtMed.filter(m => m.andarId === a.id && m.banda === banda).forEach(m => {
            const it = aj.itens.find(i => i.m.id === m.id);
            const r = Math.max(5 * s, Math.min(10 * s, 0.18)), f = _vtFaixa(m.rssi);
            h += `<g class="vt-med" data-k="vt-med" data-id="${m.id}">
              <rect x="${m.x - r}" y="${m.y - r}" width="${2 * r}" height="${2 * r}" transform="rotate(45 ${m.x} ${m.y})" fill="${f.cor}" stroke-width="${1.5 * s}"/>
              <text x="${m.x}" y="${m.y - r - 4 * s}" font-size="${10 * s}" style="stroke-width:${3 * s}px">${m.rssi}</text>
              <title>Medido ${m.rssi} dBm${it ? ` · estimado ${Math.round(it.prev + off)} dBm` : ''}</title></g>`;
        });
    }
    // Simulação: posição original × nova
    if (_vt.sim && !_vt.antes) {
        Object.keys(_vtSim.pos).forEach(id => {
            const e = (_infraEquip || []).find(x => x.id === id); const o = e && e.pos, n = _vtSim.pos[id];
            if (!o || !n) return;
            const qo = o.andarId === a.id ? o : null, qn = n.andarId === a.id ? n : null;
            if (qo) h += `<circle class="vt-orig" cx="${qo.x}" cy="${qo.y}" r="${Math.max(7 * s, 0.25)}" stroke-width="${1.5 * s}" stroke-dasharray="${4 * s} ${3 * s}"/>`;
            if (qo && qn) h += `<line class="vt-orig" x1="${qo.x}" y1="${qo.y}" x2="${qn.x}" y2="${qn.y}" stroke-width="${1.5 * s}" stroke-dasharray="${4 * s} ${3 * s}"/>`;
        });
    }
    // Roteadores
    const icone = INFRA_ICONES['router'];
    rots.forEach(r => {
        const aqui = r.pos.andarId === a.id;
        const q = aqui ? r.pos : _vtPosLocal(a, r.pos);
        const rpx = Math.max(9, Math.min(24, 0.3 / s)), sc = s * rpx / 12;
        const dim = sel.has(r.id) ? '' : 'dim';
        const isol = _vt.vista === 'isolado' && _vt.rot === r.id;
        if (!aqui) {
            const an = _mpAndares.find(x => x.id === r.pos.andarId);
            h += `<g class="vt-rot outro ${dim}" transform="translate(${q.x} ${q.y}) scale(${sc})"><circle r="12" stroke-width="2" stroke-dasharray="4 3"/><title>${_infraEsc(r.nome)} · ${_infraEsc(an ? an.nome : '')}</title></g>`;
            return;
        }
        const ch = _vtCanal(r, banda);
        const pode = _vt.sim && _infraCanManage;
        h += `<g class="vt-rot ${r.virt ? 'virt' : ''} ${dim} ${isol ? 'on' : ''} ${pode ? 'arrasta' : ''}" data-k="vt-rot" data-id="${r.id}" transform="translate(${q.x} ${q.y}) scale(${sc})">
          ${isol ? '<circle r="19" class="vt-rot-anel"/>' : ''}<circle r="12" stroke-width="2.5" ${r.virt ? 'stroke-dasharray="4 3"' : ''}/>
          <g transform="translate(-7 -7) scale(0.5833)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${icone}</g>
          <text y="26" font-size="10.5" style="stroke-width:3px">${_infraEsc(r.nome)}</text>
          <text y="38" font-size="9.5" class="vt-rot-ch" style="stroke-width:3px">${ch ? 'canal ' + ch : 'canal auto'} · ${_vtPot(r, banda)} dBm</text>
          <title>${_infraEsc(r.nome)}${r.m.nome ? ' · ' + _infraEsc(r.m.nome) : ''}</title></g>`;
    });
    return h;
}

// ── Ponteiro (chamado por infra_mapa.js) ─────────────────────────────────────
function _vtPodeArrastar(al) { return !!(al && al.k === 'vt-rot' && _vt.sim && _infraCanManage); }
function _vtMover(id, p) {
    const A = _mpAndarSalvo(); if (!A) return;
    const v = _vtSim.virt.find(x => x.id === id);
    if (v) v.pos = { andarId: A.id, x: _mpR(p.x, 2), y: _mpR(p.y, 2), rot: 0 };
    else {
        const e = (_infraEquip || []).find(x => x.id === id);
        _vtSim.pos[id] = { andarId: A.id, x: _mpR(p.x, 2), y: _mpR(p.y, 2), rot: (e && e.pos && e.pos.rot) || 0 };
    }
    if (!_vtRaf) _vtRaf = requestAnimationFrame(() => { _vtRaf = 0; _mpRender(); });
}
function _vtSoltar() { _vt.antes = false; _mpRenderPainel(); _mpRender(); }
function _vtClique(alvo, p, ev) {
    const A = _mpAndarSalvo(); if (!A) return;
    if (_vt.colocar) {
        const m = _infraModeloRede(_vt.colocar) || {};
        const n = _vtSim.virt.length + 1;
        _vtSim.virt.push({ id: 'sim' + Date.now().toString(36), nome: 'Simulado ' + n, modelo: _vt.colocar, pos: { andarId: A.id, x: _mpR(p.x, 2), y: _mpR(p.y, 2), rot: 0 }, c24: null, c5: null, p24: m.pot24 ?? 20, p5: m.pot5 ?? 23, virt: true });
        _vt.colocar = ''; _vt.antes = false; _mpHint(); _mpRenderPainel(); _mpRender(); return;
    }
    if (_vt.medir) { _vtMedicaoForm(A, p); return; }
    if (alvo && alvo.k === 'vt-rot') {
        if (_vt.vista === 'isolado' && _vt.rot === alvo.id) _vt.vista = 'todos';
        else { _vt.vista = 'isolado'; _vt.rot = alvo.id; }
        _vtGuardarPrefs(); _mpRenderPainel(); _mpRender(); return;
    }
    if (alvo && alvo.k === 'vt-med') { _vtPopMedicao(alvo.id, ev); return; }
    if (alvo && alvo.k === 'porta') {
        const w = (A.paredes || []).find(x => x.id === alvo.id); if (!w) return;
        const nova = !_vtPortaAberta(w);
        if (nova === !!w.aberta) delete _vtPortas[w.id]; else _vtPortas[w.id] = nova;
        _mpRenderPainel(); _mpRender(); return;
    }
    if (alvo && alvo.k === 'equip') { _mpAbrirPop(alvo.id, ev); return; }
    _mpFecharPop();
}

// ── Painel ───────────────────────────────────────────────────────────────────
function _vtSet(k, v) {
    _vt[k] = v;
    if (k === 'medir' && v) _vt.colocar = '';
    if (k === 'banda' || k === 'vista') _mpFecharPop();
    _vtGuardarPrefs(); _mpHint(); _mpRenderPainel(); _mpRender();
}
function _vtSeg(k, ops) {
    return `<div class="vt-seg">${ops.map(([v, l]) => `<button type="button" class="${_vt[k] === v ? 'on' : ''}" onclick="_vtSet('${k}','${v}')">${l}</button>`).join('')}</div>`;
}
function _vtPainel(tab) {
    const A = _mpAndarSalvo();
    if (!A) return '';
    if (!_vtGrade(A)) return '<div class="mp-vazio">Carregando paredes do andar…</div>';
    return tab === 'rel' ? _vtPainelRel(A) : _vtPainelSinal(A);
}
function _vtPainelSinal(A) {
    const banda = _vt.banda;
    const rots = _vtRoteadores(_vt.sim);
    // vista coerente com o que existe
    const modelos = [...new Set(rots.map(r => r.modelo))];
    if (_vt.vista === 'modelo' && !modelos.includes(_vt.modelo)) _vt.modelo = modelos[0] || '';
    if (_vt.vista === 'isolado' && !rots.some(r => r.id === _vt.rot)) _vt.rot = (rots.find(r => r.pos.andarId === A.id) || rots[0] || {}).id || '';
    let h = `<div class="mp-sec">Banda</div>${_vtSeg('banda', [['24', '2.4 GHz'], ['5', '5 GHz']])}
      <div class="mp-sec">Vista</div>${_vtSeg('vista', [['todos', 'Todos'], ['modelo', 'Por modelo'], ['isolado', 'Isolado']])}`;
    if (_vt.vista === 'modelo' && modelos.length) h += `<select class="infra-inp vt-sel" onchange="_vtSet('modelo', this.value)">${modelos.map(k => `<option value="${_infraEsc(k)}" ${k === _vt.modelo ? 'selected' : ''}>${_infraEsc((_infraModeloRede(k) || {}).nome || 'Sem modelo')}</option>`).join('')}</select>`;
    if (_vt.vista === 'isolado' && rots.length) h += `<select class="infra-inp vt-sel" onchange="_vtSet('rot', this.value)">${rots.map(r => `<option value="${r.id}" ${r.id === _vt.rot ? 'selected' : ''}>${_infraEsc(r.nome)}</option>`).join('')}</select>`;
    // legenda
    h += `<div class="vt-leg"><div class="vt-leg-bar"></div><div class="vt-leg-num"><span>-45</span><span>-63</span><span>-75</span><span>-92 dBm</span></div>
      <div class="vt-leg-fx">${VT_FAIXAS.map(f => `<span><i style="background:${f.cor}"></i>${f.label}${isFinite(f.min) ? ` ≥ ${f.min}` : ''}</span>`).join('')}</div></div>`;
    const aj = _vtAjuste(banda);
    h += `<label class="mp-chk"><input type="checkbox" ${_vt.interf ? 'checked' : ''} onchange="_vtSet('interf', this.checked)"> Interferência <i class="vt-hachura"></i></label>
      <label class="mp-chk"><input type="checkbox" ${_vt.med ? 'checked' : ''} onchange="_vtSet('med', this.checked)"> Medições</label>
      <label class="mp-chk"><input type="checkbox" ${_vt.calib ? 'checked' : ''} onchange="_vtSet('calib', this.checked)"> Ajustar pelas medições <small class="vt-mut">${aj.n ? (aj.off > 0 ? '+' : '') + aj.off + ' dB' : 'sem medições'}</small></label>`;
    // portas (análise)
    const portas = (A.paredes || []).filter(_mpEhPorta);
    if (portas.length) {
        const ab = portas.filter(_vtPortaAberta).length, mud = portas.filter(w => Object.prototype.hasOwnProperty.call(_vtPortas, w.id)).length;
        h += `<div class="mp-sec">Portas</div><div class="mp-kv"><span>Abertas · fechadas</span><b>${ab} · ${portas.length - ab}</b></div>
          <div class="vt-acts3"><button type="button" class="btn-secondary" onclick="_vtPortasTodas(true)">Abrir todas</button><button type="button" class="btn-secondary" onclick="_vtPortasTodas(false)">Fechar todas</button>${mud ? `<button type="button" class="btn-secondary" onclick="_vtPortasTodas(null)">Padrão</button>` : ''}</div>`;
    }
    // roteadores
    if (!rots.length) {
        h += `<div class="mp-sec">Roteadores</div><div class="mp-vazio">Nenhum roteador ativo no mapa. Posicione em Editar mapa → Equipamento.</div>`;
    } else {
        h += `<div class="mp-sec">Roteadores (${rots.length})</div>` + rots.map(r => _vtLinhaRot(r, A, banda)).join('');
    }
    // simulação
    if (_infraCanManage) {
        h += `<div class="mp-sec">Simulação</div>`;
        if (!_vt.sim) {
            h += `<button type="button" class="btn-secondary vt-larga" onclick="_vtSimIniciar()">Simular posições</button>`;
        } else {
            const mud = _vtMudancas().length, nv = _vtSim.virt.length;
            const ms = _infraModelosRede();
            h += `<div class="vt-seg"><button type="button" class="${_vt.antes ? 'on' : ''}" onclick="_vtSetAntes(true)">Antes</button><button type="button" class="${_vt.antes ? '' : 'on'}" onclick="_vtSetAntes(false)">Depois</button></div>
              <div class="vt-virt"><select class="infra-inp" id="vt-virt-mod">${ms.map(m => `<option value="${m.key}">${_infraEsc(m.nome)}</option>`).join('')}</select>
              <button type="button" class="btn-secondary ${_vt.colocar ? 'on' : ''}" onclick="_vtColocarVirt()">+ Simulado</button></div>
              <div class="mp-kv"><span>Alterações</span><b>${mud}${nv ? ` · ${nv} simulado${nv > 1 ? 's' : ''}` : ''}</b></div>
              <div class="mp-acts"><button type="button" class="btn-secondary" onclick="_vtSimDescartar()">Descartar</button><button type="button" class="btn-primary" onclick="_vtSimAplicar()" ${mud ? '' : 'disabled'}>Aplicar</button></div>`;
        }
        // medições
        const aqui = _vtMed.filter(m => m.andarId === A.id).length;
        h += `<div class="mp-sec">Medições</div>
          <button type="button" class="btn-secondary vt-larga ${_vt.medir ? 'on' : ''}" onclick="_vtSet('medir', ${!_vt.medir})">${_vt.medir ? 'Clique no mapa…' : 'Registrar medição'}</button>
          <div class="mp-kv"><span>Neste andar</span><b>${aqui}</b></div>
          ${aj.n ? `<div class="mp-kv"><span>Erro médio (${VT_BANDAS[banda].label})</span><b>±${_mpR(aj.erro, 1)} dB</b></div>` : ''}
          <button type="button" class="btn-secondary vt-larga" onclick="infraModelosRedeAbrir()">Modelos de roteador</button>`;
    }
    return h;
}
function _vtPortasTodas(v) {
    const A = _mpAndarSalvo(); if (!A) return;
    (A.paredes || []).filter(_mpEhPorta).forEach(w => { if (v === null || v === !!w.aberta) delete _vtPortas[w.id]; else _vtPortas[w.id] = v; });
    _mpRenderPainel(); _mpRender();
}
function _vtSetAntes(v) { _vt.antes = !!v; _mpRenderPainel(); _mpRender(); }
function _vtLinhaRot(r, A, banda) {
    const an = r.pos.andarId !== A.id ? (_mpAndares.find(x => x.id === r.pos.andarId) || {}).nome : '';
    const ch = _vtCanal(r, banda), on = _vt.vista === 'isolado' && _vt.rot === r.id;
    let cfg = '';
    if (_vt.sim && _infraCanManage) {
        const ck = banda === '24' ? 'canal24' : 'canal5', pk = banda === '24' ? 'potencia24' : 'potencia5';
        cfg = `<div class="vt-rot-cfg" onclick="event.stopPropagation()">
          <select class="infra-inp" onchange="_vtSimCfg('${r.id}','${ck}',this.value)"><option value="">Auto</option>${VT_BANDAS[banda].canais().map(n => `<option value="${n}" ${n === ch ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <input class="infra-inp infra-mono" type="number" min="1" max="30" step="1" value="${_vtPot(r, banda)}" onchange="_vtSimCfg('${r.id}','${pk}',this.value)" title="Potência (dBm)">
          ${r.virt ? `<button type="button" class="infra-icon-btn danger" title="Remover" onclick="_vtSimRemoverVirt('${r.id}')">${_infraTrash(13)}</button>` : ''}</div>`;
    }
    return `<div class="vt-rot-row ${on ? 'on' : ''} ${r.virt ? 'virt' : ''}" onclick="_vtFocarRot('${r.id}')">
      <span class="mp-eq-ico">${_infraIco('router', 14)}</span>
      <span class="mp-eq-nome">${_infraEsc(r.nome)}<small>${ch ? 'canal ' + ch : 'canal auto'} · ${_vtPot(r, banda)} dBm${an ? ' · ' + _infraEsc(an) : ''}${r.virt ? ' · simulado' : ''}</small></span></div>${cfg}`;
}
function _vtFocarRot(id) {
    const r = _vtRoteadores(_vt.sim).find(x => x.id === id); if (!r) return;
    _vt.vista = 'isolado'; _vt.rot = id; _vtGuardarPrefs();
    if (r.pos.andarId !== _mpAndarId) { _mpTrocarAndar(r.pos.andarId); }
    const q = r.pos;
    if (_mpView) _mpView = { x: q.x - _mpView.w / 2, y: q.y - _mpView.h / 2, w: _mpView.w, h: _mpView.h };
    _mpRenderPainel(); _mpRender();
}

// ── Relatório ────────────────────────────────────────────────────────────────
function _vtSalasCel(A, cols, rows, cel) {
    cel = cel || VT_CEL;
    const salas = A.salas || [];
    const key = A.id + '|' + cols + '|' + cel + '|' + JSON.stringify(salas.map(s => s.pts));
    const c = _vtSalasCache[A.id]; if (c && c.key === key) return c.arr;
    const arr = new Int16Array(cols * rows).fill(-1);
    salas.forEach((sl, si) => {
        const pts = sl.pts || []; if (pts.length < 3) return;
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        const i0 = Math.max(0, Math.floor(Math.min(...xs) / cel)), i1 = Math.min(cols - 1, Math.floor(Math.max(...xs) / cel));
        const j0 = Math.max(0, Math.floor(Math.min(...ys) / cel)), j1 = Math.min(rows - 1, Math.floor(Math.max(...ys) / cel));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const x = (i + 0.5) * cel, y = (j + 0.5) * cel; let dentro = false;
            for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
                const [xa, ya] = pts[a], [xb, yb] = pts[b];
                if ((ya > y) !== (yb > y) && x < (xb - xa) * (y - ya) / (yb - ya) + xa) dentro = !dentro;
            }
            if (dentro) arr[j * cols + i] = si;
        }
    });
    _vtSalasCache[A.id] = { key, arr };
    return arr;
}
function _vtResumo(A, banda, comSim) {
    const c = _vtCampo(A, banda, comSim); if (!c || !c.rots.length) return null;
    const off = _vtOff(banda), lim = VT_LIMIAR_INTERF - off;
    const sc = _vtSalasCel(A, c.cols, c.rows, c.cel), salasA = A.salas || [], temSalas = salasA.length > 0;
    const nr = c.rots.length, n = c.cols * c.rows;
    const faixas = VT_FAIXAS.map(() => 0); let tot = 0;
    const salas = salasA.map(sl => ({ sl, n: 0, soma: 0, fraco: 0, critico: 0 }));
    const ouve = []; for (let i = 0; i < nr; i++) ouve.push(new Array(nr).fill(0));
    for (let k = 0; k < n; k++) {
        if (temSalas && sc[k] < 0) continue;
        let best = -999;
        for (let i = 0; i < nr; i++) if (c.arrs[i][k] > best) best = c.arrs[i][k];
        best += off; tot++;
        const fi = _vtFaixaIdx(best); faixas[fi]++;
        if (temSalas) { const s = salas[sc[k]]; s.n++; s.soma += best; if (best < -72) s.fraco++; if (best < -80) s.critico++; }
        for (let i = 0; i < nr; i++) {
            if (c.arrs[i][k] < lim) continue;
            for (let j = i + 1; j < nr; j++) if (c.arrs[j][k] >= lim) ouve[i][j]++;
        }
    }
    const a2 = c.cel * c.cel;
    const pares = [];
    for (let i = 0; i < nr; i++) for (let j = i + 1; j < nr; j++) {
        const A1 = c.rots[i], B1 = c.rots[j];
        if (ouve[i][j] && _vtSobrepoe(banda, _vtCanal(A1, banda), _vtCanal(B1, banda), A1.m.larg5, B1.m.larg5)) pares.push({ i, j, area: ouve[i][j] * a2 });
    }
    pares.sort((x, y) => y.area - x.area);
    return {
        c, tot, faixas, temSalas, area: tot * a2, ouve, pares,
        salas: salas.filter(s => s.n).map(s => ({ sl: s.sl, media: s.soma / s.n, pFraco: s.fraco / s.n, pCrit: s.critico / s.n })),
    };
}
// Sugestão de canais: um roteador por vez (o de maior área em disputa primeiro),
// já considerando as trocas sugeridas antes dele
function _vtSugestoes(R, banda) {
    const rots = R.c.rots, ch = rots.map(r => _vtCanal(r, banda));
    const larg = i => banda === '24' ? 20 : (rots[i].m.larg5 || 80);
    const ouve = (i, j) => R.ouve[Math.min(i, j)][Math.max(i, j)];
    const custo = (i, c) => rots.reduce((s, o, j) => s + (j !== i && ouve(i, j) && _vtSobrepoe(banda, c, ch[j], larg(i), larg(j)) ? ouve(i, j) : 0), 0);
    const disputa = rots.map((r, i) => R.pares.filter(p => p.i === i || p.j === i).reduce((s, p) => s + p.area, 0));
    const ordem = rots.map((r, i) => i).filter(i => disputa[i] > 0 || !ch[i]).sort((a, b) => disputa[b] - disputa[a]);
    const out = [];
    ordem.forEach(i => {
        const l = larg(i);
        const cands = banda === '24' ? [1, 6, 11] : (l >= 80 ? [36, 149] : (l >= 40 ? [36, 44, 149, 157] : [36, 40, 44, 48, 149, 153, 157, 161]));
        let best = cands[0], bc = Infinity;
        cands.forEach(c => { const v = custo(i, c); if (v < bc) { bc = v; best = c; } });
        if (!ch[i] || bc < custo(i, ch[i])) { out.push({ i, ch: best }); ch[i] = best; }
    });
    return out;
}
function _vtCarga(banda, comSim) {
    const rots = _vtRoteadores(comSim), off = _vtOff(banda);
    const por = {}; rots.forEach(r => { por[r.id] = 0; });
    const fracos = []; let total = 0;
    (_infraEquip || []).forEach(e => {
        if (e.categoria === 'roteador' || e.conexao !== 'wifi' || (e.status || 'ativo') !== 'ativo' || !e.pos || !e.pos.andarId) return;
        const A = _mpAndares.find(a => a.id === e.pos.andarId); if (!A) return;
        const b = _vtMelhorPonto(A, e.pos.x, e.pos.y, banda, rots); if (!b) return;
        total++; por[b.id]++;
        if (b.v + off < -72) fracos.push({ e, v: Math.round(b.v + off) });
    });
    return { rots, por, fracos: fracos.sort((a, b) => a.v - b.v), total };
}
function _vtPainelRel(A) {
    const banda = _vt.banda, bl = VT_BANDAS[banda].label;
    const R = _vtResumo(A, banda, _vt.sim);
    if (!R) return '<div class="mp-vazio">Nenhum roteador ativo no mapa.</div>';
    const Ra = _vt.sim ? _vtResumo(A, banda, false) : null;
    const pc = (r, a, b) => r.tot ? Math.round(100 * r.faixas.slice(a, b).reduce((s, v) => s + v, 0) / r.tot) : 0;
    let h = `<div class="mp-sec">Cobertura · ${bl}</div>
      <div class="vt-barra">${VT_FAIXAS.map((f, i) => R.faixas[i] ? `<i style="width:${100 * R.faixas[i] / R.tot}%;background:${f.cor}" title="${f.label}: ${pc(R, i, i + 1)}%"></i>` : '').join('')}</div>
      <div class="vt-fx-list">${VT_FAIXAS.map((f, i) => `<span><i style="background:${f.cor}"></i>${f.label} <b>${pc(R, i, i + 1)}%</b></span>`).join('')}</div>
      <div class="mp-kv"><span>Área analisada</span><b>${R.temSalas ? `${R.salas.length} sala${R.salas.length === 1 ? '' : 's'} · ` : 'andar inteiro · '}${Math.round(R.area)} m²</b></div>`;
    if (!R.temSalas) h += `<div class="mp-dica">Desenhe as salas (Editar mapa → Sala) para o relatório por setor.</div>`;
    if (Ra) {
        const seta = (a, b, melhorSobe) => `${a}% → <b class="${(b > a) === melhorSobe ? 'vt-bom' : (a === b ? '' : 'vt-ruim')}">${b}%</b>`;
        h += `<div class="vt-cmp"><div class="mp-sec">Antes × depois</div>
          <div class="mp-kv"><span>Bom ou melhor</span><span>${seta(pc(Ra, 0, 2), pc(R, 0, 2), true)}</span></div>
          <div class="mp-kv"><span>Fraco ou crítico</span><span>${seta(pc(Ra, 3, 5), pc(R, 3, 5), false)}</span></div>
          <div class="mp-kv"><span>Salas com sinal fraco</span><span>${Ra.salas.filter(s => s.pFraco > 0.2).length} → <b>${R.salas.filter(s => s.pFraco > 0.2).length}</b></span></div></div>`;
    }
    // Áreas críticas
    const crit = R.salas.filter(s => s.pFraco > 0.05).sort((a, b) => b.pFraco - a.pFraco || a.media - b.media);
    h += `<div class="mp-sec">Áreas críticas</div>`;
    if (!R.temSalas) {
        h += `<div class="mp-kv"><span>Fraco ou crítico</span><b>${pc(R, 3, 5)}% do andar</b></div>`;
    } else if (!crit.length) h += `<div class="mp-vazio">Nenhuma sala com sinal fraco. 👌</div>`;
    else h += crit.map(s => {
        const f = _vtFaixa(s.media);
        return `<div class="vt-sala-row" onclick="_vtIrSala('${s.sl.id}')"><span class="vt-dot" style="background:${f.cor}"></span>
          <span class="vt-sala-nome">${_infraEsc(s.sl.nome || 'Sala')}<small>média ${Math.round(s.media)} dBm</small></span>
          <b class="${s.pCrit > 0.2 ? 'vt-ruim' : ''}">${Math.round(100 * s.pFraco)}% fraco</b></div>`;
    }).join('');
    // Interferência
    const auto = R.c.rots.filter(r => !_vtCanal(r, banda));
    h += `<div class="mp-sec">Interferência · ${bl}</div>`;
    if (!R.pares.length) h += `<div class="mp-vazio">Sem disputa de canal entre os roteadores. 👌</div>`;
    else h += R.pares.map(p => {
        const a = R.c.rots[p.i], b = R.c.rots[p.j];
        return `<div class="vt-par"><b>${_infraEsc(a.nome)} × ${_infraEsc(b.nome)}</b><small>canais ${_vtCanal(a, banda)} e ${_vtCanal(b, banda)} · ${Math.round(p.area)} m² em disputa</small></div>`;
    }).join('');
    const sug = _vtSugestoes(R, banda).map(x => `${_infraEsc(R.c.rots[x.i].nome)} → canal <b>${x.ch}</b>`);
    if (sug.length) h += `<div class="vt-sug"><span>Sugestão</span>${sug.join('<br>')}</div>`;
    if (auto.length) h += `<div class="mp-dica">Canal automático (sem avaliação): ${auto.map(r => _infraEsc(r.nome)).join(', ')}.</div>`;
    // Carga
    const C = _vtCarga(banda, _vt.sim);
    h += `<div class="mp-sec">Carga estimada · ${C.total} dispositivo${C.total === 1 ? '' : 's'} Wi-Fi</div>` + C.rots.map(r => {
        const n = C.por[r.id] || 0, rec = r.m.clientesRec || 30, p = Math.min(100, Math.round(100 * n / rec));
        const cl = n > rec ? 'vt-ruim' : (n > rec * 0.8 ? 'vt-aten' : '');
        return `<div class="vt-carga"><span>${_infraEsc(r.nome)}</span><b class="${cl}">${n}/${rec}</b><div class="vt-carga-bar"><i class="${cl}" style="width:${p}%"></i></div></div>`;
    }).join('');
    if (C.fracos.length) h += `<div class="mp-sec">Dispositivos com sinal fraco</div>` + C.fracos.slice(0, 12).map(f =>
        `<div class="mp-kv vt-link" onclick="_mpIrEquip('${f.e.id}')"><span>${_infraEsc(f.e.identificacao)}</span><b style="color:${_vtFaixa(f.v).cor}">${f.v} dBm</b></div>`).join('');
    // Medições
    const aj = _vtAjuste(banda);
    h += `<div class="mp-sec">Medições · ${bl}</div>` + (aj.n
        ? `<div class="mp-kv"><span>Medições usadas</span><b>${aj.n}</b></div><div class="mp-kv"><span>Ajuste</span><b>${aj.off > 0 ? '+' : ''}${aj.off} dB${_vt.calib ? '' : ' (desligado)'}</b></div><div class="mp-kv"><span>Erro médio</span><b>±${_mpR(aj.erro, 1)} dB</b></div>`
        : `<div class="mp-dica">Sem medições: os valores são estimados.</div>`);
    h += `<div class="vt-nota">Estimativa por perda no espaço livre + paredes (alvenaria ${VT_ATEN.alvenaria[0]}/${VT_ATEN.alvenaria[1]} dB, divisória ${VT_ATEN.divisoria[0]}/${VT_ATEN.divisoria[1]} dB) + laje. Apenas roteadores ativos.</div>`;
    return h;
}
function _vtIrSala(id) {
    const A = _mpAndarSalvo(); const sl = A && (A.salas || []).find(s => s.id === id); if (!sl) return;
    const xs = sl.pts.map(p => p[0]), ys = sl.pts.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const r = _mpSvg().getBoundingClientRect(), ar = r.width && r.height ? r.width / r.height : 1.6;
    let w = (x1 - x0) * 1.6 + 2, hh = (y1 - y0) * 1.6 + 2;
    if (w / hh > ar) hh = w / ar; else w = hh * ar;
    _mpView = { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - hh / 2, w, h: hh };
    _mpRender();
}

// ── Simulação ────────────────────────────────────────────────────────────────
function _vtSimIniciar() { _vtSim = { pos: {}, cfg: {}, virt: [] }; _vt.sim = true; _vt.antes = false; _vt.medir = false; _mpHint(); _mpRenderPainel(); _mpRender(); }
function _vtSimSujo() { return _vt.sim && (_vtMudancas().length > 0 || _vtSim.virt.length > 0); }
function _vtSimCfg(id, campo, valor) {
    const v = valor === '' ? null : parseInt(valor, 10);
    if (campo.startsWith('potencia') && !(v >= 1 && v <= 30)) { showNotification('Potência entre 1 e 30 dBm.', 'error'); _mpRenderPainel(); return; }
    const virt = _vtSim.virt.find(x => x.id === id);
    if (virt) virt[{ canal24: 'c24', canal5: 'c5', potencia24: 'p24', potencia5: 'p5' }[campo]] = v;
    else _vtSim.cfg[id] = Object.assign({}, _vtSim.cfg[id], { [campo]: v });
    _vt.antes = false; _mpRenderPainel(); _mpRender();
}
function _vtSimRemoverVirt(id) { _vtSim.virt = _vtSim.virt.filter(v => v.id !== id); _mpRenderPainel(); _mpRender(); }
function _vtColocarVirt() {
    const m = document.getElementById('vt-virt-mod')?.value; if (!m) return;
    _vt.colocar = _vt.colocar ? '' : m; _vt.medir = false; _mpHint(); _mpRenderPainel();
}
function _vtMudancas() {
    const ids = new Set(Object.keys(_vtSim.pos).concat(Object.keys(_vtSim.cfg)));
    const out = [];
    ids.forEach(id => {
        const e = (_infraEquip || []).find(x => x.id === id); if (!e) return;
        const upd = {};
        const p = _vtSim.pos[id], o = e.pos || {};
        if (p && (p.andarId !== o.andarId || Math.abs(p.x - o.x) > 0.005 || Math.abs(p.y - o.y) > 0.005)) upd.pos = { andarId: p.andarId, x: p.x, y: p.y, rot: o.rot || 0 };
        const cfg = _vtSim.cfg[id] || {};
        Object.keys(cfg).forEach(k => { if ((cfg[k] ?? null) !== (e[k] ?? null)) upd[k] = cfg[k]; });
        if (Object.keys(upd).length) out.push({ e, upd });
    });
    return out;
}
function _vtSimDescartar() {
    const sair = () => { _vt.sim = false; _vt.antes = false; _vt.colocar = ''; _vtSim = { pos: {}, cfg: {}, virt: [] }; _mpHint(); _mpRenderPainel(); _mpRender(); };
    if (!_vtSimSujo()) { sair(); return; }
    _infraConfirm('Descartar simulação?', 'As posições e canais simulados serão perdidos.', { ok: 'Descartar', danger: true }).then(ok => { if (ok) sair(); });
}
async function _vtSimAplicar() {
    const mud = _vtMudancas(); if (!mud.length) return;
    const nv = _vtSim.virt.length;
    const ok = await _infraConfirm('Aplicar simulação?', `${mud.length} roteador${mud.length > 1 ? 'es' : ''} será${mud.length > 1 ? 'ão' : ''} atualizado${mud.length > 1 ? 's' : ''}.${nv ? ` Os ${nv} simulados não são cadastrados.` : ''}`, { ok: 'Aplicar' });
    if (!ok) return;
    try {
        const b = db.batch();
        mud.forEach(({ e, upd }) => b.update(db.collection('infra_equipamentos').doc(e.id), Object.assign(upd, {
            atualizadoEm: firebase.firestore.FieldValue.serverTimestamp(), atualizadoPor: currentUser?.username || '',
        })));
        await b.commit();
        _vt.sim = false; _vt.antes = false; _vt.colocar = ''; _vtSim = { pos: {}, cfg: {}, virt: [] };
        showNotification('Simulação aplicada! ✅', 'success');
        _mpHint(); _mpRenderPainel(); _mpRender();
    } catch (err) { console.error('[vt aplicar]', err); showNotification('Erro ao aplicar. Verifique as regras do Firestore.', 'error'); }
}

// ── Medições ─────────────────────────────────────────────────────────────────
function _vtMedicaoForm(A, p) {
    const rots = _vtRoteadores(false);
    const html = `
    <div class="infra-modal-head"><div class="infra-modal-title">Nova medição</div><button class="infra-x" id="vt-mf-x">×</button></div>
    <div class="infra-modal-body infra-form">
      <div class="infra-grid2">
        <div><label class="infra-lbl">Banda</label><select id="vt-mf-banda" class="infra-inp"><option value="24" ${_vt.banda === '24' ? 'selected' : ''}>2.4 GHz</option><option value="5" ${_vt.banda === '5' ? 'selected' : ''}>5 GHz</option></select></div>
        <div><label class="infra-lbl">Sinal <span class="infra-lbl-opt">(dBm)</span></label><input id="vt-mf-rssi" class="infra-inp infra-mono" type="number" min="-100" max="-20" step="1" placeholder="-63"></div>
        <div class="infra-span2"><label class="infra-lbl">Roteador</label><select id="vt-mf-rot" class="infra-inp"><option value="">O mais forte</option>${rots.map(r => `<option value="${r.id}">${_infraEsc(r.nome)}</option>`).join('')}</select></div>
        <div class="infra-span2"><label class="infra-lbl">Observação <span class="infra-lbl-opt">(opcional)</span></label><input id="vt-mf-obs" class="infra-inp" type="text" maxlength="120"></div>
      </div>
      <div class="mp-dica">Meça com um app de Wi-Fi no celular, parado no ponto marcado.</div>
    </div>
    <div class="infra-modal-foot"><button class="btn-secondary" id="vt-mf-no">Cancelar</button><button class="btn-primary" id="vt-mf-ok">Salvar</button></div>`;
    const { ov, close } = _infraOverlay(html, { width: 'min(420px,94vw)', noBackdropClose: true });
    ov.querySelector('#vt-mf-x').onclick = close; ov.querySelector('#vt-mf-no').onclick = close;
    setTimeout(() => ov.querySelector('#vt-mf-rssi')?.focus(), 40);
    ov.querySelector('#vt-mf-ok').onclick = async () => {
        let v = parseInt(ov.querySelector('#vt-mf-rssi').value, 10);
        if (v > 0) v = -v;   // "63" vira -63
        if (!(v >= -100 && v <= -20)) { showNotification('Sinal entre -100 e -20 dBm.', 'error'); return; }
        try {
            await db.collection('infra_medicoes').add({
                andarId: A.id, x: _mpR(p.x, 2), y: _mpR(p.y, 2), banda: ov.querySelector('#vt-mf-banda').value, rssi: v,
                roteadorId: ov.querySelector('#vt-mf-rot').value || '', obs: ov.querySelector('#vt-mf-obs').value.trim(),
                criadoEm: firebase.firestore.FieldValue.serverTimestamp(), criadoPor: currentUser?.username || '',
            });
            close(); _vt.medir = false; _mpHint(); _mpRenderPainel();
            showNotification('Medição registrada! ✅', 'success');
        } catch (err) { console.error('[vt medição]', err); showNotification('Erro ao salvar. Verifique as regras do Firestore.', 'error'); }
    };
}
function _vtPopMedicao(id, ev) {
    const m = _vtMed.find(x => x.id === id); if (!m) return;
    const pop = document.getElementById('mp-pop'), cv = document.getElementById('mp-canvas'); if (!pop || !cv) return;
    const A = _mpAndares.find(a => a.id === m.andarId);
    const rots = _vtRoteadores(false), p = A ? _vtMelhorPonto(A, m.x, m.y, m.banda, rots, m.roteadorId || '') : null;
    const rot = m.roteadorId ? rots.find(r => r.id === m.roteadorId) : null, f = _vtFaixa(m.rssi);
    const quando = _mpMs(m.criadoEm) ? new Date(_mpMs(m.criadoEm)).toLocaleDateString('pt-BR') : '';
    pop.innerHTML = `<div class="mp-pop-head" style="--cat:${f.cor};"><span class="mp-eq-ico">${_infraIco('wifi', 15)}</span><div><b>${m.rssi} dBm · ${f.label}</b><small>Medição ${VT_BANDAS[m.banda] ? VT_BANDAS[m.banda].label : ''}</small></div><button class="infra-x" onclick="_mpFecharPop()">×</button></div>
      ${p ? `<div class="mp-kv"><span>Estimado</span><b>${Math.round(p.v)} dBm</b></div>` : ''}
      <div class="mp-kv"><span>Roteador</span><b>${rot ? _infraEsc(rot.nome) : 'O mais forte'}</b></div>
      ${m.obs ? `<div class="mp-kv"><span>Obs.</span><b>${_infraEsc(m.obs)}</b></div>` : ''}
      <div class="mp-kv"><span>Registro</span><b>${_infraEsc(m.criadoPor || '—')}${quando ? ' · ' + quando : ''}</b></div>
      ${_infraCanManage ? `<div class="mp-pop-foot"><span></span><span class="mp-pop-acts"><button class="btn-secondary" onclick="_vtExcluirMedicao('${m.id}')">Excluir</button></span></div>` : ''}`;
    pop.style.display = 'block';
    const r = cv.getBoundingClientRect();
    let x = ev ? ev.clientX - r.left + 14 : r.width / 2, y = ev ? ev.clientY - r.top + 14 : r.height / 2;
    x = Math.min(x, r.width - pop.offsetWidth - 10); y = Math.min(y, r.height - pop.offsetHeight - 10);
    pop.style.left = Math.max(10, x) + 'px'; pop.style.top = Math.max(10, y) + 'px';
}
function _vtExcluirMedicao(id) {
    _mpFecharPop();
    _infraConfirm('Excluir medição?', 'A medição deixa de ajustar o mapa de calor.', { ok: 'Excluir', danger: true }).then(async ok => {
        if (!ok) return;
        try { await db.collection('infra_medicoes').doc(id).delete(); showNotification('Medição excluída.', 'success'); }
        catch (err) { console.error('[vt excluir medição]', err); showNotification('Erro ao excluir.', 'error'); }
    });
}
