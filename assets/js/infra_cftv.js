// ===== INFRAESTRUTURA — CFTV NO MAPA (T.I) — Premovale =====
// Piloto do administrativo: as câmeras do cadastro da Rotinas (rotinas_config) são
// posicionadas na planta, com o cone do campo de visão recortado por paredes, portas
// fechadas e móveis altos, colorido pelo status do último relatório diário (rotinas_cftv).
// O mapa só guarda a posição (infra_andares/{id}.cameras); nome, DVR e canal vêm da Rotinas.
// Depende de infraestrutura.js, infra_mapa.js e infra_tecnica.js (grade de paredes).

// Padrões por lente (fichas Intelbras VIP): abertura horizontal e alcance em que ainda
// reconhece uma pessoa (DORI "Reconhecer").
const CF_LENTES = [
    { key: '2.8', label: '2,8 mm', ab: 104, alc: 9 },
    { key: '3.6', label: '3,6 mm', ab: 85, alc: 12 },
    { key: 'outra', label: 'Outra' },
];
const CF_STATUS = {
    ATIVO: { label: 'Ativo', cor: '#16a34a' },
    INTERMITENTE: { label: 'Intermitente', cor: '#f59e0b' },
    INATIVO: { label: 'Inativo', cor: '#ef4444' },
    NAO_INSTALADO: { label: 'Não instalado', cor: '#94a3b8' },
    SEM: { label: 'Sem registro', cor: '#64748b' },
};
const CF_ICONE = '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>';
const CF_PULO = 0.2;   // ignora a parede onde a câmera está fixada (m)
// Cálculo com altura (chave do andar): câmera na altura de instalação; o ponto "visto" é uma
// pessoa a CF_ALVO m do piso; paredes, portas e móveis tapam só a faixa de altura que ocupam.
const CF_ALVO = 1.5, CF_ALT_CAM = 2.7, CF_ALT_PAREDE = 3, CF_ALT_PORTA = 2.1;

let _cfIniciado = false;
let _cfDvrs = [], _cfCams = [], _cfRel = null, _cfRelOk = false;
let _cfPlace = null;      // câmera escolhida para posicionar (editor)
let _cfBusca = '';
let _cfTodas = false;     // lista também câmeras de fora do administrativo (rack ≠ ADM)
let _cfFoco = null;
let _cfRackSel = null;    // rack escolhido no painel: liga o rack às câmeras dele
let _cfSemCob = true;     // tracejar as áreas das salas sem cobertura (modo CFTV)
const CF_COBRE = ['ATIVO', 'INTERMITENTE'];   // status que contam como "monitorando"
const CF_COB_PXM = 10;    // resolução do cálculo de cobertura (10 cm)
let _cfCobCache = { key: '' };
const _cfGrades = {};
const _cfGrades3 = {};
const _cfCones = new Map();
const _cfVis3Cache = new Map();
const _cfVisImgs = new Map();

// ── Dados da Rotinas ─────────────────────────────────────────────────────────
function _cfIniciar() {
    if (_cfIniciado) return;
    _cfIniciado = true;
    db.collection('rotinas_config').doc('dvrs').onSnapshot(d => { _cfDvrs = d.exists ? (d.data().lista || []) : []; _cfAtualizar(); },
        err => console.warn('[cftv dvrs]', err));
    db.collection('rotinas_config').doc('cameras').onSnapshot(d => { _cfCams = d.exists ? (d.data().lista || []) : []; _cfAtualizar(); },
        err => console.warn('[cftv cameras]', err));
    db.collection('rotinas_cftv').orderBy('registradoEm', 'desc').limit(1).onSnapshot(s => {
        _cfRel = s.docs.length ? s.docs[0].data() : null; _cfRelOk = true; _cfAtualizar();
    }, err => { console.warn('[cftv relatório]', err); _cfRelOk = true; });
    _mpAndares.forEach(a => { if (a.usarDwg) _vtMascara(a.planta); });
}
function _cfAtualizar() { if (_mpVisivel() && (_mpEdit || _mpModo === 'cftv')) { _mpRenderPainel(); _mpRender(); } }
function _cfEntrar() { _cfIniciar(); }

function _cfCad(camId) { return _cfCams.find(c => c.id === camId) || null; }
function _cfDvr(id) { return _cfDvrs.find(d => d.id === id) || null; }
function _cfDoAdm(c) { return String(c.rack || '').trim().toUpperCase() === 'ADM'; }
// Câmeras da área aberta: no administrativo, rack ADM; na produção, as demais
function _cfDoEscopo(c) {
    const A = (_mpEdit && _mpDraft) ? _mpDraft : (typeof _mpAndar === 'function' ? _mpAndar() : null);
    return _mpPredio(A) === 'producao' ? !_cfDoAdm(c) : _cfDoAdm(c);
}
function _cfRackDe(c) { return typeof _mpRackNorm === 'function' ? _mpRackNorm(c.rack) : String(c.rack || '').trim().toUpperCase(); }
function _cfRacksCad() { return [...new Set(_cfCams.map(_cfRackDe).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'pt', { numeric: true })); }
function _cfRackPos() {
    const out = {};
    _mpAndares.forEach(an => (an.moveis || []).forEach(m => { if (m.m === 'lib:rack' && m.rack && !out[m.rack]) out[m.rack] = { andar: an, m }; }));
    return out;
}
function _cfPainelRacks() {
    const racks = [...new Set(_cfListaCad().map(_cfRackDe).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'pt', { numeric: true }));
    if (!racks.length) return '';
    const posR = _cfRackPos(), pos = _cfPosicoes();
    let h = `<div class="mp-sec">Racks</div>`;
    h += racks.map(r => {
        const cams = _cfCams.filter(c => _cfRackDe(c) === r), noMapa = cams.filter(c => pos[c.id]).length;
        const pr = posR[r], bolas = Object.keys(CF_STATUS).map(k => { const n = cams.filter(c => _cfStatusDe(c.id).key === k).length; return n ? `<span style="--cf:${CF_STATUS[k].cor}"><i></i>${n}</span>` : ''; }).join('');
        return `<div class="mp-eq-row cf-rack ${pr ? '' : 'dis'} ${_cfRackSel === r ? 'on' : ''}" ${pr ? `onclick="_cfIrRack('${_infraEsc(r)}')"` : ''}>
          <span class="mp-eq-ico">${_infraIco('server', 14)}</span>
          <span class="mp-eq-nome">Rack ${_infraEsc(r)}<small>${cams.length} câmera${cams.length === 1 ? '' : 's'} · ${noMapa} no mapa · ${pr ? _infraEsc(pr.andar.nome) : 'rack sem posição'}</small></span>
          <span class="cf-cont cf-rack-st">${bolas}</span></div>`;
    }).join('');
    if (_infraCanManage) h += `<div class="mp-dica">Para posicionar um rack: Editar mapa → Móvel → Rack e informe o número.</div>`;
    return h;
}
function _cfIrRack(r) {
    if (_cfRackSel === r) { _cfRackSel = null; _mpRenderPainel(); _mpRender(); return; }
    const p = _cfRackPos()[r]; if (!p) return;
    if (p.andar.id !== _mpAndarId) {
        if (_mpEdit) return;
        _mpViewPorAndar[_mpAndarId] = _mpView; _mpAndarId = p.andar.id; _mpSel = []; _mpTmp = null;
        _mpAtualizarTudo();
    }
    // enquadra o rack e as câmeras dele neste andar
    const pos = _cfPosicoes(), xs = [p.m.x], ys = [p.m.y];
    _cfCams.filter(c => _cfRackDe(c) === r && pos[c.id] && pos[c.id].andar.id === p.andar.id).forEach(c => { xs.push(pos[c.id].c.x); ys.push(pos[c.id].c.y); });
    const x0 = Math.min(...xs) - 6, x1 = Math.max(...xs) + 6, y0 = Math.min(...ys) - 6, y1 = Math.max(...ys) + 6;
    const asp = _mpView ? _mpView.h / _mpView.w : 0.6, w = Math.max(16, x1 - x0, (y1 - y0) / asp), hh = w * asp;
    _mpView = { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - hh / 2, w, h: hh };
    _cfRackSel = r; _mpRenderPainel(); _mpRender();
}
function _cfAltCam(a, c) { return c.h != null ? c.h : (a.altCam || CF_ALT_CAM); }
function _cfNome(camId) { const c = _cfCad(camId); return c ? c.nome : 'Câmera removida da Rotinas'; }
function _cfStatusDe(camId) {
    for (const d of (_cfRel && _cfRel.dvrs) || []) {
        for (const c of d.cameras || []) {
            if (c.camId === camId) return { key: CF_STATUS[c.status] ? c.status : 'SEM', obs: c.obs || '', dvrObs: d.obsD || '' };
        }
    }
    return { key: 'SEM', obs: '', dvrObs: '' };
}
// Dias desde o relatório (a Rotinas grava a data em UTC; comparamos do mesmo jeito)
function _cfDiasRel() {
    if (!_cfRel || !_cfRel.data) return null;
    const hoje = new Date().toISOString().slice(0, 10);
    return Math.max(0, Math.round((Date.parse(hoje) - Date.parse(_cfRel.data)) / 86400000));
}
function _cfDataRel() {
    if (!_cfRel || !_cfRel.data) return '';
    const [y, m, d] = _cfRel.data.split('-');
    let hora = '';
    try { const t = _cfRel.registradoEm && _cfRel.registradoEm.toDate ? _cfRel.registradoEm.toDate() : null; if (t) hora = ' às ' + t.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); } catch (e) { }
    return `${d}/${m}/${y}${hora}`;
}
function _cfIdadeTxt(dias) { return dias === 0 ? 'hoje' : (dias === 1 ? 'de ontem' : `de ${dias} dias atrás`); }

