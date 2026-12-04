// Agent Skills: as skills do Claude Code e do Codex num lugar só. A lista fica no painel da esquerda (ícone na barra)
// e a skill escolhida abre numa aba inteira: Visão geral (o que ela faz, quando o agente usa, arquivos, problemas) e
// Editar (qualquer arquivo da skill, no editor da IDE). A leitura e a gravação saem do servidor do plugin.
const { esc, toast } = bs;

const ICON = '<svg class="i" viewBox="0 0 24 24"><path d="M12 3l1.9 4.6L18.5 9l-4.6 1.9L12 15.5l-1.9-4.6L5.5 9l4.6-1.4z"/><path d="M18 14.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z"/><path d="M5.5 15.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z"/></svg>';
const IC = {
  mais: '<svg class="i" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  recarregar: '<svg class="i" viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',
  pasta: '<svg class="i" viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  arquivo: '<svg class="i" viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/></svg>',
  script: '<svg class="i" viewBox="0 0 24 24"><path d="M8 8l-4 4 4 4M16 8l4 4-4 4"/></svg>',
  livro: '<svg class="i" viewBox="0 0 24 24"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7"/></svg>',
  lupa: '<svg class="i" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg>',
  mais3: '<svg class="i" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>',
  alerta: '<svg class="i" viewBox="0 0 24 24"><path d="M12 3l9.5 17h-19z"/><path d="M12 10v4.5M12 17.6v.1"/></svg>',
  ok: '<svg class="i" viewBox="0 0 24 24"><path d="M5 12l4 4 10-10"/></svg>',
  copiar: '<svg class="i" viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/></svg>',
  elo: '<svg class="i" viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  lixo: '<svg class="i" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  editar: '<svg class="i" viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
  salvar: '<svg class="i" viewBox="0 0 24 24"><path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/></svg>',
  seta: '<svg class="i" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  plug: '<svg class="i" viewBox="0 0 24 24"><path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"/></svg>',
};
const AG = { claude: { nome: 'Claude Code', curto: 'Claude' }, codex: { nome: 'Codex', curto: 'Codex' } };
const FILTROS = [['todas', 'Todas'], ['claude', 'Claude Code'], ['codex', 'Codex'], ['minhas', 'Minhas'], ['plugins', 'De plugins'], ['problemas', 'Com problemas']];
const FILTROS_MEM = [['todas', 'Todas'], ['user', 'Usuário'], ['feedback', 'Feedback'], ['project', 'Projeto'], ['reference', 'Referência'], ['fixas', 'Instruções fixas'], ['problemas', 'Com problemas']];
const TIPO_MEM = { user: 'Usuário', feedback: 'Feedback', project: 'Projeto', reference: 'Referência' };
const LING = { md: 'markdown', markdown: 'markdown', py: 'python', js: 'javascript', mjs: 'javascript', cjs: 'javascript', ts: 'typescript', json: 'json', yml: 'yaml', yaml: 'yaml', toml: 'ini', sh: 'shell', bash: 'shell', ps1: 'powershell', bat: 'bat', cmd: 'bat', html: 'html', css: 'css', xml: 'xml', sql: 'sql', rb: 'ruby', go: 'go', rs: 'rust', java: 'java', txt: 'plaintext', csv: 'plaintext' };

// ---------- estado ----------
const E = {
  locais: [], skills: [], memLocais: [], mems: [], carregado: false, carregando: null,
  modo: 'skills', filtroPor: { skills: 'todas', memorias: 'todas' },
  get filtro() { return this.filtroPor[this.modo]; }, set filtro(v) { this.filtroPor[this.modo] = v; }, q: '', fechados: new Set(), abertosAuto: new Set(),
  sel: null, det: null, aba: 'visao', arquivo: 'SKILL.md',
  busca: null, // { q, resultados, carregando }
  bufs: new Map(), // `${id}|${rel}` -> { model, original, alterado, crlf, nome }
};
const R = {};
let ed = null;
const chave = (id, rel) => id + '|' + rel;
const projeto = () => (bs.S && bs.S.project && bs.S.project.path) || '';
const quando = (ms) => { try { return new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); } catch { return ''; } };
const kb = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1).replace('.', ',') + ' KB' : (n / 1048576).toFixed(1).replace('.', ',') + ' MB');
const num = (n) => Number(n || 0).toLocaleString('pt-BR');
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const casa = (s, q) => norm(q).split(/\s+/).filter(Boolean).every((w) => norm(s).includes(w));

const chamar = (rota, corpo = {}) => bs.api('agent-skills/' + rota, {}, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo), quiet: true });
async function tentar(fn, msg) {
  try { return await fn(); } catch (e) { toast((msg ? msg + ': ' : '') + (e && e.message ? e.message : e)); return null; }
}

// ---------- dados ----------
async function carregar(recarregar = false) {
  if (E.carregando && !recarregar) return E.carregando;
  E.carregando = (async () => {
    const r = await tentar(() => chamar('lista', { projeto: projeto(), recarregar }), 'Não consegui ler as skills');
    if (r) aplicarLista(r);
    E.carregando = null;
    if (E.sel && !todos().some((s) => s.id === E.sel)) { E.sel = null; E.det = null; }
    pintarLado(); pintar();
  })();
  return E.carregando;
}
function aplicarLista(r) { E.locais = r.locais; E.skills = r.skills; E.memLocais = r.memLocais || []; E.mems = r.memorias || []; E.carregado = true; }
const todos = () => [...E.skills, ...E.mems];
const base = () => (E.modo === 'memorias' ? E.mems : E.skills);
const locaisAtivos = () => (E.modo === 'memorias' ? E.memLocais : E.locais);
const ehMem = (s) => s && s.kind === 'memoria';
function trocarModo(m) {
  if (E.modo === m) return;
  E.modo = m; E.q = ''; L('[data-q]').value = '';
  if (E.busca) E.busca = null;
  if (E.det && (ehMem(E.det.skill) !== (m === 'memorias'))) { E.sel = null; E.det = null; }
  pintarLado(); pintar();
}
async function abrirSkill(id, { aba, arquivo, linha } = {}) {
  E.sel = id; E.busca = aba ? E.busca : null;
  if (aba) E.aba = aba; else if (!E.det || E.det.skill.id !== id) E.aba = 'visao';
  if (arquivo) E.arquivo = arquivo; else if (!E.det || E.det.skill.id !== id) E.arquivo = null;
  pintarLado();
  const d = await tentar(() => chamar('skill', { id }), 'Não consegui abrir a skill');
  if (!d || E.sel !== id) return;
  E.det = d;
  if (!E.arquivo) E.arquivo = d.skill.principal;
  const m = ehMem(d.skill) ? 'memorias' : 'skills';
  if (E.modo !== m) { E.modo = m; pintarLado(); }
  if (!bs.pages.isActive('agent-skills')) bs.pages.open('agent-skills');
  pintar();
  if (E.aba === 'editar') await abrirArquivo(E.arquivo, linha);
}
const skillAtual = () => E.det && E.det.skill;
const ehPlugin = (s) => s && s.tipo === 'plugin';

function filtradas(f = E.filtro, q = E.q) {
  if (E.modo === 'memorias') {
    return E.mems.filter((s) => {
      if (f === 'fixas' && !s.instrucao) return false;
      if (TIPO_MEM[f] && s.tipoMem !== f) return false;
      if (f === 'problemas' && !s.problemas) return false;
      return !q || casa(s.nome + ' ' + s.descricao + ' ' + s.titulo, q);
    });
  }
  return E.skills.filter((s) => {
    if (f === 'claude' && !s.agentes.includes('claude')) return false;
    if (f === 'codex' && !s.agentes.includes('codex')) return false;
    if (f === 'minhas' && s.tipo === 'plugin') return false;
    if (f === 'plugins' && s.tipo !== 'plugin') return false;
    if (f === 'problemas' && !s.problemas) return false;
    return !q || casa(s.nome + ' ' + s.descricao + ' ' + s.plugin, q);
  });
}

// ---------- painel da esquerda ----------
const lado = document.createElement('div');
lado.className = 'ask-lado';
lado.innerHTML = `
  <div class="seg ask-modo" data-modo><button data-m="skills">Skills <em></em></button><button data-m="memorias">Memórias <em></em></button></div>
  <div class="ask-linha">
    <label class="ask-busca">${IC.lupa}<input data-q type="search" placeholder="Filtrar ou buscar…" title="Digite para filtrar; Enter busca dentro dos arquivos" spellcheck="false" autocomplete="off"></label>
    <button class="icon-btn" data-nova title="Novo">${IC.mais}</button><button class="icon-btn" data-recarregar title="Ler as pastas de novo">${IC.recarregar}</button>
  </div>
  <div class="ask-chips" data-chips></div>
  <div class="ask-lista" data-lista></div>`;
