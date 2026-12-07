/* Envia o e-mail do relatório do CI (montado por tools/ci/relatar.js em relatorio-ci/) pelo RESEND,
   do mesmo jeito que o CI do sistema D'Uvo Enterprise (mesma conta do Resend e o mesmo domínio já verificado).
   Segredos do repositório (Settings > Secrets and variables > Actions), passo a passo em docs/TESTES.md §5:
     RESEND_API_KEY  chave da API do Resend (criada em https://resend.com/api-keys)
     EMAIL_PARA      para quem vai (vírgula separa vários). Fica em segredo porque o repositório é público.
   Sem eles, só avisa e sai com sucesso: e-mail é aviso, não é teste, e nunca derruba o CI.
   Uso: node tools/ci/enviar-email.js [pasta]    (SIMULAR=1 mostra o que mandaria, sem enviar) */
const fs = require('node:fs');
const path = require('node:path');

const DE = process.env.EMAIL_DE || 'Orçamento CI <noreply@duvoenterprise.com.br>';

function montarPedido(pasta, para) {
  const ler = f => fs.readFileSync(path.join(pasta, f), 'utf8');
  return { from: DE, to: para, subject: ler('assunto.txt').trim(), html: ler('email.html'), text: ler('resumo.md') };
}

async function principal() {
  const pasta = process.argv[2] || 'relatorio-ci';
  const chave = (process.env.RESEND_API_KEY || '').trim();
  const para = (process.env.EMAIL_PARA || '').split(',').map(s => s.trim()).filter(Boolean);
  if (fs.existsSync(path.join(pasta, 'enviar.txt')) && fs.readFileSync(path.join(pasta, 'enviar.txt'), 'utf8').trim() === 'nao') { console.log('Há uma rodada mais nova desta branch: quem manda o e-mail é ela.'); return; }
  const pedido = montarPedido(pasta, para);
  if (process.env.SIMULAR === '1') { console.log(`[simulação] "${pedido.subject}" de ${pedido.from} para ${para.length} destinatário(s), ${pedido.html.length} bytes de HTML`); return; }
  if (!chave || !para.length) { console.warn('E-mail não configurado (faltam os segredos RESEND_API_KEY e/ou EMAIL_PARA): nada enviado. Veja docs/TESTES.md §5.'); return; }
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' }, body: JSON.stringify(pedido) });
  if (!r.ok) { console.error(`O Resend recusou o envio (status ${r.status}): ${(await r.text().catch(() => '')).slice(0, 300)}`); return; }
  console.log(`E-mail enviado: ${pedido.subject}`);
}

module.exports = { montarPedido, DE };
if (require.main === module) principal().catch(e => console.error('erro ao enviar o e-mail: ' + e.message));