// Onde cada câmera está (andar salvo; no editor, o rascunho vale para o andar aberto)
function _cfPosicoes() {
    const out = {};
    _mpAndares.forEach(a => {
        const src = (_mpEdit && _mpDraft && _mpDraft.id === a.id) ? _mpDraft : a;
        (src.cameras || []).forEach(c => { out[c.camId] = { andar: a, c }; });
    });
    return out;
}

// ── Visão: grade de obstáculos e cone ────────────────────────────────────────
// Bloqueia: paredes desenhadas (e as do DWG, se ligadas no andar), portas fechadas e móveis
// com 1,50 m ou mais. Não bloqueia: vidro (parede ou porta) e porta aberta.
function _cfObstaculos(a) {
    const out = [];
    (a.moveis || []).forEach(m => {
        const md = _mpModelo(a, m.m); if (!md) return;
        const r = (m.rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), sx = m.sx || 1, sy = m.sy || 1;
        if (m.alt != null) {   // altura no próprio móvel (ou grupo inteiro)
            if (m.alt >= MP_ALT_BLOQUEIO) { const tm = _mpTamMovel(a, m); out.push({ x: m.x, y: m.y, w: tm.w, h: tm.h, rot: m.rot || 0 }); }
            return;
        }
        if (Array.isArray(md.partes)) {
            md.partes.forEach(p => {
                if (!_mpMovelBloqueiaVisao(a, p.m)) return;
                const pm = _mpModelo(a, p.m) || {};
                const px = p.x * sx, py = p.y * sy;
                out.push({ x: m.x + px * c - py * s, y: m.y + px * s + py * c, w: (pm.w || 1) * Math.abs((p.sx || 1) * sx), h: (pm.h || 1) * Math.abs((p.sy || 1) * sy), rot: (p.rot || 0) + (m.rot || 0) });
            });
        } else if (_mpMovelBloqueiaVisao(a, m.m)) {
            const tm = _mpTamMovel(a, m);
            out.push({ x: m.x, y: m.y, w: tm.w, h: tm.h, rot: m.rot || 0 });
        }
    });
    return out;
}
function _cfGrade(a) {
    const G = _vtGrade(a); if (!G) return null;
    const obs = _cfObstaculos(a);
    const key = G.key + '#' + JSON.stringify(obs);
    const c0 = _cfGrades[a.id]; if (c0 && c0.key === key) return c0;
    const vidro = new Set([VT_CLASSES.indexOf('vidro'), VT_CLASSES.indexOf('porta-vidro')]);
    const g = new Uint8Array(G.g.length);
    for (let k = 0; k < g.length; k++) g[k] = (G.g[k] && !vidro.has(G.g[k])) ? 1 : 0;
    obs.forEach(o => {
        const r = o.rot * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), R = Math.hypot(o.w, o.h) / 2;
        _cfPintarRet(G, o, k => { g[k] = 1; });
    });
    return (_cfGrades[a.id] = { key, cols: G.cols, rows: G.rows, passo: G.passo, g });
}
// Células cobertas por um retângulo girado (sempre pelo menos a do centro)
function _cfPintarRet(G, o, f) {
    const P = G.passo, r = (o.rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), R = Math.hypot(o.w, o.h) / 2;
    const i0 = Math.max(0, Math.floor((o.x - R) / P)), i1 = Math.min(G.cols - 1, Math.floor((o.x + R) / P));
    const j0 = Math.max(0, Math.floor((o.y - R) / P)), j1 = Math.min(G.rows - 1, Math.floor((o.y + R) / P));
    let algum = false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) * P - o.x, dy = (j + 0.5) * P - o.y;
        if (Math.abs(dx * c + dy * s) <= o.w / 2 && Math.abs(-dx * s + dy * c) <= o.h / 2) { f(j * G.cols + i); algum = true; }
    }
    if (!algum) { const i = Math.floor(o.x / P), j = Math.floor(o.y / P); if (i >= 0 && j >= 0 && i < G.cols && j < G.rows) f(j * G.cols + i); }
}