const L = (s) => lado.querySelector(s);
L('[data-nova]').onclick = () => (E.modo === 'memorias' ? dialogoNovaMemoria() : dialogoNova());
L('[data-modo]').querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => trocarModo(b.dataset.m); });
L('[data-recarregar]').onclick = () => carregar(true).then(() => toast('Skills lidas de novo', 'ok'));
L('[data-q]').oninput = (e) => { E.q = e.target.value; pintarLista(); };
L('[data-q]').onkeydown = (e) => {
  if (e.key === 'Enter' && E.q.trim()) buscarConteudo(E.q.trim());
  if (e.key === 'Escape') { e.target.value = ''; E.q = ''; pintarLista(); }
};

function pintarLado() {
  const mem = E.modo === 'memorias';
  L('[data-modo]').querySelectorAll('[data-m]').forEach((b) => { b.classList.toggle('on', b.dataset.m === E.modo); b.querySelector('em').textContent = E.carregado ? num((b.dataset.m === 'memorias' ? E.mems : E.skills).length) : ''; });
  L('[data-nova]').title = mem ? 'Nova memória' : 'Nova skill';
  const conta = (f) => filtradas(f, '').length;
  L('[data-chips]').innerHTML = (mem ? FILTROS_MEM : FILTROS).filter(([k]) => (k !== 'problemas' || base().some((s) => s.problemas)) && (k === 'todas' || conta(k) > 0))
    .map(([k, t]) => `<button class="ask-chip${E.filtro === k ? ' on' : ''}" data-f="${k}">${esc(t)}<em>${E.carregado ? num(conta(k)) : ''}</em></button>`).join('');
  L('[data-chips]').querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { E.filtro = b.dataset.f; pintarLado(); }; });
  pintarLista();
}

function pintarLista() {
  const el = L('[data-lista]');
  if (!E.carregado) { el.innerHTML = '<p class="ask-vazio">Lendo as pastas…</p>'; return; }
  const lista = filtradas();
  const grupos = new Map();
  for (const s of lista) { if (!grupos.has(s.local)) grupos.set(s.local, []); grupos.get(s.local).push(s); }
  const ordem = locaisAtivos().map((l) => l.id).filter((id) => grupos.has(id));
  const filtrando = !!E.q || E.filtro !== 'todas';
  let html = ordem.map((id) => {
    const loc = locaisAtivos().find((l) => l.id === id);
    const itens = grupos.get(id).sort((a, b) => (b.indice - a.indice) || a.nome.localeCompare(b.nome));
    const fechado = !filtrando && (E.fechados.has(id) || (recolhido(loc) && !E.abertosAuto.has(id) && !itens.some((s) => s.id === E.sel)));
    return `<div class="ask-grupo${fechado ? ' fechado' : ''}" data-g="${esc(id)}">
      <button class="ask-grupo-h" data-g-t title="${esc(loc.dica)}">${IC.seta}${loc.tipo === 'plugin' ? IC.plug : ''}<span>${esc(loc.titulo)}</span><em>${itens.length}</em></button>
      ${fechado ? '' : itens.map((s) => item(s, loc)).join('')}</div>`;
  }).join('');
  if (!lista.length) html = `<p class="ask-vazio">${E.q ? 'Nada com esse nome ou descrição.' : 'Nada aqui.'}</p>`;
  if (E.q.trim()) html += `<button class="ask-buscar-tudo" data-buscar>${IC.lupa}<span>Procurar “${esc(E.q.trim())}” dentro dos arquivos</span><kbd>Enter</kbd></button>`;
  el.innerHTML = html;
  el.querySelectorAll('[data-g-t]').forEach((b) => {
    b.onclick = () => {
      const id = b.parentElement.dataset.g;
      const loc = locaisAtivos().find((l) => l.id === id);
      const fechado = b.parentElement.classList.contains('fechado');
      if (recolhido(loc)) { if (fechado) E.abertosAuto.add(id); else E.abertosAuto.delete(id); }
      if (fechado) E.fechados.delete(id); else if (!recolhido(loc)) E.fechados.add(id);
      pintarLista();
    };
  });
  el.querySelectorAll('[data-id]').forEach((b) => { b.onclick = () => abrirSkill(b.dataset.id); });
  const bb = el.querySelector('[data-buscar]');
  if (bb) bb.onclick = () => buscarConteudo(E.q.trim());
}
// grupos que começam fechados: plugins e as memórias de projetos que não são o aberto nem a pasta pessoal
const recolhido = (loc) => loc.tipo === 'plugin' || (loc.tipo === 'memoria' && !loc.atual && !loc.casa);
function item(s, loc) {
  // o grupo já diz o agente: a marca só aparece para quem também usa (pasta compartilhada)
  const extras = s.agentes.filter((a) => !(loc && loc.agentes.length === 1 && loc.agentes.includes(a)) && !(loc && loc.tipo === 'instrucoes'));
  const sujo = [...E.bufs.entries()].some(([k, b]) => k.startsWith(s.id + '|') && sujoBuf(b));
  return `<button class="ask-item${s.id === E.sel ? ' on' : ''}" data-id="${s.id}" title="${esc(s.descricao.slice(0, 300))}">
    <span class="ask-item-n">${esc(s.nome)}${sujo ? '<i class="ask-sujo" title="Alteração não salva"></i>' : ''}</span>
    <span class="ask-item-a">${s.tipoMem ? `<i class="ask-tm tm-${s.tipoMem}" title="${TIPO_MEM[s.tipoMem]}">${TIPO_MEM[s.tipoMem]}</i>` : ''}${s.indice ? '<i class="ask-tm">índice</i>' : ''}${s.problemas ? `<i class="ask-prob" title="${s.problemas} problema(s)">${IC.alerta}</i>` : ''}${extras.map((a) => `<i class="ask-ag ag-${a}" title="${AG[a].nome} também usa">+${AG[a].curto}</i>`).join('')}</span>
  </button>`;
}

// ---------- página ----------
function montar(el) {
  R.pg = el;
  el.classList.add('ask-pg');
  pintar();
}
function pintar() {
  if (!R.pg) return;
  // o editor sobrevive a trocas de tela: tira do DOM antes de redesenhar
  if (R.edHost && R.edHost.parentElement) R.edHost.remove();
  if (E.busca) return pintarBusca();
  if (!E.det) return E.modo === 'memorias' ? pintarInicioMem() : pintarInicio();
  pintarSkill();
}

