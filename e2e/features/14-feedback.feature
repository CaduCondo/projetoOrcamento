# language: pt
@feedback
Funcionalidade: Feedback pelo menu do perfil
  Para o dono do app saber o que as pessoas acham
  Quem usa o app escreve uma mensagem no menu da foto/nome e ela chega ao dono

  @principal
  Cenário: Enviar feedback e o dono lê em Ajustes, mesmo depois de recarregar
    Dado que tenho uma conta nova e vazia
    Quando abro o Feedback pelo menu do usuário
    E escrevo "Gostei muito do app, falta um relatório anual" no feedback
    E clico em Enviar no feedback
    Então a janela de feedback mostra "Obrigado! Recebemos seu feedback"
    Quando fecho a janela de feedback
    E recarrego a página
    E vou para a aba "ajustes"
    Então em "Feedback recebido" aparece 1 feedback recebido
    E o feedback recebido diz "Gostei muito do app, falta um relatório anual" e mostra de quem veio
    Quando marco o feedback como lido
    E recarrego a página
    E vou para a aba "ajustes"
    Então em "Feedback recebido" aparece 0 feedbacks recebidos

  Cenário: Texto vazio não envia
    Dado que tenho uma conta nova e vazia
    Quando abro o Feedback pelo menu do usuário
    E escrevo "    " no feedback
    E clico em Enviar no feedback
    Então o campo do feedback está com o cursor e pede o texto
    Quando fecho a janela de feedback
    E vou para a aba "ajustes"
    Então em "Feedback recebido" aparece 0 feedbacks recebidos

  Cenário: Falha no envio não apaga o que a pessoa escreveu
    Dado que tenho uma conta nova e vazia
    E que o envio de feedback está fora do ar
    Quando abro o Feedback pelo menu do usuário
    E escrevo "Achei um erro na tela Mês" no feedback
    E clico em Enviar no feedback
    Então a janela de feedback mostra "Não consegui enviar agora"
    E o campo do feedback continua com "Achei um erro na tela Mês"
    Dado que o envio de feedback voltou
    Quando clico em Enviar no feedback
    Então a janela de feedback mostra "Obrigado! Recebemos seu feedback"

  Esquema do Cenário: No celular a janela de feedback cabe na tela, mesmo num celular baixinho (<altura> pixels)
    Dado que tenho uma conta nova e vazia
    Quando abro o app num celular com <altura> pixels de altura
    E abro o Feedback pelo menu do usuário
    Então a janela de feedback cabe na tela e o botão Enviar aparece inteiro

    Exemplos:
      | altura |
      | 740    |
      | 568    |
