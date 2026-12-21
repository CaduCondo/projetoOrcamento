# Testes e CI: como funciona (em português simples)

Pedido do dono em 07/12/2026: uma **rodada rápida** que garante o mais importante e barra o pacote, a **rodada completa**
depois, testes **em produção sem tocar em dado real** e **um e-mail por execução** de DEV e PROD, com gráficos e histórico.

## 1. A ordem de cada execução

```
envio (push) ─▶ 1. RODADA RÁPIDA (smoke + sanity, máx. 5 min)
                    │ falhou ──▶ PARA AQUI: issue(s) + e-mail ❌. Nada mais roda, nada é publicado.
                    ▼ passou
                2. RODADA COMPLETA (ao mesmo tempo): lógica + regras do banco · ponta a ponta (Chrome) · nuvem (emuladores)
                    │ falhou ──▶ issue(s) + e-mail ❌. Nada é publicado.
                    ▼ passou (só em develop e main)
                3. PUBLICA o site ─▶ 4. CONFERE O SITE NO AR (conta de teste criada e apagada)
                    ▼
                5. UM e-mail: "✅/❌ Projeto Gerenciamento Orçamento - DEV/PROD - PASSOU/FALHOU"
```

## 2. Smoke e sanity: o que é cada um aqui

- **Smoke** (marca `@smoke` nos `.feature`): o caminho que **não pode quebrar de jeito nenhum**. Roda em **todo** pacote.
  Hoje: criar conta e continuar logado; sair e entrar (senha errada recusada); lançar um gasto pago e ele somar e continuar lá
  depois de recarregar; lançamento só previsto **não** entra no total pago; criar categoria; importar extrato OFX; backup que volta.
- **Sanity** (marca `@principal`): o **caminho mais importante de cada tela que o pacote mexeu**. Cada `.feature` tem uma
  marca de área (`@mes`, `@categorias`, `@feedback`...) e **um** cenário `@principal`. O CI olha os arquivos alterados
  (`tools/ci/smoke.js`, tabela `MAPA`) e escolhe as telas. Mexeu no coração do app (eventos, diálogos, `index.html`, `build.py`,
  passos dos testes) ou num arquivo novo que ninguém mapeou: entra o principal de **todas** as telas (na dúvida, testa mais).
  Só documentação, testes de lógica ou ferramentas mudaram: só o smoke.
- A literatura oficial (glossário do ISTQB) trata *smoke*, *sanity*, *intake* e *build verification test* quase como sinônimos:
  "um conjunto pequeno que cobre a funcionalidade principal, para decidir se o pacote pode seguir para os testes planejados".
  Na prática do mercado (e como o dono descreveu), o **sanity é o recorte do que mudou**. Usamos os dois juntos na rodada rápida.
- **Limite de 5 minutos**: o Playwright tem `globalTimeout` de 5 min na rodada rápida (estourou = reprova). Hoje ela leva ~20–30 s.
- No CI e no computador são **duas rodadas seguidas**: 1ª o smoke, 2ª o sanity (só os principais que o smoke não cobriu).
- Rodar no computador: `npm run e2e:smoke` (smoke + principal de todas as telas).

### Ao criar uma tela ou feature nova
1. O `.feature` novo ganha uma marca de área na linha de cima de `Funcionalidade:` e **um** cenário `@principal`.
2. Se for um caminho que não pode quebrar nunca, marque também `@smoke` (mantenha o smoke enxuto: até 10 cenários).
3. Arquivo novo em `src/js/`: acrescente a linha dele no `MAPA` de `tools/ci/smoke.js` (senão ele cai em "todas as telas").
   O teste `tests/ci-smoke.test.js` confere tudo isso.

## 3. Se a rodada rápida falha, roda a completa? **Não.**
É o que se chama de *fail-fast* / *build verification test*: o smoke é o **critério de entrada** dos testes completos
(ISTQB: o smoke decide se o pacote está estável o bastante para os testes planejados; se não está, o pacote volta para quem
desenvolveu). Rodar a completa num pacote que já quebrou o básico só gasta tempo, gera dezenas de falhas em cascata (que
escondem a causa real) e mais e-mails. Então: smoke falhou → para, abre a issue, manda **um** e-mail, nada é publicado.
Depois de corrigir, o próximo envio roda tudo de novo, do começo.