function pintarInicio() {
  const s = E.skills;
  const n = (f) => s.filter(f).length;
  const recentes = [...s].filter((x) => x.tipo !== 'plugin').sort((a, b) => b.alterado - a.alterado).slice(0, 8);
  const probs = s.filter((x) => x.problemas);
  R.pg.innerHTML = `<div class="ask-rolar"><div class="ask-inicio">
    <div class="ask-hero">
      <div class="ask-hero-ic">${ICON}</div>
      <div><h1>Agent Skills</h1><p>As skills que o Claude Code e o Codex leem neste PC${projeto() ? ' e no projeto aberto' : ''}. Escolha uma na lista para ver o que ela faz e editar.</p></div>
      <button class="chip primary" data-nova>${IC.mais} Nova skill</button>
    </div>
    ${E.carregado ? `<div class="ask-nums">
      ${cartao(s.length, 'skills no total', 'todas')}
      ${cartao(n((x) => x.agentes.includes('claude')), 'o Claude Code usa', 'claude')}
      ${cartao(n((x) => x.agentes.includes('codex')), 'o Codex usa', 'codex')}
      ${cartao(n((x) => x.agentes.length > 1), 'os dois usam', null)}
      ${cartao(n((x) => x.tipo === 'plugin'), 'vêm de plugins', 'plugins')}
      ${probs.length ? cartao(probs.length, 'com problemas', 'problemas', true) : ''}
    </div>
    ${recentes.length ? `<h3 class="ask-sec">Mexidas por último</h3><div class="ask-recentes">${recentes.map((x) => `<button class="ask-rec" data-id="${x.id}"><b>${esc(x.nome)}</b><span>${esc(x.descricao || 'Sem descrição')}</span><em>${esc(x.titulo)} · ${quando(x.alterado)}</em></button>`).join('')}</div>` : ''}
    <h3 class="ask-sec">Onde ficam</h3>
    <div class="ask-locais">${E.locais.filter((l) => l.tipo !== 'plugin').map((l) => `<div class="ask-local${l.existe ? '' : ' falta'}"><b>${esc(l.titulo)}</b><code>${esc(l.dir)}</code><em>${l.existe ? num(s.filter((x) => x.local === l.id || x.tambem.some((t) => t.local === l.id)).length) + ' skills' : 'pasta ainda não existe'}</em></div>`).join('')}
      <div class="ask-local"><b>Plugins</b><code>${num(E.locais.filter((l) => l.tipo === 'plugin').length)} plugins instalados com skills</code><em>${num(n((x) => x.tipo === 'plugin'))} skills</em></div></div>` : '<p class="ask-vazio">Lendo as pastas…</p>'}
  </div></div>`;
  R.pg.querySelector('[data-nova]').onclick = () => dialogoNova();
  R.pg.querySelectorAll('[data-filtro]').forEach((b) => { b.onclick = () => { E.filtro = b.dataset.filtro; pintarLado(); }; });
  R.pg.querySelectorAll('.ask-rec').forEach((b) => { b.onclick = () => abrirSkill(b.dataset.id); });
}
function pintarInicioMem() {
  const m = E.mems;
  const n = (f) => m.filter(f).length;
  const recentes = m.filter((x) => !x.indice && !x.instrucao).sort((a, b) => b.alterado - a.alterado).slice(0, 8);
  const pastas = E.memLocais.filter((l) => l.tipo === 'memoria');
  R.pg.innerHTML = `<div class="ask-rolar"><div class="ask-inicio">
    <div class="ask-hero">
      <div class="ask-hero-ic">${IC.livro}</div>
      <div><h1>Memórias</h1><p>O que os agentes guardam entre uma conversa e outra (fatos sobre você, correções, decisões de projeto) e as instruções fixas que eles leem sempre (CLAUDE.md e AGENTS.md).</p></div>
      <button class="chip primary" data-nova>${IC.mais} Nova memória</button>
    </div>
    ${E.carregado ? `<div class="ask-nums">
      ${cartao(n((x) => !x.indice && !x.instrucao), 'memórias', 'todas')}
      ${Object.entries(TIPO_MEM).map(([k, t]) => cartao(n((x) => x.tipoMem === k), t.toLowerCase(), k)).join('')}
      ${cartao(n((x) => x.instrucao), 'instruções fixas', 'fixas')}
      ${n((x) => x.problemas) ? cartao(n((x) => x.problemas), 'com problemas', 'problemas', true) : ''}
    </div>
    ${recentes.length ? `<h3 class="ask-sec">Guardadas por último</h3><div class="ask-recentes">${recentes.map((x) => `<button class="ask-rec" data-id="${x.id}"><b>${esc(x.nome)}</b><span>${esc(x.descricao || 'Sem descrição')}</span><em>${esc(x.titulo.replace(/^Claude Code · /, ''))} · ${quando(x.alterado)}</em></button>`).join('')}</div>` : ''}
    <h3 class="ask-sec">Pastas de memória <em class="ask-mudo">uma por projeto em que o agente trabalhou</em></h3>
    <div class="ask-locais">${pastas.map((l) => `<button class="ask-local" data-loc="${esc(l.id)}"><b>${esc(l.titulo.replace(/^Claude Code · /, ''))}${l.atual ? ' <span class="ask-tag">projeto aberto</span>' : ''}</b><code>${esc(l.dica)}</code><em>${num(m.filter((x) => x.local === l.id && !x.indice).length)} memórias</em></button>`).join('')}</div>` : '<p class="ask-vazio">Lendo as pastas…</p>'}
  </div></div>`;
  R.pg.querySelector('[data-nova]').onclick = () => dialogoNovaMemoria();
  R.pg.querySelectorAll('[data-filtro]').forEach((b) => { b.onclick = () => { E.filtro = b.dataset.filtro; pintarLado(); }; });
  R.pg.querySelectorAll('.ask-rec').forEach((b) => { b.onclick = () => abrirSkill(b.dataset.id); });
  R.pg.querySelectorAll('[data-loc]').forEach((b) => { b.onclick = () => { E.fechados.delete(b.dataset.loc); E.abertosAuto.add(b.dataset.loc); E.filtro = 'todas'; pintarLado(); const g = lado.querySelector(`[data-g="${CSS.escape(b.dataset.loc)}"]`); if (g) g.scrollIntoView({ block: 'start', behavior: 'smooth' }); }; });
}
const cartao = (n, t, f, alerta) => `<button class="ask-num${alerta ? ' alerta' : ''}" ${f ? `data-filtro="${f}"` : 'disabled'}><b>${num(n)}</b><span>${esc(t)}</span></button>`;

function pintarSkill() {
  const d = E.det, s = d.skill;
  const loc = (ehMem(s) ? E.memLocais : E.locais).find((l) => l.id === s.local);
  const onde = s.tipo === 'plugin' ? `do plugin <b>${esc(s.plugin)}</b>`
    : ehMem(s) ? (s.instrucao ? 'instrução fixa' : loc && loc.casa ? 'memória da pasta pessoal' : `memória do projeto ${esc(loc ? loc.dica.split(/[\\/]/).pop() : '')}`)
    : esc(loc ? loc.dica : s.titulo);
  R.pg.innerHTML = `
    <div class="ask-topo">
      <div class="ask-topo-t">
        <h2 title="${esc(s.nome)}">${esc(s.nome)}</h2>
        <div class="ask-meta">${s.agentes.map((a) => `<span class="ask-tag ag-${a}">${AG[a].nome}</span>`).join('')}${s.tipoMem ? `<span class="ask-tag tm-${s.tipoMem}">${TIPO_MEM[s.tipoMem]}</span>` : ''}${s.atalhos.length ? `<span class="ask-tag" title="Atalho: os dois agentes leem a mesma pasta">${IC.elo} compartilhada</span>` : ''}<span class="ask-onde" title="${esc(s.dir)}">${onde}${s.sistema ? ' · do sistema' : ''}</span></div>
      </div>
      <div class="ask-acoes">
        <div class="seg ask-seg"><button data-aba="visao" class="${E.aba === 'visao' ? 'on' : ''}">Visão geral</button><button data-aba="editar" class="${E.aba === 'editar' ? 'on' : ''}">Editar</button></div>
        <button class="icon-btn" data-pasta title="Abrir a pasta no Explorer">${IC.pasta}</button>
        <button class="icon-btn" data-menu title="Mais ações">${IC.mais3}</button>
      </div>
    </div>
    <div class="ask-corpo" data-corpo></div>`;
  R.pg.querySelectorAll('[data-aba]').forEach((b) => { b.onclick = () => { E.aba = b.dataset.aba; pintar(); if (E.aba === 'editar') abrirArquivo(E.arquivo); }; });
  R.pg.querySelector('[data-pasta]').onclick = () => tentar(() => chamar('abrir-pasta', { id: s.id }));
  R.pg.querySelector('[data-menu]').onclick = (e) => menuSkill(e);
  if (E.aba === 'editar') pintarEditor(); else if (ehMem(s)) pintarVisaoMem(); else pintarVisao();
}

