# language: pt
@ano
Funcionalidade: Categorias pela tela Ano
  Para arrumar a planilha olhando o ano inteiro
  Eu toco no nome de uma categoria da tela Ano e vejo tudo o que posso fazer com ela

  @principal
  Cenário: O nome da categoria na tela Ano parece tocável e abre a janela com todas as opções
    Dado que tenho uma conta nova e vazia
    Então o nome da categoria "Lazer" na tela Ano parece tocável
    Quando toco no nome da categoria "Lazer" na tela Ano
    Então a janela da categoria mostra nome, dia e os botões Mesclar, Virar lançamento e Excluir

  Cenário: Excluir uma categoria zerada pela tela Ano e ela continuar excluída depois de recarregar
    Dado que tenho uma conta nova e vazia
    Quando toco no nome da categoria "Lazer" na tela Ano
    E excluo a categoria aberta e confirmo
    Então a categoria "Lazer" não aparece na tela Ano
    E a categoria "Lazer" não está mais na lista de categorias
    Quando recarrego a página
    Então a categoria "Lazer" não aparece na tela Ano

  Cenário: Desistir da exclusão mantém a categoria na tela Ano
    Dado que tenho uma conta nova e vazia
    Quando toco no nome da categoria "Lazer" na tela Ano
    E desisto de excluir a categoria aberta
    Então a categoria "Lazer" aparece na tela Ano

  Cenário: Mudar o nome pela tela Ano e o novo nome continuar depois de recarregar
    Dado que tenho uma conta nova e vazia
    Quando toco no nome da categoria "Outras despesas" na tela Ano
    E mudo o nome da categoria aberta para "Presentes"
    Então a categoria "Presentes" aparece na tela Ano
    E a categoria "Outras despesas" não aparece na tela Ano
    Quando recarrego a página
    Então a categoria "Presentes" aparece na tela Ano

  Cenário: Categorias sem valor no ano aparecem esmaecidas, para eu achar rápido as que posso arrumar
    Dado que tenho uma conta nova e vazia
    E que lancei "Compra" de "10,00" na categoria "Mercado" no mês de "Outubro"
    Então na tela Ano a categoria "Lazer" aparece esmaecida e a categoria "Mercado" não

  Cenário: No celular também dá para tocar no nome da categoria e ver todas as opções
    Dado que tenho uma conta nova e vazia
    Quando a janela do navegador tem 375 pixels de largura
    E toco no nome da categoria "Lazer" na tela Ano
    Então os botões Mesclar, Virar lançamento e Excluir estão à vista sem precisar rolar a janela

  Cenário: Depois de apagar uma categoria a tela Ano continua no mesmo ponto da rolagem
    Dado que tenho uma conta nova e vazia
    Quando rolo a tela Ano até o fim
    E toco no nome da categoria "Outras despesas" na tela Ano
    E excluo a categoria aberta e confirmo
    Então a tela Ano continua rolada onde eu estava

  Cenário: Na tela Ano o nome da categoria não mostra balão de histórico
    Dado que tenho uma conta nova e vazia
    Quando passo o mouse no nome da categoria "Mercado" na tela Ano
    Então não aparece nenhum balão de histórico

  Cenário: Na tela Mês tocar no nome da categoria abre a janela para gerenciar a categoria
    Dado que tenho uma conta nova e vazia
    Quando toco no nome da categoria "Mercado" na tela Mês
    Então a janela da categoria mostra nome, dia e os botões Mesclar, Virar lançamento e Excluir