// ── Cálculo com altura ───────────────────────────────────────────────────────
// Móveis com altura (qualquer altura): faixa de base a topo, acima do piso
function _cfObstaculos3(a) {
    const out = [];
    (a.moveis || []).forEach(m => {
        const md = _mpModelo(a, m.m); if (!md) return;
        const r = (m.rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), sx = m.sx || 1, sy = m.sy || 1;
        const base = m.base != null ? m.base : (md.base || 0);
        if (m.alt != null || !Array.isArray(md.partes)) {
            const top = m.alt != null ? m.alt : _mpAltModelo(a, m.m);
            const tm = _mpTamMovel(a, m);
            if (md.pernas && top > 0) {   // pórtico: pernas do chão ao topo nas duas pontas
                const pl = Math.min(md.pernas, tm.w / 2), off = tm.w / 2 - pl / 2;
                [-off, off].forEach(lx => out.push({ x: m.x + lx * c, y: m.y + lx * s, w: pl, h: tm.h, rot: m.rot || 0, base: 0, top }));
            }
            if (!(top > base)) return;
            out.push({ x: m.x, y: m.y, w: tm.w, h: tm.h, rot: m.rot || 0, base, top });
            return;
        }
        md.partes.forEach(p => {
            const top = _mpAltModelo(a, p.m); if (!(top > base)) return;
            const pm = _mpModelo(a, p.m) || {};
            const px = p.x * sx, py = p.y * sy;
            out.push({ x: m.x + px * c - py * s, y: m.y + px * s + py * c, w: (pm.w || 1) * Math.abs((p.sx || 1) * sx), h: (pm.h || 1) * Math.abs((p.sy || 1) * sy), rot: (p.rot || 0) + (m.rot || 0), base, top });
        });
    });
    return out;
}
// Grade com altura: Z = nível do piso; T = topo do que fica no chão; EB/ET = faixa do que fica no alto
function _cfGrade3(a) {
    const G = _vtGrade(a); if (!G) return null;
    const obs = _cfObstaculos3(a);
    const salas = (a.salas || []).filter(sl => sl.nivel != null && (sl.pts || []).length >= 3).map(sl => [sl.nivel, sl.pts]);
    const key = G.key + '#3#' + JSON.stringify(obs) + '#' + JSON.stringify(salas);
    const c0 = _cfGrades3[a.id]; if (c0 && c0.key === key) return c0;
    const { cols, rows, passo: P } = G, n = cols * rows;
    const Z = new Float32Array(n), T = new Float32Array(n), EB = new Float32Array(n), ET = new Float32Array(n);
    // piso: nível de cada sala; fora delas, o da sala mais próxima
    if (salas.length) {
        const tem = new Uint8Array(n), fila = new Int32Array(n); let ini = 0, fim = 0;
        salas.forEach(([nv, pts]) => {
            const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
            const i0 = Math.max(0, Math.floor(Math.min(...xs) / P)), i1 = Math.min(cols - 1, Math.floor(Math.max(...xs) / P));
            const j0 = Math.max(0, Math.floor(Math.min(...ys) / P)), j1 = Math.min(rows - 1, Math.floor(Math.max(...ys) / P));
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
                const x = (i + 0.5) * P, y = (j + 0.5) * P; let dentro = false;
                for (let q = 0, w = pts.length - 1; q < pts.length; w = q++) {
                    const [xa, ya] = pts[q], [xb, yb] = pts[w];
                    if ((ya > y) !== (yb > y) && x < (xb - xa) * (y - ya) / (yb - ya) + xa) dentro = !dentro;
                }
                if (dentro) { const k = j * cols + i; Z[k] = nv; if (!tem[k]) { tem[k] = 1; fila[fim++] = k; } }
            }
        });
        if (!fim) { const nv = salas[0][0]; Z.fill(nv); }
        while (ini < fim) {
            const k = fila[ini++], i = k % cols;
            const viz = [i > 0 ? k - 1 : -1, i < cols - 1 ? k + 1 : -1, k - cols, k + cols];
            for (const v of viz) if (v >= 0 && v < n && !tem[v]) { tem[v] = 1; Z[v] = Z[k]; fila[fim++] = v; }
        }
    }
    // paredes e portas fechadas (vidro e porta aberta não tapam)
    const vidro = new Set([VT_CLASSES.indexOf('vidro'), VT_CLASSES.indexOf('porta-vidro')]);
    for (let k = 0; k < n; k++) if (G.g[k] && !vidro.has(G.g[k])) T[k] = CF_ALT_PAREDE;
    (a.paredes || []).forEach(w => {
        const porta = _mpEhPorta(w);
        if (porta ? (_vtPortaAberta(w) || w.mat === 'porta-vidro') : w.mat === 'vidro') return;
        const alt = w.alt != null ? w.alt : (porta ? CF_ALT_PORTA : null); if (alt == null) return;
        _vtPintarSeg(T, cols, rows, w, Math.max((w.esp || 0.1) / 2, P * 0.75), v => (v > 0 || porta) ? alt : v, porta, P);
    });
    obs.forEach(o => _cfPintarRet(G, o, k => {
        if (o.base > 0.01) { EB[k] = ET[k] > 0 ? Math.min(EB[k], o.base) : o.base; ET[k] = Math.max(ET[k], o.top); }
        else T[k] = Math.max(T[k], o.top);
    }));
    return (_cfGrades3[a.id] = { key, cols, rows, passo: P, Z, T, EB, ET });
}
// Visão de uma câmera, raio a raio: um ponto é visto se a linha da câmera até a pessoa passa
// acima de tudo o que veio antes (piso, paredes, móveis) e fora da faixa dos objetos no alto.
// Atrás de um obstáculo baixo a visão volta mais adiante (sombra), por isso é guardado ponto a ponto.
function _cfVis3(a, c) {
    const G = _cfGrade3(a); if (!G) return null;
    const lim = Array.isArray(c.lim) && c.lim.length >= 2 ? c.lim : null;
    const h = _cfAltCam(a, c);
    const key = G.key.length + ':' + G.key.slice(-80) + '|' + [c.x, c.y, c.dir || 0, c.ab, c.alc, h].join(',') + '|' + (lim ? JSON.stringify(lim) : '');
    const hit = _cfVis3Cache.get(key); if (hit) return hit;
    const P = G.passo, ab = Math.max(5, Math.min(180, c.ab || 90)), alc = Math.max(0.5, c.alc || 10);
    const n = Math.max(8, Math.min(2400, Math.ceil(ab * Math.PI / 180 * alc / P)));
    const kn = Math.floor(alc / P), k0 = Math.max(1, Math.ceil(CF_PULO / P)), K = kn + 1;
    const ci = Math.floor(c.x / P), cj = Math.floor(c.y / P);
    const zc = ((ci >= 0 && cj >= 0 && ci < G.cols && cj < G.rows) ? G.Z[cj * G.cols + ci] : 0) + h;
    const flags = new Uint8Array((n + 1) * K), pts = [[c.x, c.y]];
    for (let i = 0; i <= n; i++) {
        const t = ((c.dir || 0) - ab / 2 + ab * i / n) * Math.PI / 180, vx = Math.sin(t), vy = -Math.cos(t);
        const dLim = lim ? _cfLimEm(lim, i / n) : alc;
        let hor = -Infinity, ints = null, dmax = k0 * P;
        for (let k = k0; k <= kn; k++) {
            const s = k * P; if (s > dLim + 1e-9) break;
            const gi = Math.floor((c.x + vx * s) / P), gj = Math.floor((c.y + vy * s) / P);
            if (gi < 0 || gj < 0 || gi >= G.cols || gj >= G.rows) continue;
            const q = gj * G.cols + gi, z = G.Z[q];
            const ts = (z + CF_ALVO - zc) / s;
            let vis = ts > hor;
            if (vis && ints) for (let m = 0; m < ints.length; m += 2) if (ts >= ints[m] && ts <= ints[m + 1]) { vis = false; break; }
            if (vis) { flags[i * K + k] = 1; dmax = s; }
            const sl = (z + G.T[q] - zc) / s; if (sl > hor) hor = sl;
            if (G.ET[q] > 0) (ints = ints || []).push((z + G.EB[q] - zc) / s, (z + G.ET[q] - zc) / s);
        }
        pts.push([c.x + vx * dmax, c.y + vy * dmax]);
    }
    const r = { n, K, k0, P, ab, alc, flags, pts };
    if (_cfVis3Cache.size > 300) _cfVis3Cache.clear();
    _cfVis3Cache.set(key, r);
    return r;
}
// Percorre os pixels (tamanho 1/pxm m) em volta da câmera e chama f(px, py) nos que ela enxerga
function _cfVisPixels(c, V, pxm, f) {
    const x0 = Math.floor((c.x - V.alc) * pxm), x1 = Math.ceil((c.x + V.alc) * pxm);
    const y0 = Math.floor((c.y - V.alc) * pxm), y1 = Math.ceil((c.y + V.alc) * pxm);
    const ini = (c.dir || 0) - V.ab / 2;
    for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
        const dx = (px + 0.5) / pxm - c.x, dy = (py + 0.5) / pxm - c.y, d = Math.hypot(dx, dy);
        if (d > V.alc || d < V.k0 * V.P) continue;
        const rel = ((Math.atan2(dx, -dy) * 180 / Math.PI - ini) % 360 + 360) % 360;
        if (rel > V.ab) continue;
        const i = Math.round(rel / V.ab * V.n), k = Math.min(V.K - 1, Math.round(d / V.P));
        if (V.flags[i * V.K + k]) f(px, py);
    }
}
function _cfVisImg(a, c, cor) {
    const V = _cfVis3(a, c); if (!V) return null;
    const pxm = Math.min(1 / V.P, 500 / (2 * V.alc));
    const key = V.pts.length + ':' + V.flags.length + ':' + [c.x, c.y, c.dir || 0, c.ab, c.alc, _cfAltCam(a, c), cor, JSON.stringify(c.lim || null)].join(',') + ':' + (_cfGrades3[a.id] || {}).key?.length;
    let u = _cfVisImgs.get(key); if (u) return u;
    const x0 = Math.floor((c.x - V.alc) * pxm), y0 = Math.floor((c.y - V.alc) * pxm);
    const w = Math.ceil((c.x + V.alc) * pxm) - x0, hh = Math.ceil((c.y + V.alc) * pxm) - y0;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
    const ctx = cv.getContext('2d'), im = ctx.createImageData(w, hh), d = im.data;
    const rgb = [1, 3, 5].map(k => parseInt(cor.slice(k, k + 2), 16));
    _cfVisPixels(c, V, pxm, (px, py) => { const k = ((py - y0) * w + (px - x0)) * 4; d[k] = rgb[0]; d[k + 1] = rgb[1]; d[k + 2] = rgb[2]; d[k + 3] = 72; });
    ctx.putImageData(im, 0, 0);
    u = { url: cv.toDataURL(), x: x0 / pxm, y: y0 / pxm, w: w / pxm, h: hh / pxm };
    if (_cfVisImgs.size > 200) _cfVisImgs.clear();
    _cfVisImgs.set(key, u);
    return u;
}
// Polígono do que a câmera enxerga: raios dentro da abertura, parando no 1º obstáculo
function _cfCone(a, c) {
    if (_mpAlturas(a)) { const V = _cfVis3(a, c); return V ? V.pts : [[c.x, c.y]]; }
    const G = _cfGrade(a);
    const lim = Array.isArray(c.lim) && c.lim.length >= 2 ? c.lim : null;
    const key = (G ? G.key : 'sem-grade') + '|' + [c.x, c.y, c.dir || 0, c.ab, c.alc].join(',') + '|' + (lim ? JSON.stringify(lim) : '');
    const hit = _cfCones.get(key); if (hit) return hit;
    const ab = Math.max(5, Math.min(180, c.ab || 90)), alc = Math.max(0.5, c.alc || 10);
    const n = Math.max(8, Math.ceil(ab / 0.75));
    const pts = [[c.x, c.y]];
    const P = G ? G.passo : VT_PASSO;
    const k0 = Math.ceil(CF_PULO / P), kn = Math.floor(alc / P);
    for (let i = 0; i <= n; i++) {
        const t = ((c.dir || 0) - ab / 2 + ab * i / n) * Math.PI / 180;
        const vx = Math.sin(t), vy = -Math.cos(t);
        let d = alc;
        if (lim) d = _cfLimEm(lim, i / n);   // fim da visão ajustado à mão
        else if (G) {
            for (let k = k0; k <= kn; k++) {
                const x = c.x + vx * k * P, y = c.y + vy * k * P;
                const gi = Math.floor(x / P), gj = Math.floor(y / P);
                if (gi < 0 || gj < 0 || gi >= G.cols || gj >= G.rows) continue;
                if (G.g[gj * G.cols + gi]) { d = k * P; break; }
            }
        }
        pts.push([c.x + vx * d, c.y + vy * d]);
    }
    if (_cfCones.size > 400) _cfCones.clear();
    _cfCones.set(key, pts);
    return pts;
}

