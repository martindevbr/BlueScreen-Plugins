// Testes do Agent Skills: node tests/skills.test.mjs (o CI roda todos os tests/*.test.mjs de cada plugin)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cabecalho, conferir, sumario, varrer, locais, buscar, dentro, juntar, modeloSkill } from '../lib/skills.mjs';
import { pastaDoProjeto, locaisMemoria, varrerMemorias, conferirMemoria, ligacoes, tirarDoIndice, porNoIndice, modeloMemoria } from '../lib/memorias.mjs';

// cabeçalho YAML: aspas, blocos, listas e mapa aninhado
{
  const { fm, corpo, tem } = cabecalho('---\nname: revisar-pr\ndescription: >\n  Revisa PRs.\n  Use quando pedirem.\nallowed-tools: [Read, Grep]\ntags:\n  - a\n  - "b"\nmetadata:\n  type: feedback\n  author: x\n---\n\n# Título\n');
  assert.equal(tem, true);
  assert.equal(fm.name, 'revisar-pr');
  assert.equal(fm.description, 'Revisa PRs. Use quando pedirem.');
  assert.deepEqual(fm['allowed-tools'], ['Read', 'Grep']);
  assert.deepEqual(fm.tags, ['a', 'b']);
  assert.deepEqual(fm.metadata, { type: 'feedback', author: 'x' });
  assert.match(corpo, /# Título/);
  assert.equal(cabecalho('---\r\nname: "com \\"aspas\\""\r\n---\r\n').fm.name, 'com "aspas"');
  assert.equal(cabecalho('sem cabeçalho').tem, false);
}

// conferência do padrão
{
  const erros = (t, p) => conferir(t, p).filter((x) => x.nivel === 'erro').map((x) => x.msg);
  assert.equal(erros(modeloSkill('ok-skill', 'Faz uma coisa útil e diz quando usar, com detalhes suficientes.'), 'ok-skill').length, 0);
  assert.equal(erros('# sem cabeçalho', 'x').length, 1);
  assert.ok(erros('---\nname: Ruim Nome\ndescription: d\n---\nx', 'x').some((m) => m.includes('minúsculas')));
  assert.ok(erros(`---\nname: x\ndescription: ${'a'.repeat(1100)}\n---\nx`, 'x').some((m) => m.includes('1024')));
  assert.ok(conferir('---\nname: outro\ndescription: uma descrição longa o bastante para não dar aviso nenhum aqui\n---\nx', 'pasta').some((p) => p.msg.includes('diferente')));
}

// sumário ignora # dentro de bloco de código e conta a linha certa
{
  const s = sumario('---\nname: x\n---\n# Um\n```\n# não\n```\n## Dois\n');
  assert.deepEqual(s.map((h) => [h.texto, h.linha]), [['Um', 4], ['Dois', 8]]);
}

// caminhos seguros
{
  const raiz = path.resolve('/tmp/skills');
  assert.equal(dentro(path.join(raiz, 'a', 'b'), [raiz]), true);
  assert.equal(dentro(path.resolve(raiz, '..', 'fora'), [raiz]), false);
  assert.throws(() => juntar(path.join(raiz, 'a'), '../../etc/passwd'));
  assert.equal(juntar(path.join(raiz, 'a'), 'scripts/x.py'), path.join(raiz, 'a', 'scripts', 'x.py'));
}

// pasta de projeto do Claude Code: o nome codificado volta para o caminho que existe
{
  const existe = (p) => ['C:\\Users', 'C:\\Users\\Ana', 'C:\\Users\\Ana\\meu-app', 'C:\\Users\\Ana\\.claude', 'D:\\a-b', 'D:\\a-b\\c'].includes(p);
  assert.equal(pastaDoProjeto('C--Users-Ana', existe), 'C:\\Users\\Ana');
  assert.equal(pastaDoProjeto('C--Users-Ana-meu-app', existe), 'C:\\Users\\Ana\\meu-app');
  assert.equal(pastaDoProjeto('D--a-b-c', existe), 'D:\\a-b\\c');
  assert.equal(pastaDoProjeto('C--Users-Ana-sumiu-faz-tempo', existe), 'C:\\Users\\Ana\\sumiu-faz-tempo');
  assert.equal(pastaDoProjeto('sem-drive', existe), null);
}

// ligações e índice de memórias
{
  assert.deepEqual(ligacoes('veja [[a]] e [[b-c]], de novo [[a]]'), ['a', 'b-c']);
  assert.ok(conferirMemoria('---\nname: x\ndescription: d\nmetadata:\n  type: feedback\n---\n[[falta]]', 'x.md', new Set(['x'])).some((p) => p.msg.includes('[[falta]]')));
  assert.ok(conferirMemoria('---\nname: x\ndescription: d\ntype: outro\n---\ntexto', 'x.md', null).some((p) => p.msg.includes('desconhecido')));
}

// varredura de verdade numa pasta temporária: skill compartilhada por atalho vira uma só, com os dois agentes
{
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ask-'));
  try {
    const ag = path.join(home, '.agents', 'skills', 'comum');
    fs.mkdirSync(ag, { recursive: true });
    fs.writeFileSync(path.join(ag, 'SKILL.md'), modeloSkill('comum', 'Skill que os dois agentes usam, com descrição longa o suficiente.'));
    fs.writeFileSync(path.join(ag, 'notas.md'), 'linha com palavra-chave rara\n');
    fs.mkdirSync(path.join(home, '.claude', 'skills', 'so-claude'), { recursive: true });
    fs.writeFileSync(path.join(home, '.claude', 'skills', 'so-claude', 'SKILL.md'), modeloSkill('so-claude', 'Só para o Claude Code, com descrição longa o suficiente aqui.'));
    fs.symlinkSync(ag, path.join(home, '.claude', 'skills', 'comum'), process.platform === 'win32' ? 'junction' : 'dir');
    const skills = varrer(locais({ home, env: {} }));
    assert.equal(skills.length, 2);
    const comum = skills.find((s) => s.nome === 'comum');
    assert.deepEqual([...comum.agentes].sort(), ['claude', 'codex']);
    assert.equal(comum.local, 'agents');
    assert.equal(comum.atalhos.length, 1);
    const r = buscar(skills, 'palavra-chave rara');
    assert.equal(r.length, 1);
    assert.equal(r[0].linhas[0].rel, 'notas.md');
    assert.equal(buscar(skills, 'palavra-chave inexistente-xyz').length, 0);

    // memórias: índice, tipo, criar e tirar do índice
    const mem = path.join(home, '.claude', 'projects', 'C--projeto', 'memory');
    fs.mkdirSync(mem, { recursive: true });
    fs.writeFileSync(path.join(mem, 'deploy.md'), modeloMemoria('deploy', 'Deploy só na sexta', 'project') + 'Sexta.\n');
    porNoIndice(mem, 'deploy.md', 'Deploy', 'só na sexta');
    fs.writeFileSync(path.join(mem, 'solta.md'), '---\nname: solta\ndescription: fora do índice\nmetadata:\n  type: user\n---\nx\n');
    const mems = varrerMemorias(locaisMemoria({ home, env: {} }));
    const dep = mems.find((m) => m.nome === 'deploy');
    assert.equal(dep.tipoMem, 'project');
    assert.equal(dep.noIndice, true);
    assert.equal(mems.find((m) => m.nome === 'solta').noIndice, false);
    assert.ok(mems.some((m) => m.indice));
    assert.equal(buscar(mems, 'sexta').length >= 1, true);
    assert.equal(tirarDoIndice(mem, 'deploy.md'), true);
    assert.equal(fs.readFileSync(path.join(mem, 'MEMORY.md'), 'utf8').includes('deploy.md'), false);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
}

console.log('testes do Agent Skills passaram');
