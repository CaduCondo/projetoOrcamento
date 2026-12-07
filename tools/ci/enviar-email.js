/* Envia o e-mail do relatório do CI pelo RESEND, do mesmo jeito que o CI do sistema D'Uvo Enterprise
   (mesma conta do Resend e o mesmo domínio já verificado). Quem chama é tools/ci/relatar.js, no fim, com o e-mail
   já montado na memória (tools/ci/email.js).
   Segredos do repositório (Settings > Secrets and variables > Actions), passo a passo em docs/TESTES.md §5:
     RESEND_API_KEY  chave da API do Resend (criada em https://resend.com/api-keys)
     EMAIL_PARA      para quem vai (vírgula separa vários). Fica em segredo porque o repositório é público.
   Sem eles, só avisa e segue: e-mail é aviso, não é teste, e nunca derruba o CI. SIMULAR=1 mostra o que mandaria. */

const DE = process.env.EMAIL_DE || 'Orçamento CI <noreply@duvoenterprise.com.br>';

function montarPedido({ assunto, html, texto }, para) {
  return { from: DE, to: para, subject: assunto, html, text: texto };
}

async function enviar(email, { chave = process.env.RESEND_API_KEY, paraTexto = process.env.EMAIL_PARA, simular = process.env.SIMULAR === '1', buscar = globalThis.fetch } = {}) {
  chave = (chave || '').trim();
  const para = (paraTexto || '').split(',').map(s => s.trim()).filter(Boolean);
  const pedido = montarPedido(email, para);
  if (simular) { console.log(`[simulação] "${pedido.subject}" de ${pedido.from} para ${para.length} destinatário(s), ${pedido.html.length} bytes de HTML`); return 'simulado'; }
  if (!chave || !para.length) { console.warn('E-mail não configurado (faltam os segredos RESEND_API_KEY e/ou EMAIL_PARA): nada enviado. Veja docs/TESTES.md §5.'); return 'sem-configuracao'; }
  try {
    const r = await buscar('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' }, body: JSON.stringify(pedido) });
    if (!r.ok) { console.error(`O Resend recusou o envio (status ${r.status}): ${(await r.text().catch(() => '')).slice(0, 300)}`); return 'recusado'; }
  } catch (e) { console.error('erro ao enviar o e-mail: ' + e.message); return 'erro'; }
  console.log(`E-mail enviado: ${pedido.subject}`);
  return 'enviado';
}

module.exports = { enviar, montarPedido, DE };