function _cfLimEm(lim, f) {
    const L = lim.slice().sort((p, q) => p.f - q.f);
    if (f <= L[0].f) return L[0].d;
    for (let k = 1; k < L.length; k++) if (f <= L[k].f) { const t = (f - L[k - 1].f) / ((L[k].f - L[k - 1].f) || 1); return L[k - 1].d + (L[k].d - L[k - 1].d) * t; }
    return L[L.length - 1].d;
}
// Liga o ajuste manual: pontos a cada ~10° partindo do cone automático
function _cfLimIniciar() {
    const s = _mpSel[0]; const c = s && (_mpDraft.cameras || []).find(x => x.camId === s.id); if (!c) return;
    _mpPushUndo();
    delete c.lim;
    const pts = _cfCone(_mpDraft, c), n = pts.length - 2, K = Math.max(3, Math.round((c.ab || 90) / 10) + 1);
    c.lim = Array.from({ length: K }, (_, k) => {
        const f = k / (K - 1), q = pts[1 + Math.round(f * n)];
        return { f: _mpR(f, 4), d: _mpR(Math.hypot(q[0] - c.x, q[1] - c.y), 2) };
    });
    _mpMarcarSujo(); _mpRenderPainel(); _mpRender();
}
function _cfLimLimpar() {
    const s = _mpSel[0]; const c = s && (_mpDraft.cameras || []).find(x => x.camId === s.id); if (!c || !c.lim) return;
    _mpPushUndo(); delete c.lim; _mpMarcarSujo(); _mpRenderPainel(); _mpRender();
}
// Arraste das alças: bordas do cone (a outra borda fica parada) e pontos do fim manual
function _cfArrastar(D, p, ev) {
    const c = D.c; if (!c) return;
    const ang = (((Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI + 90) % 360) + 360) % 360;
    const passo = ev.shiftKey ? 15 : 1, q = v => Math.round(v / passo) * passo;
    const norm = v => ((v % 360) + 360) % 360;
    if (D.k === 'h-ab') {
        const esq = (c.dir || 0) - c.ab / 2, dir = (c.dir || 0) + c.ab / 2;
        const ab = D.i < 0 ? norm(dir - q(ang)) : norm(q(ang) - esq);
        if (ab < 5 || ab > 180) return;
        const ini = D.i < 0 ? dir - ab : esq;
        c.ab = Math.round(ab); c.dir = _mpR(norm(ini + c.ab / 2), 1); c.lente = 'outra';
    } else if (D.k === 'h-lim' && Array.isArray(c.lim) && c.lim[D.i]) {
        const t = ((c.dir || 0) - c.ab / 2 + c.ab * c.lim[D.i].f) * Math.PI / 180;
        const d = (p.x - c.x) * Math.sin(t) - (p.y - c.y) * Math.cos(t);
        c.lim[D.i].d = _mpR(Math.max(0.3, Math.min(120, d)), 2);
    }
}

