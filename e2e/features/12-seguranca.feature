# language: pt
@seguranca
Funcionalidade: Texto digitado nunca vira código
  Para ninguém conseguir invadir o sistema escrevendo código num campo
  Tudo o que eu (ou um arquivo importado) escrevo aparece como texto e nunca é executado

  Esquema do Cenário: O texto <texto> digitado no nome da categoria e na descrição do lançamento aparece como texto e não roda
    Dado que tenho uma conta nova e vazia
    E que criei a categoria de despesa "<texto>"
    E que lancei "<texto>" de "10,00" na categoria "<texto>" no mês de "Outubro"
    Então o texto "<texto>" aparece escrito na lista de categorias e na tela do mês
    E nenhum código escrito nos campos foi executado nem virou elemento da página
    Quando recarrego a página
    Então o texto "<texto>" aparece escrito na lista de categorias e na tela do mês
    E nenhum código escrito nos campos foi executado nem virou elemento da página

    Exemplos:
      | texto                                  |
      | <img src=x onerror=window.__pwn=1>     |
      | <svg onload=window.__pwn=2>            |
      | <script>window.__pwn=3</script>        |
      | </dialog><b id=pwn4>negrito</b>        |

  Cenário: O leitor de PDF abre o arquivo sem executar código dinâmico (CVE-2024-4367) e continua lendo o texto
    Dado que tenho uma conta nova e vazia
    Quando o leitor de PDF lê um PDF simples com o texto "Fatura de teste 123"
    Então o texto lido do PDF é "Fatura de teste 123"
    E o leitor de PDF foi aberto com a execução de código dinâmico desligada
    E o leitor de PDF é de uma versão sem a falha CVE-2024-4367, a partir da 4.2.67

  Cenário: O leitor de PDF preserva a ordem e a quebra de linha (descrição e valor lado a lado continuam na mesma linha)
    Dado que tenho uma conta nova e vazia
    Quando o leitor de PDF lê um PDF de três linhas, uma delas com descrição e valor lado a lado
    Então as linhas lidas do PDF são "Fatura de teste 123", "PADARIA DO ZE 12,00" e "Total 62,00"


  Cenário: As fontes vêm do próprio site (nada é pedido ao Google só para desenhar a tela)
    Dado que abro o app anotando todos os endereços que ele pede
    Então todos os endereços pedidos são do próprio site
    E as fontes Inter e Space Grotesk foram carregadas do próprio site

  @principal
  Cenário: A política de conteúdo bloqueia código que não é do app, mesmo injetado direto na página
    Dado que tenho uma conta nova e vazia
    Quando tento executar na página código que não é do app: script embutido, texto como código, script de outro endereço e atributo de evento
    Então o navegador bloqueou os quatro e nenhum deles rodou

