# Melhorias de UI e UX

Revisão do app em desktop (1211 px) e celular (375 px), com leitura do código.

**Já implementado depois desta revisão:** itens 1, 2, 5, 7, 13, 16, 19, 21, 23, 24, 25, subtarefas, dependências, projetos e etiquetas. Do item 14, falta mudar a duração arrastando e funcionar no toque; do 18, falta o cronômetro.

Esforço relativo: **P** pequeno, **M** médio, **G** grande. Impacto: ★ a ★★★.

## 1. Cadastro de tarefas

Hoje só existe o campo "Nova tarefa…" da Caixa, que aceita apenas o título. No celular ele fica abaixo do dia inteiro da agenda.

| # | Melhoria | Impacto | Esforço |
|---|---|---|---|
| 1 | Botão **+** sempre visível (flutuante no celular) e atalho `n` no teclado | ★★★ | P |
| 2 | Criar tarefa fixa tocando num horário da agenda (hoje o intervalo livre só oferece tarefas que já existem) | ★★★ | P |
| 3 | Cadastro rápido em uma linha: `dentista amanhã 14h 1h !alta` vira data, horário, duração e prioridade, com etiquetas para conferir antes de salvar | ★★★ | M |
| 4 | Formulário de criação com o essencial à vista e o resto em "mais opções", com botões de duração (15, 30, 60 min) | ★★ | P |
| 5 | Tarefas recorrentes (academia toda terça, conta todo mês) | ★★★ | G |
| 6 | Modelos para tarefas repetidas, com subtarefas prontas | ★ | M |

## 2. Vínculo entre tarefas

Não existe no modelo atual. Proposta, em duas etapas:

1. **Subtarefas** (★★★, M): uma tarefa tem uma mãe. A mãe mostra o progresso (2/5) e a sugestão de "próxima tarefa" oferece a subtarefa que cabe no intervalo, não a mãe inteira.
2. **Dependências** (★★, M): "B só depois de A". B aparece como bloqueada e não é sugerida até A ser concluída. O app recusa ciclos.

Mais adiante, **projetos ou etiquetas** com cor para agrupar e filtrar (★★, M).

Regras a decidir: concluir a mãe conclui as filhas? Excluir a mãe exclui ou solta as filhas? Cada subtarefa dá XP?

Banco: uma coluna `parent_id` opcional e uma tabela de dependências. São só acréscimos, compatíveis com o deploy atual. O MCP ganharia `vincular_tarefas` e `desvincular_tarefas`.

## 3. Perfil do usuário

Não há tela de perfil, e **não há botão de sair**.

| # | Melhoria | Impacto | Esforço |
|---|---|---|---|
| 7 | Menu com foto e nome do Google, e **Sair** | ★★★ | P |
| 8 | Horário do seu dia, por dia da semana (hoje é fixo, 07h às 22h) | ★★★ | M |
| 9 | Fuso horário único: hoje a tela usa o do navegador e o MCP usa o do servidor | ★★ | P |
| 10 | Página de progresso: XP, nível, sequência (explicando a pausa permitida), tarefas por semana e conquistas | ★★ | M |
| 11 | Preferências: tema, duração padrão, meta semanal | ★ | P |
| 12 | Exportar e restaurar os dados | ★★ | M |

O "Conectar IA" passaria a ser uma seção do perfil.

## 4. Agenda e dia a dia

| # | Melhoria | Impacto | Esforço |
|---|---|---|---|
| 13 | Linha do horário atual e abrir a agenda já nele | ★★★ | P |
| 14 | Arrastar também os blocos já agendados, mudar a duração e funcionar no toque | ★★★ | M |
| 15 | No celular, abas fixas embaixo e a Caixa sem precisar rolar a agenda | ★★★ | M |
| 16 | Semana no celular: abrir no dia de hoje (hoje começa na segunda) | ★★ | P |
| 17 | "Ficaram para trás" com ações: hoje, amanhã, voltar para a caixa | ★★ | P |
| 18 | Tarefa em andamento com cronômetro e opção de pausar ou desistir (hoje não dá para "desiniciar") | ★★ | M |
| 19 | Busca na tela | ★★ | P |
| 20 | Instalar como app (PWA) e lembretes antes das tarefas fixas | ★★ | M |

## 5. Painel da tarefa e acabamento

| # | Melhoria | Impacto | Esforço |
|---|---|---|---|
| 21 | Fechar o painel (Esc, clique fora, Fechar) **descarta edições sem avisar**: salvar sozinho ou pedir confirmação | ★★★ | P |
| 22 | "Desfazer" depois de concluir ou excluir, no lugar do aviso do navegador | ★★★ | M |
| 23 | Título em várias linhas (os longos aparecem cortados) | ★ | P |
| 24 | Anexar imagem com botão em português (hoje aparece "Choose Files") | ★ | P |
| 25 | Arquivar pela tela (o status existe, mas não há botão nem lista) | ★ | P |
| 26 | Acessibilidade: prender o foco nos diálogos e aumentar textos de 11 px | ★★ | P |
| 27 | Estados vazios que ensinam o próximo passo | ★ | P |

## Ordem sugerida

1. **Correções rápidas:** 21, 7, 1, 2, 13, 16.
2. **Celular e cadastro:** 15, 3, 4, 14.
3. **Vínculos:** subtarefas, depois dependências.
4. **Perfil:** 8, 9, 10.
5. **Depois:** recorrência, PWA e lembretes.