## 4. Testes em produção (sem dado real)
Depois de publicar (dev **e** produção), o job "Conferir o site publicado" (`e2e/publicado/publicado.spec.js`):
- confere que o site no ar é **exatamente** o commit testado e que fala com o banco do próprio ambiente;
- faz um ciclo real com uma **conta de teste criada na hora** (`teste-auto+...@example.com`): cria, lança, recarrega, confere;
- **apaga tudo** no fim pela própria sessão da conta de teste (as regras do banco só deixam ela mexer nos próprios dados).
  Nunca lista nem apaga contas em lote; nunca lê nem altera dado de outra pessoa. Se a limpeza falhar, o teste reprova e a
  issue diz qual conta de teste remover à mão.

## 5. O e-mail do relatório
- **Um por execução**, só de DEV (branch `develop`) e PROD (branch `main`). Nunca em PR, branch de trabalho ou execução cancelada.
  Dois envios seguidos na mesma branch: o mais novo cancela o anterior (menos na `main`).
- Assunto: `✅ Projeto Gerenciamento Orçamento - DEV - PASSOU` (ou `❌ ... FALHOU`, `PROD`).
- Corpo: aprovados, tempo total (mais rápido/lento que a média), falhas; gráficos do **tempo total** e da **aprovação** nas
  últimas 5 execuções, **tempo de cada etapa** (agora × média), cenários que mudaram de tempo e os mais demorados; lista de
  falhas com o **link da issue** e do **quadro**; **commits** do pacote; links das evidências.
- **Histórico**: branch `ci-historico`, arquivos `dev.json` e `prod.json`, **só as últimas 5** execuções de cada ambiente
  (a 6ª apaga a mais antiga). Se o arquivo do ambiente tem menos de 5 (ex.: a PROD começou a gravar só na #208), o CI
  completa com as execuções anteriores do GitHub, mais velhas que a mais velha gravada (só o tempo; a contagem de cenários aparece como "não registrado").
  Fotos das falhas em `evidencias/<ambiente>/<execução>/`, apagadas junto com a execução.
- **Issue de falha**: uma por cenário (sem duplicar), com tipo de teste, passo a passo (✅/❌ por passo), **massa usada**
  (conta, data fixa, pré-condições "Dado"), erro, fotos e como reproduzir. Pacote muito quebrado: até 10 issues, o resto
  numa issue só. Quando o cenário volta a passar, a issue vira `done` sem comentário (o e-mail já conta).

### Ligar o e-mail (uma vez, pelo dono)
O e-mail sai pelo **Resend**, a mesma empresa de e-mail que o CI do sistema D'Uvo Enterprise já usa, com o mesmo remetente
(`noreply@duvoenterprise.com.br`, domínio já verificado lá). O GitHub guarda as chaves **de cada repositório separadas**
e não deixa um projeto ler a chave do outro: por isso este projeto precisa da sua própria cópia. São 2 segredos:
1. Criar uma chave no Resend: https://resend.com/api-keys → **Create API Key** → nome "projetoOrcamento", permissão
   *Sending access*, domínio `duvoenterprise.com.br` → copiar a chave (começa com `re_`; ela só aparece uma vez).
2. No GitHub, em https://github.com/CaduCondo/projetoOrcamento/settings/secrets/actions/new criar:
   - `RESEND_API_KEY` = a chave copiada
   - `EMAIL_PARA` = o e-mail que vai receber (fica em segredo porque este repositório é público)
Enquanto não estiver ligado, o resultado continua como comentário na issue "📬 Resultados do CI". Custo: R$ 0 (plano grátis do Resend).

### Como é o e-mail (igual ao do D'Uvo)
Cartão verde/vermelho com rodada, branch, commit e data · totais (cenários, passaram, falharam, instáveis, sucesso, tempo do CI
e a diferença para a rodada anterior) · **Rodadas de teste**: 1ª Smoke, 2ª Sanity (telas mexidas), 2ª Sistema completo,
pós-deploy · **Últimas 3 rodadas** (tempo e taxa de sucesso; o histórico guarda 5) · **10 cenários mais lentos** · **os que mais
ficaram lentos** e **os que mais ficaram rápidos** (vs. rodada anterior) · falhas com link da issue e do Kanban ·
**commits do pacote** · evidências (relatório com todos os cenários, GitHub Actions, Kanban).
Só a **última** rodada de uma sequência de envios manda e-mail.

### Menos e-mails do GitHub
O GitHub também manda e-mails por conta própria (não dá para desligar pelo código):
- "Run failed" de cada workflow: https://github.com/settings/notifications → *Actions* → deixar só "Only notify for failed workflows" (ou desligar, já que o e-mail do CI cobre).
- Cada issue nova manda e-mail para quem "assiste" o repositório: o CI agora não comenta mais em issue de bug.