function pintarVisao() {
  const d = E.det, s = d.skill, c = R.pg.querySelector('[data-corpo]');
  const extras = Object.entries(d.fm).filter(([k]) => k !== 'name' && k !== 'description');
  const grupos = { script: [], referencia: [], recurso: [] };
  for (const a of d.arquivos) if (!a.pasta && a.papel !== 'instrucoes') grupos[a.papel].push(a);
  const linhas = d.texto.split('\n').length;
  c.innerHTML = `<div class="ask-rolar"><div class="ask-visao">
    <section class="ask-quando">
      <h3>Quando o agente usa</h3>
      <p>${s.descricao ? esc(s.descricao) : '<span class="ask-mudo">Sem descrição: o agente não tem como saber quando usar esta skill.</span>'}</p>
    </section>
    ${d.problemas.length ? `<section class="ask-probs">${d.problemas.map((p) => `<div class="ask-p ${p.nivel}">${p.nivel === 'erro' ? IC.alerta : IC.alerta}<span>${esc(p.msg)}</span></div>`).join('')}</section>` : ''}
    <div class="ask-cols">
      <div class="ask-col-a">
        <section><h3>Instruções</h3><div class="ask-md">${markdown(d.corpo)}</div></section>
      </div>
      <aside class="ask-col-b">
        <section class="ask-ficha">
          ${ficha('Arquivos', num(d.arquivos.filter((a) => !a.pasta).length))}
          ${ficha('Linhas do SKILL.md', num(linhas))}
          ${ficha('Tamanho no contexto', '~' + num(d.tokens) + ' tokens')}
          ${ficha('Alterada', quando(s.alterado))}
          ${extras.map(([k, v]) => ficha(k, valorFm(v))).join('')}
        </section>
        ${d.sumario.length ? `<section><h3>Sumário</h3><div class="ask-sum">${d.sumario.map((h) => `<button data-linha="${h.linha}" style="padding-left:${(h.nivel - 1) * 12 + 8}px">${esc(limparMd(h.texto))}</button>`).join('')}</div></section>` : ''}
        ${blocoArquivos('Scripts', IC.script, grupos.script, 'O que a skill roda')}
        ${blocoArquivos('Referências', IC.livro, grupos.referencia, 'O agente lê quando precisa')}
        ${blocoArquivos('Outros arquivos', IC.arquivo, grupos.recurso, 'Modelos, imagens e dados')}
        <section><h3>Pasta</h3><div class="ask-caminhos">
          <button class="ask-cam" data-copiar="${esc(s.dir)}" title="Copiar o caminho">${IC.copiar}<code>${esc(s.dir)}</code></button>
          ${s.atalhos.map((a) => `<button class="ask-cam" data-copiar="${esc(a)}" title="Atalho para a mesma pasta. Copiar o caminho">${IC.elo}<code>${esc(a)}</code></button>`).join('')}
        </div></section>
      </aside>
    </div>
  </div></div>`;
  c.querySelectorAll('[data-linha]').forEach((b) => { b.onclick = () => irPara('SKILL.md', +b.dataset.linha); });
  c.querySelectorAll('[data-rel]').forEach((b) => { b.onclick = () => irPara(b.dataset.rel); });
  c.querySelectorAll('[data-copiar]').forEach((b) => { b.onclick = () => navigator.clipboard.writeText(b.dataset.copiar).then(() => toast('Caminho copiado', 'ok')); });
}
function pintarVisaoMem() {
  const d = E.det, s = d.skill, c = R.pg.querySelector('[data-corpo]');
  const extras = Object.entries(d.fm).filter(([k]) => !['name', 'description', 'metadata'].includes(k));
  // campos que o próprio agente usa por dentro (sessão de origem, carimbo) não dizem nada a quem lê
  const INTERNOS = ['type', 'node_type', 'originSessionId', 'modified'];
  const meta = d.fm.metadata && typeof d.fm.metadata === 'object' ? Object.entries(d.fm.metadata).filter(([k]) => !INTERNOS.includes(k)) : [];
  const lig = (l) => `<button class="ask-lig${l.id ? '' : ' falta'}" ${l.id ? `data-id="${l.id}"` : 'disabled'} title="${esc(l.descricao || (l.id ? '' : 'Ainda não existe'))}">${IC.elo}<span>${esc(l.nome)}</span>${l.descricao ? `<em>${esc(l.descricao)}</em>` : l.id ? '' : '<em>ainda não existe</em>'}</button>`;
  c.innerHTML = `<div class="ask-rolar"><div class="ask-visao">
    <section class="ask-quando">
      <h3>${s.instrucao ? 'Quando vale' : s.indice ? 'O que é' : 'Do que se trata'}</h3>
      <p>${s.descricao ? esc(s.descricao) : '<span class="ask-mudo">Sem descrição.</span>'}</p>
    </section>
    ${d.problemas.length ? `<section class="ask-probs">${d.problemas.map((p) => `<div class="ask-p ${p.nivel}">${IC.alerta}<span>${esc(p.msg)}</span></div>`).join('')}</section>` : ''}
    <div class="ask-cols">
      <div class="ask-col-a"><section><h3>Conteúdo</h3><div class="ask-md">${markdown(d.corpo)}</div></section></div>
      <aside class="ask-col-b">
        <section class="ask-ficha">
          ${s.tipoMem ? ficha('Tipo', TIPO_MEM[s.tipoMem]) : ''}
          ${s.indice || s.instrucao ? '' : ficha('No índice (MEMORY.md)', s.noIndice ? 'sim' : 'não')}
          ${ficha('Tamanho no contexto', '~' + num(d.tokens) + ' tokens')}
          ${ficha('Alterada', quando(s.alterado))}
          ${[...meta, ...extras].map(([k, v]) => ficha(k, valorFm(v))).join('')}
        </section>
        ${d.saem && d.saem.length ? `<section><h3>Aponta para <em>${d.saem.length}</em></h3><div class="ask-ligs">${d.saem.map(lig).join('')}</div></section>` : ''}
        ${d.chegam && d.chegam.length ? `<section><h3>Citada em <em>${d.chegam.length}</em></h3><div class="ask-ligs">${d.chegam.map(lig).join('')}</div></section>` : ''}
        ${d.sumario.length > 2 ? `<section><h3>Sumário</h3><div class="ask-sum">${d.sumario.map((h) => `<button data-linha="${h.linha}" style="padding-left:${(h.nivel - 1) * 12 + 8}px">${esc(limparMd(h.texto))}</button>`).join('')}</div></section>` : ''}
        <section><h3>Arquivo</h3><div class="ask-caminhos"><button class="ask-cam" data-copiar="${esc(s.dir + '\\' + s.principal)}" title="Copiar o caminho">${IC.copiar}<code>${esc(s.dir + '\\' + s.principal)}</code></button></div></section>
      </aside>
    </div>
  </div></div>`;
  c.querySelectorAll('[data-linha]').forEach((b) => { b.onclick = () => irPara(s.principal, +b.dataset.linha); });
  c.querySelectorAll('.ask-lig[data-id]').forEach((b) => { b.onclick = () => abrirSkill(b.dataset.id); });
  c.querySelectorAll('[data-wl]').forEach((b) => {
    const alvo = (d.saem || []).find((l) => l.nome === b.dataset.wl);
    if (alvo && alvo.id) b.onclick = () => abrirSkill(alvo.id); else { b.disabled = true; b.title = 'Ainda não existe'; }
  });
  c.querySelectorAll('[data-copiar]').forEach((b) => { b.onclick = () => navigator.clipboard.writeText(b.dataset.copiar).then(() => toast('Caminho copiado', 'ok')); });
}
const ficha = (k, v) => `<div class="ask-f"><span>${esc(k)}</span><b>${v}</b></div>`;
function valorFm(v) {
  if (Array.isArray(v)) return v.map((x) => `<code>${esc(String(x))}</code>`).join(' ');
  if (v && typeof v === 'object') return Object.entries(v).map(([a, b]) => `${esc(a)}: ${esc(String(b))}`).join('<br>');
  return esc(String(v));
}
function blocoArquivos(titulo, ic, lista, dica) {
  if (!lista.length) return '';
  return `<section><h3>${titulo} <em>${lista.length}</em></h3><p class="ask-dica">${dica}</p><div class="ask-arqs">${lista.slice(0, 60).map((a) => `<button data-rel="${esc(a.rel)}" title="Abrir no editor">${ic}<span>${esc(a.rel)}</span><em>${kb(a.tamanho)}</em></button>`).join('')}${lista.length > 60 ? `<p class="ask-dica">e mais ${lista.length - 60}…</p>` : ''}</div></section>`;
}
function irPara(rel, linha) { E.aba = 'editar'; E.arquivo = rel; pintar(); abrirArquivo(rel, linha); }

