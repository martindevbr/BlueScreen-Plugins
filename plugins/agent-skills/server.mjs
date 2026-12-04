// Servidor do Agent Skills: lê e grava as skills e as memórias do Claude Code e do Codex. Só responde pelo próprio PC
// (skills e memórias costumam ter caminhos, contas e jeitos de trabalhar de quem usa) e só mexe dentro das pastas de
// skills e nos arquivos de memória conhecidos: nada de ../ escapando para o resto do disco.
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { locais, varrer, cabecalho, conferir, sumario, arquivos, papel, dentro, juntar, buscar, lerTextoCache, ehBinario, ehAtalho, modeloSkill, NOME_VALIDO } from './lib/skills.mjs';
import { locaisMemoria, varrerMemorias, conferirMemoria, ligacoes, tirarDoIndice, porNoIndice, modeloMemoria, TIPOS_MEM } from './lib/memorias.mjs';

const require = createRequire(import.meta.url);
const { Plugin } = require(path.join(process.env.BLUESCREEN_SDK, 'bluescreen.js'));
const p = new Plugin();

class Falha extends Error { constructor(m, status = 400) { super(m); this.status = status; } }

// última varredura, por projeto aberto
const V = { projeto: null, locais: [], skills: [], memLocais: [], mems: [], em: 0 };
function atualizar(projeto = '') {
  V.projeto = projeto || '';
  V.locais = locais({ projeto: V.projeto });
  V.skills = varrer(V.locais);
  V.memLocais = locaisMemoria({ projeto: V.projeto });
  V.mems = varrerMemorias(V.memLocais);
  V.em = Date.now();
  // aquece o cache da busca sem segurar a resposta
  setTimeout(() => { try { buscar(V.skills, '\u0000'); } catch { /* só aquecimento */ } }, 50);
  return V;
}
const raizes = () => [...V.locais.map((l) => l.dir), ...V.skills.map((s) => s.real)];
function itemDe(id) {
  const s = V.skills.find((x) => x.id === id) || V.mems.find((x) => x.id === id);
  if (!s) throw new Falha('Esse item não existe mais. Recarregue a lista.', 404);
  return s;
}
const ehMem = (s) => s.kind === 'memoria';
// numa memória só o próprio arquivo: a pasta dela pode ser a raiz de um projeto (CLAUDE.md, AGENTS.md)
function arquivoDe(s, rel) {
  if (ehMem(s)) {
    if (rel && rel !== s.principal) throw new Falha('Memória é um arquivo só.', 400);
    return path.join(s.dir, s.principal);
  }
  return juntar(s.dir, rel);
}
function pastaSegura(dir) {
  if (!dir || !dentro(dir, raizes())) throw new Falha('Pasta fora das pastas de skills.', 403);
  return path.resolve(dir);
}

function rota(nome, fn) {
  p.route('agent-skills/' + nome, async (req) => {
    if (req.remote) return Plugin.reply(403, { error: 'O Agent Skills só funciona no próprio PC (não responde pela rede local).' });
    try { return (await fn(req.method === 'POST' ? req.json() : {}, req.query || {})) ?? { ok: true }; }
    catch (e) { if (!e.status) console.error(e); return Plugin.reply(e.status || 500, { error: e.message || String(e) }); }
  });
}

rota('lista', (b, q) => {
  const projeto = b.projeto ?? q.projeto ?? '';
  if (b.recarregar || projeto !== V.projeto || !V.em) atualizar(projeto);
  return {
    locais: V.locais.map((l) => ({ id: l.id, titulo: l.titulo, dica: l.dica, dir: l.dir, agentes: l.agentes, tipo: l.tipo, plugin: l.plugin || '', destino: !!l.destino, existe: fs.existsSync(l.dir) })),
    skills: V.skills,
    memLocais: V.memLocais.map((l) => ({ id: l.id, titulo: l.titulo, dica: l.dica, dir: l.dir || '', agentes: l.agentes, tipo: l.tipo, destino: !!l.destino, atual: !!l.atual, casa: !!l.casa })),
    memorias: V.mems,
  };
});

