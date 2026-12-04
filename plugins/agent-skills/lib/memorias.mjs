// Memórias dos agentes: as do Claude Code (~/.claude/projects/<projeto>/memory/*.md, com o índice MEMORY.md), as do
// Codex (~/.codex/memories/*.md) e os arquivos de instrução que os dois leem sempre (CLAUDE.md, AGENTS.md). Cada
// memória é um arquivo, e cada item tem o mesmo formato das skills, para a tela e as rotas servirem aos dois.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { cabecalho } from './skills.mjs';

export const TIPOS_MEM = { user: 'Usuário', feedback: 'Feedback', project: 'Projeto', reference: 'Referência' };
const idDe = (f) => 'm' + crypto.createHash('sha1').update(path.resolve(f).toLowerCase()).digest('hex').slice(0, 12);

// "D--hexor-repos-hexor-social" -> D:\hexor-repos\hexor-social. O Claude Code troca \ : . e espaço por "-", então o
// nome não volta sozinho: tenta cada junção (hífen de verdade ou separador) e fica com a que existe no disco.
export function pastaDoProjeto(codificado, existe = (p) => fs.existsSync(p)) {
  const m = /^([A-Za-z])--(.*)$/.exec(codificado);
  if (!m) return null;
  const partes = m[2].split('-');
  const raiz = m[1].toUpperCase() + ':\\';
  if (!m[2]) return raiz;
  let melhor = null;
  let fundo = { i: 0, atual: raiz }; // a pasta existente mais funda: base do palpite quando o projeto já não existe
  const andar = (i, atual, pedaco) => {
    if (melhor) return;
    const nome = pedaco;
    if (i - 1 > fundo.i && atual !== fundo.atual) fundo = { i: i - 1, atual };
    if (i === partes.length) { const p = path.win32.join(atual, nome); if (existe(p)) melhor = p; return; }
    // segue o mesmo nome com hífen, ou fecha a pasta (se existir) e começa outra
    andar(i + 1, atual, nome + '-' + partes[i]);
    if (nome && !melhor) { const p = path.win32.join(atual, nome); if (existe(p)) andar(i + 1, p, partes[i]); }
    if (nome === '' && !melhor) andar(i + 1, atual, '.' + partes[i]); // "--" no meio: pasta com ponto (.claude)
  };
  andar(1, raiz, partes[0]);
  return melhor || path.win32.join(fundo.atual, partes.slice(fundo.i).join('-'));
}

