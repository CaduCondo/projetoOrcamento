/* Testes do site JÁ PUBLICADO (dev ou produção), feitos pelo CI logo depois de publicar.
   Variáveis: SITE_URL (endereço), AMBIENTE (dev|prod), VERSAO_ESPERADA (commit que acabou de ser publicado), COM_DADOS=1 (ciclo com conta de teste).
   Rodar à mão:  SITE_URL=https://caducondo.github.io/projetoOrcamento/dev/ AMBIENTE=dev COM_DADOS=1 npx playwright test -c playwright.publicado.config.js */
const { defineConfig, devices } = require('@playwright/test');
module.exports = defineConfig({
  testDir: 'e2e/publicado', outputDir: 'test-results-publicado',
  workers: 1, retries: 0, forbidOnly: true, timeout: 120_000, expect: { timeout: 15_000 },
  reporter: [['list'], ['json', { outputFile: 'e2e/resultado-publicado.json' }]],
  use: { locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', trace: 'retain-on-failure', screenshot: 'only-on-failure', viewport: { width: 1280, height: 900 } },
  projects: [{ name: 'publicado', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } }],
});