rota('skill', (b) => {
  const s = itemDe(b.id);
  const texto = lerTextoCache(arquivoDe(s, s.principal)) || '';
  const { fm, corpo } = cabecalho(texto);
  const base = { skill: s, fm, corpo, texto, sumario: sumario(texto), palavras: corpo.split(/\s+/).filter(Boolean).length, tokens: Math.round(texto.length / 4) };
  if (!ehMem(s)) {
    // o SKILL.md abre a árvore: é por ele que tudo começa
    const arqs = arquivos(s.dir).map((a) => ({ ...a, papel: a.pasta ? 'pasta' : papel(a.rel) }));
    const i = arqs.findIndex((a) => a.rel === 'SKILL.md');
    if (i > 0) arqs.unshift(...arqs.splice(i, 1));
    return { ...base, problemas: conferir(texto, s.pasta), arquivos: arqs };
  }
  // memória: ligações [[nome]] para as vizinhas da mesma pasta, e quem aponta para ela
  const vizinhas = V.mems.filter((m) => m.local === s.local && m.id !== s.id && !m.instrucao);
  const nomes = new Set([...vizinhas, s].flatMap((m) => [m.nome, m.pasta]));
  const resolver = (n) => vizinhas.find((m) => m.nome === n || m.pasta === n);
  const saem = ligacoes(texto).map((n) => { const m = resolver(n); return { nome: n, id: m ? m.id : null, descricao: m ? m.descricao : '' }; });
  const chegam = vizinhas.filter((m) => {
    const t = lerTextoCache(path.join(m.dir, m.principal)) || '';
    return ligacoes(t).some((n) => n === s.nome || n === s.pasta) || (m.indice && t.includes('(' + s.principal + ')'));
  }).map((m) => ({ id: m.id, nome: m.nome, descricao: m.descricao }));
  const st = fs.statSync(arquivoDe(s, s.principal));
  return {
    ...base,
    problemas: s.indice || s.instrucao ? [] : [...conferirMemoria(texto, s.principal, nomes), ...(s.noIndice === false ? [{ nivel: 'aviso', msg: 'O MEMORY.md não aponta para esta memória: o agente só acha se procurar na pasta.' }] : [])],
    arquivos: [{ rel: s.principal, tamanho: st.size, alterado: st.mtimeMs, papel: 'instrucoes' }],
    saem, chegam,
  };
});

rota('ler', (b) => {
  const s = itemDe(b.id);
  const f = arquivoDe(s, b.rel);
  const st = fs.statSync(f);
  if (st.size > (1 << 20)) return { binario: true, grande: true, tamanho: st.size };
  const buf = fs.readFileSync(f);
  if (ehBinario(buf)) return { binario: true, tamanho: st.size };
  return { texto: buf.toString('utf8'), alterado: st.mtimeMs, crlf: buf.includes('\r\n') };
});

rota('salvar', (b) => {
  const s = itemDe(b.id);
  const f = arquivoDe(s, b.rel);
  if (typeof b.texto !== 'string') throw new Falha('Nada para salvar.');
  // alguém (o próprio agente, outro editor) mudou o arquivo depois que você abriu: não passa por cima sem perguntar
  if (b.alterado && !b.forcar && fs.existsSync(f) && Math.abs(fs.statSync(f).mtimeMs - b.alterado) > 1) throw new Falha('O arquivo mudou no disco depois que você abriu.', 409);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, b.crlf ? b.texto.replace(/\r?\n/g, '\r\n') : b.texto, 'utf8');
  if (b.rel === s.principal) atualizar(V.projeto);
  return { ok: true, alterado: fs.statSync(f).mtimeMs };
});

