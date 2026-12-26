# Meu Orçamento

Controle de orçamento pessoal em um único arquivo HTML, com login e dados na nuvem.

- Lançamentos por categoria e mês, com os itens que formam cada total
- Previsto × realizado, vários anos, 16 gráficos, busca de categorias, mesclar duplicatas
- Login por e-mail e senha; dados sincronizados entre aparelhos (Firebase Auth + Firestore)
- Funciona sem internet: salva no aparelho **e** na nuvem, junta por registro e sobe a fila quando a conexão volta
- Importação de extratos (PDF, CSV, OFX), backup em JSON e exportação para Excel (CSV)
- Buscar do banco (Open Finance pelo Meu Pluggy), com um "porteiro" no Cloudflare Workers que guarda a chave fora do site
- App Android (.apk) com o mesmo sistema, sem loja ([como instalar](docs/APK-ANDROID.md))
- Botão de feedback e opção de apagar todos os meus dados da nuvem

> 🔗 **[Abrir o app](https://caducondo.github.io/projetoOrcamento/)**: login por e-mail e senha, dados na nuvem.

<p align="center"><img src="docs/img/tela-do-mes.png" width="760" alt="Tela do mês: recebido, pago, saldo, receitas e despesas por categoria"></p>

## Qualidade

- **294 testes unitários** (Node + jsdom): cálculo, importação, sincronização, exportação CSV, senha e textos perigosos (XSS).
- **11 testes das regras de segurança** do banco no emulador do Firebase: um usuário nunca acessa os dados de outro.
- **74 cenários BDD** com Playwright e Page Objects: 59 no Chrome e 15 contra os emuladores de login e banco, nos ambientes local, de teste e publicado.
- **Teste de mutação**: erros são introduzidos de propósito para conferir se os testes percebem.
- **Segurança no CI**: política de conteúdo (CSP), varredura de intrusão (OWASP ZAP) e teste de carga do porteiro.
- **Duas rodadas no CI** (smoke/sanity primeiro, depois tudo) e um e-mail por execução com o comparativo da rodada anterior.

```mermaid
flowchart LR
  A[Push na develop] --> B[Testes unitários]
  B --> C[E2E no Chrome]
  C --> D[Publica /dev/]
  D --> E[PR develop → main]
  E --> F[Testes de novo]
  F --> G[Publica produção]
  G --> H[Confere o site publicado]
```

Os 3 ambientes (cada um com endereço fixo):

| Ambiente | Endereço | Dados | Como saber qual é |
|---|---|---|---|
| **Produção** (uso real) | https://caducondo.github.io/projetoOrcamento/ | Firebase `gerenciarorcamento` | sem faixa; aba "Meu Orçamento" |
| **Teste (develop)** | https://caducondo.github.io/projetoOrcamento/dev/ | Firebase `gerenciarorcamento-dev` (banco separado) | faixa laranja "AMBIENTE DE TESTE"; aba "[TESTE]" |
| **Local** (seu computador) | http://localhost:8000 | só neste navegador, sem nuvem | aba "[LOCAL]" |

Produção sai da branch `main`; o teste sai da `develop` (cada envio publica sozinho).

### Como subir o localhost no Windows (passo a passo)

Faça uma vez só: instale o [Python](https://www.python.org/downloads/) (marque "Add python.exe to PATH") e o [Node.js](https://nodejs.org/) (versão LTS).

1. Abra a pasta do projeto no Explorador (`C:\Users\debor\Documents\automacao\projetoOrcamento`), clique na barra de endereço, digite `powershell` e aperte Enter.
2. Só na primeira vez: `npm install`
3. Sempre que quiser ver o app: `python build.py --env local` e depois `npm run serve`
4. Abra no navegador: **http://localhost:8000** (a aba deve mostrar "[LOCAL]").
5. Para parar: volte ao PowerShell e aperte `Ctrl + C`.

Se mudou algum arquivo em `src/`, repita o passo 3 (primeiro comando) e recarregue a página. Os dados do localhost ficam só no seu navegador e não aparecem em teste nem em produção.

Para desenvolver, testar e publicar: veja [docs/DESENVOLVIMENTO.md](docs/DESENVOLVIMENTO.md).
Quer o app no celular Android (arquivo .apk, sem loja)? Veja [docs/APK-ANDROID.md](docs/APK-ANDROID.md).

```bash
npm install        # uma vez
npm test           # 294 testes automáticos
npm run test:rules # 11 testes das regras de segurança (precisa de Java)
npm run e2e        # 59 cenários BDD no Chrome
npm run build:dev  # monta dist/index.html (ambiente de teste)
npm run serve      # http://localhost:8000
```
