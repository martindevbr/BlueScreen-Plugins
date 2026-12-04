// Núcleo do Agent Skills: onde cada agente guarda as skills, varredura das pastas, leitura do cabeçalho YAML do
// SKILL.md, conferência do padrão e busca no conteúdo. Sem dependências e sem nada da IDE, para os testes rodarem
// com `node tests/skills.test.mjs`.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

export const AGENTES = { claude: 'Claude Code', codex: 'Codex' };
const PULAR = new Set(['node_modules', '.git', '.trash', '__pycache__', '.venv', 'venv']);
const MAX_TEXTO = 1 << 20; // busca e editor: arquivos de até 1 MB
export const NOME_VALIDO = /^[a-z0-9][a-z0-9-]{0,63}$/;

// ---------- locais ----------
// As pastas que cada agente lê. CLAUDE_CONFIG_DIR e CODEX_HOME mudam a pasta base, como nos próprios agentes.
export function locais({ home = os.homedir(), env = process.env, projeto = '' } = {}) {
  const claude = env.CLAUDE_CONFIG_DIR || path.join(home, '.claude');
  const codex = env.CODEX_HOME || path.join(home, '.codex');
  const L = [
    { id: 'claude', titulo: 'Claude Code', dica: '~/.claude/skills', dir: path.join(claude, 'skills'), agentes: ['claude'], tipo: 'usuario', destino: true },
    { id: 'agents', titulo: 'Codex', dica: '~/.agents/skills', dir: path.join(home, '.agents', 'skills'), agentes: ['codex'], tipo: 'usuario', destino: true },
    { id: 'codex', titulo: 'Codex (pasta antiga)', dica: '~/.codex/skills', dir: path.join(codex, 'skills'), agentes: ['codex'], tipo: 'usuario', sistema: '.system' },
  ];
  for (const p of pluginsClaude(claude)) L.push({ id: 'cp:' + p.nome, titulo: p.nome, dica: 'plugin do Claude Code', dir: p.dir, agentes: ['claude'], tipo: 'plugin', plugin: p.nome, fundo: true });
  for (const p of pluginsCodex(codex)) L.push({ id: 'xp:' + p.nome, titulo: p.nome, dica: 'plugin do Codex', dir: p.dir, agentes: ['codex'], tipo: 'plugin', plugin: p.nome, fundo: true });
  if (projeto) {
    const nome = path.basename(projeto);
    L.push(
      { id: 'pj-claude', titulo: `${nome} · Claude Code`, dica: '.claude/skills do projeto', dir: path.join(projeto, '.claude', 'skills'), agentes: ['claude'], tipo: 'projeto', destino: true },
      { id: 'pj-agents', titulo: `${nome} · Codex`, dica: '.agents/skills do projeto', dir: path.join(projeto, '.agents', 'skills'), agentes: ['codex'], tipo: 'projeto', destino: true },
      { id: 'pj-codex', titulo: `${nome} · Codex (pasta antiga)`, dica: '.codex/skills do projeto', dir: path.join(projeto, '.codex', 'skills'), agentes: ['codex'], tipo: 'projeto' },
    );
  }
  return L;
}

// plugins do Claude Code: só a versão instalada de cada um (installed_plugins.json), não o cache inteiro
function pluginsClaude(base) {
  let j;
  try { j = JSON.parse(fs.readFileSync(path.join(base, 'plugins', 'installed_plugins.json'), 'utf8')); } catch { return []; }
  const out = [];
  for (const [chave, lista] of Object.entries(j.plugins || {})) {
    const inst = Array.isArray(lista) ? lista[lista.length - 1] : lista;
    if (inst && inst.installPath && existe(inst.installPath)) out.push({ nome: chave.split('@')[0], dir: inst.installPath });
  }
  return out.sort((a, b) => a.nome.localeCompare(b.nome));
}

// plugins do Codex: plugins/cache/<loja>/<plugin>/<versão>; vale a versão mais recente da pasta
function pluginsCodex(base) {
  const cache = path.join(base, 'plugins', 'cache');
  const out = [];
  for (const loja of subpastas(cache)) for (const pl of subpastas(path.join(cache, loja))) {
    const versoes = subpastas(path.join(cache, loja, pl)).map((v) => ({ v, t: mtime(path.join(cache, loja, pl, v)) })).sort((a, b) => b.t - a.t);
    if (versoes.length) out.push({ nome: pl, dir: path.join(cache, loja, pl, versoes[0].v) });
  }
  return out.sort((a, b) => a.nome.localeCompare(b.nome));
}