// ── Cobertura: partes das salas que nenhuma câmera ativa/intermitente enxerga ──
function _cfCobertura(a) {
    const salas = (a.salas || []).filter(sl => (sl.pts || []).length >= 3);
    const cams = (a.cameras || []).filter(c => CF_COBRE.includes(_cfStatusDe(c.camId).key));
    const alt = _mpAlturas(a), G = alt ? _cfGrade3(a) : _cfGrade(a);
    const key = [a.id, alt ? 'A' + (a.altCam || '') : '', G ? G.key.length + ':' + G.key.slice(-40) : '-', JSON.stringify(cams), JSON.stringify(salas.map(s => [s.id, s.pts, s.nivel])),
        cams.map(c => _cfStatusDe(c.camId).key).join(',')].join('|');
    if (_cfCobCache.key === key) return _cfCobCache;
    const PXM = Math.min(CF_COB_PXM, G && G.passo ? 1 / G.passo : CF_COB_PXM);
    const im = _mpImg(a), W = Math.ceil((im.w || a.largura || 30) * PXM), H = Math.ceil((im.h || a.altura || 20) * PXM);
    const tela = () => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; return cv; };
    // 1) o que as câmeras enxergam
    const VIS = new Uint8Array(W * H);
    if (alt) {
        cams.forEach(c => { const V = _cfVis3(a, c); if (V) _cfVisPixels(c, V, PXM, (px, py) => { if (px >= 0 && py >= 0 && px < W && py < H) VIS[py * W + px] = 1; }); });
    } else {
        const cv = tela(), ctx = cv.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = '#fff';
        cams.forEach(c => {
            const pts = _cfCone(a, c); ctx.beginPath();
            pts.forEach((p, i) => i ? ctx.lineTo(p[0] * PXM, p[1] * PXM) : ctx.moveTo(p[0] * PXM, p[1] * PXM));
            ctx.closePath(); ctx.fill();
        });
        const d = ctx.getImageData(0, 0, W, H).data;
        for (let k = 0; k < VIS.length; k++) VIS[k] = d[k * 4 + 3] >= 128 ? 1 : 0;
    }
    // 2) cada sala: área total e área sem câmera (máscara branca onde falta cobertura)
    const mk = tela(), mctx = mk.getContext('2d'), mim = mctx.createImageData(W, H), md = mim.data;
    const sc = tela(), sctx = sc.getContext('2d', { willReadFrequently: true });
    const a2 = 1 / (PXM * PXM);
    const res = salas.map(sl => {
        const xs = sl.pts.map(p => p[0] * PXM), ys = sl.pts.map(p => p[1] * PXM);
        const x0 = Math.max(0, Math.floor(Math.min(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys)));
        const x1 = Math.min(W, Math.ceil(Math.max(...xs))), y1 = Math.min(H, Math.ceil(Math.max(...ys)));
        if (x1 <= x0 || y1 <= y0) return { sl, area: 0, sem: 0 };
        sctx.clearRect(x0, y0, x1 - x0, y1 - y0); sctx.fillStyle = '#fff'; sctx.beginPath();
        sl.pts.forEach((p, i) => i ? sctx.lineTo(p[0] * PXM, p[1] * PXM) : sctx.moveTo(p[0] * PXM, p[1] * PXM));
        sctx.closePath(); sctx.fill();
        const sd = sctx.getImageData(x0, y0, x1 - x0, y1 - y0).data;
        let tot = 0, sem = 0;
        for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
            if (sd[((j - y0) * (x1 - x0) + (i - x0)) * 4 + 3] < 128) continue;
            tot++;
            if (!VIS[j * W + i]) { sem++; const k = (j * W + i) * 4; md[k] = md[k + 1] = md[k + 2] = 255; md[k + 3] = 255; }
        }
        return { sl, area: tot * a2, sem: sem * a2 };
    });
    mctx.putImageData(mim, 0, 0);
    const area = res.reduce((s, r) => s + r.area, 0), sem = res.reduce((s, r) => s + r.sem, 0);
    _cfCobCache = { key, url: sem > 0 ? mk.toDataURL() : '', w: W / PXM, h: H / PXM, salas: res.filter(r => r.area > 0), area, sem, nCams: cams.length };
    return _cfCobCache;
}
function _cfCamadaSemCob(a, s) {
    const cb = _cfCobertura(a); if (!cb.url) return '';
    const p = Math.max(0.35, 12 * s), e = p / 5;   // passo da hachura ~12 px na tela
    return `<defs><pattern id="cf-hachura" patternUnits="userSpaceOnUse" width="${p}" height="${p}" patternTransform="rotate(45)">
        <rect width="${p}" height="${p}" fill="rgba(220,38,38,0.07)"/><line x1="0" y1="0" x2="0" y2="${p}" stroke="#dc2626" stroke-width="${e}" stroke-opacity="0.75"/></pattern>
      <mask id="cf-semcob-m" maskUnits="userSpaceOnUse" x="0" y="0" width="${cb.w}" height="${cb.h}"><image href="${cb.url}" x="0" y="0" width="${cb.w}" height="${cb.h}" preserveAspectRatio="none"/></mask></defs>
      <rect class="cf-semcob" x="0" y="0" width="${cb.w}" height="${cb.h}" fill="url(#cf-hachura)" mask="url(#cf-semcob-m)"/>`;
}
function _cfPainelCobertura(a) {
    const temSalas = (a.salas || []).some(sl => (sl.pts || []).length >= 3);
    let h = `<div class="mp-sec">Cobertura · ${_infraEsc(a.nome || '')}</div>
      <label class="mp-chk"><input type="checkbox" ${_cfSemCob ? 'checked' : ''} onchange="_cfSemCob=this.checked;_mpRender()"> Tracejar áreas sem câmera <i class="cf-hachura-ic"></i></label>`;
    if (!temSalas) return h + `<div class="mp-dica">Desenhe as salas (Editar mapa → Sala) para ver as áreas sem câmera.</div>`;
    const cb = _cfCobertura(a);
    const pc = r => r.area ? Math.round(100 * (r.area - r.sem) / r.area) : 100;
    h += `<div class="mp-kv"><span>Salas cobertas</span><b>${cb.area ? Math.round(100 * (cb.area - cb.sem) / cb.area) : 0}%</b></div>
      <div class="mp-kv"><span>Sem câmera</span><b>${Math.round(cb.sem)} m² de ${Math.round(cb.area)} m²</b></div>`;
    h += cb.salas.slice().sort((x, y) => pc(x) - pc(y) || y.sem - x.sem).map(r => {
        const p = pc(r), cor = p >= 90 ? '#16a34a' : (p >= 60 ? '#f59e0b' : '#ef4444');
        return `<div class="cf-sala" onclick="_vtIrSala('${r.sl.id}')"><span class="cf-sala-nome">${_infraEsc(r.sl.nome || 'Sala')}<small>${Math.round(r.sem)} m² sem câmera</small></span>
          <b style="color:${cor}">${p}%</b><div class="cf-sala-bar"><i style="width:${p}%;background:${cor}"></i></div></div>`;
    }).join('');
    h += `<div class="mp-dica">Contam câmeras ativas e intermitentes.</div>`;
    return h;
}

