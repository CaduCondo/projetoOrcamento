# language: pt
Funcionalidade: Conta e dados na nuvem
  Para usar o app em qualquer aparelho
  Meus lançamentos ficam guardados no banco e voltam quando eu entro de novo

  Cenário: Criar conta, lançar, e o lançamento vir do banco depois de recarregar e de sair e entrar
    Dado que criei uma conta na nuvem
    Quando lanço "Compra da nuvem" de "12,34" na categoria "Mercado"
    Então o banco guarda o lançamento "Compra da nuvem" desta conta
    Quando recarrego a página
    Então o lançamento "Compra da nuvem" está na lista de lançamentos do mês
    Quando saio do app pelo menu
    E entro de novo com a mesma conta
    Então o lançamento "Compra da nuvem" está na lista de lançamentos do mês

  Cenário: Num aparelho novo o lançamento aparece, porque veio do banco e não do aparelho
    Dado que criei uma conta na nuvem
    Quando lanço "Veio do banco" de "50,00" na categoria "Mercado"
    E entro com a mesma conta num aparelho novo
    Então no aparelho novo o lançamento "Veio do banco" aparece, porque veio do banco

  Cenário: Senha errada é recusada e a pessoa continua fora do app
    Dado que criei uma conta na nuvem
    Quando saio do app pelo menu
    E tento entrar com a senha errada
    Então vejo a mensagem de erro de login e continuo fora do app
    Quando entro de novo com a mesma conta
    Então vejo a tela principal do app

  Cenário: Num celular o login e os dados funcionam com a política de conteúdo ligada, sem nenhum bloqueio no console
    Dado que criei uma conta na nuvem
    Quando lanço "Lançamento do celular" de "20,00" na categoria "Mercado"
    E entro com a mesma conta num celular
    Então no aparelho novo o lançamento "Lançamento do celular" aparece, porque veio do banco


  @principal
  Cenário: Apagar todos os meus dados do banco deixa o app no começo, mesmo recarregando, sem mexer na conta de outra pessoa (#126)
    Dado que criei uma conta na nuvem chamada "Ana"
    E lanço "Dado da Ana" de "10,00" na categoria "Mercado"
    Quando saio do app pelo menu
    E que criei uma conta na nuvem chamada "Bia"
    E que esta conta foi registrada como administradora no banco
    E lanço "Dado da Bia" de "20,00" na categoria "Mercado"
    E informo o endereço do porteiro "https://porteiro.exemplo.dev" em Buscar do banco
    Então o banco guarda o endereço do porteiro "https://porteiro.exemplo.dev" na nuvem desta conta
    Quando peço para apagar todos os meus dados da nuvem e digito "APAGAR"
    Então o app está sem lançamentos
    E o banco não guarda mais o lançamento "Dado da Bia" na conta de "Bia"
    E o banco não guarda mais o endereço do porteiro na conta de "Bia"
    E o banco ainda guarda o lançamento "Dado da Ana" na conta de "Ana"
    Quando recarrego a página
    Então o app está sem lançamentos

  Cenário: Sem digitar APAGAR nada é apagado do banco (#126)
    Dado que criei uma conta na nuvem
    E lanço "Fica no banco" de "5,00" na categoria "Mercado"
    Quando peço para apagar todos os meus dados da nuvem e digito "apagar"
    Então o banco guarda o lançamento "Fica no banco" desta conta

  Cenário: O botão de apagar a nuvem só aparece para quem guarda na nuvem (#126)
    Dado que criei uma conta na nuvem
    Quando abro Ajustes de quem guarda na nuvem
    Então vejo o botão de apagar meus dados da nuvem
    Quando passo a guardar os dados só no aparelho
    Então não vejo o botão de apagar meus dados da nuvem