// ---------- varredura ----------
export function varrer(lista) {
  const skills = [];
  const porReal = new Map();
  for (const loc of lista) {
    if (!existe(loc.dir)) continue;
    for (const dir of acharSkills(loc.dir, loc.fundo ? 6 : 2, loc.sistema)) {
      const real = realpath(dir);
      const ja = porReal.get(real);
      // a mesma pasta vista por dois agentes (atalho de ~/.claude/skills para ~/.agents/skills): uma skill só
      if (ja) {
        for (const a of loc.agentes) if (!ja.agentes.includes(a)) ja.agentes.push(a);
        if (ehAtalho(dir)) { ja.atalhos.push(dir); ja.tambem.push({ local: loc.id, titulo: loc.titulo }); continue; }
        // a pasta de verdade manda: a skill passa a ser "de" quem guarda a pasta, e o atalho vira o "também"
        ja.tambem.push({ local: ja.local, titulo: ja.titulo });
        Object.assign(ja, { local: loc.id, titulo: loc.titulo, tipo: loc.tipo, plugin: loc.plugin || '' });
        continue;
      }
      const s = resumo(dir, loc);
      if (ehAtalho(dir)) { s.atalhos.push(dir); s.dir = real; }
      porReal.set(real, s);
      skills.push(s);
    }
  }
  return skills;
}

function acharSkills(raiz, fundo, sistema) {
  const achados = [];
  const andar = (dir, nivel) => {
    if (existe(path.join(dir, 'SKILL.md'))) { if (dir !== raiz) achados.push(dir); return; }
    if (nivel >= fundo) return;
    for (const nome of subpastas(dir)) {
      if (PULAR.has(nome) || (nome.startsWith('.') && nome !== sistema)) continue;
      andar(path.join(dir, nome), nivel + 1);
    }
  };
  andar(raiz, 0);
  return achados.sort((a, b) => a.localeCompare(b));
}

function resumo(dir, loc) {
  const arq = path.join(dir, 'SKILL.md');
  const texto = lerSeguro(arq);
  const { fm } = cabecalho(texto);
  const st = stat(arq);
  const real = realpath(dir);
  return {
    id: crypto.createHash('sha1').update(real.toLowerCase()).digest('hex').slice(0, 12),
    pasta: path.basename(dir),
    nome: String(fm.name || path.basename(dir)),
    descricao: String(fm.description || ''),
    dir, real,
    local: loc.id, titulo: loc.titulo, tipo: loc.tipo, plugin: loc.plugin || '',
    sistema: !!(loc.sistema && dir.split(path.sep).includes(loc.sistema)),
    agentes: [...loc.agentes],
    tambem: [], atalhos: [],
    tamanho: st ? st.size : 0,
    alterado: st ? st.mtimeMs : 0,
    problemas: conferir(texto, path.basename(dir)).filter((p) => p.nivel === 'erro').length,
    kind: 'skill', principal: 'SKILL.md',
  };
}

// ---------- cabeçalho YAML ----------
// Lê o que as skills usam: chave: valor, "aspas", 'aspas', [a, b], listas com "- ", blocos > e |, e um nível de
// mapa aninhado (metadata:). Não é um YAML completo, e não precisa ser.
export function cabecalho(texto) {
  const t = String(texto || '').replace(/^﻿/, '').replace(/\r\n/g, '\n');
  const m = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(t);
  if (!m) return { fm: {}, corpo: t, tem: false, linhaCorpo: 1 };
  const fm = {};
  const linhas = m[1].split('\n');
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    const k = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(l);
    if (!k) continue;
    const [, chave, resto] = k;
    const filhos = [];
    while (i + 1 < linhas.length && (/^\s+\S/.test(linhas[i + 1]) || (linhas[i + 1].trim() === '' && i + 2 < linhas.length && /^\s+\S/.test(linhas[i + 2])))) filhos.push(linhas[++i]);
    const v = resto.trim();
    if (/^[>|][+-]?$/.test(v)) {
      const recuo = Math.min(...filhos.filter((f) => f.trim()).map((f) => f.match(/^\s*/)[0].length));
      const partes = filhos.map((f) => f.slice(recuo));
      fm[chave] = v[0] === '>' ? partes.join('\n').replace(/([^\n])\n(?=[^\n])/g, '$1 ').trim() : partes.join('\n').trim();
    } else if (v === '' && filhos.length && filhos.every((f) => !f.trim() || /^\s*- /.test(f))) {
      fm[chave] = filhos.filter((f) => f.trim()).map((f) => escalar(f.replace(/^\s*- /, '')));
    } else if (v === '' && filhos.length) {
      const sub = {};
      for (const f of filhos) { const s = /^\s+([A-Za-z0-9_-]+):\s*(.*)$/.exec(f); if (s) sub[s[1]] = escalar(s[2]); }
      fm[chave] = sub;
    } else {
      fm[chave] = escalar(v + (filhos.length ? ' ' + filhos.map((f) => f.trim()).join(' ') : ''));
    }
  }
  return { fm, corpo: t.slice(m[0].length), tem: true, linhaCorpo: m[0].split('\n').length };
}