// ── Camada do mapa ───────────────────────────────────────────────────────────
function _cfCamada(a, s) {
    const semCob = (!_mpEdit && _mpModo === 'cftv' && _cfSemCob) ? _cfCamadaSemCob(a, s) : '';
    const cams = a.cameras || []; if (!cams.length) return semCob;
    let cones = semCob, marcas = '';
    const rk = (!_mpEdit && _mpModo === 'cftv' && _cfRackSel) ? (a.moveis || []).find(m => m.m === 'lib:rack' && m.rack === _cfRackSel) : null;
    const doRack = new Set(rk ? _cfCams.filter(c => _cfRackDe(c) === _cfRackSel).map(c => c.id) : []);
    const rpx = Math.max(7, Math.min(16, 0.22 / s)), sc = s * rpx / 12;
    cams.forEach(c => {
        const stt = _cfStatusDe(c.camId), st = CF_STATUS[stt.key];
        const sel = _mpEdit && _mpSel.some(x => x.k === 'camera' && x.id === c.camId);
        const pts = _cfCone(a, c);
        if (_mpAlturas(a)) {
            const vi = _cfVisImg(a, c, st.cor);
            if (vi) cones += `<image class="cf-vis" href="${vi.url}" x="${vi.x}" y="${vi.y}" width="${vi.w}" height="${vi.h}" preserveAspectRatio="none"/>`;
        }
        cones += `<polygon class="cf-cone ${_mpAlturas(a) ? 'cf-cone3' : ''} ${sel ? 'sel' : ''}" style="--cf:${st.cor}" points="${pts.map(p => p[0].toFixed(3) + ',' + p[1].toFixed(3)).join(' ')}" stroke-width="${1.2 * s}"/>`;
        if (rk && doRack.has(c.camId)) cones += `<line class="cf-rack-lig" x1="${rk.x}" y1="${rk.y}" x2="${c.x}" y2="${c.y}" stroke-width="${2 * s}" stroke-dasharray="${6 * s} ${4 * s}"/>`;
        const foco = (_cfFoco === c.camId || (rk && doRack.has(c.camId))) ? '<circle r="22" class="mp-foco"/>' : '';
        const nome = _cfNome(c.camId);
        marcas += `<g class="cf-cam ${sel ? 'sel' : ''}" data-k="camera" data-id="${c.camId}" transform="translate(${c.x} ${c.y}) scale(${sc})" style="--cf:${st.cor}">
          ${foco}<line class="cf-cam-dir" x1="0" y1="0" x2="${Math.sin((c.dir || 0) * Math.PI / 180) * 19}" y2="${-Math.cos((c.dir || 0) * Math.PI / 180) * 19}"/>
          <circle class="cf-cam-base" r="12"/>
          <g transform="translate(-7 -7) scale(0.5833)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${CF_ICONE}</g>
          ${rpx >= 9 ? `<text y="26" font-size="10" style="stroke-width:3px">${_infraEsc(nome)}</text>` : ''}
          <title>${_infraEsc(nome)} · ${st.label}</title></g>`;
    });
    return cones + marcas;
}
// Alças da câmera selecionada: direção (redonda) e alcance (quadrada, na ponta do cone)
function _cfAlcas(a, s, camId) {
    const c = (a.cameras || []).find(x => x.camId === camId); if (!c) return '';
    const t = (c.dir || 0) * Math.PI / 180, vx = Math.sin(t), vy = -Math.cos(t);
    const rpx = Math.max(7, Math.min(16, 0.22 / s));
    const rr = rpx * s + 16 * s, hx = c.x + vx * rr, hy = c.y + vy * rr;
    const ax = c.x + vx * (c.alc || 10), ay = c.y + vy * (c.alc || 10);
    // bordas do cone
    const db = Math.max(rr + 12 * s, Math.min((c.alc || 10) * 0.55, 2.5));
    const borda = lado => {
        const tb = ((c.dir || 0) + lado * c.ab / 2) * Math.PI / 180, bx = c.x + Math.sin(tb) * db, by = c.y - Math.cos(tb) * db;
        return `<rect class="mp-handle cf-borda" data-k="h-ab" data-i="${lado}" x="${bx - 4.5 * s}" y="${by - 4.5 * s}" width="${9 * s}" height="${9 * s}" transform="rotate(45 ${bx} ${by})"/>`;
    };
    // fim manual da visão
    let lim = '';
    if (Array.isArray(c.lim)) c.lim.forEach((l, k) => {
        const tl = ((c.dir || 0) - c.ab / 2 + c.ab * l.f) * Math.PI / 180;
        lim += `<circle class="mp-handle cf-lim" data-k="h-lim" data-i="${k}" cx="${c.x + Math.sin(tl) * l.d}" cy="${c.y - Math.cos(tl) * l.d}" r="${5 * s}"/>`;
    });
    return `<line class="mp-handle-ln" x1="${c.x}" y1="${c.y}" x2="${ax}" y2="${ay}" stroke-width="${1.2 * s}" stroke-dasharray="${4 * s} ${3 * s}"/>
      <circle class="mp-handle rot" data-k="h-rot" cx="${hx}" cy="${hy}" r="${6 * s}"/>
      ${Array.isArray(c.lim) ? '' : `<rect class="mp-handle mp-res" data-k="h-alc" x="${ax - 5 * s}" y="${ay - 5 * s}" width="${10 * s}" height="${10 * s}"/>`}
      ${borda(-1)}${borda(1)}${lim}`;
}

