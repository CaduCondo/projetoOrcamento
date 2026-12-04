# language: pt
Funcionalidade: Feedback chega ao dono pelo banco, com as regras de verdade
  Para o dono saber o que as pessoas acham sem ninguém ler a mensagem dos outros
  Qualquer pessoa envia; só o administrador lê

  Cenário: Uma pessoa envia feedback, não consegue ler de volta, e o administrador lê em Ajustes
    Dado que criei uma conta na nuvem chamada "Ana"
    Quando envio o feedback "Gostei do app, falta um relatório anual" pelo menu
    Então a janela de feedback agradece
    Quando fecho a janela de feedback
    Então o banco guarda o feedback "Gostei do app, falta um relatório anual" em nome de "Ana"
    Quando tento ler direto no banco os feedbacks enviados
    Então o banco recusa por falta de permissão
    Quando saio do app pelo menu
    E que criei uma conta na nuvem chamada "Dono"
    E que esta conta foi registrada como administradora no banco
    E abro Ajustes
    Então em Feedback recebido aparece "Gostei do app, falta um relatório anual" de "Ana"
