// ===== INVENTÁRIO — NOTAS FISCAIS DOS ATIVOS =====
// As notas ficam no próprio Firestore (sem Firebase Storage):
//  - ativos_nf/{id}: dados da nota + lista dos arquivos (sem o conteúdo)
//  - ativos_nf/{id}/partes/{arq}-{i}: cada arquivo cortado em pedaços (Blob) de até ~900 KB
// Uma nota pode ter vários ativos (ativoIds) e até 3 arquivos (ex.: DANFE em PDF + XML).
// O conteúdo só é baixado ao abrir ou baixar o arquivo.

const NF_PARTE = 900 * 1024;            // cada documento do Firestore aceita até 1 MB
const NF_MAX_ARQ = 5 * 1024 * 1024;     // até 5 MB por arquivo
const NF_MAX_ARQS = 3;                  // até 3 arquivos por nota
const NF_VENCE_DIAS = 60;               // garantia "vence em breve"
const NF_PER_PAGE = 12;
const NF_MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', xml: 'application/xml' };

let _nfs = [];
let _nfBusca = '';
let _nfFiltro = '';
let _nfPage = 1;
let _nfForm = null;       // { id, ativoIds, arquivos (existentes), novos, removidos, dirty }
let _nfVendo = null;      // nota aberta no visualizador
const _nfUrls = new Map(); // arquivo -> URL do Blob (liberadas ao fechar o visualizador)

const NF_ICO = {
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
  pdf: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  img: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><circle cx="10" cy="12" r="2"/><path d="m20 17-1.296-1.296a2.41 2.41 0 0 0-3.408 0L9 22"/>',
  xml: '<path d="M10 12.5 8 15l2 2.5"/><path d="m14 12.5 2 2.5-2 2.5"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/>',
  clip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  monitor: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
};
function _nfIco(k, t) {
  t = t || 14;
  return `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0">${NF_ICO[k] || ''}</svg>`;
}