// ── Editor ───────────────────────────────────────────────────────────────────
function _cfListaCad() {
    const b = (_cfBusca || '').toLowerCase();
    return _cfCams.filter(c => (_cfTodas || _cfDoEscopo(c)) && (!b || [c.nome, String(c.canal || '')].some(x => (x || '').toLowerCase().includes(b))));
}
function _cfPorDvr(lista) {
    const g = {};
    lista.forEach(c => { (g[c.dvrId] = g[c.dvrId] || []).push(c); });
    return Object.keys(g).sort((x, y) => (_cfDvr(x)?.nome || x).localeCompare(_cfDvr(y)?.nome || y, 'pt-BR', { numeric: true }))
        .map(k => ({ dvr: _cfDvr(k) || { id: k, nome: k }, cams: g[k].sort((x, y) => (x.canal || 0) - (y.canal || 0)) }));
}
function _cfBuscaHtml() {
    return `<input class="infra-inp mp-busca cf-busca" type="text" placeholder="Buscar câmera ou canal…" value="${_infraEsc(_cfBusca)}" oninput="_cfBuscar(this.value)">
      <label class="mp-chk"><input type="checkbox" ${_cfTodas ? 'checked' : ''} onchange="_cfTodas=this.checked;_mpRenderPainel()"> ${_mpPredio((_mpEdit && _mpDraft) ? _mpDraft : _mpAndar()) === 'producao' ? 'Mostrar também as câmeras do ADM' : 'Mostrar câmeras de fora do ADM'}</label>`;
}
function _cfBuscar(v) {
    _cfBusca = v || '';
    const side = document.getElementById('mp-side');
    const pos = side?.querySelector('.cf-busca')?.selectionStart;
    _mpRenderPainel();
    const inp = side?.querySelector('.cf-busca'); if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (e) { } }
}
function _cfPainelFerramenta() {
    if (!_cfCams.length) return `<div class="mp-vazio">Carregando o cadastro de câmeras da Rotinas…</div>`;
    const pos = _cfPosicoes(), a = _mpDraft;
    const grupos = _cfPorDvr(_cfListaCad());
    return _cfBuscaHtml() + grupos.map(gr => `<div class="mp-sec">${_infraEsc(gr.dvr.nome)}</div>` + gr.cams.map(c => {
        const p = pos[c.id], aqui = p && p.andar.id === a.id, st = CF_STATUS[_cfStatusDe(c.id).key];
        const onde = p ? (aqui ? 'neste andar' : _infraEsc(p.andar.nome)) : 'sem posição';
        const acao = aqui ? `_cfSelecionar('${c.id}')` : (p ? '' : `_cfEscolher('${c.id}')`);
        return `<div class="mp-eq-row cf-row ${_cfPlace === c.id ? 'on' : ''} ${p && !aqui ? 'dis' : ''}" style="--cat:${st.cor};" ${acao ? `onclick="${acao}"` : `title="Já está no ${onde}"`}>
          <span class="mp-eq-ico">${_infraIco('video', 14)}</span>
          <span class="mp-eq-nome">${_infraEsc(c.nome)}<small>canal ${c.canal || '—'} · ${onde}</small></span></div>`;
    }).join('')).join('') + (grupos.length ? '' : '<div class="mp-vazio">Nenhuma câmera encontrada.</div>') +
        `<div class="mp-dica">Escolha a câmera e clique no mapa. Depois, arraste a alça redonda para apontar.</div>`;
}
function _cfEscolher(camId) { _cfPlace = _cfPlace === camId ? null : camId; _mpHint(); _mpRenderPainel(); _mpRender(); }
function _cfSelecionar(camId) {
    const c = (_mpDraft.cameras || []).find(x => x.camId === camId); if (!c) return;
    _mpTool = 'sel'; _cfPlace = null; _mpSel = [{ k: 'camera', id: camId }]; _mpTab = 'sel';
    if (_mpView) _mpView = Object.assign({}, _mpView, { x: c.x - _mpView.w / 2, y: c.y - _mpView.h / 2 });
    _mpRenderTools(); _mpRenderPainel(); _mpRender();
}
function _cfColocar(camId, p) {
    const pos = _cfPosicoes()[camId];
    if (pos && pos.andar.id !== _mpDraft.id) { showNotification(`Essa câmera já está no ${pos.andar.nome}.`, 'warn'); return; }
    _mpPushUndo();
    const L = CF_LENTES[0];
    _mpDraft.cameras = (_mpDraft.cameras || []).filter(x => x.camId !== camId);
    _mpDraft.cameras.push({ camId, x: _mpR(p.x, 2), y: _mpR(p.y, 2), dir: 0, lente: L.key, ab: L.ab, alc: L.alc });
    _cfPlace = null; _mpTool = 'sel'; _mpSel = [{ k: 'camera', id: camId }]; _mpTab = 'sel';
    _mpMarcarSujo(); _mpRenderTools(); _mpRenderPainel(); _mpRender();
}
function _cfPainelSel(a, camId) {
    const c = (a.cameras || []).find(x => x.camId === camId); if (!c) return '';
    const cad = _cfCad(camId), st = CF_STATUS[_cfStatusDe(camId).key], dvr = cad ? _cfDvr(cad.dvrId) : null;
    return `<div class="mp-sec">Câmera</div>
      <div class="mp-kv"><span>Nome no DVR</span><b>${_infraEsc(_cfNome(camId))}</b></div>
      <div class="mp-kv"><span>DVR · canal</span><b>${_infraEsc(dvr ? dvr.nome : '—')} · ${cad ? cad.canal : '—'}</b></div>
      <div class="mp-kv"><span>Status</span><b style="color:${st.cor}">${st.label}</b></div>
      <label class="infra-lbl">Lente</label>
      <div class="vt-seg">${CF_LENTES.map(l => `<button type="button" class="${(c.lente || 'outra') === l.key ? 'on' : ''}" onclick="_mpSetProp('lente','${l.key}')">${l.label}</button>`).join('')}</div>
      <div class="infra-grid2">
        <div><label class="infra-lbl">Abertura (°)</label><input class="infra-inp infra-mono" type="number" min="5" max="180" step="1" value="${c.ab}" onchange="_mpSetProp('ab', this.value)"></div>
        <div><label class="infra-lbl">Alcance (m)</label><input class="infra-inp infra-mono" type="number" min="1" max="120" step="0.5" value="${c.alc}" onchange="_mpSetProp('alc', this.value)"></div>
      </div>
      <label class="infra-lbl">Direção (°)</label>
      <input class="infra-inp infra-mono" type="number" step="1" value="${c.dir || 0}" onchange="_mpSetProp('dir', this.value)">
      ${_mpAlturas(a) ? `<label class="infra-lbl">Altura de instalação (m)</label>
      <input class="infra-inp infra-mono" type="number" step="0.1" min="0.5" max="40" value="${c.h != null ? c.h : ''}" placeholder="padrão ${String(a.altCam || CF_ALT_CAM).replace('.', ',')}" onchange="_mpSetProp('h', this.value)">` : ''}
      <label class="infra-lbl">Fim da visão</label>
      ${Array.isArray(c.lim)
        ? `<div class="mp-acts"><button type="button" class="btn-secondary" onclick="_cfLimLimpar()">Voltar ao automático</button></div>
           <div class="mp-dica">Arraste os pontos na borda do cone até onde a visão termina.</div>`
        : `<div class="mp-acts"><button type="button" class="btn-secondary" onclick="_cfLimIniciar()">Ajustar fim da visão</button></div>`}
      <div class="mp-acts"><button type="button" class="btn-secondary" onclick="_mpExcluirSel()">Tirar do mapa</button></div>
      <div class="mp-dica">Alça redonda aponta a câmera; os losangos movem cada borda do cone (de 1 em 1°, Shift: 15°). A quadrada, na ponta, muda o alcance.</div>`;
}
// Campos da câmera em _mpSetProp
function _cfSetProp(c, campo, v) {
    if (campo === 'lente') {
        const L = CF_LENTES.find(l => l.key === v); if (!L) return;
        c.lente = L.key; if (L.ab) { c.ab = L.ab; c.alc = L.alc; }
    } else if (campo === 'ab') { const n = parseFloat(v); if (n >= 5 && n <= 180) { c.ab = Math.round(n); c.lente = 'outra'; } }
    else if (campo === 'alc') { const n = parseFloat(v); if (n >= 1 && n <= 120) { c.alc = _mpR(n, 1); c.lente = 'outra'; } }
    else if (campo === 'dir' || campo === 'rot') { c.dir = (((parseFloat(v) || 0) % 360) + 360) % 360; }
    else if (campo === 'h') { const n = _mpNumOpc(v, 0.5, 40); if (n === null) delete c.h; else if (n !== undefined) c.h = n; }
}