export function locaisMemoria({ home = os.homedir(), env = process.env, projeto = '' } = {}) {
  const claude = env.CLAUDE_CONFIG_DIR || path.join(home, '.claude');
  const codex = env.CODEX_HOME || path.join(home, '.codex');
  const L = [];
  // instruções que valem em toda conversa
  const fixos = [
    { f: path.join(claude, 'CLAUDE.md'), ag: 'claude', nome: '~/.claude/CLAUDE.md', quando: 'em todas as pastas' },
    { f: path.join(codex, 'AGENTS.md'), ag: 'codex', nome: '~/.codex/AGENTS.md', quando: 'em todas as pastas' },
  ];
  if (projeto) {
    projeto = path.resolve(projeto);
    const nome = path.basename(projeto);
    fixos.push(
      { f: path.join(projeto, 'CLAUDE.md'), ag: 'claude', nome: `${nome}/CLAUDE.md`, quando: `no projeto ${nome}` },
      { f: path.join(projeto, '.claude', 'CLAUDE.md'), ag: 'claude', nome: `${nome}/.claude/CLAUDE.md`, quando: `no projeto ${nome}` },
      { f: path.join(projeto, 'CLAUDE.local.md'), ag: 'claude', nome: `${nome}/CLAUDE.local.md`, quando: `no projeto ${nome} (só seu, fora do Git)` },
      { f: path.join(projeto, 'AGENTS.md'), ag: 'codex', nome: `${nome}/AGENTS.md`, quando: `no projeto ${nome}` },
    );
  }
  L.push({ id: 'mem-instr', titulo: 'Instruções fixas', dica: 'CLAUDE.md e AGENTS.md: o agente lê em toda conversa', tipo: 'instrucoes', agentes: ['claude', 'codex'], arquivos: fixos.filter((x) => fs.existsSync(x.f)) });

  // memórias automáticas do Claude Code, uma pasta por projeto
  const projs = path.join(claude, 'projects');
  let pastas = [];
  try { pastas = fs.readdirSync(projs, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { /* sem projetos */ }
  const projAtual = projeto ? path.resolve(projeto).toLowerCase() : '';
  for (const p of pastas) {
    const dir = path.join(projs, p, 'memory');
    let mds;
    try { mds = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.md')); } catch { continue; }
    if (!mds.length) continue;
    const pasta = pastaDoProjeto(p) || p;
    const casa = path.resolve(home).toLowerCase() === pasta.toLowerCase();
    L.push({
      id: 'mem:' + p, titulo: casa ? 'Claude Code · pasta pessoal' : 'Claude Code · ' + path.basename(pasta), dica: pasta, dir, tipo: 'memoria', agentes: ['claude'], destino: true,
      atual: projAtual && projAtual === pasta.toLowerCase(), casa,
    });
  }
  // o projeto aberto ganha lugar para a primeira memória, mesmo sem pasta ainda
  if (projeto && !L.some((l) => l.atual)) {
    const cod = path.resolve(projeto).replace(/[:\\/. ]/g, '-');
    L.push({ id: 'mem:' + cod, titulo: 'Claude Code · ' + path.basename(projeto), dica: path.resolve(projeto), dir: path.join(projs, cod, 'memory'), tipo: 'memoria', agentes: ['claude'], destino: true, atual: true, vazio: true });
  }
  const cx = path.join(codex, 'memories');
  try { if (fs.readdirSync(cx).some((f) => f.toLowerCase().endsWith('.md'))) L.push({ id: 'mem-codex', titulo: 'Codex · memórias', dica: cx, dir: cx, tipo: 'memoria', agentes: ['codex'] }); } catch { /* sem memórias em arquivo */ }
  // a pasta do projeto aberto e a pessoal primeiro; o resto por nome
  return L.sort((a, b) => (b.tipo === 'instrucoes') - (a.tipo === 'instrucoes') || (b.atual ? 1 : 0) - (a.atual ? 1 : 0) || (b.casa ? 1 : 0) - (a.casa ? 1 : 0) || a.titulo.localeCompare(b.titulo));
}

export function varrerMemorias(locais) {
  const itens = [];
  for (const loc of locais) {
    if (loc.tipo === 'instrucoes') {
      for (const x of loc.arquivos) itens.push(item(x.f, { ...loc, agentes: [x.ag], titulo: loc.titulo }, { nome: x.nome, descricao: `O ${x.ag === 'claude' ? 'Claude Code' : 'Codex'} lê em toda conversa, ${x.quando}.`, instrucao: true }));
      continue;
    }
    let mds = [];
    try { mds = fs.readdirSync(loc.dir).filter((f) => f.toLowerCase().endsWith('.md')); } catch { continue; }
    const indice = lerSeguro(path.join(loc.dir, 'MEMORY.md'));
    for (const f of mds.sort()) {
      const ehIndice = f.toUpperCase() === 'MEMORY.MD';
      const it = item(path.join(loc.dir, f), loc, ehIndice ? { nome: 'MEMORY.md', descricao: 'Índice: o agente carrega este arquivo em toda conversa e abre as outras memórias quando precisa.', indice: true } : {});
      if (!ehIndice) it.noIndice = indice.includes('(' + f + ')');
      itens.push(it);
    }
  }
  return itens;
}

function item(f, loc, extra = {}) {
  const texto = lerSeguro(f);
  const { fm } = cabecalho(texto);
  const st = stat(f);
  const tipoMem = (fm.metadata && fm.metadata.type) || fm.type || '';
  return {
    id: idDe(f), kind: 'memoria',
    pasta: path.basename(f, '.md'),
    nome: String(extra.nome || fm.name || path.basename(f, '.md')),
    descricao: String(extra.descricao || fm.description || primeiraLinha(texto)),
    dir: path.dirname(f), real: path.dirname(f), principal: path.basename(f),
    local: loc.id, titulo: loc.titulo, tipo: loc.tipo, plugin: '',
    tipoMem: TIPOS_MEM[tipoMem] ? tipoMem : '', indice: !!extra.indice, instrucao: !!extra.instrucao,
    agentes: [...loc.agentes], tambem: [], atalhos: [],
    tamanho: st ? st.size : 0, alterado: st ? st.mtimeMs : 0,
    problemas: extra.indice || extra.instrucao ? 0 : conferirMemoria(texto, path.basename(f), null).filter((p) => p.nivel === 'erro').length,
  };
}

// o padrão das memórias do Claude Code: cabeçalho com name, description e o tipo (metadata.type)
export function conferirMemoria(texto, arquivo, irmaos) {
  const p = [];
  const { fm, corpo, tem } = cabecalho(texto);
  if (!tem) p.push({ nivel: 'aviso', msg: 'Sem cabeçalho (name, description, tipo): a memória funciona, mas fica mais difícil de achar.' });
  else {
    if (!fm.description) p.push({ nivel: 'aviso', msg: 'Falta a description: é por ela que o agente decide se a memória importa agora.' });
    const tipo = (fm.metadata && fm.metadata.type) || fm.type;
    if (tipo && !TIPOS_MEM[tipo]) p.push({ nivel: 'aviso', msg: `Tipo "${tipo}" desconhecido (use user, feedback, project ou reference).` });
  }
  if (!corpo.trim()) p.push({ nivel: 'erro', msg: 'A memória está vazia.' });
  if (irmaos) for (const l of ligacoes(texto)) if (!irmaos.has(l)) p.push({ nivel: 'aviso', msg: `[[${l}]] ainda não existe (pode ser de propósito: marca algo para escrever depois).` });
  return p;
}

// [[nome]] dentro do texto: ligações entre memórias
export const ligacoes = (texto) => [...new Set([...String(texto || '').matchAll(/\[\[([^\]\n]+)\]\]/g)].map((m) => m[1].trim()))];

// tira do MEMORY.md a linha que aponta para o arquivo
export function tirarDoIndice(dir, arquivo) {
  const f = path.join(dir, 'MEMORY.md');
  const t = lerSeguro(f);
  if (!t) return false;
  const linhas = t.split(/\r?\n/);
  const ficam = linhas.filter((l) => !l.includes('(' + arquivo + ')'));
  if (ficam.length === linhas.length) return false;
  fs.writeFileSync(f, ficam.join(t.includes('\r\n') ? '\r\n' : '\n'), 'utf8');
  return true;
}
export function porNoIndice(dir, arquivo, titulo, gancho) {
  const f = path.join(dir, 'MEMORY.md');
  const t = lerSeguro(f);
  const linha = `- [${titulo}](${arquivo}) — ${gancho}`;
  fs.writeFileSync(f, (t && !t.endsWith('\n') ? t + '\n' : t) + linha + '\n', 'utf8');
}
export function modeloMemoria(nome, descricao, tipo) {
  const extra = tipo === 'feedback' || tipo === 'project' ? '\n\n**Why:** \n\n**How to apply:** ' : '';
  return `---\nname: ${nome}\ndescription: ${JSON.stringify(String(descricao || '').replace(/\s+/g, ' ').trim())}\nmetadata:\n  type: ${tipo}\n---\n\n${extra.trim() ? extra.trimStart() + '\n' : ''}`;
}

const primeiraLinha = (t) => (String(t).replace(/^---[\s\S]*?\n---\s*/, '').split('\n').find((l) => l.trim() && !/^#/.test(l)) || '').trim().slice(0, 200);
function lerSeguro(f) { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } }
function stat(p) { try { return fs.statSync(p); } catch { return null; } }
