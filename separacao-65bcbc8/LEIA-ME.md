# Separar o commit 65bcbc8 em quatro

**Os commits ainda não foram feitos.** Aqui estão só as quatro partes prontas.

## Como concluir

Abra uma sessão do Claude Code na pasta original do projeto, com permissão para fazer commit, e peça:

> Siga o arquivo separacao-65bcbc8/LEIA-ME.md

Se você não aprovou a tarefa no painel, esta pasta existe apenas na cópia da tarefa. Nesse caso, copie-a antes para fora da cópia.

## Passos para a sessão que vai fazer os commits

1. Conferir que não há mudanças sem commit (`git status`). Rodar `git log cc7554a..main --oneline`: além de `65bcbc8` e da junção `c591993`, qualquer outro commit precisa ser reaplicado no passo 5.
2. Copiar os quatro arquivos `.patch` para uma pasta fora do projeto. Eles somem da pasta ao voltar para `cc7554a`.
3. Guardar o estado atual: `git branch backup-antes-separacao main`
4. Criar o branch novo: `git switch -c historico-separado cc7554a`. Para cada arquivo, na ordem, rodar `git apply --index <arquivo>` e depois `git commit`:

   | Arquivo | Mensagem sugerida |
   |---|---|
   | `1-gravacao.patch` | `fix: grava cada registro sem apagar a coleção e protege o plano` |
   | `2-tempo-na-aba.patch` | `feat: tempo restante no título da aba` |
   | `3-visual.patch` | `style: repaginada visual` |
   | `4-plano-de-estudo.patch` | `feat: progresso, tópicos e ordem das fases no plano de estudos` |

   Conferir: `git diff 65bcbc8 HEAD` não pode mostrar nada.
5. Reaplicar com `git cherry-pick` os outros commits achados no passo 1, se houver.
6. Só com a confirmação do Paulo, apontar a `main` para `historico-separado`. Isso reescreve o histórico.
   - Se a `main` já foi enviada ao GitHub, também será preciso um envio forçado (`git push --force-with-lease`). Confirmar antes. Na cópia da tarefa não apareceu nenhum branch remoto com o `65bcbc8`.
   - Outros branches do painel que partiram da `main` antiga continuam apontando para o histórico antigo. Juntá-los depois pode trazer o `65bcbc8` de volta.

## Como as mudanças foram divididas

- **Gravação:** salvar e apagar um registro por vez, aviso de erro, bloqueio para não sobrescrever o plano quando ele não carrega e a regra `meta` do README.
- **Tempo na aba:** título da aba e o cronômetro que continua certo com a aba em segundo plano.
- **Visual:** cores, tamanhos, layout no celular e a troca de nome das classes `ptime`/`psub` do plano.
- **Plano de estudo:** progresso geral, situação das fases, adicionar e reordenar, confirmação ao excluir, preservação dos tópicos concluídos e proteção contra HTML digitado.