// ---------- editor ----------
function pintarEditor() {
  const d = E.det, s = d.skill, c = R.pg.querySelector('[data-corpo]');
  c.innerHTML = `<div class="ask-ed${ehMem(s) ? ' so-um' : ''}">
    <div class="ask-arvore">
      <div class="ask-arvore-h"><span>Arquivos</span><span><button class="icon-btn" data-novo-arq title="Novo arquivo">${IC.mais}</button></span></div>
      <div class="ask-arvore-l" data-arvore></div>
    </div>
    <div class="ask-ed-main">
      ${ehPlugin(s) ? `<div class="ask-aviso">${IC.plug}<span>Esta skill vem do plugin <b>${esc(s.plugin)}</b>: a próxima atualização do plugin desfaz o que você mudar aqui. Para manter, use <b>Copiar para…</b> no menu ⋯.</span></div>` : ''}
      ${s.instrucao ? `<div class="ask-aviso info">${IC.livro}<span>${esc(s.descricao)} Mudanças valem a partir da próxima conversa.</span></div>` : ''}
      ${s.atalhos.length ? `<div class="ask-aviso info">${IC.elo}<span>Pasta compartilhada: o que você salvar vale para ${s.agentes.map((a) => AG[a].nome).join(' e ')}.</span></div>` : ''}
      <div class="ask-ed-bar"><span class="ask-ed-nome" data-nome></span><span class="ask-ed-info" data-info></span><button class="chip" data-descartar hidden>Descartar</button><button class="chip primary" data-salvar disabled>${IC.salvar} Salvar <kbd>Ctrl+S</kbd></button></div>
      <div class="ask-ed-area" data-area></div>
    </div>
  </div>`;
  pintarArvore();
  c.querySelector('[data-novo-arq]').onclick = () => dialogoNovoArquivo();
  c.querySelector('[data-salvar]').onclick = () => salvar();
  c.querySelector('[data-descartar]').onclick = () => descartar();
  if (!R.edHost) { R.edHost = document.createElement('div'); R.edHost.className = 'ask-monaco'; }
  c.querySelector('[data-area]').appendChild(R.edHost);
}
function pintarArvore() {
  const el = R.pg && R.pg.querySelector('[data-arvore]');
  if (!el || !E.det) return;
  const id = E.det.skill.id;
  el.innerHTML = E.det.arquivos.map((a) => {
    const nivel = a.rel.split('/').length - 1;
    const nome = a.rel.split('/').pop();
    if (a.pasta) return `<div class="ask-no pasta" style="padding-left:${nivel * 12 + 8}px">${IC.pasta}<span>${esc(nome)}</span></div>`;
    const b = E.bufs.get(chave(id, a.rel));
    return `<button class="ask-no${a.rel === E.arquivo ? ' on' : ''}" data-rel="${esc(a.rel)}" style="padding-left:${nivel * 12 + 8}px" title="${esc(a.rel)}">${a.papel === 'script' ? IC.script : IC.arquivo}<span>${esc(nome)}</span>${b && sujoBuf(b) ? '<i class="ask-sujo"></i>' : ''}</button>`;
  }).join('');
  el.querySelectorAll('[data-rel]').forEach((b) => {
    b.onclick = () => abrirArquivo(b.dataset.rel);
    b.oncontextmenu = (e) => bs.showMenu(e, [
      { label: 'Mostrar no Explorer', icon: IC.pasta, action: () => tentar(() => chamar('abrir-pasta', { id, rel: b.dataset.rel })) },
      { label: 'Copiar caminho', icon: IC.copiar, action: () => navigator.clipboard.writeText(E.det.skill.dir + '\\' + b.dataset.rel.replace(/\//g, '\\')) },
      ...(b.dataset.rel !== 'SKILL.md' ? ['-', { label: 'Mandar para a Lixeira…', icon: IC.lixo, action: () => apagarArquivo(b.dataset.rel) }] : []),
    ], b.dataset.rel);
  });
}
const sujoBuf = (b) => b.model && !b.model.isDisposed() && b.model.getValue() !== b.original;
const mon = () => window.monaco || bs.monaco;

async function garantirEditor() {
  if (ed) return ed;
  const m = mon();
  if (!m) return null;
  ed = m.editor.create(R.edHost, {
    automaticLayout: true, minimap: { enabled: false }, wordWrap: 'on', fontSize: 13, scrollBeyondLastLine: false,
    renderWhitespace: 'selection', tabSize: 2, unicodeHighlight: { ambiguousCharacters: false },
  });
  ed.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.KeyS, () => salvar());
  return ed;
}

async function abrirArquivo(rel, linha) {
  if (!E.det) return;
  const id = E.det.skill.id;
  E.arquivo = rel;
  pintarArvore();
  const k = chave(id, rel);
  let b = E.bufs.get(k);
  if (!b) {
    const r = await tentar(() => chamar('ler', { id, rel }), 'Não consegui abrir o arquivo');
    if (!r || E.arquivo !== rel || !E.det || E.det.skill.id !== id) return;
    if (r.binario) { mostrarBinario(rel, r); return; }
    const m = mon();
    const ext = (rel.split('.').pop() || '').toLowerCase();
    b = { original: r.texto.replace(/\r\n/g, '\n'), alterado: r.alterado, crlf: r.crlf, rel, id };
    if (m) {
      b.model = m.editor.createModel(b.original, LING[ext] || 'plaintext');
      b.model.onDidChangeContent(() => estadoSujo());
    }
    E.bufs.set(k, b);
  }
  const editor = await garantirEditor();
  const area = R.pg && R.pg.querySelector('[data-area]');
  if (area && !area.contains(R.edHost)) { area.innerHTML = ''; area.appendChild(R.edHost); }
  if (!editor) { if (area) area.innerHTML = '<p class="ask-vazio">O editor da IDE ainda está carregando. Abra um arquivo qualquer e volte.</p>'; return; }
  editor.setModel(b.model);
  editor.layout();
  if (linha) { editor.revealLineInCenter(linha); editor.setPosition({ lineNumber: linha, column: 1 }); }
  editor.focus();
  estadoSujo();
}
function mostrarBinario(rel, r) {
  const area = R.pg && R.pg.querySelector('[data-area]');
  if (!area) return;
  if (R.edHost.parentElement) R.edHost.remove();
  area.innerHTML = `<div class="ask-bin">${IC.arquivo}<p><b>${esc(rel)}</b></p><p>${r.grande ? 'Arquivo grande demais para o editor' : 'Arquivo binário (imagem, fonte, pacote)'} · ${kb(r.tamanho)}</p><button class="chip" data-mostrar>${IC.pasta} Mostrar no Explorer</button></div>`;
  area.querySelector('[data-mostrar]').onclick = () => tentar(() => chamar('abrir-pasta', { id: E.det.skill.id, rel }));
  const nome = R.pg.querySelector('[data-nome]'); if (nome) nome.textContent = rel;
  const sv = R.pg.querySelector('[data-salvar]'); if (sv) sv.disabled = true;
}

function estadoSujo() {
  const sujos = [...E.bufs.values()].filter(sujoBuf);
  bs.pages.dirty('agent-skills', sujos.length > 0);
  if (!R.pg || !E.det) return;
  const b = E.bufs.get(chave(E.det.skill.id, E.arquivo));
  const nome = R.pg.querySelector('[data-nome]');
  if (nome) nome.innerHTML = `${esc(E.arquivo)}${b && sujoBuf(b) ? ' <i class="ask-sujo"></i>' : ''}`;
  const info = R.pg.querySelector('[data-info]');
  if (info && b && b.model) {
    const t = b.model.getValue();
    info.textContent = E.arquivo === E.det.skill.principal ? `${num(t.split('\n').length)} linhas · ~${num(Math.round(t.length / 4))} tokens` : `${num(t.split('\n').length)} linhas`;
  }
  const sv = R.pg.querySelector('[data-salvar]'); if (sv) sv.disabled = !(b && sujoBuf(b));
  const ds = R.pg.querySelector('[data-descartar]'); if (ds) ds.hidden = !(b && sujoBuf(b));
  // marca só o que mudou de estado, sem redesenhar a lista inteira a cada tecla
  const no = R.pg.querySelector(`.ask-no[data-rel="${CSS.escape(E.arquivo)}"]`);
  if (no) { const tem = no.querySelector('.ask-sujo'); if (b && sujoBuf(b) && !tem) no.insertAdjacentHTML('beforeend', '<i class="ask-sujo"></i>'); if (!(b && sujoBuf(b)) && tem) tem.remove(); }
  const it = lado.querySelector(`.ask-item[data-id="${E.det.skill.id}"] .ask-item-n`);
  if (it) { const algum = [...E.bufs.values()].some((x) => x.id === E.det.skill.id && sujoBuf(x)); const tem = it.querySelector('.ask-sujo'); if (algum && !tem) it.insertAdjacentHTML('beforeend', '<i class="ask-sujo"></i>'); if (!algum && tem) tem.remove(); }
}

async function salvarBuf(b, forcar = false) {
  const texto = b.model.getValue();
  try {
    const r = await chamar('salvar', { id: b.id, rel: b.rel, texto, alterado: b.alterado, crlf: b.crlf, forcar });
    b.original = texto; b.alterado = r.alterado;
    return true;
  } catch (e) {
    if (String(e.message || e).includes('mudou no disco')) return conflito(b);
    toast('Não consegui salvar ' + b.rel + ': ' + (e.message || e));
    return false;
  }
}
async function salvar() {
  const b = E.det && E.bufs.get(chave(E.det.skill.id, E.arquivo));
  if (!b || !sujoBuf(b)) return;
  if (await salvarBuf(b)) { toast('Salvo', 'ok'); await depoisDeSalvar(b); }
  estadoSujo();
}
async function depoisDeSalvar(b) {
  if (b.rel !== (E.skills.find((x) => x.id === b.id) ? 'SKILL.md' : (E.mems.find((x) => x.id === b.id) || {}).principal)) return;
  // o cabeçalho pode ter mudado (nome, descrição): relê a lista e os detalhes sem perder o editor
  const r = await tentar(() => chamar('lista', { projeto: projeto(), recarregar: true }));
  if (r) { E.locais = r.locais; E.skills = r.skills; }
  const d = await tentar(() => chamar('skill', { id: b.id }));
  if (d) E.det = d;
  pintarLado();
  if (E.det && !ehMem(E.det.skill) && E.det.problemas.some((p) => p.nivel === 'erro')) toast('Salvo, mas o cabeçalho tem problema: ' + E.det.problemas.find((p) => p.nivel === 'erro').msg);
}
function conflito(b) {
  return new Promise((ok) => {
    const d = window.dialog('askConflito', `<div class="dlg-hd"><span class="dlg-ic warn">${IC.alerta}</span><div><h3>${esc(b.rel)} mudou no disco</h3><p>Outro programa (talvez o próprio agente) salvou este arquivo depois que você abriu.</p></div></div>
      <div class="actions"><button class="chip" data-close>Cancelar</button><button class="chip" data-recarregar>Usar o do disco</button><button class="chip primary danger" data-forcar>Salvar o meu por cima</button></div>`, (el) => {
      el.querySelector('[data-forcar]').onclick = async () => { el.hidden = true; ok(await salvarBuf(b, true)); };
      el.querySelector('[data-recarregar]').onclick = async () => {
        el.hidden = true;
        const r = await tentar(() => chamar('ler', { id: b.id, rel: b.rel }));
        if (r && !r.binario) { b.original = r.texto.replace(/\r\n/g, '\n'); b.alterado = r.alterado; b.model.setValue(b.original); }
        ok(false);
      };
    });
    d.querySelector('[data-close]').addEventListener('click', () => ok(false));
  });
}
function descartar() {
  const b = E.det && E.bufs.get(chave(E.det.skill.id, E.arquivo));
  if (b && b.model) { b.model.setValue(b.original); estadoSujo(); }
}

// ---------- busca no conteúdo ----------
async function buscarConteudo(q) {
  E.busca = { q, resultados: [], carregando: true };
  if (!bs.pages.isActive('agent-skills')) bs.pages.open('agent-skills');
  pintar();
  // a busca respeita o filtro escolhido (Claude Code, Codex, De plugins...), mas não o texto digitado
  const ids = E.filtro !== 'todas' ? filtradas(E.filtro, '').map((s) => s.id) : null;
  const r = await tentar(() => chamar('buscar', { q, projeto: projeto(), ids, tipo: E.modo }), 'A busca falhou');
  if (!E.busca || E.busca.q !== q) return;
  E.busca = { q, resultados: (r && r.resultados) || [], carregando: false, filtro: ids ? (E.modo === 'memorias' ? FILTROS_MEM : FILTROS).find(([k]) => k === E.filtro)[1] : '', modo: E.modo };
  pintar();
}
function pintarBusca() {
  const B = E.busca;
  const palavras = norm(B.q).split(/\s+/).filter(Boolean);
  const total = B.resultados.reduce((t, r) => t + r.total, 0);
  R.pg.innerHTML = `<div class="ask-rolar"><div class="ask-busca-pg">
    <div class="ask-busca-h">
      <div><h2>Busca: “${esc(B.q)}”</h2><p>${B.carregando ? (E.modo === 'memorias' ? 'Procurando nas memórias…' : 'Procurando em todos os arquivos das skills…') : B.resultados.length ? `${num(B.resultados.length)} ${E.modo === 'memorias' ? 'arquivo(s)' : 'skill(s)'}, ${num(total)} linha(s)${B.filtro ? ` · só em ${esc(B.filtro)}` : ''}` : 'Nada tem todas essas palavras.'}</p></div>
      <button class="chip" data-fechar>Fechar a busca</button>
    </div>
    ${B.resultados.map((r) => `<div class="ask-res">
      <button class="ask-res-h" data-id="${r.id}"><b>${marcar(r.nome, palavras)}</b>${r.agentes.map((a) => `<span class="ask-tag ag-${a}">${AG[a].curto}</span>`).join('')}<em>${esc(r.titulo.replace(/^Claude Code · /, ''))} · ${num(r.total)} linha(s)</em></button>
      ${r.descricao ? `<p class="ask-res-d">${marcar(r.descricao.slice(0, 260), palavras)}${r.descricao.length > 260 ? '…' : ''}</p>` : ''}
      ${r.linhas.map((l) => `<button class="ask-res-l" data-id="${r.id}" data-rel="${esc(l.rel)}" data-linha="${l.linha}"><code>${esc(l.rel)}:${l.linha}</code><span>${marcar(l.texto, palavras)}</span></button>`).join('')}
      ${r.total > r.linhas.length ? `<p class="ask-dica">e mais ${num(r.total - r.linhas.length)} linha(s)…</p>` : ''}
    </div>`).join('')}
  </div></div>`;
  R.pg.querySelector('[data-fechar]').onclick = () => { E.busca = null; pintar(); };
  R.pg.querySelectorAll('.ask-res-h').forEach((b) => { b.onclick = () => abrirSkill(b.dataset.id); });
  R.pg.querySelectorAll('.ask-res-l').forEach((b) => { b.onclick = () => { E.busca = null; abrirSkill(b.dataset.id, { aba: 'editar', arquivo: b.dataset.rel, linha: +b.dataset.linha }); }; });
}
// destaca as palavras sem quebrar acentos: compara na versão sem acento, recorta no texto original
function marcar(texto, palavras) {
  const t = String(texto || '');
  const n = norm(t);
  if (n.length !== t.length || !palavras.length) return esc(t);
  const marcas = new Array(t.length).fill(false);
  for (const w of palavras) { let i = n.indexOf(w); while (i >= 0) { for (let j = i; j < i + w.length; j++) marcas[j] = true; i = n.indexOf(w, i + w.length); } }
  let out = '', em = false;
  for (let i = 0; i < t.length; i++) {
    if (marcas[i] && !em) { out += '<mark>'; em = true; }
    if (!marcas[i] && em) { out += '</mark>'; em = false; }
    out += esc(t[i]);
  }
  return out + (em ? '</mark>' : '');
}

// ---------- ações ----------
function menuSkill(e) {
  const s = skillAtual();
  if (ehMem(s)) {
    const f = s.dir + '\\' + s.principal;
    return bs.showMenu(e, [
      { label: 'Mostrar no Explorer', icon: IC.pasta, action: () => tentar(() => chamar('abrir-pasta', { id: s.id })) },
      { label: 'Copiar caminho', icon: IC.copiar, action: () => navigator.clipboard.writeText(f).then(() => toast('Caminho copiado', 'ok')) },
      ...(s.instrucao || s.indice ? [] : ['-', { label: 'Remover a memória…', icon: IC.lixo, action: () => dialogoRemoverMem() }]),
    ], s.nome);
  }
  const outros = E.locais.filter((l) => l.destino).filter((l) => l.id !== s.local && !s.tambem.some((t) => t.local === l.id));
  bs.showMenu(e, [
    { label: 'Copiar para…', icon: IC.copiar, action: () => dialogoCopiar('copia') },
    ...(s.tipo !== 'plugin' && outros.length ? [{ label: 'Compartilhar com outro agente…', icon: IC.elo, action: () => dialogoCopiar('atalho') }] : []),
    { label: 'Copiar caminho da pasta', icon: IC.pasta, action: () => navigator.clipboard.writeText(s.dir).then(() => toast('Caminho copiado', 'ok')) },
    ...(s.tipo !== 'plugin' && !s.sistema ? ['-',
      ...s.atalhos.map((a) => ({ label: `Tirar o atalho de ${a.split(/[\\/]/).slice(-3, -1).join('/')}`, icon: IC.elo, action: () => tirarAtalho(a) })),
      { label: 'Remover a skill…', icon: IC.lixo, action: () => dialogoRemover() }] : []),
  ], s.nome);
}

function opcoesDestino(sel, excluir = []) {
  return E.locais.filter((l) => l.destino && !excluir.includes(l.id)).map((l) => `<option value="${esc(l.id)}"${l.id === sel ? ' selected' : ''}>${esc(l.titulo)} (${esc(l.dica)})</option>`).join('');
}

function dialogoNova() {
  const temProj = E.locais.some((l) => l.tipo === 'projeto');
  window.dialog('askNova', `<div class="dlg-hd"><span class="dlg-ic">${ICON}</span><div><h3>Nova skill</h3><p>Cria a pasta com um SKILL.md pronto para você escrever as instruções.</p></div></div>
    <label class="fld">Nome<input id="askNNome" spellcheck="false" autocomplete="off" placeholder="revisar-pr"></label>
    <p class="where" id="askNAviso">Letras minúsculas, números e hífen. Vira o nome da pasta e o campo name.</p>
    <label class="fld">Quando o agente deve usar<textarea id="askNDesc" rows="3" placeholder="Revisa pull requests do time seguindo o guia interno. Use quando pedirem para revisar um PR ou um diff."></textarea></label>
    <div class="fld">Quem usa
      <label class="chk"><input type="radio" name="askNQuem" value="os-dois" checked>Claude Code e Codex <em class="ask-mudo">(pasta em ~/.agents/skills e atalho em ~/.claude/skills)</em></label>
      <label class="chk"><input type="radio" name="askNQuem" value="claude">Só o Claude Code</label>
      <label class="chk"><input type="radio" name="askNQuem" value="codex">Só o Codex</label>
      ${temProj ? `<label class="chk"><input type="checkbox" id="askNProj">Só neste projeto (${esc(projeto().split(/[\\/]/).pop())})</label>` : ''}
    </div>
    <div class="actions"><button class="chip" data-close>Cancelar</button><button class="chip primary" id="askNOk">Criar</button></div>`, (el) => {
    const nome = el.querySelector('#askNNome');
    nome.oninput = () => { const v = nome.value; const lim = v.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9-]+/g, '-').replace(/^-+/, ''); if (v !== lim) nome.value = lim; };
    setTimeout(() => nome.focus(), 30);
    el.querySelector('#askNOk').onclick = async () => {
      const quem = el.querySelector('input[name="askNQuem"]:checked').value;
      const proj = el.querySelector('#askNProj') && el.querySelector('#askNProj').checked;
      const mapa = proj ? { 'os-dois': ['pj-agents', 'pj-claude'], claude: ['pj-claude'], codex: ['pj-agents'] } : { 'os-dois': ['agents', 'claude'], claude: ['claude'], codex: ['agents'] };
      const nomeV = nome.value.replace(/-+$/, '');
      if (!nomeV) { nome.focus(); return; }
      const r = await tentar(() => chamar('nova', { nome: nomeV, descricao: el.querySelector('#askNDesc').value, destinos: mapa[quem], projeto: projeto() }), 'Não consegui criar');
      if (!r) return;
      el.hidden = true;
      await carregar(true);
      toast('Skill criada', 'ok');
      if (r.id) abrirSkill(r.id, { aba: 'editar', arquivo: 'SKILL.md' });
    };
  });
}

function dialogoCopiar(modo) {
  const s = skillAtual();
  const ja = [s.local, ...s.tambem.map((t) => t.local)];
  const opts = opcoesDestino(null, modo === 'atalho' ? ja : []);
  if (!opts) return toast('Não há outro lugar para onde levar esta skill.');
  const atalho = modo === 'atalho';
  window.dialog('askCopiar', `<div class="dlg-hd"><span class="dlg-ic">${atalho ? IC.elo : IC.copiar}</span><div><h3>${atalho ? 'Compartilhar' : 'Copiar'} ${esc(s.nome)}</h3><p>${atalho ? 'Cria um atalho para a mesma pasta: os dois agentes leem e você edita num lugar só.' : 'Faz uma cópia independente da pasta inteira: mexer numa não muda a outra.'}</p></div></div>
    <label class="fld">Para<select id="askCDest">${opts}</select></label>
    ${atalho ? '' : `<label class="fld">Nome da cópia<input id="askCNome" spellcheck="false" autocomplete="off" value="${esc(s.pasta)}"></label>`}
    <div class="actions"><button class="chip" data-close>Cancelar</button><button class="chip primary" id="askCOk">${atalho ? 'Compartilhar' : 'Copiar'}</button></div>`, (el) => {
    el.querySelector('#askCOk').onclick = async () => {
      const nome = atalho ? s.pasta : el.querySelector('#askCNome').value.trim();
      const r = await tentar(() => chamar('copiar', { id: s.id, destino: el.querySelector('#askCDest').value, nome, modo: atalho ? 'atalho' : 'copia' }), atalho ? 'Não consegui compartilhar' : 'Não consegui copiar');
      if (!r) return;
      el.hidden = true;
      await carregar(true);
      toast(atalho ? 'Compartilhada' : 'Copiada', 'ok');
      if (r.id) abrirSkill(r.id);
    };
  });
}

function dialogoRemover() {
  const s = skillAtual();
  const outros = s.atalhos.length ? ` Os atalhos dela (${s.atalhos.length}) saem junto: ${s.agentes.map((a) => AG[a].nome).join(' e ')} deixa${s.agentes.length > 1 ? 'm' : ''} de ver.` : '';
  window.dialog('askRemover', `<div class="dlg-hd"><span class="dlg-ic del">${IC.lixo}</span><div><h3>Remover ${esc(s.nome)}?</h3><p>A pasta vai para a Lixeira do Windows: dá para restaurar de lá.${esc(outros)}</p></div></div>
    <p class="where"><code>${esc(s.dir)}</code></p>
    <div class="actions"><button class="chip" data-close>Cancelar</button><button class="chip primary danger" id="askROk">Mandar para a Lixeira</button></div>`, (el) => {
    el.querySelector('#askROk').onclick = async () => {
      const r = await tentar(() => chamar('remover', { id: s.id }), 'Não consegui remover');
      if (!r) return;
      el.hidden = true;
      for (const [k, b] of E.bufs) if (b.id === s.id) { b.model && b.model.dispose(); E.bufs.delete(k); }
      E.sel = null; E.det = null;
      estadoSujo();
      await carregar(true);
      toast('Skill na Lixeira', 'ok');
    };
  });
}
function dialogoRemoverMem() {
  const s = skillAtual();
  window.dialog('askRemMem', `<div class="dlg-hd"><span class="dlg-ic del">${IC.lixo}</span><div><h3>Esquecer ${esc(s.nome)}?</h3><p>O arquivo vai para a Lixeira do Windows (dá para restaurar) e a linha dele sai do MEMORY.md: o agente deixa de lembrar disso.</p></div></div>
    <div class="actions"><button class="chip" data-close>Cancelar</button><button class="chip primary danger" id="askRMOk">Mandar para a Lixeira</button></div>`, (el) => {
    el.querySelector('#askRMOk').onclick = async () => {
      const r = await tentar(() => chamar('remover', { id: s.id }), 'Não consegui remover');
      if (!r) return;
      el.hidden = true;
      for (const [k, b] of E.bufs) if (b.id === s.id) { b.model && b.model.dispose(); E.bufs.delete(k); }
      E.sel = null; E.det = null;
      estadoSujo();
      await carregar(true);
      toast('Memória na Lixeira', 'ok');
    };
  });
}
function dialogoNovaMemoria() {
  const pastas = E.memLocais.filter((l) => l.destino);
  if (!pastas.length) return toast('Não achei pastas de memória do Claude Code.');
  const pad = (pastas.find((l) => l.atual) || pastas.find((l) => l.casa) || pastas[0]).id;
  window.dialog('askNovaMem', `<div class="dlg-hd"><span class="dlg-ic">${IC.livro}</span><div><h3>Nova memória</h3><p>Um fato que o Claude Code deve lembrar nas próximas conversas. Entra também uma linha no MEMORY.md, que é por onde ele acha.</p></div></div>
    <label class="fld">Nome<input id="askMNome" spellcheck="false" autocomplete="off" placeholder="deploy-so-sexta"></label>
    <label class="fld">Resumo de uma linha<input id="askMDesc" autocomplete="off" placeholder="Deploy em produção só na sexta, depois das 18h"></label>
    <div class="fld">Tipo<div class="seg ask-seg" id="askMTipo">${Object.entries(TIPO_MEM).map(([k, t]) => `<button type="button" data-t="${k}" class="${k === 'project' ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    <label class="fld">Pasta<select id="askMLoc">${pastas.map((l) => `<option value="${esc(l.id)}"${l.id === pad ? ' selected' : ''}>${esc(l.titulo.replace(/^Claude Code · /, ''))} (${esc(l.dica)})</option>`).join('')}</select></label>
    <div class="actions"><button class="chip" data-close>Cancelar</button><button class="chip primary" id="askMOk">Criar</button></div>`, (el) => {
    const nome = el.querySelector('#askMNome');
    let tipo = 'project';
    nome.oninput = () => { const v = nome.value; const lim = v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9-]+/g, '-').replace(/^-+/, ''); if (v !== lim) nome.value = lim; };
    el.querySelectorAll('#askMTipo [data-t]').forEach((b) => { b.onclick = () => { tipo = b.dataset.t; el.querySelectorAll('#askMTipo [data-t]').forEach((x) => x.classList.toggle('on', x === b)); }; });
    setTimeout(() => nome.focus(), 30);
    el.querySelector('#askMOk').onclick = async () => {
      const n = nome.value.replace(/-+$/, '');
      if (!n) return nome.focus();
      const desc = el.querySelector('#askMDesc').value.trim();
      const r = await tentar(() => chamar('nova-memoria', { local: el.querySelector('#askMLoc').value, nome: n, descricao: desc, titulo: desc || n, tipo }), 'Não consegui criar');
      if (!r) return;
      el.hidden = true;
      await carregar(true);
      toast('Memória criada', 'ok');
      if (r.id) abrirSkill(r.id, { aba: 'editar' });
    };
  });
}
async function tirarAtalho(dir) {
  const s = skillAtual();
  const r = await tentar(() => chamar('remover', { id: s.id, onde: 'atalho', dir }), 'Não consegui tirar o atalho');
  if (!r) return;
  await carregar(true);
  toast('Atalho removido: a pasta continua onde estava', 'ok');
  const nova = E.skills.find((x) => x.real === s.real);
  if (nova) abrirSkill(nova.id);
}

function dialogoNovoArquivo() {
  const s = skillAtual();
  window.dialog('askNovoArq', `<div class="dlg-hd"><span class="dlg-ic">${IC.arquivo}</span><div><h3>Novo arquivo em ${esc(s.nome)}</h3><p>Use / para criar dentro de uma pasta, como <code>scripts/rodar.py</code> ou <code>references/guia.md</code>.</p></div></div>
    <label class="fld">Caminho<input id="askAPath" spellcheck="false" autocomplete="off" placeholder="references/guia.md"></label>
    <div class="actions"><button class="chip" data-close>Cancelar</button><button class="chip primary" id="askAOk">Criar</button></div>`, (el) => {
    const inp = el.querySelector('#askAPath');
    setTimeout(() => inp.focus(), 30);
    const criar = async () => {
      const rel = inp.value.trim().replace(/\\/g, '/').replace(/^\/+/, '');
      if (!rel) return inp.focus();
      const r = await tentar(() => chamar('novo-arquivo', { id: s.id, rel }), 'Não consegui criar');
      if (!r) return;
      el.hidden = true;
      const d = await tentar(() => chamar('skill', { id: s.id }));
      if (d) E.det = d;
      E.arquivo = r.rel;
      pintar();
      abrirArquivo(r.rel);
    };
    el.querySelector('#askAOk').onclick = criar;
    inp.onkeydown = (e) => { if (e.key === 'Enter') criar(); };
  });
}
function apagarArquivo(rel) {
  const s = skillAtual();
  window.dialog('askApArq', `<div class="dlg-hd"><span class="dlg-ic del">${IC.lixo}</span><div><h3>Mandar ${esc(rel)} para a Lixeira?</h3><p>Dá para restaurar pela Lixeira do Windows.</p></div></div>
    <div class="actions"><button class="chip" data-close>Cancelar</button><button class="chip primary danger" id="askApOk">Mandar para a Lixeira</button></div>`, (el) => {
    el.querySelector('#askApOk').onclick = async () => {
      const r = await tentar(() => chamar('apagar-arquivo', { id: s.id, rel }), 'Não consegui apagar');
      if (!r) return;
      el.hidden = true;
      const b = E.bufs.get(chave(s.id, rel));
      if (b) { b.model && b.model.dispose(); E.bufs.delete(chave(s.id, rel)); }
      const d = await tentar(() => chamar('skill', { id: s.id }));
      if (d) E.det = d;
      if (E.arquivo === rel) E.arquivo = 'SKILL.md';
      pintar();
      abrirArquivo(E.arquivo);
      estadoSujo();
    };
  });
}

// ---------- markdown (só o que as skills usam; tudo escapado, nada de HTML de fora) ----------
const limparMd = (t) => String(t).replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
function inline(t) {
  return esc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
    .replace(/\[\[([^\]\n]+)\]\]/g, (m, n) => `<button class="ask-wl" data-wl="${n.trim()}">${n.trim()}</button>`)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, url) => `<span class="ask-link" title="${url}">${txt}</span>`);
}
function markdown(fonte) {
  const ls = String(fonte || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;
  while (i < ls.length) {
    const l = ls[i];
    if (/^\s*```/.test(l)) {
      const lang = l.trim().slice(3);
      const bloco = [];
      i++;
      while (i < ls.length && !/^\s*```/.test(ls[i])) bloco.push(ls[i++]);
      i++;
      out.push(`<pre${lang ? ` data-lang="${esc(lang)}"` : ''}><code>${esc(bloco.join('\n'))}</code></pre>`);
      continue;
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*$/.exec(l);
    if (h) { const n = Math.min(h[1].length + 1, 6); out.push(`<h${n}>${inline(h[2])}</h${n}>`); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(l) && i + 1 < ls.length && /^\s*\|?[\s:-]+\|/.test(ls[i + 1])) {
      const cel = (x) => x.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const cab = cel(l);
      i += 2;
      const corpo = [];
      while (i < ls.length && /^\s*\|.*\|\s*$/.test(ls[i])) corpo.push(cel(ls[i++]));
      out.push(`<div class="ask-tab"><table><thead><tr>${cab.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${corpo.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (/^\s*>/.test(l)) {
      const q = [];
      while (i < ls.length && /^\s*>/.test(ls[i])) q.push(ls[i++].replace(/^\s*>\s?/, ''));
      out.push(`<blockquote>${markdown(q.join('\n'))}</blockquote>`);
      continue;
    }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {
      const ord = /^\s*\d/.test(l);
      const itens = [];
      while (i < ls.length && (/^\s*([-*+]|\d+[.)])\s+/.test(ls[i]) || (/^\s{2,}\S/.test(ls[i]) && itens.length))) {
        const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(ls[i]);
        if (m) itens.push({ n: Math.floor(m[1].length / 2), t: m[3] }); else itens[itens.length - 1].t += ' ' + ls[i].trim();
        i++;
      }
      out.push(`<${ord ? 'ol' : 'ul'}>${itens.map((x) => `<li style="margin-left:${x.n * 16}px">${inline(x.t.replace(/^\[( |x)\]\s*/i, (m0, c) => (c.trim() ? '☑ ' : '☐ ')))}</li>`).join('')}</${ord ? 'ol' : 'ul'}>`);
      continue;
    }
    if (!l.trim()) { i++; continue; }
    const p = [];
    while (i < ls.length && ls[i].trim() && !/^\s*(```|#{1,6}\s|>|([-*+]|\d+[.)])\s+|\|)/.test(ls[i])) p.push(ls[i++].trim());
    if (!p.length) { out.push(`<p>${inline(ls[i++])}</p>`); continue; }
    out.push(`<p>${inline(p.join(' '))}</p>`);
  }
  return out.join('');
}

// ---------- registro ----------
bs.tools.register({
  id: 'agent-skills', title: 'Agent Skills', icon: ICON, order: 45, page: 'agent-skills',
  render() { bs.$('#toolBody').replaceChildren(lado); pintarLado(); if (!E.carregado) carregar(); },
});
bs.pages.register({
  id: 'agent-skills', title: 'Agent Skills', icon: ICON, pinned: true, render: montar,
  show() { if (!E.carregado) carregar(); if (ed) ed.layout(); },
  async save() { for (const b of E.bufs.values()) if (sujoBuf(b) && await salvarBuf(b)) await depoisDeSalvar(b); estadoSujo(); pintar(); if (E.aba === 'editar') abrirArquivo(E.arquivo); },
  discard() { for (const b of E.bufs.values()) if (b.model && sujoBuf(b)) b.model.setValue(b.original); estadoSujo(); },
  unsaved() { return [...E.bufs.values()].filter(sujoBuf).map((b) => { const s = todos().find((x) => x.id === b.id); return ehMem(s) ? s.nome : (s?.nome || '') + '/' + b.rel; }).join(', '); },
});
bs.actions.add([
  { label: 'Agent Skills: abrir', icon: ICON, run: () => bs.pages.open('agent-skills') },
  { label: 'Agent Skills: nova skill', icon: ICON, run: () => dialogoNova() },
  { label: 'Agent Skills: memórias dos agentes', icon: ICON, run: () => { trocarModo('memorias'); bs.pages.open('agent-skills'); } },
  { label: 'Agent Skills: nova memória', icon: ICON, run: () => dialogoNovaMemoria() },
]);
bs.hooks.on('project:select', () => { if (E.carregado) carregar(true); });
plugin.onUnload(() => {
  for (const b of E.bufs.values()) if (b.model && !b.model.isDisposed()) b.model.dispose();
  if (ed) ed.dispose();
});