// ── Utilitários ────────────────────────────────────────────────────────────
function _nfEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function _nfPodeGerir() { return !!(currentUser && (currentUser.isAdmin || currentUser.isSuperAdmin || currentUser.role === 'attendant')); }
function _nfTipo(nome) {
  const ext = String(nome || '').toLowerCase().split('.').pop();
  if (ext === 'pdf') return 'pdf';
  if (ext === 'jpg' || ext === 'jpeg') return 'jpg';
  if (ext === 'png') return 'png';
  if (ext === 'xml') return 'xml';
  return null;
}
function _nfIcoTipo(tipo) { return tipo === 'pdf' ? 'pdf' : (tipo === 'xml' ? 'xml' : 'img'); }
function _nfTam(b) {
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return Math.round(b / 1024) + ' KB';
  return (b / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';
}
function _nfPad(n) { return String(n).padStart(2, '0'); }
function _nfHoje() { const t = new Date(); return t.getFullYear() + '-' + _nfPad(t.getMonth() + 1) + '-' + _nfPad(t.getDate()); }
function _nfData(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; }
function _nfDiasAte(iso) { return Math.round((Date.parse(iso + 'T00:00:00') - Date.parse(_nfHoje() + 'T00:00:00')) / 86400000); }
function _nfMaisMeses(iso, m) {
  const [y, mo, d] = iso.split('-').map(Number);
  const dt = new Date(y, mo - 1 + m, d);
  return dt.getFullYear() + '-' + _nfPad(dt.getMonth() + 1) + '-' + _nfPad(dt.getDate());
}
function _nfValor(v) { return v == null || v === '' ? '' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
// "1.234,56" / "1234.56" / "R$ 10" → número; vazio → null; inválido → NaN
function _nfParseValor(s) {
  s = String(s || '').replace(/R\$|\s/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
}
function _nfIdArq() { return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

// Situação da garantia: sem / vigente / vence (até 60 dias) / vencida
function _nfGarantia(nf) {
  if (!nf || !nf.garantiaAte) return { k: 'sem', txt: 'Sem garantia' };
  const d = _nfDiasAte(nf.garantiaAte);
  if (d < 0) return { k: 'vencida', txt: 'Garantia vencida' };
  if (d <= NF_VENCE_DIAS) return { k: 'vence', txt: d === 0 ? 'Garantia vence hoje' : `Garantia vence em ${d} dia${d === 1 ? '' : 's'}` };
  return { k: 'vigente', txt: 'Garantia até ' + _nfData(nf.garantiaAte) };
}
function _nfSelo(nf, curto) {
  const g = _nfGarantia(nf);
  if (g.k === 'sem' && curto) return '';
  const txt = curto ? ({ vigente: 'Garantia', vence: 'Vence em breve', vencida: 'Vencida' }[g.k]) : g.txt;
  return `<span class="nf-selo ${g.k}" title="${_nfEsc(g.txt)}">${_nfIco('shield', 11)}${_nfEsc(txt)}</span>`;
}

function _nfAtivo(id) { return (typeof _ativos !== 'undefined' ? _ativos : []).find(a => a.id === id); }
function _nfNomeAtivo(a) { return a ? (a.nomeAmigavel || a.nome || 'Ativo') + (a.patrimonio ? ' · ' + a.patrimonio : '') : 'Ativo removido'; }
function _nfsDoAtivo(id) { return _nfs.filter(n => (n.ativoIds || []).includes(id)); }

// ── Dados ──────────────────────────────────────────────────────────────────
async function _nfCarregar() {
  try {
    const snap = await db.collection('ativos_nf').get();
    _nfs = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.dataCompra || '').localeCompare(a.dataCompra || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (e) {
    console.error('[Inventário] Erro ao carregar notas fiscais:', e);
  }
}

// Monta o arquivo a partir das partes (ordem pelo índice)
async function _nfBaixarBlob(nf, a) {
  const snap = await db.collection('ativos_nf').doc(nf.id).collection('partes').where('arq', '==', a.id).get();
  const partes = snap.docs.map(d => d.data()).filter(p => p.arq === a.id).sort((x, y) => x.i - y.i);
  if (partes.length < (a.partes || 1)) throw new Error('arquivo incompleto');
  return new Blob(partes.map(p => p.dados.toUint8Array()), { type: a.mime || NF_MIME[a.tipo] || 'application/octet-stream' });
}
async function _nfUrl(nf, a) {
  const k = nf.id + '/' + a.id;
  if (_nfUrls.has(k)) return _nfUrls.get(k);
  const url = URL.createObjectURL(await _nfBaixarBlob(nf, a));
  _nfUrls.set(k, url);
  return url;
}
async function _nfApagarPartes(ref, arqs) {
  for (const a of arqs) {
    const b = db.batch();
    for (let i = 0; i < (a.partes || 1); i++) b.delete(ref.collection('partes').doc(a.id + '-' + i));
    await b.commit();
  }
}

// Ao excluir um ativo: a nota continua, só deixa de apontar para ele
async function _nfDesvincularAtivo(ativoId) {
  if (!_nfs.length) await _nfCarregar();
  for (const n of _nfs.filter(x => (x.ativoIds || []).includes(ativoId))) {
    n.ativoIds = n.ativoIds.filter(x => x !== ativoId);
    try { await db.collection('ativos_nf').doc(n.id).update({ ativoIds: n.ativoIds, updatedAt: new Date().toISOString() }); }
    catch (e) { console.error('[Inventário] Erro ao desvincular NF:', e); }
  }
}

// Redesenha o que estiver na tela depois de salvar/excluir
function _nfAtualizarTelas() {
  if (document.getElementById('nf-lista')) _nfRenderLista();
  if (document.getElementById('ativos-grid') && typeof changeAtivosPage === 'function') changeAtivosPage(_ativosPage);
}

// ── Card do ativo (aba Ativos) ─────────────────────────────────────────────
function _nfLinhaCard(a, canManage) {
  const lista = _nfsDoAtivo(a.id);
  const add = canManage ? `<button type="button" class="nf-card-add" onclick="event.stopPropagation();_nfAbrirForm(null,'${a.id}')" title="Anexar nota fiscal">${_nfIco('plus', 12)}${lista.length ? '' : 'Anexar NF'}</button>` : '';
  if (!lista.length) return add ? `<div class="nf-card-linha vazio">${add}</div>` : '';
  const n = lista[0];
  return `<div class="nf-card-linha">
      <button type="button" class="nf-card-nf" onclick="_nfVer('${n.id}')" title="Ver nota fiscal">
        <span class="nf-card-ico">${_nfIco('receipt', 12)}</span>
        <span class="nf-card-txt"><small>Nota fiscal</small><b>NF ${_nfEsc(n.numero)}${lista.length > 1 ? ` <em>+${lista.length - 1}</em>` : ''}</b></span>
        ${_nfSelo(n, true)}
      </button>${add}
    </div>`;
}

// ── Aba Notas Fiscais ──────────────────────────────────────────────────────
async function renderNotasFiscais() {
  const panel = document.getElementById('panel-nf');
  if (!panel) return;
  const pode = _nfPodeGerir();
  panel.innerHTML = `
    <div class="config-users-header">
      <div class="config-users-title">Notas Fiscais</div>
      <div class="nf-toolbar">
        <div class="nf-busca">${_nfIco('search', 13)}
          <input type="text" id="nf-busca" class="form-input" placeholder="Nº, fornecedor ou ativo..." value="${_nfEsc(_nfBusca)}"
            oninput="_nfBusca=this.value;_nfPage=1;_nfRenderLista()">
        </div>
        <select id="nf-filtro" class="form-input" onchange="_nfFiltro=this.value;_nfPage=1;_nfRenderLista()">
          <option value="">Todas</option>
          <option value="vigente">Garantia vigente</option>
          <option value="vence">Vence em ${NF_VENCE_DIAS} dias</option>
          <option value="vencida">Garantia vencida</option>
          <option value="sem-ativo">Sem ativo</option>
        </select>
        ${pode ? `<button class="config-new-user-btn" onclick="_nfAbrirForm()">${_nfIco('plus')} Nova NF</button>` : ''}
      </div>
    </div>
    <div id="nf-lista" class="nf-lista"><div class="nf-vazio">Carregando...</div></div>
    <div id="nf-pag" style="margin-top:0.75rem;"></div>`;
  const sel = document.getElementById('nf-filtro'); if (sel) sel.value = _nfFiltro;
  if (typeof _ativos !== 'undefined' && !_ativos.length && typeof loadAtivos === 'function') await loadAtivos(pode);
  await _nfCarregar();
  _nfRenderLista();
}

function _nfFiltradas() {
  const q = _nfBusca.trim().toLowerCase();
  return _nfs.filter(n => {
    if (_nfFiltro === 'sem-ativo') { if ((n.ativoIds || []).length) return false; }
    else if (_nfFiltro && _nfGarantia(n).k !== _nfFiltro) return false;
    if (!q) return true;
    const ativos = (n.ativoIds || []).map(id => _nfNomeAtivo(_nfAtivo(id))).join(' ');
    return [n.numero, n.fornecedor, n.obs, ativos].join(' ').toLowerCase().includes(q);
  });
}

function _nfRenderLista() {
  const el = document.getElementById('nf-lista'), pag = document.getElementById('nf-pag');
  if (!el) return;
  const pode = _nfPodeGerir(), lista = _nfFiltradas();
  const total = lista.length, paginas = Math.max(1, Math.ceil(total / NF_PER_PAGE));
  if (_nfPage > paginas) _nfPage = 1;
  if (!total) {
    el.innerHTML = `<div class="nf-vazio">${_nfIco('receipt', 30)}<span>${_nfs.length ? 'Nenhuma nota encontrada.' : 'Nenhuma nota fiscal cadastrada ainda.'}</span></div>`;
    if (pag) pag.innerHTML = '';
    return;
  }
  const ini = (_nfPage - 1) * NF_PER_PAGE;
  el.innerHTML = lista.slice(ini, ini + NF_PER_PAGE).map(n => {
    const ids = n.ativoIds || [];
    const chips = ids.slice(0, 3).map(id => `<span class="nf-chip">${_nfIco('monitor', 11)}${_nfEsc(_nfNomeAtivo(_nfAtivo(id)))}</span>`).join('') +
      (ids.length > 3 ? `<span class="nf-chip mais">+${ids.length - 3}</span>` : '');
    const arqs = (n.arquivos || []).map(a => `<button type="button" class="nf-arq" onclick="_nfVer('${n.id}','${a.id}')" title="${_nfEsc(a.nome)}">${_nfIco(_nfIcoTipo(a.tipo), 13)}<span>${_nfEsc(a.nome)}</span><small>${_nfTam(a.tamanho || 0)}</small></button>`).join('');
    return `<div class="nf-card">
        <div class="nf-card-top">
          <div style="min-width:0;">
            <div class="nf-num">NF ${_nfEsc(n.numero)}</div>
            <div class="nf-forn">${_nfEsc(n.fornecedor || 'Fornecedor não informado')}</div>
          </div>
          ${_nfSelo(n)}
        </div>
        <div class="nf-meta">
          <span><small>Compra</small>${n.dataCompra ? _nfData(n.dataCompra) : '—'}</span>
          <span><small>Valor</small>${n.valor != null ? _nfValor(n.valor) : '—'}</span>
        </div>
        <div class="nf-chips">${chips || '<span class="nf-sem">Sem ativo vinculado</span>'}</div>
        <div class="nf-arqs">${arqs || '<span class="nf-sem">Sem arquivo</span>'}</div>
        <div class="nf-acoes">
          <button type="button" class="nf-btn" onclick="_nfVer('${n.id}')">${_nfIco('eye', 13)} Ver</button>
          ${pode ? `<button type="button" class="nf-btn" onclick="_nfAbrirForm('${n.id}')">${_nfIco('pencil', 13)} Editar</button>
          <button type="button" class="nf-btn perigo" onclick="_nfExcluir('${n.id}')">${_nfIco('trash', 13)} Excluir</button>` : ''}
        </div>
      </div>`;
  }).join('');
  if (pag) {
    if (paginas <= 1) { pag.innerHTML = ''; return; }
    pag.innerHTML = `<div class="config-users-pagination">
        <span class="config-page-info">${ini + 1}–${Math.min(ini + NF_PER_PAGE, total)} de ${total} notas</span>
        <div class="config-page-btns">
          <button class="config-page-btn" onclick="_nfIrPagina(${_nfPage - 1})" ${_nfPage <= 1 ? 'disabled' : ''}>‹</button>
          ${Array.from({ length: paginas }, (_, i) => `<button class="config-page-btn ${i + 1 === _nfPage ? 'active' : ''}" onclick="_nfIrPagina(${i + 1})">${i + 1}</button>`).join('')}
          <button class="config-page-btn" onclick="_nfIrPagina(${_nfPage + 1})" ${_nfPage >= paginas ? 'disabled' : ''}>›</button>
        </div>
      </div>`;
  }
}
function _nfIrPagina(p) {
  const paginas = Math.max(1, Math.ceil(_nfFiltradas().length / NF_PER_PAGE));
  if (p < 1 || p > paginas) return;
  _nfPage = p; _nfRenderLista();
}

// ── Janela Nova / Editar NF ────────────────────────────────────────────────
function _nfModal(id, largura) {
  let ov = document.getElementById(id);
  if (!ov) {
    ov = document.createElement('div');
    ov.className = 'modal-overlay nf-modal';
    ov.id = id;
    ov.innerHTML = `<div class="modal-content" style="max-width:${largura}px;"></div>`;
    document.body.appendChild(ov);
  }
  return ov;
}

async function _nfAbrirForm(id, ativoId) {
  if (!_nfPodeGerir()) return;
  if (typeof _ativos !== 'undefined' && !_ativos.length && typeof loadAtivos === 'function') await loadAtivos(true);
  const nf = id ? _nfs.find(n => n.id === id) : null;
  if (id && !nf) return;
  _nfFecharVer();
  _nfForm = {
    id: id || null,
    ativoIds: nf ? (nf.ativoIds || []).slice() : (ativoId ? [ativoId] : []),
    arquivos: nf ? (nf.arquivos || []).map(a => Object.assign({}, a)) : [],
    novos: [], removidos: [], dirty: false,
  };
  const ov = _nfModal('nf-form-modal', 640);
  ov.querySelector('.modal-content').innerHTML = `
    <div class="modal-header">
      <div class="modal-title">${nf ? 'Editar Nota Fiscal' : 'Nova Nota Fiscal'}</div>
      <button class="modal-close" onclick="_nfFecharForm()">✕</button>
    </div>
    <div class="modal-body nf-form" id="nf-form-body">
      <div class="nf-grid2">
        <div class="form-group">
          <label class="form-label">${_nfIco('receipt', 12)} Nº da NF</label>
          <input type="text" class="form-input" id="nf-numero" maxlength="20" placeholder="Ex: 12345" value="${_nfEsc(nf ? nf.numero : '')}">
        </div>
        <div class="form-group">
          <label class="form-label">Data de compra</label>
          <input type="date" class="form-input" id="nf-data" value="${_nfEsc(nf ? nf.dataCompra || '' : '')}">
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Fornecedor</label>
        <input type="text" class="form-input" id="nf-fornecedor" maxlength="80" placeholder="Razão social ou nome fantasia" value="${_nfEsc(nf ? nf.fornecedor || '' : '')}">
      </div>
      <div class="nf-grid2">
        <div class="form-group">
          <label class="form-label">Valor (R$)</label>
          <input type="text" class="form-input" id="nf-valor" inputmode="decimal" placeholder="Ex: 3.499,90" value="${nf && nf.valor != null ? String(Number(nf.valor).toFixed(2)).replace('.', ',') : ''}">
        </div>
        <div class="form-group">
          <label class="form-label">${_nfIco('shield', 12)} Garantia até</label>
          <input type="date" class="form-input" id="nf-garantia" value="${_nfEsc(nf ? nf.garantiaAte || '' : '')}">
          <div class="nf-atalhos">
            ${[12, 24, 36].map(m => `<button type="button" onclick="_nfGarantiaMeses(${m})">${m} meses</button>`).join('')}
            <button type="button" onclick="_nfGarantiaMeses(0)">Limpar</button>
          </div>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">${_nfIco('monitor', 12)} Ativos vinculados</label>
        <div class="nf-sel" id="nf-ativos-sel"></div>
        <div class="nf-busca-ativo">
          <input type="text" class="form-input" id="nf-ativo-busca" placeholder="Buscar ativo por nome ou patrimônio..." autocomplete="off"
            oninput="_nfBuscarAtivo(this.value)" onfocus="_nfBuscarAtivo(this.value)">
          <div class="nf-res" id="nf-ativos-res"></div>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">${_nfIco('clip', 12)} Arquivos <span class="form-optional">— PDF, JPG, PNG ou XML da NF-e, até 5 MB (máx. ${NF_MAX_ARQS})</span></label>
        <label class="nf-drop" id="nf-drop">
          <input type="file" id="nf-arquivo" accept=".pdf,.jpg,.jpeg,.png,.xml" multiple onchange="_nfEscolherArqs(this.files);this.value=''">
          ${_nfIco('upload', 18)}<span>Arraste aqui ou clique para escolher</span>
        </label>
        <div class="nf-arq-lista" id="nf-arq-lista"></div>
      </div>
      <div class="form-group">
        <label class="form-label">Observação</label>
        <textarea class="form-input" id="nf-obs" rows="2" maxlength="300" placeholder="Opcional">${_nfEsc(nf ? nf.obs || '' : '')}</textarea>
      </div>
      <div class="nf-rodape">
        <button class="btn-cancel" onclick="_nfFecharForm()">Cancelar</button>
        <button class="btn-save" id="nf-salvar" onclick="_nfSalvar()">Salvar NF</button>
      </div>
    </div>`;
  const body = ov.querySelector('#nf-form-body');
  body.addEventListener('input', e => { if (e.target.id !== 'nf-ativo-busca') _nfForm.dirty = true; });
  body.addEventListener('change', e => { if (e.target.id !== 'nf-ativo-busca') _nfForm.dirty = true; });
  const drop = ov.querySelector('#nf-drop');
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); _nfEscolherArqs(e.dataTransfer.files); });
  ov.onmousedown = e => { if (e.target === ov) _nfFecharForm(); };
  ov.onclick = e => { if (!e.target.closest('.nf-busca-ativo')) { const r = document.getElementById('nf-ativos-res'); if (r) r.innerHTML = ''; } };
  _nfRenderSel(); _nfRenderArqs();
  ov.classList.add('open');
  setTimeout(() => { const i = document.getElementById('nf-numero'); if (i && !nf) i.focus(); }, 60);
}

async function _nfFecharForm(forcar) {
  if (!forcar && _nfForm && _nfForm.dirty) {
    const ok = await showConfirm('Descartar alterações?', 'A nota fiscal tem informações não salvas.', { okText: 'Descartar', cancelText: 'Continuar editando', danger: true });
    if (!ok) return;
  }
  document.getElementById('nf-form-modal')?.classList.remove('open');
  _nfForm = null;
}

function _nfGarantiaMeses(m) {
  const g = document.getElementById('nf-garantia'); if (!g) return;
  g.value = m ? _nfMaisMeses(document.getElementById('nf-data').value || _nfHoje(), m) : '';
  if (_nfForm) _nfForm.dirty = true;
}

// Ativos vinculados
function _nfRenderSel() {
  const el = document.getElementById('nf-ativos-sel'); if (!el || !_nfForm) return;
  el.innerHTML = _nfForm.ativoIds.length
    ? _nfForm.ativoIds.map(id => `<span class="nf-chip">${_nfIco('monitor', 11)}${_nfEsc(_nfNomeAtivo(_nfAtivo(id)))}<button type="button" onclick="_nfTirarAtivo('${id}')" title="Remover">${_nfIco('x', 11)}</button></span>`).join('')
    : '<span class="nf-sem">Nenhum ativo vinculado</span>';
}
function _nfBuscarAtivo(q) {
  const el = document.getElementById('nf-ativos-res'); if (!el || !_nfForm) return;
  q = String(q || '').trim().toLowerCase();
  if (!q) { el.innerHTML = ''; return; }
  const lista = (typeof _ativos !== 'undefined' ? _ativos : [])
    .filter(a => !_nfForm.ativoIds.includes(a.id))
    .filter(a => [a.nome, a.nomeAmigavel, a.patrimonio, a.usuario, a.setor].join(' ').toLowerCase().includes(q))
    .slice(0, 8);
  el.innerHTML = lista.length
    ? lista.map(a => `<button type="button" onclick="_nfAddAtivo('${a.id}')"><b>${_nfEsc(a.nomeAmigavel || a.nome)}</b><small>${_nfEsc([a.patrimonio, a.setor].filter(Boolean).join(' · '))}</small></button>`).join('')
    : '<div class="nf-res-vazio">Nenhum ativo encontrado</div>';
}
function _nfAddAtivo(id) {
  if (!_nfForm || _nfForm.ativoIds.includes(id)) return;
  _nfForm.ativoIds.push(id); _nfForm.dirty = true;
  const b = document.getElementById('nf-ativo-busca'); if (b) { b.value = ''; b.focus(); }
  _nfBuscarAtivo(''); _nfRenderSel();
}
function _nfTirarAtivo(id) {
  if (!_nfForm) return;
  _nfForm.ativoIds = _nfForm.ativoIds.filter(x => x !== id); _nfForm.dirty = true;
  _nfRenderSel();
}

// Arquivos
function _nfEscolherArqs(files) {
  if (!_nfForm) return;
  Array.from(files || []).forEach(file => {
    const tipo = _nfTipo(file.name);
    if (!tipo) { showNotification(`"${file.name}": use PDF, JPG, PNG ou XML.`, 'error'); return; }
    if (file.size > NF_MAX_ARQ) { showNotification(`"${file.name}" passa de 5 MB.`, 'error'); return; }
    if (!file.size) { showNotification(`"${file.name}" está vazio.`, 'error'); return; }
    if (_nfForm.arquivos.length + _nfForm.novos.length >= NF_MAX_ARQS) { showNotification(`Até ${NF_MAX_ARQS} arquivos por nota.`, 'error'); return; }
    _nfForm.novos.push({ id: _nfIdArq(), file, nome: file.name, tipo, mime: file.type || NF_MIME[tipo], tamanho: file.size });
    _nfForm.dirty = true;
    if (tipo === 'xml') _nfLerXml(file);
  });
  _nfRenderArqs();
}
function _nfRenderArqs() {
  const el = document.getElementById('nf-arq-lista'); if (!el || !_nfForm) return;
  const linha = (a, novo) => `<div class="nf-arq-item">${_nfIco(_nfIcoTipo(a.tipo), 15)}<span class="nf-arq-nome">${_nfEsc(a.nome)}</span>
      <small>${_nfTam(a.tamanho || 0)}${novo ? ' · novo' : ''}</small>
      <button type="button" onclick="_nfTirarArq('${a.id}')" title="Remover arquivo">${_nfIco('x', 12)}</button></div>`;
  el.innerHTML = _nfForm.arquivos.map(a => linha(a, false)).join('') + _nfForm.novos.map(a => linha(a, true)).join('');
}
function _nfTirarArq(id) {
  if (!_nfForm) return;
  const ex = _nfForm.arquivos.find(a => a.id === id);
  if (ex) { _nfForm.arquivos = _nfForm.arquivos.filter(a => a.id !== id); _nfForm.removidos.push(ex); }
  else _nfForm.novos = _nfForm.novos.filter(a => a.id !== id);
  _nfForm.dirty = true;
  _nfRenderArqs();
}

// XML da NF-e: preenche número, fornecedor, data e valor (só os campos vazios)
async function _nfLerXml(file) {
  try {
    const doc = new DOMParser().parseFromString(await file.text(), 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) return;
    const tag = (pai, nome) => { const el = pai && pai.getElementsByTagName(nome)[0]; return el ? el.textContent.trim() : ''; };
    const ide = doc.getElementsByTagName('ide')[0], emit = doc.getElementsByTagName('emit')[0], tot = doc.getElementsByTagName('ICMSTot')[0];
    const lido = {
      'nf-numero': tag(ide, 'nNF'),
      'nf-fornecedor': tag(emit, 'xNome'),
      'nf-data': (tag(ide, 'dhEmi') || tag(ide, 'dEmi')).slice(0, 10),
      'nf-valor': tag(tot, 'vNF') ? String(Number(tag(tot, 'vNF')).toFixed(2)).replace('.', ',') : '',
    };
    if (!lido['nf-numero'] && !lido['nf-fornecedor']) { showNotification('O XML não parece ser de uma NF-e.', 'error'); return; }
    let n = 0;
    Object.keys(lido).forEach(k => { const el = document.getElementById(k); if (el && !el.value.trim() && lido[k]) { el.value = lido[k]; n++; } });
    if (n) showNotification('Dados preenchidos pelo XML da NF-e.', 'success');
  } catch (e) { console.warn('[Inventário] XML da NF-e não lido:', e); }
}

async function _nfSalvar() {
  const f = _nfForm; if (!f) return;
  const v = id => (document.getElementById(id)?.value || '').trim();
  const numero = v('nf-numero');
  if (!numero) { showNotification('Informe o número da NF.', 'error'); return; }
  const valor = _nfParseValor(v('nf-valor'));
  if (Number.isNaN(valor)) { showNotification('Valor inválido. Ex: 3.499,90', 'error'); return; }
  const dataCompra = v('nf-data'), garantiaAte = v('nf-garantia');
  if (dataCompra && garantiaAte && garantiaAte < dataCompra) { showNotification('A garantia termina antes da data de compra.', 'error'); return; }
  const btn = document.getElementById('nf-salvar');
  if (btn) { btn.disabled = true; btn.textContent = f.novos.length ? 'Enviando arquivos...' : 'Salvando...'; }
  const agora = new Date().toISOString();
  const data = { numero, fornecedor: v('nf-fornecedor'), dataCompra, valor, garantiaAte, obs: v('nf-obs'), ativoIds: f.ativoIds.slice(), updatedAt: agora };
  try {
    const ref = f.id ? db.collection('ativos_nf').doc(f.id) : db.collection('ativos_nf').doc();
    // 1) partes dos arquivos novos (um lote por arquivo; a nota só passa a citar o arquivo depois)
    const novos = [];
    for (const n of f.novos) {
      const buf = new Uint8Array(await n.file.arrayBuffer());
      const partes = Math.max(1, Math.ceil(buf.length / NF_PARTE));
      const b = db.batch();
      for (let i = 0; i < partes; i++) {
        b.set(ref.collection('partes').doc(n.id + '-' + i), { arq: n.id, i, dados: firebase.firestore.Blob.fromUint8Array(buf.subarray(i * NF_PARTE, (i + 1) * NF_PARTE)) });
      }
      await b.commit();
      novos.push({ id: n.id, nome: n.nome, tipo: n.tipo, mime: n.mime, tamanho: buf.length, partes });
    }
    data.arquivos = f.arquivos.concat(novos);
    // 2) dados da nota
    if (f.id) await ref.update(data);
    else { data.createdAt = agora; data.criadoPor = currentUser?.username || ''; await ref.set(data); }
    // 3) partes dos arquivos removidos
    if (f.removidos.length) await _nfApagarPartes(ref, f.removidos);
    showNotification(f.id ? 'Nota fiscal atualizada! ✅' : 'Nota fiscal cadastrada! ✅', 'success');
    _nfFecharForm(true);
    await _nfCarregar();
    _nfAtualizarTelas();
  } catch (e) {
    console.error('[Inventário] Erro ao salvar NF:', e);
    showNotification('Erro ao salvar a nota fiscal.', 'error');
    if (btn) { btn.disabled = false; btn.textContent = 'Salvar NF'; }
  }
}

async function _nfExcluir(id) {
  const nf = _nfs.find(n => n.id === id); if (!nf || !_nfPodeGerir()) return;
  const ok = await showConfirm('Excluir nota fiscal', `Excluir a NF ${nf.numero} e os arquivos dela? Esta ação não pode ser desfeita.`, { okText: 'Excluir', danger: true });
  if (!ok) return;
  try {
    const ref = db.collection('ativos_nf').doc(id);
    await _nfApagarPartes(ref, nf.arquivos || []);
    await ref.delete();
    showNotification('Nota fiscal excluída.', 'success');
    _nfFecharVer();
    await _nfCarregar();
    _nfAtualizarTelas();
  } catch (e) {
    console.error('[Inventário] Erro ao excluir NF:', e);
    showNotification('Erro ao excluir a nota fiscal.', 'error');
  }
}

// ── Visualizador ───────────────────────────────────────────────────────────
async function _nfVer(id, arqId) {
  if (!_nfs.length) await _nfCarregar();
  const nf = _nfs.find(n => n.id === id); if (!nf) return;
  _nfVendo = nf;
  const pode = _nfPodeGerir(), arqs = nf.arquivos || [];
  const ov = _nfModal('nf-ver-modal', 980);
  const ativos = (nf.ativoIds || []).map(x => `<span class="nf-chip">${_nfIco('monitor', 11)}${_nfEsc(_nfNomeAtivo(_nfAtivo(x)))}</span>`).join('') || '<span class="nf-sem">Sem ativo vinculado</span>';
  ov.querySelector('.modal-content').innerHTML = `
    <div class="modal-header">
      <div class="modal-title" style="display:flex;align-items:center;gap:8px;">${_nfIco('receipt', 16)} NF ${_nfEsc(nf.numero)}
        <span class="nf-ver-forn">${_nfEsc(nf.fornecedor || '')}</span></div>
      <button class="modal-close" onclick="_nfFecharVer()">✕</button>
    </div>
    <div class="nf-ver">
      <aside class="nf-ver-lado">
        <div class="nf-kv"><small>Compra</small><b>${nf.dataCompra ? _nfData(nf.dataCompra) : '—'}</b></div>
        <div class="nf-kv"><small>Valor</small><b>${nf.valor != null ? _nfValor(nf.valor) : '—'}</b></div>
        <div class="nf-kv"><small>Garantia</small>${_nfSelo(nf)}</div>
        <div class="nf-kv"><small>Ativos</small><div class="nf-chips col">${ativos}</div></div>
        ${nf.obs ? `<div class="nf-kv"><small>Observação</small><span>${_nfEsc(nf.obs)}</span></div>` : ''}
        ${arqs.length ? `<div class="nf-kv"><small>Arquivos</small><div class="nf-ver-arqs">${arqs.map(a => `<button type="button" class="nf-arq" data-arq="${a.id}" onclick="_nfMostrarArq('${a.id}')">${_nfIco(_nfIcoTipo(a.tipo), 13)}<span>${_nfEsc(a.nome)}</span><small>${_nfTam(a.tamanho || 0)}</small></button>`).join('')}</div></div>` : ''}
        ${pode ? `<div class="nf-ver-acoes"><button type="button" class="nf-btn" onclick="_nfAbrirForm('${nf.id}')">${_nfIco('pencil', 13)} Editar</button>
          <button type="button" class="nf-btn perigo" onclick="_nfExcluir('${nf.id}')">${_nfIco('trash', 13)} Excluir</button></div>` : ''}
      </aside>
      <div class="nf-ver-doc" id="nf-ver-doc">${arqs.length ? '' : `<div class="nf-vazio">${_nfIco('clip', 28)}<span>Nenhum arquivo anexado.</span></div>`}</div>
    </div>`;
  ov.onmousedown = e => { if (e.target === ov) _nfFecharVer(); };
  ov.classList.add('open');
  if (arqs.length) _nfMostrarArq(arqId && arqs.some(a => a.id === arqId) ? arqId : arqs[0].id);
}

async function _nfMostrarArq(arqId) {
  const nf = _nfVendo; if (!nf) return;
  const a = (nf.arquivos || []).find(x => x.id === arqId); if (!a) return;
  document.querySelectorAll('#nf-ver-modal .nf-ver-arqs .nf-arq').forEach(b => b.classList.toggle('on', b.dataset.arq === arqId));
  const doc = document.getElementById('nf-ver-doc'); if (!doc) return;
  doc.innerHTML = `<div class="nf-vazio">Carregando arquivo...</div>`;
  try {
    const url = await _nfUrl(nf, a);
    if (_nfVendo !== nf) return;
    let corpo;
    if (a.tipo === 'pdf') corpo = `<iframe class="nf-frame" src="${url}" title="${_nfEsc(a.nome)}"></iframe>`;
    else if (a.tipo === 'xml') corpo = `<pre class="nf-xml">${_nfEsc(_nfXmlBonito(await (await fetch(url)).text()))}</pre>`;
    else corpo = `<div class="nf-img-wrap"><img class="nf-img" src="${url}" alt="${_nfEsc(a.nome)}"></div>`;
    doc.innerHTML = `<div class="nf-doc-barra"><span>${_nfIco(_nfIcoTipo(a.tipo), 14)}${_nfEsc(a.nome)} · ${_nfTam(a.tamanho || 0)}</span>
        <a class="nf-btn" href="${url}" download="${_nfEsc(a.nome)}">${_nfIco('download', 13)} Baixar</a></div>${corpo}`;
  } catch (e) {
    console.error('[Inventário] Erro ao abrir arquivo da NF:', e);
    doc.innerHTML = `<div class="nf-vazio">Não foi possível abrir o arquivo.</div>`;
  }
}

// XML numa linha só (como vem da SEFAZ) → uma tag por linha, com recuo
function _nfXmlBonito(txt) {
  const partes = String(txt).replace(/>\s*</g, '>\n<').split('\n');
  let nivel = 0;
  return partes.map(l => {
    const t = l.trim();
    if (/^<\//.test(t)) nivel = Math.max(0, nivel - 1);
    const linha = '  '.repeat(nivel) + t;
    if (/^<[^!?\/][^>]*[^\/]>$/.test(t) && !/<\/[^>]+>$/.test(t)) nivel++;
    return linha;
  }).join('\n');
}

function _nfFecharVer() {
  document.getElementById('nf-ver-modal')?.classList.remove('open');
  const doc = document.getElementById('nf-ver-doc'); if (doc) doc.innerHTML = '';
  _nfUrls.forEach(u => URL.revokeObjectURL(u));
  _nfUrls.clear();
  _nfVendo = null;
}

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || document.querySelector('.pm-confirm-ov')) return;
  if (document.getElementById('nf-form-modal')?.classList.contains('open')) _nfFecharForm();
  else if (document.getElementById('nf-ver-modal')?.classList.contains('open')) _nfFecharVer();
});