function escalar(v) {
  v = String(v).trim();
  if (/^".*"$/.test(v)) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
  if (/^'.*'$/.test(v)) return v.slice(1, -1).replace(/''/g, "'");
  if (/^\[.*\]$/.test(v)) return v.slice(1, -1).split(',').map((x) => escalar(x)).filter((x) => x !== '');
  if (v === 'true' || v === 'false') return v === 'true';
  return v;
}

// ---------- conferência ----------
// O padrão das Agent Skills (o mesmo no Claude Code e no Codex): cabeçalho com name e description, name em
// minúsculas com hífen, até 64 caracteres, igual ao nome da pasta, description de até 1024 caracteres.
export function conferir(texto, pasta) {
  const p = [];
  const erro = (msg) => p.push({ nivel: 'erro', msg });
  const aviso = (msg) => p.push({ nivel: 'aviso', msg });
  const { fm, corpo, tem } = cabecalho(texto);
  if (!tem) { erro('Falta o cabeçalho entre --- no começo do SKILL.md (com name e description).'); return p; }
  const nome = fm.name;
  const desc = fm.description;
  if (!nome) erro('Falta o campo name no cabeçalho.');
  else if (!NOME_VALIDO.test(String(nome))) erro('O name só pode ter letras minúsculas, números e hífen (até 64 caracteres).');
  else if (pasta && String(nome) !== pasta) aviso(`O name ("${nome}") é diferente do nome da pasta ("${pasta}").`);
  if (!desc) erro('Falta o campo description: é por ele que o agente decide quando usar a skill.');
  else if (String(desc).length > 1024) erro(`A description tem ${String(desc).length} caracteres; o limite é 1024.`);
  else if (String(desc).length < 40) aviso('A description está muito curta: diga o que a skill faz e quando usar.');
  if (!corpo.trim()) aviso('O SKILL.md não tem instruções depois do cabeçalho.');
  const linhas = corpo.split('\n').length;
  if (linhas > 500) aviso(`O SKILL.md tem ${linhas} linhas: o recomendado é até 500, com o resto em arquivos de referência.`);
  return p;
}

