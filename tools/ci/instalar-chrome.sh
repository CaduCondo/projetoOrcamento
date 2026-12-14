#!/usr/bin/env bash
# Prepara o Chrome do Playwright na máquina do GitHub (todos os jobs que abrem navegador usam este script).
# Por quê: em 08/12/2026 o espelho do Ubuntu (apt) ficou lento e a instalação das bibliotecas do sistema levou
# 9 a 15 minutos, derrubando a rodada inteira antes de qualquer teste.
#  1) o navegador vem do servidor do Playwright (rápido, ou do cache): esse passo é obrigatório;
#  2) as bibliotecas do sistema vêm do apt, com no máximo 4 min. A máquina ubuntu-latest já traz o Chrome e quase
#     todas essas bibliotecas; se o apt travar, segue com aviso. Isso NÃO esconde nada: se faltar biblioteca, o
#     Chrome nem abre e todos os cenários reprovam (nenhum teste passa sem navegador de verdade).
set -euo pipefail
npx playwright install chromium
if timeout 240 npx playwright install-deps chromium; then
  echo "Bibliotecas do sistema instaladas."
else
  echo "::warning title=Máquina do GitHub lenta::o apt passou de 4 min instalando as bibliotecas do Chrome; seguindo com as que a máquina já tem (se faltar alguma, o Chrome não abre e os testes reprovam)."
fi
