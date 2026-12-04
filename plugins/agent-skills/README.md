# Agent Skills

<!-- ficha:inicio (gerada por ferramentas/plugins.mjs: não edite à mão) -->
| | |
|---|---|
| **Autor** | Martin Hartfelder |
| **Versão** | 0.1.0 |
| **Licença** | MIT |
| **Categoria** | Inteligência artificial |
| **Precisa de** | Node.js 18+ |
| **Código** | [plugins/agent-skills](https://github.com/martindevbr/BlueScreen-Plugins/tree/main/plugins/agent-skills) |
<!-- ficha:fim -->

Um lugar só para as skills e as memórias dos agentes de IA de código, o Claude Code e o Codex: você vê o que cada skill faz e quando o agente usa, abre os scripts e as referências dela, pesquisa em tudo e edita sem sair da IDE. As memórias que o agente guarda entre uma conversa e outra, e os arquivos de instrução fixa (`CLAUDE.md`, `AGENTS.md`), ficam na mesma tela.

## Como usar

O ícone ✦ na barra da esquerda abre a lista no painel e a tela do plugin numa aba. No topo do painel, **Skills** e **Memórias** trocam o que a lista mostra.

| | |
|---|---|
| **Filtrar** | digite no campo do painel: a lista filtra pelo nome e pela descrição enquanto você digita |
| **Buscar no conteúdo** | `Enter` no mesmo campo procura em todos os arquivos (SKILL.md, scripts, referências, memórias) e mostra cada linha encontrada; um clique abre o arquivo no editor naquela linha. A busca respeita o filtro escolhido (Claude Code, Codex, De plugins, tipo de memória...) |
| **Visão geral** | quando o agente usa (a `description`), problemas no cabeçalho, as instruções formatadas, o sumário, os campos do cabeçalho (`allowed-tools`, `license`...), o tamanho no contexto e os arquivos separados em scripts, referências e outros |
| **Editar** | qualquer arquivo da skill no editor da IDE, com `Ctrl+S`. Se o arquivo mudou no disco depois que você abriu (o próprio agente gravou), o plugin pergunta antes de passar por cima |
| **Nova skill** | o **+** do painel: escolha quem usa (Claude Code, Codex ou os dois) e se vale só no projeto aberto |
| **⋯ na skill** | **Copiar para…** (cópia independente), **Compartilhar com outro agente…** (um atalho para a mesma pasta), **Remover a skill…** (vai para a Lixeira) |
| **Buscar em tudo** | "Agent Skills: abrir", "nova skill", "memórias dos agentes", "nova memória" |

### Onde ele procura

| Agente | Skills | Memórias e instruções |
|---|---|---|
| Claude Code | `~/.claude/skills`, `.claude/skills` do projeto aberto e as skills dos plugins instalados | `~/.claude/projects/<projeto>/memory` (uma pasta por projeto, com o índice `MEMORY.md`), `~/.claude/CLAUDE.md`, `CLAUDE.md`, `.claude/CLAUDE.md` e `CLAUDE.local.md` do projeto |
| Codex | `~/.agents/skills`, `~/.codex/skills` (inclusive as do sistema), `.agents/skills` e `.codex/skills` do projeto e as skills dos plugins | `~/.codex/memories`, `~/.codex/AGENTS.md` e `AGENTS.md` do projeto |

`CLAUDE_CONFIG_DIR` e `CODEX_HOME` mudam a pasta base, como nos próprios agentes. Uma pasta que os dois agentes enxergam (o atalho de `~/.claude/skills` para `~/.agents/skills`, por exemplo) aparece uma vez só, com as duas marcas.

### Memórias

- Cada memória mostra o tipo (Usuário, Feedback, Projeto, Referência), se o `MEMORY.md` aponta para ela, para quais memórias ela aponta (`[[nome]]`) e quais a citam. As ligações são clicáveis.
- **Nova memória** cria o arquivo com o cabeçalho no formato do Claude Code e acrescenta a linha no `MEMORY.md`, que é por onde ele acha.
- **Remover a memória…** manda o arquivo para a Lixeira e tira a linha dele do `MEMORY.md`.
- O nome de cada pasta de memória é o do projeto: o plugin reconstrói o caminho a partir do nome que o Claude Code usa (`D--meus-projetos-app`) conferindo o que existe no disco.

### O que ele confere

Nas skills, o padrão das Agent Skills: cabeçalho com `name` e `description`, `name` em minúsculas com hífen (até 64 caracteres) e igual ao nome da pasta, `description` de até 1024 caracteres, e o aviso quando o SKILL.md passa de 500 linhas. Nas memórias: cabeçalho, tipo conhecido, ligações `[[...]]` para memórias que não existem e memória fora do índice.

## Limites conhecidos

- Skills de plugins dá para editar, mas a próxima atualização do plugin desfaz a mudança (a tela avisa). Para guardar, use **Copiar para…**.
- Memórias que o Codex guarda só no banco dele (e não em `~/.codex/memories`) não aparecem.
- Só responde pelo próprio PC: aberto de outro aparelho pela rede local, o plugin recusa.

## Segurança e dados

O servidor do plugin só lê e grava dentro das pastas de skills e nos arquivos de memória listados acima; um caminho com `../` que sairia delas é recusado. Nada sai do PC. Remover manda para a Lixeira do Windows. O plugin não guarda nada próprio além do que a IDE já guarda.

## Para desenvolver

```
node tests/skills.test.mjs
```

A varredura, o cabeçalho YAML, a conferência e a busca ficam em `lib/skills.mjs` e `lib/memorias.mjs`, sem nada da IDE; o `server.mjs` só expõe as rotas e o `ui.js` desenha.

## Autor e licença

Feito por Martin Hartfelder. Licença MIT (veja o campo `license` do `plugin.json`).

## Histórico de versões

### 0.1.0

- Primeira versão: skills e memórias do Claude Code e do Codex, visão geral, editor, busca no conteúdo, nova skill e nova memória, copiar e compartilhar entre agentes.