// títulos do SKILL.md, para o sumário da Visão geral
export function sumario(texto) {
  const { corpo, linhaCorpo } = cabecalho(texto);
  const out = [];
  let bloco = false;
  corpo.split('\n').forEach((l, i) => {
    if (/^\s*```/.test(l)) bloco = !bloco;
    const h = !bloco && /^(#{1,4})\s+(.+?)\s*#*\s*$/.exec(l);
    if (h) out.push({ nivel: h[1].length, texto: h[2], linha: i + linhaCorpo });
  });
  return out;
}

// ---------- arquivos da skill ----------
export function arquivos(dir, max = 600) {
  const out = [];
  const andar = (d, rel) => {
    let itens;
    try { itens = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    itens.sort((a, b) => (b.isDirectory() - a.isDirectory()) || a.name.localeCompare(b.name));
    for (const it of itens) {
      if (out.length >= max) return;
      if (PULAR.has(it.name)) continue;
      const r = rel ? rel + '/' + it.name : it.name;
      const full = path.join(d, it.name);
      const st = stat(full);
      if (!st) continue;
      if (st.isDirectory()) { out.push({ rel: r, pasta: true }); andar(full, r); }
      else out.push({ rel: r, tamanho: st.size, alterado: st.mtimeMs });
    }
  };
  andar(dir, '');
  return out;
}

export function papel(rel) {
  const r = rel.toLowerCase();
  if (r === 'skill.md') return 'instrucoes';
  if (/^scripts?\//.test(r) || /\.(py|js|mjs|cjs|ts|sh|ps1|bat|cmd|rb|go|rs)$/.test(r)) return 'script';
  if (/^(references?|docs?|referencias?)\//.test(r) || /\.(md|txt|rst)$/.test(r)) return 'referencia';
  return 'recurso';
}

// ---------- caminhos seguros ----------
// toda escrita e leitura precisa cair dentro de uma pasta de skills conhecida (sem ../ escapando)
export function dentro(alvo, raizes) {
  const a = path.resolve(alvo).toLowerCase();
  return raizes.some((r) => { const b = path.resolve(r).toLowerCase(); return a === b || a.startsWith(b + path.sep); });
}
export function juntar(dir, rel) {
  const full = path.resolve(dir, String(rel || '').replace(/^[\\/]+/, ''));
  if (!dentro(full, [dir])) throw Object.assign(new Error('Caminho fora da skill.'), { status: 400 });
  return full;
}

// ---------- busca ----------
const cache = new Map(); // arquivo -> { t, texto }
export const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function lerTextoCache(f) {
  const st = stat(f);
  if (!st || st.size > MAX_TEXTO) return null;
  const c = cache.get(f);
  if (c && c.t === st.mtimeMs) return c.texto;
  let texto = null;
  try {
    const buf = fs.readFileSync(f);
    texto = ehBinario(buf) ? null : buf.toString('utf8').replace(/\r\n/g, '\n');
  } catch { texto = null; }
  cache.set(f, { t: st.mtimeMs, texto });
  return texto;
}
export const ehBinario = (buf) => buf.subarray(0, 4096).includes(0);

// Todas as palavras precisam aparecer na skill (nome, descrição ou algum arquivo); cada linha que tem alguma delas vira
// um resultado. Nome e descrição pesam mais na ordem.
export function buscar(skills, consulta, { maxSkills = 80, maxLinhas = 8 } = {}) {
  const palavras = normalizar(consulta).split(/\s+/).filter((w) => w.length > 0);
  if (!palavras.length) return [];
  const res = [];
  for (const s of skills) {
    const cab = normalizar(s.nome + ' ' + s.descricao + ' ' + s.pasta + ' ' + s.plugin);
    const achadas = new Set(palavras.filter((w) => cab.includes(w)));
    const linhas = [];
    let total = 0;
    // memória é um arquivo só (a pasta dela pode ser a raiz de um projeto, no caso do CLAUDE.md)
    for (const a of s.kind === 'memoria' ? [{ rel: s.principal }] : arquivos(s.dir, 300)) {
      if (a.pasta) continue;
      const texto = lerTextoCache(path.join(s.dir, a.rel));
      if (!texto) continue;
      const tn = normalizar(texto);
      if (!palavras.some((w) => tn.includes(w))) continue;
      palavras.forEach((w) => { if (tn.includes(w)) achadas.add(w); });
      const ls = texto.split('\n');
      ls.forEach((l, i) => {
        const ln = normalizar(l);
        if (palavras.some((w) => ln.includes(w))) { total++; if (linhas.length < maxLinhas) linhas.push({ rel: a.rel, linha: i + 1, texto: l.trim().slice(0, 240) }); }
      });
    }
    if (achadas.size < palavras.length) continue;
    const nomeN = normalizar(s.nome);
    const nota = (palavras.every((w) => nomeN.includes(w)) ? 1000 : 0) + palavras.filter((w) => normalizar(s.descricao).includes(w)).length * 50 + Math.min(total, 40);
    res.push({ id: s.id, kind: s.kind || 'skill', nome: s.nome, titulo: s.titulo, agentes: s.agentes, descricao: s.descricao, total, linhas, nota });
  }
  return res.sort((a, b) => b.nota - a.nota || a.nome.localeCompare(b.nome)).slice(0, maxSkills);
}

// ---------- modelo de skill nova ----------
export function modeloSkill(nome, descricao) {
  const titulo = nome.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
  const desc = String(descricao || '').replace(/\s+/g, ' ').trim() || 'Diga o que a skill faz e quando o agente deve usá-la.';
  return `---\nname: ${nome}\ndescription: ${JSON.stringify(desc)}\n---\n\n# ${titulo}\n\n## Quando usar\n\n- \n\n## Como fazer\n\n1. \n`;
}

// ---------- utilidades ----------
function existe(p) { try { fs.accessSync(p); return true; } catch { return false; } }
function stat(p) { try { return fs.statSync(p); } catch { return null; } }
function mtime(p) { const s = stat(p); return s ? s.mtimeMs : 0; }
function realpath(p) { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } }
export function ehAtalho(p) { try { return fs.lstatSync(p).isSymbolicLink(); } catch { return false; } }
function subpastas(d) { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory() || (e.isSymbolicLink() && stat(path.join(d, e.name))?.isDirectory())).map((e) => e.name); } catch { return []; } }
function lerSeguro(f) { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } }
