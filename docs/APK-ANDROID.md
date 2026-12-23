# App Android (.apk) — passo a passo para instalar

> Para o Cadu: é o **mesmo app**, só que como um arquivo para instalar no celular Android. **Não usa a Play Store, não custa nada.** iPhone fica de fora por enquanto (exige conta Apple paga).

## Instalar no celular (um passo de cada vez)
1. No **celular Android**, abra este endereço no Chrome: **https://caducondo.github.io/projetoOrcamento/apk/meu-orcamento-prod.apk** (a versão de teste, com banco separado, é `.../apk/meu-orcamento-dev.apk`).
2. O celular vai avisar que "este tipo de arquivo pode danificar o aparelho". É normal para app fora da loja: toque em **Baixar mesmo assim**.
3. Abra o arquivo baixado. Se pedir, toque em **Configurações** e ligue **Permitir desta fonte** (só para o Chrome). Volte e toque em **Instalar**.
4. Abra o **Meu Orçamento** na lista de apps e entre com a sua conta, igual ao site.

## O que muda em relação ao site
- Os dados são os mesmos (nuvem), então você vê tudo igual nos dois.
- O app **leva uma cópia da versão do site** dentro dele. Quando o site ganhar novidades, é preciso instalar o `.apk` novo (o endereço acima sempre tem o mais recente).
- Atualizar: **desinstale o antigo e instale o novo**. O Android só instala "por cima" se o arquivo for assinado com a mesma chave; por enquanto a chave é de teste e muda a cada geração. Quem guarda na nuvem não perde nada; quem usa só o aparelho deve baixar um backup antes.
- Login com Google dentro do app pode não funcionar (o app abre numa casca sem janela de login do Google). Entrar com e-mail e senha funciona.

## Como é feito (para o time)
- Casca Capacitor em `app-android/` (não há código do app lá: o site é montado por `build.py` e entra em `app-android/www`, ignorado pelo git).
- `app-android/montar-apk.sh <prod|dev> <saida.apk>`: gera o arquivo. O CI roda no job `apk` (em paralelo aos testes, `continue-on-error`: nunca barra a publicação do site) e a publicação coloca os arquivos em `/apk/`.
- Assinado com a chave de teste do Android (serve para instalar direto; **não** serve para a Play Store). Para ter chave fixa (atualizar por cima), é preciso uma chave guardada em segredo do GitHub: fica como melhoria futura.