rota('novo-arquivo', (b) => {
  const s = itemDe(b.id);
  if (ehMem(s)) throw new Falha('Memória é um arquivo só.');
  const rel = String(b.rel || '').trim().replace(/\\/g, '/');
  if (!rel || /(^|\/)\.\.(\/|$)/.test(rel)) throw new Falha('Nome inválido.');
  const f = juntar(s.dir, rel);
  if (fs.existsSync(f)) throw new Falha('Já existe um arquivo com esse nome.', 409);
  if (b.pasta) fs.mkdirSync(f, { recursive: true });
  else { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, '', 'utf8'); }
  return { ok: true, rel };
});

rota('apagar-arquivo', async (b) => {
  const s = itemDe(b.id);
  if (ehMem(s)) throw new Falha('Use Remover a memória.');
  const rel = String(b.rel || '');
  if (!rel || rel.toLowerCase() === 'skill.md') throw new Falha('O SKILL.md não sai sozinho: remova a skill inteira.');
  await lixeira(juntar(s.dir, rel));
  return { ok: true };
});

rota('buscar', (b) => {
  if (!V.em) atualizar(b.projeto || '');
  const ids = Array.isArray(b.ids) ? new Set(b.ids) : null;
  const base = b.tipo === 'memorias' ? V.mems : V.skills;
  return { resultados: buscar(ids ? base.filter((s) => ids.has(s.id)) : base, String(b.q || '')) };
});

function destino(id) {
  const l = V.locais.find((x) => x.id === id && x.destino);
  if (!l) throw new Falha('Escolha onde guardar a skill.');
  return l;
}
function validarNome(nome) {
  nome = String(nome || '').trim();
  if (!NOME_VALIDO.test(nome)) throw new Falha('Nome inválido: use letras minúsculas, números e hífen (até 64 caracteres), como "revisar-pr".');
  return nome;
}
// atalho de pasta (junção no Windows: não pede administrador nem o Modo de desenvolvedor)
function atalho(alvo, link) {
  fs.mkdirSync(path.dirname(link), { recursive: true });
  fs.symlinkSync(alvo, link, process.platform === 'win32' ? 'junction' : 'dir');
}
const idPorPasta = (dir) => { const r = fs.realpathSync.native(dir).toLowerCase(); return V.skills.find((s) => s.real.toLowerCase() === r)?.id; };

rota('nova', (b) => {
  const nome = validarNome(b.nome);
  const lugares = (Array.isArray(b.destinos) ? b.destinos : [b.destino]).map(destino);
  if (!lugares.length) throw new Falha('Escolha onde guardar a skill.');
  const principal = path.join(lugares[0].dir, nome);
  for (const l of lugares) if (fs.existsSync(path.join(l.dir, nome))) throw new Falha(`Já existe uma skill "${nome}" em ${l.dica}.`, 409);
  fs.mkdirSync(principal, { recursive: true });
  fs.writeFileSync(path.join(principal, 'SKILL.md'), modeloSkill(nome, b.descricao), 'utf8');
  for (const l of lugares.slice(1)) atalho(principal, path.join(l.dir, nome));
  atualizar(V.projeto);
  return { ok: true, id: idPorPasta(principal) };
});

rota('nova-memoria', (b) => {
  const loc = V.memLocais.find((l) => l.id === b.local && l.destino);
  if (!loc) throw new Falha('Escolha em que pasta de memórias guardar.');
  const nome = validarNome(b.nome);
  const tipo = TIPOS_MEM[b.tipo] ? b.tipo : 'project';
  const arq = nome + '.md';
  const f = path.join(loc.dir, arq);
  if (fs.existsSync(f)) throw new Falha(`Já existe a memória "${nome}" nessa pasta.`, 409);
  fs.mkdirSync(loc.dir, { recursive: true });
  fs.writeFileSync(f, modeloMemoria(nome, b.descricao, tipo), 'utf8');
  // o agente acha as memórias pelo índice: entra uma linha nele, como o próprio agente faria
  porNoIndice(loc.dir, arq, String(b.titulo || nome), String(b.descricao || '').replace(/\s+/g, ' ').trim().slice(0, 150));
  atualizar(V.projeto);
  return { ok: true, id: V.mems.find((m) => path.join(m.dir, m.principal).toLowerCase() === f.toLowerCase())?.id };
});

