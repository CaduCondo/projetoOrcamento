# Meu Orçamento

Controle de orçamento pessoal em um único arquivo HTML, com login e dados na nuvem.

- Lançamentos por categoria e mês, com os itens que formam cada total
- Previsto × realizado, vários anos, 16 gráficos, busca de categorias, mesclar duplicatas
- Login por e-mail e senha; dados sincronizados entre aparelhos (Firebase Auth + Firestore)
- Importação/backup em JSON e exportação para Excel (CSV)

> 🔗 **[Abrir o app](https://caducondo.github.io/projetoOrcamento/)**: login por e-mail e senha, dados na nuvem.

<p align="center"><img src="docs/img/tela-do-mes.png" width="760" alt="Tela do mês: recebido, pago, saldo, receitas e despesas por categoria"></p>

## Qualidade

- **Testes unitários** das regras: cálculo, importação, exportação CSV e senha.
- **Regras de segurança do banco** testadas no emulador do Firebase: um usuário nunca acessa os dados de outro.
- **Ponta a ponta em BDD** com Playwright, nos ambientes local, de teste e publicado.
- **Teste de mutação**: erros são introduzidos de propósito para conferir se os testes percebem.
- **Pipelines de segurança** no GitHub Actions, além do de publicação.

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
npm test           # 78 testes automáticos
npm run test:rules # 8 testes das regras de segurança (precisa de Java)
npm run build:dev  # monta dist/index.html (ambiente de teste)
npm run serve      # http://localhost:8000
```
