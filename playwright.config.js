/* Testes de ponta a ponta (E2E): abrem o app de verdade num Chrome, clicam e digitam como uma pessoa e conferem o resultado final.
   Cenários em português (Gherkin) em e2e/features; os passos em e2e/steps. Rodam no GitHub Actions: se falhar, o site não é publicado. */
const { defineConfig, devices } = require('@playwright/test');
const { defineBddConfig } = require('playwright-bdd');

/* RODADA RÁPIDA (smoke + sanity): com E2E_TAGS definido, só os cenários marcados entram (ex.: "@smoke or (@principal and @mes)"),
   em pastas e arquivos próprios, com limite TOTAL de 5 minutos. Quem escolhe as marcas é tools/ci/smoke.js (veja docs/TESTES.md). */
const TAGS = process.env.E2E_TAGS || '';
const RAPIDA = !!TAGS;
const SUF = RAPIDA ? (process.env.E2E_SUFIXO || '-smoke') : '';   // -smoke (1ª rodada) ou -sanity (2ª)
const testDir = defineBddConfig({ features: 'e2e/features/**/*.feature', steps: ['e2e/steps/**/*.steps.js', 'e2e/support/fixtures.js'], outputDir: 'e2e/.features-gen' + SUF, ...(RAPIDA ? { tags: TAGS } : {}) });
const PORTA = 4173;

module.exports = defineConfig({
  testDir,
  fullyParallel: true,
  workers: process.env.CI ? 3 : 4,
  globalSetup: require.resolve('./e2e/support/global-setup.js'),
  retries: 0,                                   // sem "tentar de novo": teste instável tem que ser consertado, não escondido
  forbidOnly: true,
  timeout: 60_000,
  ...(RAPIDA ? { globalTimeout: 5 * 60_000 } : {}),   // a rodada rápida nunca passa de 5 minutos: estourou, reprova
  outputDir: 'test-results' + SUF,
  expect: { timeout: 7_000 },
  reporter: [['list'], ['json', { outputFile: `e2e/resultado${SUF}.json` }], ...(process.env.CI ? [['html', { open: 'never', outputFolder: 'playwright-report' + SUF }]] : [])],
  use: { baseURL: `http://localhost:${PORTA}`, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', trace: 'retain-on-failure', video: process.env.CI ? 'retain-on-failure' : 'off', screenshot: process.env.CI ? 'on' : 'only-on-failure', viewport: { width: 1280, height: 900 } },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } }],
  webServer: { command: `python -m http.server ${PORTA} --directory dist/e2e`, url: `http://localhost:${PORTA}/index.html`, reuseExistingServer: !process.env.CI, timeout: 20_000 },
});