// copiar: pasta independente; compartilhar: atalho, as duas pontas editam o mesmo arquivo
rota('copiar', (b) => {
  const s = itemDe(b.id);
  if (ehMem(s)) throw new Falha('Memórias não se copiam por aqui.');
  const l = destino(b.destino);
  const nome = validarNome(b.nome || s.pasta);
  const alvo = path.join(l.dir, nome);
  if (fs.existsSync(alvo)) throw new Falha(`Já existe uma skill "${nome}" em ${l.dica}.`, 409);
  if (b.modo === 'atalho') atalho(s.real, alvo);
  else {
    fs.cpSync(s.real, alvo, { recursive: true, dereference: true, filter: (src) => !/[\\/](node_modules|\.git)([\\/]|$)/.test(src) });
    // a cópia com outro nome precisa do name certo no cabeçalho
    if (nome !== s.pasta) {
      const f = path.join(alvo, 'SKILL.md');
      const t = fs.readFileSync(f, 'utf8');
      fs.writeFileSync(f, t.replace(/^(---\r?\n[\s\S]*?^name:\s*).*$/m, `$1${nome}`), 'utf8');
    }
  }
  atualizar(V.projeto);
  return { ok: true, id: idPorPasta(alvo) };
});

rota('remover', async (b) => {
  const s = itemDe(b.id);
  if (ehMem(s)) {
    if (s.instrucao || s.indice) throw new Falha('Esse arquivo não sai por aqui: edite o conteúdo.');
    const f = path.join(s.dir, s.principal);
    await lixeira(f, true);
    tirarDoIndice(s.dir, s.principal);
    atualizar(V.projeto);
    return { ok: true };
  }
  if (s.tipo === 'plugin') throw new Falha('Skill de plugin sai junto com o plugin: desinstale o plugin no agente.');
  if (s.sistema) throw new Falha('Skill do sistema do Codex: ela volta na próxima atualização.');
  if (b.onde === 'atalho') {
    // só o atalho: a pasta de verdade fica, e os outros agentes continuam vendo
    const onde = pastaSegura(b.dir);
    if (!ehAtalho(onde)) throw new Falha('Isso não é um atalho.');
    fs.rmSync(onde, { recursive: false, force: true });
  } else {
    for (const a of s.atalhos) { try { fs.rmSync(a, { force: true }); } catch { /* atalho já saiu */ } }
    await lixeira(pastaSegura(s.real));
  }
  atualizar(V.projeto);
  return { ok: true };
});

rota('abrir-pasta', (b) => {
  const s = itemDe(b.id);
  const rel = ehMem(s) ? s.principal : b.rel;
  const alvo = rel ? arquivoDe(s, rel) : s.dir;
  spawn('explorer.exe', rel ? ['/select,', alvo] : [alvo], { detached: true, stdio: 'ignore' }).unref();
  return { ok: true };
});

// para a Lixeira do Windows (dá para restaurar); fora do Windows, apaga
function lixeira(alvo, conferido = false) {
  if (!conferido && !dentro(alvo, raizes())) throw new Falha('Fora das pastas de skills.', 403);
  if (process.platform !== 'win32') { fs.rmSync(alvo, { recursive: true, force: true }); return Promise.resolve(); }
  const dir = fs.statSync(alvo).isDirectory();
  const cmd = `Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::${dir ? 'DeleteDirectory' : 'DeleteFile'}($env:ALVO, 'OnlyErrorDialogs', 'SendToRecycleBin')`;
  return new Promise((ok, erro) => {
    const pr = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { env: { ...process.env, ALVO: alvo }, windowsHide: true });
    let err = '';
    pr.stderr.on('data', (d) => { err += d; });
    pr.on('close', (c) => (c === 0 && !fs.existsSync(alvo) ? ok() : erro(new Falha('Não consegui mandar para a Lixeira: ' + (err.trim() || 'código ' + c), 500))));
  });
}

p.run();
