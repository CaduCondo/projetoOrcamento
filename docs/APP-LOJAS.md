# App para as lojas (Android e iPhone): pesquisa e plano (issue #13)

> Resumo para o dono: **ainda não vale pagar nada.** O site já instala na tela inicial (PWA) e cobre o celular. Só faz sentido ir para as lojas se o "arquivo no aparelho" (CSV) continuar sendo importante no celular. Este documento deixa o caminho pronto para decidir sem pressa.

## 1. Onde estamos hoje
- **PWA já pronto:** `manifest.webmanifest`, ícones e `sw.js` (instala na tela inicial, abre mesmo com internet ruim).
- **Dados:** nuvem (Firebase) e, opcionalmente, um arquivo CSV no aparelho (`33-device-store.js`).
- **O que o celular NÃO faz com o site:** a janela "Salvar como" (`showSaveFilePicker`) só existe no Chrome do computador. No celular o app usa só a cópia guardada no navegador + baixar/enviar o CSV. É exatamente isso que o app de loja resolveria.

## 2. O que é o Capacitor
Uma "casca" que coloca o **mesmo site** dentro de um aplicativo de verdade (WebView) e dá acesso a recursos do aparelho (arquivos, compartilhar, notificações). Não reescreve o app: o `dist/index.html` atual é o conteúdo.

## 3. Custos e exigências
| | Android (Google Play) | iPhone (App Store) |
|---|---|---|
| Conta de desenvolvedor | US$ 25, **uma vez** | US$ 99 **por ano** |
| Computador necessário | qualquer um, com Android SDK + Java | **Mac com Xcode** (obrigatório) |
| Assinatura | chave própria (guardar com cuidado; perder = não atualiza mais) | certificado Apple |
| Teste no próprio aparelho | `.apk` direto, **sem custo** | precisa da conta paga |
| Revisão da loja | alguns dias | alguns dias, mais rígida (app que é "só um site" pode ser recusado) |

Regra do projeto: **custo R$ 0 sem aprovação do dono**. Por isso nada é criado/pago sem ele dizer sim.

## 4. Recomendação (em etapas, parando quando não valer mais)
1. **Agora:** manter só o PWA. Melhorar a instalação (aviso "Adicionar à tela inicial" no celular) se o dono achar útil.
2. **Teste sem custo (Android):** gerar um `.apk` de teste com Capacitor e instalar só no celular do dono/família. Custa **R$ 0** e responde "o arquivo local funciona melhor?".
3. **Só se o teste agradar:** conta Google Play (US$ 25). Publicar fechado (só convidados), nunca público no começo.
4. **iPhone por último:** só se alguém da família usar iPhone **e** houver um Mac. Alternativa de custo zero: o PWA no Safari ("Compartilhar → Adicionar à Tela de Início").

## 5. Mudanças no código quando (e se) chegar a hora
- Pasta `app-loja/` (não vai no site) com `capacitor.config` apontando para o `dist/index.html`.
- Trocar `showSaveFilePicker` por plugin de arquivos do Capacitor **dentro de `DeviceStore`** (a classe já isola esse detalhe; o resto do app não muda).
- Revisar a CSP do `build.py` e o login Google (em app nativo precisa de plugin próprio ou fluxo por navegador).
- Testes: novos cenários E2E de celular continuam valendo; a casca em si se testa à mão no aparelho.
- **Segredos:** chave de assinatura **nunca** no repositório (é público); fica no computador do dono e/ou em segredo do GitHub.

## 6. O que precisa do dono (nada agora)
- Decidir se quer o teste Android (etapa 2).
- Se for para a loja: criar a conta Google Play e guardar a chave de assinatura.

## 7. Riscos
- Loja Apple pode recusar app que só embrulha um site.
- Duas formas de atualizar (site e loja): a casca carregaria o site publicado para atualizar sozinha, mas isso exige internet.
- Perda da chave Android = não dá mais para atualizar o app.