// ── Modo CFTV: painel, foco e balão ──────────────────────────────────────────
function _cfPainel() {
    if (!_cfRelOk && !_cfCams.length) return '<div class="mp-vazio">Carregando o CFTV…</div>';
    const dias = _cfDiasRel();
    let h = _cfRel
        ? `<div class="cf-rel ${dias > 0 ? 'velho' : ''}"><b>Relatório ${_cfIdadeTxt(dias)}</b><small>${_cfDataRel()} · ${_infraEsc(_cfRel.registradoPor || '—')}</small>${dias > 0 ? '<span>Status pode estar desatualizado</span>' : ''}</div>`
        : `<div class="cf-rel velho"><b>Nenhum relatório de CFTV</b><span>Registre a checagem na Rotinas</span></div>`;
    const pos = _cfPosicoes();
    const lista = _cfListaCad();
    const noMapa = lista.filter(c => pos[c.id]);
    const cont = {}; noMapa.forEach(c => { const k = _cfStatusDe(c.id).key; cont[k] = (cont[k] || 0) + 1; });
    h += `<div class="cf-cont">${Object.keys(CF_STATUS).filter(k => cont[k]).map(k => `<span style="--cf:${CF_STATUS[k].cor}"><i></i>${cont[k]} ${CF_STATUS[k].label.toLowerCase()}</span>`).join('')}</div>
      <div class="mp-kv"><span>No mapa</span><b>${noMapa.length} de ${lista.length}</b></div>`;
    const A = _mpAndarSalvo(); if (A) h += _cfPainelCobertura(A);
    h += _cfPainelRacks();
    h += `<div class="mp-sec">Câmeras</div>` + _cfBuscaHtml();
    h += _cfPorDvr(lista).map(gr => `<div class="mp-sec">${_infraEsc(gr.dvr.nome)}</div>` + gr.cams.map(c => {
        const p = pos[c.id], stt = _cfStatusDe(c.id), st = CF_STATUS[stt.key];
        return `<div class="mp-eq-row cf-row ${p ? '' : 'dis'}" style="--cat:${st.cor};" ${p ? `onclick="_cfIrCam('${c.id}')"` : ''}>
          <span class="mp-eq-ico">${_infraIco('video', 14)}</span>
          <span class="mp-eq-nome">${_infraEsc(c.nome)}<small>${st.label} · canal ${c.canal || '—'} · ${p ? _infraEsc(p.andar.nome) : 'sem posição'}</small></span></div>`;
    }).join('')).join('');
    if (!lista.length) h += '<div class="mp-vazio">Nenhuma câmera encontrada.</div>';
    if (_infraCanManage) h += `<div class="mp-dica">Para posicionar: Editar mapa → Câmera.</div>`;
    return h;
}
function _cfIrCam(camId) {
    const p = _cfPosicoes()[camId]; if (!p) return;
    if (p.andar.id !== _mpAndarId) {
        if (_mpEdit) return;
        _mpViewPorAndar[_mpAndarId] = _mpView; _mpAndarId = p.andar.id; _mpSel = []; _mpTmp = null;
        _mpAtualizarTudo();
    }
    const w = _mpView ? Math.min(_mpView.w, 16) : 16, hh = _mpView ? w * _mpView.h / _mpView.w : 10;
    _mpView = { x: p.c.x - w / 2, y: p.c.y - hh / 2, w, h: hh };
    _cfFoco = camId; _mpRender();
    setTimeout(() => { if (_cfFoco === camId) { _cfFoco = null; _mpRender(); } }, 4000);
}
function _cfPop(camId, ev) {
    const pop = document.getElementById('mp-pop'), cv = document.getElementById('mp-canvas'); if (!pop || !cv) return;
    const a = _mpAndar(); const c = a && (a.cameras || []).find(x => x.camId === camId); if (!c) return;
    const cad = _cfCad(camId), stt = _cfStatusDe(camId), st = CF_STATUS[stt.key], dvr = cad ? _cfDvr(cad.dvrId) : null;
    const dias = _cfDiasRel(), lente = CF_LENTES.find(l => l.key === c.lente);
    pop.innerHTML = `<div class="mp-pop-head" style="--cat:${st.cor};"><span class="mp-eq-ico">${_infraIco('video', 15)}</span><div><b>${_infraEsc(_cfNome(camId))}</b><small>${_infraEsc(dvr ? dvr.nome : 'DVR')} · canal ${cad ? cad.canal : '—'}</small></div><button class="infra-x" onclick="_mpFecharPop()">×</button></div>
      <div class="mp-kv"><span>Status</span><b style="color:${st.cor}">${st.label}</b></div>
      ${cad && cad.rack ? `<div class="mp-kv"><span>Rack</span><b>${_infraEsc(cad.rack)}</b></div>` : ''}
      ${stt.obs ? `<div class="mp-kv"><span>Obs.</span><b>${_infraEsc(stt.obs)}</b></div>` : ''}
      ${stt.dvrObs ? `<div class="mp-kv"><span>Obs. do DVR</span><b>${_infraEsc(stt.dvrObs)}</b></div>` : ''}
      <div class="mp-kv"><span>Visão</span><b>${lente && lente.ab ? lente.label + ' · ' : ''}${c.ab}° · ${c.alc} m</b></div>
      ${_mpAlturas(a) ? `<div class="mp-kv"><span>Altura</span><b>${String(_cfAltCam(a, c)).replace('.', ',')} m${c.h == null ? ' (padrão)' : ''}</b></div>` : ''}
      <div class="mp-kv"><span>Relatório</span><b>${_cfRel ? _cfDataRel() : 'nenhum'}</b></div>
      ${dias > 0 ? `<div class="cf-aviso">Relatório ${_cfIdadeTxt(dias)}: o status pode ter mudado.</div>` : ''}`;
    pop.style.display = 'block';
    const r = cv.getBoundingClientRect();
    let x = ev ? ev.clientX - r.left + 14 : r.width / 2, y = ev ? ev.clientY - r.top + 14 : r.height / 2;
    x = Math.min(x, r.width - pop.offsetWidth - 10); y = Math.min(y, r.height - pop.offsetHeight - 10);
    pop.style.left = Math.max(10, x) + 'px'; pop.style.top = Math.max(10, y) + 'px';
}
