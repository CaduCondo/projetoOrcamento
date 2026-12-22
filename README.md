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

| Ambiente | Endereço |
|---|---|
| Produção | https://caducondo.github.io/projetoOrcamento/ |
| Teste (dev) | https://caducondo.github.io/projetoOrcamento/dev/ |

Para desenvolver, testar e publicar: veja [docs/DESENVOLVIMENTO.md](docs/DESENVOLVIMENTO.md).

```bash
npm install        # uma vez
npm test           # 78 testes automáticos
npm run test:rules # 8 testes das regras de segurança (precisa de Java)
npm run build:dev  # monta dist/index.html (ambiente de teste)
npm run serve      # http://localhost:8000
```
