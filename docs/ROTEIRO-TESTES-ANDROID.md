# Roteiro de testes no Android (.apk de teste)

> Para o Cadu: faça no **celular Android**, com o app de **teste** (`meu-orcamento-dev.apk`, banco separado). Use só dados inventados. Marque ✅ (ok) ou ❌ (deu problema) e anote o que viu. Se algo falhar, tire um print e mande: viramos uma issue `bug`.
> Roteiro vivo: acrescente uma linha a cada tela ou recurso novo.

## Antes de começar
- [ ] Android com Chrome atualizado e internet ligada.
- [ ] Baixe e instale o app de teste: https://caducondo.github.io/projetoOrcamento/apk/meu-orcamento-dev.apk (passos em `docs/APK-ANDROID.md`).
- [ ] Anote: modelo do celular, versão do Android, data do teste.

## 1. Instalar e abrir
| # | O que fazer | Esperado | Resultado |
|---|---|---|---|
| 1.1 | Instalar o .apk (aceitar "Baixar mesmo assim" e "Permitir desta fonte") | Instala sem erro | |
| 1.2 | Abrir o **Meu Orçamento** pela lista de apps | Abre a tela de entrada, sem tela branca | |
| 1.3 | Fechar e abrir de novo | Abre rápido e continua funcionando | |
| 1.4 | Girar o celular (deitado e em pé) | Tela se ajusta, nada cortado | |

## 2. Conta e acesso
| # | O que fazer | Esperado | Resultado |
|---|---|---|---|
| 2.1 | Criar conta com e-mail e senha | Entra e mostra o app | |
| 2.2 | Fechar o app por completo e abrir | Continua logado | |
| 2.3 | Menu da foto → **Sair** | Volta para a entrada | |
| 2.4 | Entrar com senha errada | Mostra erro, não entra | |
| 2.5 | Entrar com a senha certa | Mostra os mesmos dados | |
| 2.6 | (Conhecido) Entrar com Google | Pode não funcionar no app; anotar o que acontece | |

## 3. Tela do mês e lançamentos
| # | O que fazer | Esperado | Resultado |
|---|---|---|---|
| 3.1 | Lançar um gasto **pago** numa categoria | Soma no total pago | |
| 3.2 | Lançar um gasto só **previsto** | Não entra no total pago | |
| 3.3 | Fechar e abrir o app | Os lançamentos continuam lá | |
| 3.4 | Apagar um lançamento | Pede confirmação; só some se confirmar | |
| 3.5 | Digitar um valor: o teclado do celular abre e o campo não fica escondido atrás dele | Dá para ver o que digita e tocar em salvar | |
| 3.6 | Buscar um lançamento | Acha o que foi criado | |

## 4. Categorias e tela Ano
| # | O que fazer | Esperado | Resultado |
|---|---|---|---|
| 4.1 | Criar categoria com ícone e cor | Aparece na lista | |
| 4.2 | Tocar no nome da categoria (Mês e Ano) | Abre a janela com as opções | |
| 4.3 | Renomear | Nome novo aparece, uma linha só | |
| 4.4 | Excluir categoria sem valor | Pede confirmação e some | |
| 4.5 | Os botões da janela ficam à vista, sem precisar rolar | Salvar e Cancelar visíveis | |

## 5. Carteira, importação e dados
| # | O que fazer | Esperado | Resultado |
|---|---|---|---|
| 5.1 | Anotar entrada e saída na carteira | Saldo e histórico mudam | |
| 5.2 | Importar um extrato OFX de teste (arquivo inventado, escolhido pelo seletor de arquivos do Android) | Traz as movimentações, sem duplicar se repetir | |
| 5.3 | Meus dados → baixar backup | Arquivo vai para Downloads do celular | |
| 5.4 | Carregar o backup de volta | Dados voltam iguais | |

## 6. Nuvem e sem internet
| # | O que fazer | Esperado | Resultado |
|---|---|---|---|
| 6.1 | Lançar algo e abrir o site no computador com a mesma conta | O lançamento aparece nos dois | |
| 6.2 | Ligar o **modo avião**, lançar algo, desligar | Lançamento fica "pendente" e sobe sozinho ao voltar a internet | |
| 6.3 | Mudar o mesmo item no celular e no computador | Nada se perde (mescla por registro) | |

## 7. Uso no celular (usabilidade)
| # | O que fazer | Esperado | Resultado |
|---|---|---|---|
| 7.1 | Botão **Voltar** do Android dentro de uma janela | Fecha a janela, não sai do app sem querer | |
| 7.2 | Letras legíveis, botões fáceis de tocar com o dedo | Sem zoom, sem texto cortado | |
| 7.3 | Menu da foto (Meu cadastro, Feedback, Ajuda, Sair) | Abre e fecha ao tocar fora | |
| 7.4 | Enviar um feedback | Aparece em Ajustes, mesmo depois de reabrir | |
| 7.5 | Barra de status e botões de navegação do Android não cobrem o app | Nada escondido | |

## 8. Fim do teste
- [ ] Nenhuma tela travou ou fechou sozinha.
- [ ] Problemas encontrados viraram issue (`bug`, com passos, esperado e obtido).
- [ ] Para limpar os dados de teste: botão "🧹 Zerar meus dados" (só você clica).
