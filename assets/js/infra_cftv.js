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
const CF_ALVO = 1.5, CF_ALT_CAM = 2.7, CF_ALT_PAREDE = 3, CF_ALT_PORTA = 2.1, CF_LAJE_ESP = 0.3;
// Inclinação: imagem 16:9, então o campo vertical sai da abertura horizontal da lente.
// Sem inclinação informada (automática): a borda de cima da imagem fica na pessoa no fim do alcance.
const CF_ASPECTO = 9 / 16;
const CF_VAR_PASSO = 0.5;      // passo da varredura das pontes/pórticos ao longo dos trilhos (m)
const CF_CONF_MARGEM = 0.5;    // câmera a até 0,5 m da faixa da viga = conflito
const CF_ALT_TESTE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12];   // alturas da análise (m)
function _cfVfov(c) {
    const ab = Math.max(5, Math.min(170, c.ab || 90));
    return 2 * Math.atan(Math.tan(ab / 2 * Math.PI / 180) * CF_ASPECTO) * 180 / Math.PI;
}
function _cfIncAuto(a, c, h) {
    h = h != null ? h : _cfAltCam(a, c);
    const alc = Math.max(0.5, c.alc || 10);
    return Math.max(0, Math.min(90, Math.atan2(h - CF_ALVO, alc) * 180 / Math.PI + _cfVfov(c) / 2));
}
function _cfInc(a, c, h) { return c.inc != null ? c.inc : _cfIncAuto(a, c, h); }
// Faixa vertical da imagem em "subida" (tangente): o alvo é visto se lo <= ts <= hi
function _cfFaixaVert(inc, vf) {
    const baixo = inc + vf / 2, cima = inc - vf / 2;
    return {
        lo: baixo >= 89.9 ? -Infinity : -Math.tan(baixo * Math.PI / 180),
        hi: cima <= -89.9 ? Infinity : -Math.tan(cima * Math.PI / 180) + 1e-9,
    };
}
// De onde até onde a câmera vê uma pessoa no mesmo piso (só pela inclinação)
function _cfAlcanceVert(h, inc, vf, alc) {
    const dh = h - CF_ALVO; if (dh <= 0.05) return null;
    const baixo = inc + vf / 2, cima = inc - vf / 2;
    const ini = baixo >= 89.9 ? 0 : dh / Math.tan(baixo * Math.PI / 180);
    const fim = cima <= 0.1 ? alc : Math.min(alc, dh / Math.tan(cima * Math.PI / 180));
    return { ini, fim };
}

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
const _cfGrades3s = {};
const _cfCones = new Map();
const _cfVis3Cache = new Map();
const _cfVisImgs = new Map();
const _cfVarCache = new Map();
let _cfVarrer = (() => { try { return localStorage.getItem('infra-cftv-varrer') !== '0'; } catch (e) { return true; } })();
let _cfAnalise = null;    // análise de altura da câmera selecionada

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
function _cfObstaculos3(a, piso, incluir) {
    const out = [];
    (a.moveis || []).forEach(m => {
        if (_mpPisoDe(m) !== (piso || 't')) return;
        if (incluir && !incluir(m)) return;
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
// vr 'T': sem as pontes/pórticos que correm nos trilhos (base da varredura)
function _cfGrade3(a, vr) {
    vr = vr || '';
    const G = _vtGrade(a); if (!G) return null;
    const obs = _cfObstaculos3(a, 't', vr === 'T' ? m => !_cfCurso(a, m) : null), obsS = _cfObstaculos3(a, 'sup');
    const salas = (a.salas || []).filter(sl => _mpPisoDe(sl) === 't' && sl.nivel != null && (sl.pts || []).length >= 3).map(sl => [sl.nivel, sl.pts]);
    const lajes = (typeof _mpLajes === 'function' ? _mpLajes(a) : []).map(sl => [sl.laje, sl.pts]);
    const parS = (a.paredes || []).filter(w => w.piso === 'sup');
    const key = G.key + '#3' + vr + '#' + JSON.stringify(obs) + '#' + JSON.stringify(salas) + '#' + JSON.stringify([lajes, parS, obsS]);
    const c0 = _cfGrades3[a.id + vr]; if (c0 && c0.key === key) return c0;
    const { cols, rows, passo: P } = G, n = cols * rows;
    const Z = new Float32Array(n), T = new Float32Array(n), EB = new Float32Array(n), ET = new Float32Array(n);
    const F = new Uint8Array(n), Lj = new Float32Array(n);   // F: célula debaixo de laje; Lj: altura da laje
    const pintarPoli = (pts, f) => {
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        const i0 = Math.max(0, Math.floor(Math.min(...xs) / P)), i1 = Math.min(cols - 1, Math.floor(Math.max(...xs) / P));
        const j0 = Math.max(0, Math.floor(Math.min(...ys) / P)), j1 = Math.min(rows - 1, Math.floor(Math.max(...ys) / P));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const x = (i + 0.5) * P, y = (j + 0.5) * P; let dentro = false;
            for (let q = 0, w = pts.length - 1; q < pts.length; w = q++) {
                const [xa, ya] = pts[q], [xb, yb] = pts[w];
                if ((ya > y) !== (yb > y) && x < (xb - xa) * (y - ya) / (yb - ya) + xa) dentro = !dentro;
            }
            if (dentro) f(j * cols + i);
        }
    };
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
        if (w.piso === 'sup') return;
        const porta = _mpEhPorta(w);
        if (porta ? (_vtPortaAberta(w) || w.mat === 'porta-vidro') : w.mat === 'vidro') return;
        const alt = w.alt != null ? w.alt : (porta ? CF_ALT_PORTA : null); if (alt == null) return;
        _vtPintarSeg(T, cols, rows, w, Math.max((w.esp || 0.1) / 2, P * 0.75), v => (v > 0 || porta) ? alt : v, porta, P);
    });
    const elevar = (k, b, t) => { EB[k] = ET[k] > 0 ? Math.min(EB[k], b) : b; ET[k] = Math.max(ET[k], t); };
    obs.forEach(o => _cfPintarRet(G, o, k => {
        if (o.base > 0.01) elevar(k, o.base, o.top);
        else T[k] = Math.max(T[k], o.top);
    }));
    // laje do piso superior: para o térreo é um obstáculo no alto; o que está em cima dela também
    const lajePadrao = lajes.length ? lajes[0][0] : 0;
    lajes.forEach(([lj, pts]) => pintarPoli(pts, k => { F[k] = 1; Lj[k] = Math.max(Lj[k], lj); elevar(k, Lj[k], Lj[k] + CF_LAJE_ESP); }));
    const lajeEm = k => Lj[k] || lajePadrao;
    parS.forEach(w => {
        const porta = _mpEhPorta(w);
        if (porta ? (_vtPortaAberta(w) || w.mat === 'porta-vidro') : w.mat === 'vidro') return;
        const alt = w.alt != null ? w.alt : (porta ? CF_ALT_PORTA : CF_ALT_PAREDE);
        _vtPintarSeg({}, cols, rows, w, Math.max((w.esp || 0.1) / 2, P * 0.75), (v, k) => { elevar(k, lajeEm(k), lajeEm(k) + alt); return 0; }, porta, P);
    });
    obsS.forEach(o => _cfPintarRet(G, o, k => elevar(k, lajeEm(k) + o.base, lajeEm(k) + o.top)));
    return (_cfGrades3[a.id + vr] = { key, cols, rows, passo: P, Z, T, EB, ET, F, Lj, parS, obsS, lajeEm });
}
// Grade vista do piso superior: dentro da laje o chão sobe para a laje e só contam as coisas de cima
function _cfGrade3s(a, vr) {
    vr = vr || '';
    const g = _cfGrade3(a, vr); if (!g) return null;
    const c0 = _cfGrades3s[a.id + vr]; if (c0 && c0.key === g.key) return c0;
    const n = g.cols * g.rows, P = g.passo;
    const Z = Float32Array.from(g.Z), T = Float32Array.from(g.T), EB = Float32Array.from(g.EB), ET = Float32Array.from(g.ET);
    for (let k = 0; k < n; k++) if (g.F[k]) { Z[k] = g.Z[k] + g.Lj[k]; T[k] = 0; EB[k] = 0; ET[k] = 0; }
    const G = { cols: g.cols, rows: g.rows, passo: P };
    g.parS.forEach(w => {
        const porta = _mpEhPorta(w);
        if (porta ? (_vtPortaAberta(w) || w.mat === 'porta-vidro') : w.mat === 'vidro') return;
        const alt = w.alt != null ? w.alt : (porta ? CF_ALT_PORTA : CF_ALT_PAREDE);
        _vtPintarSeg({}, g.cols, g.rows, w, Math.max((w.esp || 0.1) / 2, P * 0.75), (v, k) => {
            if (g.F[k]) T[k] = Math.max(T[k], alt);
            else { EB[k] = ET[k] > 0 ? Math.min(EB[k], g.lajeEm(k)) : g.lajeEm(k); ET[k] = Math.max(ET[k], g.lajeEm(k) + alt); }
            return 0;
        }, porta, P);
    });
    g.obsS.forEach(o => _cfPintarRet(G, o, k => {
        if (!g.F[k]) return;
        if (o.base > 0.01) { EB[k] = ET[k] > 0 ? Math.min(EB[k], o.base) : o.base; ET[k] = Math.max(ET[k], o.top); }
        else T[k] = Math.max(T[k], o.top);
    }));
    return (_cfGrades3s[a.id + vr] = { key: g.key, cols: g.cols, rows: g.rows, passo: P, Z, T, EB, ET, F: g.F });
}
// Visão de uma câmera, raio a raio: um ponto é visto se a linha da câmera até a pessoa passa
// acima de tudo o que veio antes (piso, paredes, móveis) e fora da faixa dos objetos no alto.
// Atrás de um obstáculo baixo a visão volta mais adiante (sombra), por isso é guardado ponto a ponto.
// opt.h: outra altura (análise); opt.semTrilho: grade sem pontes/pórticos; opt.extra: Map célula -> {t, eb, et}
// com um obstáculo a mais (ponte numa posição da varredura). A inclinação limita a faixa vertical da imagem.
function _cfVis3(a, c, opt) {
    opt = opt || {};
    const sup = _mpPisoDe(c) === 'sup' && _mpTemPisos(a);
    const vr = opt.semTrilho ? 'T' : '';
    const G = sup ? _cfGrade3s(a, vr) : _cfGrade3(a, vr); if (!G) return null;
    const lim = Array.isArray(c.lim) && c.lim.length >= 2 ? c.lim : null;
    const h = opt.h != null ? opt.h : _cfAltCam(a, c);
    const vf = _cfVfov(c), inc = _cfInc(a, c, h), fx = _cfFaixaVert(inc, vf);
    const key = (sup ? 'S' : 'T') + vr + G.key.length + ':' + G.key.slice(-80) + '|' + [c.x, c.y, c.dir || 0, c.ab, c.alc, h, Math.round(inc * 100) / 100].join(',') + '|' + (lim ? JSON.stringify(lim) : '');
    const extra = opt.extra || null;
    if (!extra) { const hit = _cfVis3Cache.get(key); if (hit) return hit; }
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
            const q = gj * G.cols + gi, z = G.Z[q], ex = extra ? extra.get(q) : null;
            const ts = (z + CF_ALVO - zc) / s;
            let vis = ts > hor && ts >= fx.lo && ts <= fx.hi;
            if (vis && ints) for (let m = 0; m < ints.length; m += 2) if (ts >= ints[m] && ts <= ints[m + 1]) { vis = false; break; }
            if (vis) { flags[i * K + k] = 1; dmax = s; }
            const sl = (z + (ex ? Math.max(G.T[q], ex.t) : G.T[q]) - zc) / s; if (sl > hor) hor = sl;
            if (G.ET[q] > 0) (ints = ints || []).push((z + G.EB[q] - zc) / s, (z + G.ET[q] - zc) / s);
            if (ex && ex.et > 0) (ints = ints || []).push((z + ex.eb - zc) / s, (z + ex.et - zc) / s);
        }
        pts.push([c.x + vx * dmax, c.y + vy * dmax]);
    }
    const r = { n, K, k0, P, ab, alc, flags, pts, F: G.F, cols: G.cols, rows: G.rows, key, inc, vf, h };
    if (!extra) {
        if (_cfVis3Cache.size > 300) _cfVis3Cache.clear();
        _cfVis3Cache.set(key, r);
    }
    return r;
}
// Percorre os pixels (tamanho 1/pxm m) em volta da câmera e chama f(px, py) nos que ela enxerga
// filtro: 'fora' = só fora da laje (o que cai no chão do térreo); 'dentro' = só em cima da laje
function _cfVisPixels(c, V, pxm, f, filtro) {
    const x0 = Math.floor((c.x - V.alc) * pxm), x1 = Math.ceil((c.x + V.alc) * pxm);
    const y0 = Math.floor((c.y - V.alc) * pxm), y1 = Math.ceil((c.y + V.alc) * pxm);
    const ini = (c.dir || 0) - V.ab / 2;
    for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
        const dx = (px + 0.5) / pxm - c.x, dy = (py + 0.5) / pxm - c.y, d = Math.hypot(dx, dy);
        if (d > V.alc || d < V.k0 * V.P) continue;
        const rel = ((Math.atan2(dx, -dy) * 180 / Math.PI - ini) % 360 + 360) % 360;
        if (rel > V.ab) continue;
        const i = Math.round(rel / V.ab * V.n), k = Math.min(V.K - 1, Math.round(d / V.P));
        if (!V.flags[i * V.K + k]) continue;
        if (filtro && V.F) {
            const gi = Math.floor((px + 0.5) / pxm / V.P), gj = Math.floor((py + 0.5) / pxm / V.P);
            const sob = gi >= 0 && gj >= 0 && gi < V.cols && gj < V.rows && V.F[gj * V.cols + gi];
            if ((filtro === 'fora') === !!sob) continue;
        }
        f(px, py, i * V.K + k);
    }
}
function _cfVisImg(a, c, cor, filtro) {
    const V = _cfVis3(a, c); if (!V) return null;
    const pxm = Math.min(1 / V.P, 500 / (2 * V.alc));
    const key = V.key + ':' + [c.x, c.y, c.dir || 0, c.ab, c.alc, _cfAltCam(a, c), cor, JSON.stringify(c.lim || null), _mpPisoDe(c), filtro || ''].join(',') + ':' + (_cfGrades3[a.id] || {}).key?.length;
    let u = _cfVisImgs.get(key); if (u) return u;
    const x0 = Math.floor((c.x - V.alc) * pxm), y0 = Math.floor((c.y - V.alc) * pxm);
    const w = Math.ceil((c.x + V.alc) * pxm) - x0, hh = Math.ceil((c.y + V.alc) * pxm) - y0;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
    const ctx = cv.getContext('2d'), im = ctx.createImageData(w, hh), d = im.data;
    const rgb = [1, 3, 5].map(k => parseInt(cor.slice(k, k + 2), 16));
    _cfVisPixels(c, V, pxm, (px, py) => { const k = ((py - y0) * w + (px - x0)) * 4; d[k] = rgb[0]; d[k + 1] = rgb[1]; d[k + 2] = rgb[2]; d[k + 3] = 72; }, filtro);
    ctx.putImageData(im, 0, 0);
    u = { url: cv.toDataURL(), x: x0 / pxm, y: y0 / pxm, w: w / pxm, h: hh / pxm };
    if (_cfVisImgs.size > 200) _cfVisImgs.clear();
    _cfVisImgs.set(key, u);
    return u;
}
// ── Pontes e pórticos em movimento ──────────────────────────────────────────
// Curso de um móvel que corre em trilhos: direção (ux, uy) e quanto anda para cada lado (u0..u1)
// a partir da posição atual, juntando os trimos colineares dos dois trilhos do vão.
function _cfCurso(a, m) {
    const md = _mpModelo(a, m.m); if (!md || !md.trilho || m.livre) return null;
    const ts = _mpTrilhos(a); if (!ts.length) return null;
    const r = (m.rot || 0) * Math.PI / 180, ux = Math.sin(r), uy = -Math.cos(r);
    const meio = _mpTamMovel(a, m).w / 2;
    const lados = { '1': [], '-1': [] };
    ts.forEach(t => {
        const L = Math.hypot(t.x2 - t.x1, t.y2 - t.y1); if (L < 0.5) return;
        if (Math.abs(((t.x2 - t.x1) * uy - (t.y2 - t.y1) * ux) / L) > 0.03) return;   // não paralelo
        const dist = (t.x1 - m.x) * uy * -1 + (t.y1 - m.y) * ux;   // lado do trilho (ao longo da viga)
        if (Math.abs(Math.abs(dist) - meio) > 1.5) return;
        const p1 = (t.x1 - m.x) * ux + (t.y1 - m.y) * uy, p2 = (t.x2 - m.x) * ux + (t.y2 - m.y) * uy;
        lados[dist >= 0 ? '1' : '-1'].push([Math.min(p1, p2), Math.max(p1, p2)]);
    });
    const faixa = lista => {
        if (!lista.length) return null;
        lista.sort((x, y) => x[0] - y[0]);
        const jun = [lista[0].slice()];
        lista.slice(1).forEach(s => { const u = jun[jun.length - 1]; if (s[0] <= u[1] + 2) u[1] = Math.max(u[1], s[1]); else jun.push(s.slice()); });
        return jun.find(s => s[0] <= 1 && s[1] >= -1) || null;
    };
    const f1 = faixa(lados['1']), f2 = faixa(lados['-1']); if (!f1 || !f2) return null;
    const u0 = Math.max(f1[0], f2[0]), u1 = Math.min(f1[1], f2[1]);
    return u1 > u0 ? { ux, uy, u0, u1 } : null;
}
function _cfTemCursos(a) { return !!a && _mpAlturas(a) && (a.moveis || []).some(m => _mpPisoDe(m) === 't' && _cfCurso(a, m)); }
// Área (m²) dos pontos marcados (cada ponto do raio vale um setor de anel)
function _cfArea(V, flags, tira) {
    const dt = V.ab * Math.PI / 180 / V.n; let s = 0;
    for (let i = 0; i <= V.n; i++) for (let k = V.k0; k < V.K; k++) {
        const q = i * V.K + k; if (flags[q] && !(tira && tira[q])) s += k * V.P * V.P * dt;
    }
    return s;
}
// Varredura: cada ponte/pórtico percorre o curso; "perda" = o que a câmera vê sem eles e deixa
// de ver em alguma posição. Base (V0) = visão sem as pontes/pórticos que correm em trilhos.
function _cfVarredura(a, c, h) {
    if (!_mpAlturas(a)) return null;
    const movs = (a.moveis || []).filter(m => _mpPisoDe(m) === 't' && _cfCurso(a, m));
    if (!movs.length) return null;
    const V0 = _cfVis3(a, c, { semTrilho: true, h }); if (!V0) return null;
    const key = V0.key + '|' + movs.map(m => [m.id, m.m, m.x, m.y, m.rot, m.sx, m.sy, m.alt, m.base].join(',')).join(';');
    const hit = _cfVarCache.get(key); if (hit) return hit;
    const sup = _mpPisoDe(c) === 'sup' && _mpTemPisos(a);
    const G = sup ? _cfGrade3s(a, 'T') : _cfGrade3(a, 'T');
    const perda = new Uint8Array(V0.flags.length), porMovel = {};
    const total = _cfArea(V0, V0.flags), alc = V0.alc, passo = Math.max(CF_VAR_PASSO, G.passo);
    movs.forEach(m => {
        const cu = _cfCurso(a, m), tm = _mpTamMovel(a, m);
        const r = (m.rot || 0) * Math.PI / 180, dx = c.x - m.x, dy = c.y - m.y;
        const ponta = Math.abs(dx * Math.cos(r) + dy * Math.sin(r)) - tm.w / 2;   // além da ponta da viga
        if (ponta > alc) return;
        const uc = dx * cu.ux + dy * cu.uy, R = alc + tm.h / 2 + 1;
        const ua = Math.max(cu.u0, uc - R), ub = Math.min(cu.u1, uc + R); if (ub < ua) return;
        const obs0 = _cfObstaculos3(Object.assign({}, a, { moveis: [m] }), 't');
        const nome = (_mpModelo(a, m.m) || {}).label || 'Ponte/pórtico';
        let pior = { p: 0, u: 0 };
        for (let u = ua; u <= ub + 1e-9; u += passo) {
            const ex = new Map();
            obs0.forEach(o => _cfPintarRet(G, Object.assign({}, o, { x: o.x + cu.ux * u, y: o.y + cu.uy * u }), k => {
                if (sup && G.F && G.F[k]) return;
                const e = ex.get(k) || { t: 0, eb: 0, et: 0 };
                if (o.base > 0.01) { e.eb = e.et > 0 ? Math.min(e.eb, o.base) : o.base; e.et = Math.max(e.et, o.top); }
                else e.t = Math.max(e.t, o.top);
                ex.set(k, e);
            }));
            const Vp = _cfVis3(a, c, { semTrilho: true, h, extra: ex });
            const dt = V0.ab * Math.PI / 180 / V0.n; let p = 0;
            for (let q = 0; q < perda.length; q++) if (V0.flags[q] && !Vp.flags[q]) { perda[q] = 1; p += (q % V0.K) * V0.P * V0.P * dt; }
            if (p > pior.p) pior = { p, u };
        }
        porMovel[m.id] = { nome, frac: total ? pior.p / total : 0, u: pior.u };
    });
    const perdida = _cfArea(V0, perda);
    const res = { key, V0, perda, total, perdida, porMovel, pior: Math.max(0, ...Object.values(porMovel).map(x => x.frac)) };
    if (_cfVarCache.size > 300) _cfVarCache.clear();
    _cfVarCache.set(key, res);
    return res;
}
// Imagens da visão com varredura: o que sempre vê (cor) e a máscara do que se perde (hachura)
function _cfVarImgs(a, c, cor, filtro, vr) {
    const V = vr.V0, pxm = Math.min(1 / V.P, 500 / (2 * V.alc));
    const key = 'V|' + vr.key + '|' + cor + '|' + (filtro || '');
    let u = _cfVisImgs.get(key); if (u) return u;
    const x0 = Math.floor((c.x - V.alc) * pxm), y0 = Math.floor((c.y - V.alc) * pxm);
    const w = Math.ceil((c.x + V.alc) * pxm) - x0, hh = Math.ceil((c.y + V.alc) * pxm) - y0;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
    const mk = document.createElement('canvas'); mk.width = w; mk.height = hh;
    const ctx = cv.getContext('2d'), im = ctx.createImageData(w, hh), dd = im.data;
    const mctx = mk.getContext('2d'), mim = mctx.createImageData(w, hh), md = mim.data;
    const rgb = [1, 3, 5].map(k => parseInt(cor.slice(k, k + 2), 16));
    let temPerda = false;
    _cfVisPixels(c, V, pxm, (px, py, q) => {
        const k = ((py - y0) * w + (px - x0)) * 4;
        dd[k] = rgb[0]; dd[k + 1] = rgb[1]; dd[k + 2] = rgb[2];
        if (vr.perda[q]) { dd[k + 3] = 26; md[k] = md[k + 1] = md[k + 2] = md[k + 3] = 255; temPerda = true; }
        else dd[k + 3] = 72;
    }, filtro);
    ctx.putImageData(im, 0, 0); mctx.putImageData(mim, 0, 0);
    u = { url: cv.toDataURL(), perda: temPerda ? mk.toDataURL() : '', x: x0 / pxm, y: y0 / pxm, w: w / pxm, h: hh / pxm };
    if (_cfVisImgs.size > 200) _cfVisImgs.clear();
    _cfVisImgs.set(key, u);
    return u;
}
// Pontes/pórticos cuja faixa de altura (viga) pega a câmera e que passam ao alcance dela
function _cfConflitos(a, c, h) {
    if (!_mpAlturas(a)) return [];
    h = h != null ? h : _cfAltCam(a, c);
    const sup = _mpPisoDe(c) === 'sup' && _mpTemPisos(a);
    const hAbs = h + (sup ? ((_mpLajes(a)[0] || {}).laje || 0) : 0);
    const alc = Math.max(0.5, c.alc || 10), out = [];
    (a.moveis || []).forEach(m => {
        if (_mpPisoDe(m) !== 't') return;
        const md = _mpModelo(a, m.m); if (!md || !md.trilho) return;
        const base = m.base != null ? m.base : (md.base || 0), top = m.alt != null ? m.alt : _mpAltModelo(a, m.m);
        if (!(top > base) || hAbs < base - CF_CONF_MARGEM || hAbs > top + CF_CONF_MARGEM) return;
        const tm = _mpTamMovel(a, m), cu = _cfCurso(a, m), r = (m.rot || 0) * Math.PI / 180;
        const dx = c.x - m.x, dy = c.y - m.y;
        const ponta = Math.max(0, Math.abs(dx * Math.cos(r) + dy * Math.sin(r)) - tm.w / 2);
        const u = dx * Math.sin(r) - dy * Math.cos(r);
        const fora = cu ? Math.max(cu.u0 - u, u - cu.u1, 0) : Math.max(Math.abs(u) - tm.h / 2, 0);
        if (Math.hypot(ponta, fora) > alc) return;
        out.push({ id: m.id, nome: md.label || 'Ponte/pórtico', base, top });
    });
    return out;
}
// Conflito que vale alerta: na faixa da viga e, com varredura, tirando pelo menos 2% da visão
function _cfAlertas(a, c, vr) {
    return _cfConflitos(a, c).filter(k => !vr || !vr.porMovel[k.id] || vr.porMovel[k.id].frac >= 0.02 || !_cfCurso(a, (a.moveis || []).find(m => m.id === k.id) || {}));
}
function _cfNum(v, cd) { return String(Math.round(v * Math.pow(10, cd || 0)) / Math.pow(10, cd || 0)).replace('.', ','); }
function _cfFaixaTxt(k) { return `${_cfNum(k.base, 1)}–${_cfNum(k.top, 1)} m`; }
// Análise de altura: área que a câmera sempre vê (descontando as pontes passando) de 3 a 12 m
function _cfAnaliseChave(a, c) {
    const G = _cfGrade3(a);
    return JSON.stringify([c.x, c.y, c.dir || 0, c.ab, c.alc, c.inc, c.h, c.lim || null, _mpPisoDe(c), G ? G.key.length : 0,
        (a.moveis || []).filter(m => (_mpModelo(a, m.m) || {}).trilho).map(m => [m.x, m.y, m.rot, m.sx, m.alt, m.base])]);
}
function _cfAnalisar(camId) {
    const a = (_mpEdit && _mpDraft) ? _mpDraft : _mpAndar(); if (!a) return;
    const c = (a.cameras || []).find(x => x.camId === camId); if (!c) return;
    const atual = _cfAltCam(a, c);
    const alts = [...new Set(CF_ALT_TESTE.concat([atual]))].sort((x, y) => x - y);
    const linhas = alts.map(h => {
        const vr = _cfVarredura(a, c, h);
        const V = vr ? vr.V0 : _cfVis3(a, c, { h });
        const total = vr ? vr.total : (V ? _cfArea(V, V.flags) : 0);
        const perde = vr ? vr.perdida : 0;
        return { h, vista: Math.max(0, total - perde), perde, conf: _cfConflitos(a, c, h).length > 0, atual: h === atual };
    });
    const cand = linhas.filter(l => !l.conf).length ? linhas.filter(l => !l.conf) : linhas;
    // entre as que veem quase o máximo (97%), a mais perto da altura atual
    const max = Math.max(0, ...cand.map(l => l.vista));
    const melhor = cand.filter(l => l.vista >= max * 0.97).sort((x, y) => Math.abs(x.h - atual) - Math.abs(y.h - atual) || y.vista - x.vista)[0];
    _cfAnalise = { camId, chave: _cfAnaliseChave(a, c), linhas, melhor: melhor ? melhor.h : null };
    _mpRenderPainel();
}
function _cfUsarAltura(h) { _cfAnalise = null; _mpSetProp('h', h); }
function _cfSetVarrer(v) {
    _cfVarrer = !!v;
    try { localStorage.setItem('infra-cftv-varrer', _cfVarrer ? '1' : '0'); } catch (e) { }
    _mpRenderPainel(); _mpRender();
}
// Bloco de altura/inclinação do painel da câmera (cálculo com altura)
function _cfPainelAltura(a, c) {
    const h = _cfAltCam(a, c), vf = _cfVfov(c), inc = _cfInc(a, c);
    const fx = _cfAlcanceVert(h, inc, vf, Math.max(0.5, c.alc || 10));
    const vr = _cfVarredura(a, c), confs = _cfConflitos(a, c);
    let s = `<label class="infra-lbl">Inclinação (°) <span class="infra-lbl-opt">(para baixo)</span></label>
      <input class="infra-inp infra-mono" type="number" step="1" min="0" max="90" value="${c.inc != null ? c.inc : ''}" placeholder="auto ${Math.round(_cfIncAuto(a, c))}" onchange="_mpSetProp('inc', this.value)">
      <div class="mp-kv"><span>Campo vertical</span><b>${Math.round(vf)}°</b></div>
      ${fx ? `<div class="mp-kv"><span>Vê uma pessoa</span><b>${fx.ini >= fx.fim ? 'fora da imagem' : 'de ' + _cfNum(fx.ini, 1) + ' a ' + _cfNum(fx.fim, 1) + ' m'}</b></div>` : ''}`;
    confs.forEach(k => { s += `<div class="cf-aviso cf-conf-aviso">Na faixa da ${_infraEsc(k.nome.toLowerCase())} (${_cfFaixaTxt(k)}): quando ela passa, tampa a visão.</div>`; });
    if (vr) {
        s += `<label class="mp-chk"><input type="checkbox" ${_cfVarrer ? 'checked' : ''} onchange="_cfSetVarrer(this.checked)"> Pontes e pórticos em movimento <i class="cf-perda-ic"></i></label>
          <div class="mp-kv"><span>Perde quando passam</span><b>${vr.perdida >= 0.5 ? Math.round(vr.perdida) + ' m² · até ' + Math.round(vr.pior * 100) + '% de uma vez' : 'nada'}</b></div>`;
    }
    s += `<div class="mp-sec">Altura ideal</div>`;
    const an = _cfAnalise && _cfAnalise.camId === c.camId && _cfAnalise.chave === _cfAnaliseChave(a, c) ? _cfAnalise : null;
    if (!an) return s + `<div class="mp-acts"><button type="button" class="btn-secondary" onclick="_cfAnalisar('${c.camId}')">Analisar alturas</button></div>
      <div class="mp-dica">Compara de 3 a 12 m quanto a câmera sempre vê${vr ? ', descontando as pontes e pórticos passando' : ''}.</div>`;
    s += `<div class="cf-alt-tab"><div class="cf-alt-row cab"><span>Altura</span><span>Sempre vê</span><span>Perde</span></div>` +
        an.linhas.map(l => `<div class="cf-alt-row ${l.atual ? 'atual' : ''} ${l.h === an.melhor ? 'melhor' : ''} ${l.conf ? 'conf' : ''}" ${_mpEdit && !l.atual ? `onclick="_cfUsarAltura(${l.h})" title="Usar ${_cfNum(l.h, 1)} m"` : ''}>
          <span>${_cfNum(l.h, 1)} m${l.conf ? ' <i class="cf-conf-ic" title="Na faixa de uma ponte/pórtico"></i>' : ''}</span><span>${Math.round(l.vista)} m²</span><span>${l.perde >= 0.5 ? Math.round(l.perde) + ' m²' : '—'}</span></div>`).join('') + `</div>`;
    const mel = an.linhas.find(l => l.h === an.melhor);
    if (mel) s += `<div class="mp-dica">Sugerido: <b>${_cfNum(mel.h, 1)} m</b>${mel.atual ? ' (a altura atual)' : ''}. ${_mpEdit ? 'Clique numa linha para usar a altura.' : ''} Alturas com <i class="cf-conf-ic"></i> ficam na faixa de uma ponte ou pórtico.</div>`;
    return s;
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
    const piso = _mpPisoAtual(a);
    const salas = (a.salas || []).filter(sl => (sl.pts || []).length >= 3 && _mpPisoDe(sl) === piso);
    const cams = (a.cameras || []).filter(c => CF_COBRE.includes(_cfStatusDe(c.camId).key));
    const alt = _mpAlturas(a), G = alt ? _cfGrade3(a) : _cfGrade(a);
    const key = [a.id, piso, alt ? 'A' + (a.altCam || '') : '', G ? G.key.length + ':' + G.key.slice(-40) : '-', JSON.stringify(cams), JSON.stringify(salas.map(s => [s.id, s.pts, s.nivel])),
        cams.map(c => _cfStatusDe(c.camId).key).join(',')].join('|');
    if (_cfCobCache.key === key) return _cfCobCache;
    const PXM = Math.min(CF_COB_PXM, G && G.passo ? 1 / G.passo : CF_COB_PXM);
    const im = _mpImg(a), W = Math.ceil((im.w || a.largura || 30) * PXM), H = Math.ceil((im.h || a.altura || 20) * PXM);
    const tela = () => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; return cv; };
    // 1) o que as câmeras enxergam
    const VIS = new Uint8Array(W * H);
    if (alt) {
        const pisos = _mpTemPisos(a);
        cams.forEach(c => {
            const cs = _mpPisoDe(c) === 'sup';
            // térreo: câmeras do térreo + o que as de cima veem fora da laje; superior: só o que as de cima veem na laje
            if (pisos && piso === 'sup' && !cs) return;
            const filtro = !pisos ? null : (piso === 'sup' ? 'dentro' : (cs ? 'fora' : null));
            const V = _cfVis3(a, c); if (V) _cfVisPixels(c, V, PXM, (px, py) => { if (px >= 0 && py >= 0 && px < W && py < H) VIS[py * W + px] = 1; }, filtro);
        });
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
// Câmeras do andar na faixa de uma ponte/pórtico
function _cfPainelConflitos(a) {
    if (!_mpAlturas(a)) return '';
    const lista = (a.cameras || []).map(c => ({ c, al: _cfAlertas(a, c, _cfVarredura(a, c)) })).filter(x => x.al.length);
    if (!lista.length) return '';
    return `<div class="cf-aviso cf-conf-aviso">${lista.length} câmera${lista.length === 1 ? '' : 's'} na faixa de pontes/pórticos:</div>` +
        lista.map(x => `<div class="mp-eq-row cf-row" style="--cat:#f97316;" onclick="_cfIrCam('${x.c.camId}')"><span class="mp-eq-ico"><i class="cf-conf-ic"></i></span>
          <span class="mp-eq-nome">${_infraEsc(_cfNome(x.c.camId))}<small>${String(_cfAltCam(a, x.c)).replace('.', ',')} m · ${x.al.map(k => _infraEsc(k.nome.toLowerCase()) + ' ' + _cfFaixaTxt(k)).join(', ')}</small></span></div>`).join('');
}
function _cfPainelCobertura(a) {
    const temSalas = (a.salas || []).some(sl => (sl.pts || []).length >= 3);
    let h = `<div class="mp-sec">Cobertura · ${_infraEsc(a.nome || '')}${_mpTemPisos(a) ? (_mpPisoAtual(a) === 'sup' ? ' · piso superior' : ' · térreo') : ''}</div>
      <label class="mp-chk"><input type="checkbox" ${_cfSemCob ? 'checked' : ''} onchange="_cfSemCob=this.checked;_mpRender()"> Tracejar áreas sem câmera <i class="cf-hachura-ic"></i></label>
      ${_cfTemCursos(a) ? `<label class="mp-chk"><input type="checkbox" ${_cfVarrer ? 'checked' : ''} onchange="_cfSetVarrer(this.checked)"> Pontes e pórticos em movimento <i class="cf-perda-ic"></i></label>` : ''}
      ${_cfPainelConflitos(a)}`;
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
    let cones = semCob, marcas = '', perdas = '';
    const rk = (!_mpEdit && _mpModo === 'cftv' && _cfRackSel) ? (a.moveis || []).find(m => m.m === 'lib:rack' && m.rack === _cfRackSel) : null;
    const doRack = new Set(rk ? _cfCams.filter(c => _cfRackDe(c) === _cfRackSel).map(c => c.id) : []);
    const rpx = Math.max(7, Math.min(16, 0.22 / s)), sc = s * rpx / 12;
    const pisos = _mpTemPisos(a), pisoA = _mpPisoAtual(a);
    cams.forEach(c => {
        const stt = _cfStatusDe(c.camId), st = CF_STATUS[stt.key];
        const sel = _mpEdit && _mpSel.some(x => x.k === 'camera' && x.id === c.camId);
        const cs = _mpPisoDe(c) === 'sup', doPiso = !pisos || (cs ? pisoA === 'sup' : pisoA === 't');
        // no Superior, as câmeras do térreo não mostram visão; no Térreo, as de cima mostram só o que cai no chão
        const mostraVis = !pisos || doPiso || (cs && pisoA === 't');
        let pts = _cfCone(a, c);
        const filtroV = pisos && cs && pisoA === 't' ? 'fora' : null;
        const vr = _mpAlturas(a) ? _cfVarredura(a, c) : null, varre = vr && _cfVarrer;
        const alertas = _mpAlturas(a) ? _cfAlertas(a, c, vr) : [];
        if (varre) pts = vr.V0.pts;
        if (_mpAlturas(a) && mostraVis) {
            if (varre) {
                const vv = _cfVarImgs(a, c, st.cor, filtroV, vr);
                cones += `<image class="cf-vis" href="${vv.url}" x="${vv.x}" y="${vv.y}" width="${vv.w}" height="${vv.h}" preserveAspectRatio="none"/>`;
                if (vv.perda) {
                    const mid = 'cf-pm-' + String(c.camId).replace(/[^\w-]/g, '_');
                    perdas += `<mask id="${mid}" maskUnits="userSpaceOnUse" x="${vv.x}" y="${vv.y}" width="${vv.w}" height="${vv.h}"><image href="${vv.perda}" x="${vv.x}" y="${vv.y}" width="${vv.w}" height="${vv.h}" preserveAspectRatio="none"/></mask>
                      <rect class="cf-perda" x="${vv.x}" y="${vv.y}" width="${vv.w}" height="${vv.h}" fill="url(#cf-hachura-perda)" mask="url(#${mid})"/>`;
                }
            } else {
                const vi = _cfVisImg(a, c, st.cor, filtroV);
                if (vi) cones += `<image class="cf-vis" href="${vi.url}" x="${vi.x}" y="${vi.y}" width="${vi.w}" height="${vi.h}" preserveAspectRatio="none"/>`;
            }
        }
        if (doPiso) cones += `<polygon class="cf-cone ${_mpAlturas(a) ? 'cf-cone3' : ''} ${sel ? 'sel' : ''}" style="--cf:${st.cor}" points="${pts.map(p => p[0].toFixed(3) + ',' + p[1].toFixed(3)).join(' ')}" stroke-width="${1.2 * s}"/>`;
        if (rk && doRack.has(c.camId)) cones += `<line class="cf-rack-lig" x1="${rk.x}" y1="${rk.y}" x2="${c.x}" y2="${c.y}" stroke-width="${2 * s}" stroke-dasharray="${6 * s} ${4 * s}"/>`;
        const foco = (_cfFoco === c.camId || (rk && doRack.has(c.camId))) ? '<circle r="22" class="mp-foco"/>' : '';
        const nome = _cfNome(c.camId);
        marcas += `<g class="cf-cam ${sel ? 'sel' : ''} ${cs && pisos ? 'cf-sup' : ''} ${doPiso ? '' : (_mpEdit ? 'outro-piso' : 'cf-outro')}" data-k="camera" data-id="${c.camId}" transform="translate(${c.x} ${c.y}) scale(${sc})" style="--cf:${st.cor}">
          ${foco}<line class="cf-cam-dir" x1="0" y1="0" x2="${Math.sin((c.dir || 0) * Math.PI / 180) * 19}" y2="${-Math.cos((c.dir || 0) * Math.PI / 180) * 19}"/>
          <circle class="cf-cam-base" r="12"/>
          <g transform="translate(-7 -7) scale(0.5833)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${CF_ICONE}</g>
          ${rpx >= 9 ? `<text y="26" font-size="10" style="stroke-width:3px">${_infraEsc(nome)}</text>` : ''}
          ${alertas.length ? `<g class="cf-conf" transform="translate(10 -15)"><path class="cf-conf-tri" d="M0 -6.5L7 5.5H-7Z"/><path class="cf-conf-ex" d="M0 -2.6V1.4M0 3.4V3.5"/></g>` : ''}
          <title>${_infraEsc(nome)} · ${st.label}${alertas.length ? ' · na faixa da ' + alertas.map(k => k.nome.toLowerCase()).join(', ') : ''}</title></g>`;
    });
    if (perdas) {
        const p = Math.max(0.3, 9 * s), e = p / 4.5;
        perdas = `<defs><pattern id="cf-hachura-perda" patternUnits="userSpaceOnUse" width="${p}" height="${p}" patternTransform="rotate(-45)">
            <line x1="0" y1="0" x2="0" y2="${p}" stroke="#ea580c" stroke-width="${e}" stroke-opacity="0.9"/></pattern></defs>` + perdas;
    }
    return cones + perdas + marcas;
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
    _mpDraft.cameras.push(_mpMarcarPiso(_mpDraft, { camId, x: _mpR(p.x, 2), y: _mpR(p.y, 2), dir: 0, lente: L.key, ab: L.ab, alc: L.alc }));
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
      <input class="infra-inp infra-mono" type="number" step="0.1" min="0.5" max="40" value="${c.h != null ? c.h : ''}" placeholder="padrão ${String(a.altCam || CF_ALT_CAM).replace('.', ',')}" onchange="_mpSetProp('h', this.value)">
      ${_cfPainelAltura(a, c)}` : ''}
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
    else if (campo === 'inc') { const n = _mpNumOpc(v, 0, 90); if (n === null) delete c.inc; else if (n !== undefined) c.inc = Math.round(n); }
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
    if (_mpTemPisos(p.andar)) { _mpPiso = _mpPisoDe(p.c); _mpRenderTopo(); _mpRenderPainel(); }
    _cfFoco = camId; _mpRender();
    setTimeout(() => { if (_cfFoco === camId) { _cfFoco = null; _mpRender(); } }, 4000);
}
function _cfPopPontes(a, c) {
    if (!_mpAlturas(a)) return '';
    const vr = _cfVarredura(a, c), al = _cfAlertas(a, c, vr);
    let s = vr && vr.perdida >= 0.5 ? `<div class="mp-kv"><span>Pontes passando</span><b>perde ${Math.round(vr.perdida)} m² · até ${Math.round(vr.pior * 100)}%</b></div>` : '';
    al.forEach(k => { s += `<div class="cf-aviso cf-conf-aviso">Na faixa da ${_infraEsc(k.nome.toLowerCase())} (${_cfFaixaTxt(k)}).</div>`; });
    return s;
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
      ${_mpAlturas(a) ? `<div class="mp-kv"><span>Altura</span><b>${String(_cfAltCam(a, c)).replace('.', ',')} m${c.h == null ? ' (padrão)' : ''}${_mpPisoDe(c) === 'sup' ? ' acima do piso superior' : ''}</b></div>` : ''}
      ${_mpAlturas(a) ? `<div class="mp-kv"><span>Inclinação</span><b>${Math.round(_cfInc(a, c))}°${c.inc == null ? ' (auto)' : ''}</b></div>` : ''}
      ${_mpPisoDe(c) === 'sup' ? '<div class="mp-kv"><span>Piso</span><b>Superior</b></div>' : ''}
      ${_cfPopPontes(a, c)}
      <div class="mp-kv"><span>Relatório</span><b>${_cfRel ? _cfDataRel() : 'nenhum'}</b></div>
      ${dias > 0 ? `<div class="cf-aviso">Relatório ${_cfIdadeTxt(dias)}: o status pode ter mudado.</div>` : ''}`;
    pop.style.display = 'block';
    const r = cv.getBoundingClientRect();
    let x = ev ? ev.clientX - r.left + 14 : r.width / 2, y = ev ? ev.clientY - r.top + 14 : r.height / 2;
    x = Math.min(x, r.width - pop.offsetWidth - 10); y = Math.min(y, r.height - pop.offsetHeight - 10);
    pop.style.left = Math.max(10, x) + 'px'; pop.style.top = Math.max(10, y) + 'px';
}
