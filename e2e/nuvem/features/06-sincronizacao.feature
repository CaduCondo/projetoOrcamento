# language: pt
@dados @principal
Funcionalidade: Dados no aparelho E na nuvem
  Para não perder nada, mesmo sem internet ou usando dois aparelhos
  Tudo que eu lanço fica guardado neste aparelho e na nuvem, e os aparelhos se acertam sozinhos

  Cenário: Sem internet o lançamento fica pendente neste aparelho e sobe sozinho quando a internet volta
    Dado que criei uma conta na nuvem
    Quando fico sem internet
    E lanço "Compra sem sinal" de "33,00" na categoria "Mercado" sem esperar o banco
    Então vejo o aviso de alterações pendentes neste aparelho
    E o banco ainda não tem o lançamento "Compra sem sinal"
    Quando a internet volta
    Então o banco passa a ter o lançamento "Compra sem sinal"
    E o aviso de alterações pendentes some
    Quando recarrego a página
    Então o lançamento "Compra sem sinal" está na lista de lançamentos do mês

  Cenário: Dois aparelhos lançando coisas diferentes: os dois lançamentos ficam nos dois aparelhos
    Dado que criei uma conta na nuvem
    Quando entro com a mesma conta num aparelho novo
    E lanço "Do primeiro aparelho" de "10,00" na categoria "Mercado"
    E lanço "Do segundo aparelho" de "20,00" na categoria "Mercado" no aparelho novo
    E o primeiro aparelho confere a nuvem
    Então o lançamento "Do segundo aparelho" está na lista de lançamentos do mês
    E o lançamento "Do primeiro aparelho" continua na nuvem
    E no aparelho novo o lançamento "Do primeiro aparelho" aparece, porque veio do banco
