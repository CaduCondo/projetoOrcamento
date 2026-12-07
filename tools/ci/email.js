/* E-MAIL DO RELATÓRIO DO CI (um por execução, em DEV e em PROD) + HISTÓRICO das últimas 5 execuções de cada ambiente.
   Tudo aqui é "puro" (sem rede): recebe os dados e devolve o assunto, o HTML e o texto. Testado em tests/ci-email.test.js.
   O HTML usa só tabelas e estilos na própria tag, porque o Gmail ignora boa parte do CSS e não roda JavaScript:
   os "gráficos" são barras desenhadas com <div> de largura proporcional, sempre com o número escrito ao lado (nada só por cor). */

const PROJETO = 'Projeto Gerenciamento Orçamento';
const MAX_HISTORICO = 5;
const COR = { texto: '#191919', texto2: '#666666', fundo: '#f4f4f5', cartao: '#ffffff', linha: '#e4e4e7', serie: '#257de0', anterior: '#bdbdbd', ok: '#008a17', erro: '#d93025', alerta: '#b26a00' };

/* etapas do CI na ordem em que acontecem (o nome é o que aparece no GitHub Actions) */
const ETAPAS = [
  { chave: 'smoke', rotulo: 'Rodada rápida (smoke + sanity)', job: /^Rodada rápida/ },
  { chave: 'testes', rotulo: 'Testes de lógica e regras do banco', job: /^Testes$/ },
  { chave: 'e2e', rotulo: 'Ponta a ponta completo (Chrome)', job: /^Testes de ponta a ponta/ },
  { chave: 'nuvem', rotulo: 'Nuvem (Chrome + emuladores)', job: /^Testes da nuvem/ },
  { chave: 'publicar', rotulo: 'Publicação do site', job: /^Publicar site/ },
  { chave: 'conferir', rotulo: 'Conferência no ar', job: /^Conferir o site publicado/ },
];
const FONTES = { smoke: 'Rodada rápida', e2e: 'Ponta a ponta', nuvem: 'Nuvem', publicado: 'Conferência no ar' };

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ambienteDe = branch => (branch === 'main' ? 'PROD' : 'DEV');

function fmtDur(seg) {
  if (seg == null || !isFinite(seg)) return '—';
  seg = Math.round(seg);
  if (seg < 60) return `${seg} s`;
  const m = Math.floor(seg / 60), s = seg % 60;
  return s ? `${m} min ${s} s` : `${m} min`;
}
const fmtMs = ms => (ms == null ? '—' : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1).replace('.', ',')} s`);
const fmtData = iso => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

/* duração de cada etapa (segundos) a partir da lista de jobs da API do GitHub; tempo total = do primeiro início ao último fim */
function duracoes(jobs, agora = new Date().toISOString()) {
  const etapas = {};
  let ini = Infinity, fim = -Infinity;
  for (const j of jobs || []) {
    const e = ETAPAS.find(x => x.job.test(j.name));
    if (!e || !j.started_at || j.conclusion === 'skipped') continue;
    const a = Date.parse(j.started_at), b = Date.parse(j.completed_at || agora);
    if (!(b >= a)) continue;
    etapas[e.chave] = Math.round((b - a) / 1000);
    ini = Math.min(ini, a); fim = Math.max(fim, b);
  }
  return { etapas, total: isFinite(ini) ? Math.round((fim - ini) / 1000) : null };
}

/* resultado geral: PASSOU só se nada reprovou e tudo o que tinha que rodar rodou */
function situacao(jobs) {
  const r = k => jobs[k];
  if (r('smoke') === 'failure') return { passou: false, motivo: 'A rodada rápida (smoke) reprovou: o pacote foi barrado e a rodada completa não rodou.' };
  const quebrou = ['testes', 'e2e', 'nuvem'].filter(k => r(k) === 'failure');
  if (quebrou.length) return { passou: false, motivo: 'A rodada completa de testes reprovou: o site não foi publicado.' };
  if (r('publicar') === 'failure') return { passou: false, motivo: 'Os testes passaram, mas a publicação do site falhou.' };
  if (r('conferir') === 'failure') return { passou: false, motivo: 'O site foi publicado, mas a conferência no ar reprovou.' };
  const faltou = ['smoke', 'testes', 'e2e', 'nuvem', 'publicar', 'conferir'].filter(k => r(k) && r(k) !== 'success');
  if (faltou.length) return { passou: false, motivo: `Etapa que não terminou: ${faltou.map(k => ETAPAS.find(e => e.chave === k).rotulo).join(', ')}.` };
  return { passou: true, motivo: 'Todos os testes passaram e o site no ar foi conferido.' };
}

function assunto(branch, passou) {
  return `${passou ? '✅' : '❌'} ${PROJETO} - ${ambienteDe(branch)} - ${passou ? 'PASSOU' : 'FALHOU'}`;
}

/* guarda a execução e mantém só as últimas 5 (a 6ª apaga a mais antiga) */
function guardarNoHistorico(historico, entrada, max = MAX_HISTORICO) {
  const lista = (Array.isArray(historico) ? historico : []).filter(h => h && h.run !== entrada.run);
  lista.push(entrada);
  return lista.slice(-max);
}

const chaveCenario = c => `${c.fonte}|${c.nome}`;
function entradaHistorico({ run, sha, data, passou, tempos, cenarios }) {
  const porCenario = {};
  for (const c of cenarios) if (c.ms != null) porCenario[chaveCenario(c)] = Math.round(c.ms);
  return { run: String(run), sha, data, passou, total: tempos.total, etapas: tempos.etapas, aprovados: cenarios.filter(c => c.ok).length, cenarios: cenarios.length, tempos: porCenario };
}

/* compara a execução atual com a MÉDIA das anteriores (até 4): mais rápido ou mais lento? */
function comparar(historico, atual) {
  /* compara com as anteriores que PASSARAM (uma execução barrada no smoke é curta e baixaria a média); sem nenhuma, usa todas */
  const todasAntes = historico.filter(h => h.run !== atual.run);
  const antes = todasAntes.some(h => h.passou) ? todasAntes.filter(h => h.passou) : todasAntes;
  const media = vals => { const v = vals.filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const totalAntes = media(antes.map(h => h.total));
  const etapasAntes = Object.fromEntries(ETAPAS.map(e => [e.chave, media(antes.map(h => h.etapas && h.etapas[e.chave]))]));
  const mudaram = [];
  for (const [k, ms] of Object.entries(atual.tempos || {})) {
    const m = media(antes.map(h => h.tempos && h.tempos[k]));
    if (m == null || (ms < 1500 && m < 1500)) continue;                 // diferença em cenário de 1 segundo é barulho
    const pct = ((ms - m) / m) * 100;
    if (Math.abs(pct) >= 25) mudaram.push({ chave: k, agora: ms, antes: m, pct });
  }
  mudaram.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
  const pct = totalAntes && atual.total != null ? ((atual.total - totalAntes) / totalAntes) * 100 : null;
  return { totalAntes, pct, etapasAntes, mudaram: mudaram.slice(0, 8), execucoesAntes: antes.length };
}

/* ---------- pedaços do HTML ---------- */
const sec = (titulo, corpo, sub = '') => `<tr><td style="padding:20px 24px 4px 24px"><div style="font-size:16px;font-weight:700;color:${COR.texto}">${titulo}</div>${sub ? `<div style="font-size:12px;color:${COR.texto2};margin-top:2px">${sub}</div>` : ''}</td></tr><tr><td style="padding:8px 24px 8px 24px">${corpo}</td></tr>`;
const barra = (pct, cor) => `<div style="background:${cor};height:12px;width:${Math.max(1, Math.min(100, pct)).toFixed(1)}%;border-radius:0 4px 4px 0;font-size:0;line-height:0">&nbsp;</div>`;
const tile = (rotulo, valor, detalhe, cor = COR.texto) => `<td width="25%" valign="top" style="padding:6px"><div style="background:${COR.fundo};border-radius:8px;padding:12px"><div style="font-size:12px;color:${COR.texto2}">${rotulo}</div><div style="font-size:22px;font-weight:700;color:${cor};margin-top:4px">${valor}</div><div style="font-size:12px;color:${COR.texto2};margin-top:2px">${detalhe}</div></div></td>`;
const variacao = pct => (pct == null ? 'sem histórico para comparar' : Math.abs(pct) < 5 ? 'igual à média das anteriores' : pct > 0 ? `▲ ${Math.round(pct)}% mais lento que a média` : `▼ ${Math.round(-pct)}% mais rápido que a média`);
const linkBtn = (href, txt) => `<a href="${esc(href)}" style="display:inline-block;background:${COR.serie};color:#ffffff;text-decoration:none;padding:8px 14px;border-radius:6px;font-size:13px;margin:0 6px 6px 0">${txt}</a>`;

function montarEmail(d) {
  const { branch, sha, repo, runUrl, data, jobs, cenarios, porEtapa = cenarios, historico, atual, falhas, issues, commits, links, promovidas = [], voltaram = [] } = d;
  const st = situacao(jobs);
  const amb = ambienteDe(branch);
  const cmp = comparar(historico, atual);
  const aprov = cenarios.filter(c => c.ok).length, total = cenarios.length;
  const repoUrl = `https://github.com/${repo}`;
  const kanban = `${repoUrl}/issues?q=${encodeURIComponent('is:issue is:open label:bug')}`;
  const corSt = st.passou ? COR.ok : COR.erro;
  const partes = [];

  /* KPIs */
  partes.push(`<tr><td style="padding:12px 18px 0 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    ${tile('Cenários aprovados', `${aprov} de ${total}`, total ? `${Math.round((aprov / total) * 100)}% desta execução` : 'nenhum cenário rodou', aprov === total && total ? COR.ok : COR.erro)}
    ${tile('Tempo total', fmtDur(atual.total), variacao(cmp.pct))}
    ${tile('Falhas', String(falhas.length), falhas.length ? 'veja a lista abaixo' : 'nenhuma', falhas.length ? COR.erro : COR.ok)}
    ${tile('Commits no pacote', String(commits.length), commits.length ? 'resumo abaixo' : 'sem mudanças novas')}
  </tr></table></td></tr>`);

  /* falhas e issues */
  if (falhas.length) {
    const linhas = falhas.map(f => {
      const is = issues[f.chave];
      return `<tr><td style="padding:6px 0;border-bottom:1px solid ${COR.linha};font-size:13px;color:${COR.texto}">❌ ${esc(f.chave)}<div style="font-size:12px;color:${COR.texto2}">${esc(FONTES[f.fonte] || f.funcionalidade || '')}${f.funcionalidade && FONTES[f.fonte] ? ' · ' + esc(f.funcionalidade) : ''}</div></td><td align="right" style="padding:6px 0;border-bottom:1px solid ${COR.linha};font-size:13px;white-space:nowrap">${is ? `<a href="${esc(is.url)}" style="color:${COR.serie}">issue #${is.numero}${is.nova ? ' (nova)' : ''}</a>` : '—'}</td></tr>`;
    }).join('');
    partes.push(sec('O que falhou', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${linhas}</table><div style="margin-top:10px">${linkBtn(kanban, 'Abrir o quadro (Kanban) de bugs')}</div>`, 'Cada falha virou uma issue com o passo a passo, a massa usada e as fotos.'));
  }

  /* gráfico: tempo total das últimas execuções */
  const maxT = Math.max(...historico.map(h => h.total || 0), 1);
  const linhasT = historico.map(h => `<tr><td width="110" style="font-size:12px;color:${COR.texto2};padding:3px 8px 3px 0;white-space:nowrap">${h.run === atual.run ? '<b style="color:' + COR.texto + '">agora</b>' : esc(fmtData(h.data))}</td><td style="padding:3px 0">${h.total != null ? barra((h.total / maxT) * 100, h.run === atual.run ? COR.serie : COR.anterior) : ''}</td><td width="120" style="font-size:12px;color:${COR.texto};padding:3px 0 3px 8px;white-space:nowrap">${fmtDur(h.total)} ${h.passou ? '✅' : '❌'}</td></tr>`).join('');
  partes.push(sec('Tempo total das últimas execuções', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${linhasT}</table>`, `${amb}: guardamos só as últimas ${MAX_HISTORICO}. Barra azul = esta execução; cinza = anteriores; ✅ passou, ❌ falhou.`));

  /* gráfico: aprovação nas últimas execuções */
  const linhasA = historico.map(h => { const p = h.cenarios ? (h.aprovados / h.cenarios) * 100 : 0; return `<tr><td width="110" style="font-size:12px;color:${COR.texto2};padding:3px 8px 3px 0;white-space:nowrap">${h.run === atual.run ? '<b style="color:' + COR.texto + '">agora</b>' : esc(fmtData(h.data))}</td><td style="padding:3px 0">${barra(p, p === 100 ? COR.ok : COR.erro)}</td><td width="120" style="font-size:12px;color:${COR.texto};padding:3px 0 3px 8px;white-space:nowrap">${h.aprovados} de ${h.cenarios} (${Math.round(p)}%)</td></tr>`; }).join('');
  partes.push(sec('Cenários aprovados nas últimas execuções', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${linhasA}</table>`, 'Verde = 100% aprovados; vermelho = houve reprovação.'));

  /* gráfico: tempo por etapa, agora x média anterior */
  const etapasVis = ETAPAS.filter(e => atual.etapas[e.chave] != null || cmp.etapasAntes[e.chave] != null);
  const maxE = Math.max(...etapasVis.flatMap(e => [atual.etapas[e.chave] || 0, cmp.etapasAntes[e.chave] || 0]), 1);
  const linhasE = etapasVis.map(e => `<tr><td width="150" rowspan="2" style="font-size:12px;color:${COR.texto};padding:4px 8px 4px 0;border-bottom:1px solid ${COR.linha}">${e.rotulo}</td><td style="padding:3px 0 1px 0">${atual.etapas[e.chave] != null ? barra((atual.etapas[e.chave] / maxE) * 100, COR.serie) : ''}</td><td width="90" style="font-size:12px;color:${COR.texto};padding:3px 0 1px 8px;white-space:nowrap">${atual.etapas[e.chave] != null ? fmtDur(atual.etapas[e.chave]) : 'não rodou'}</td></tr><tr><td style="padding:1px 0 4px 0;border-bottom:1px solid ${COR.linha}">${cmp.etapasAntes[e.chave] != null ? barra((cmp.etapasAntes[e.chave] / maxE) * 100, COR.anterior) : ''}</td><td style="font-size:12px;color:${COR.texto2};padding:1px 0 4px 8px;white-space:nowrap;border-bottom:1px solid ${COR.linha}">${cmp.etapasAntes[e.chave] != null ? fmtDur(cmp.etapasAntes[e.chave]) : '—'}</td></tr>`).join('');
  partes.push(sec('Tempo de cada etapa', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${linhasE}</table>`, `<span style="color:${COR.serie}">■</span> esta execução &nbsp; <span style="color:${COR.anterior}">■</span> média das ${cmp.execucoesAntes || 0} execuções anteriores que passaram`));

  /* cenários que mudaram de tempo + os mais lentos */
  if (cmp.mudaram.length) {
    const l = cmp.mudaram.map(m => { const [f, n] = m.chave.split(/\|(.*)/s); return `<tr><td style="font-size:12px;color:${COR.texto};padding:4px 0;border-bottom:1px solid ${COR.linha}">${esc(n)}<div style="color:${COR.texto2}">${esc(FONTES[f] || f)}</div></td><td align="right" style="font-size:12px;padding:4px 0 4px 8px;white-space:nowrap;border-bottom:1px solid ${COR.linha}">${fmtMs(m.antes)} → <b>${fmtMs(m.agora)}</b></td><td align="right" style="font-size:12px;padding:4px 0 4px 8px;white-space:nowrap;border-bottom:1px solid ${COR.linha};color:${m.pct > 0 ? COR.alerta : COR.ok}">${m.pct > 0 ? '▲ ' + Math.round(m.pct) + '% mais lento' : '▼ ' + Math.round(-m.pct) + '% mais rápido'}</td></tr>`; }).join('');
    partes.push(sec('Cenários que mudaram de tempo', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${l}</table>`, 'Diferença de 25% ou mais em relação à média das execuções anteriores.'));
  }
  const lentos = cenarios.filter(c => c.ms != null).sort((a, b) => b.ms - a.ms).slice(0, 5);
  if (lentos.length) {
    const maxL = lentos[0].ms || 1;
    const l = lentos.map(c => `<tr><td style="font-size:12px;color:${COR.texto};padding:3px 8px 3px 0">${esc(c.nome)}<div style="color:${COR.texto2}">${esc(FONTES[c.fonte] || '')}</div></td><td width="35%" style="padding:3px 0">${barra((c.ms / maxL) * 100, COR.serie)}</td><td width="60" style="font-size:12px;padding:3px 0 3px 8px;white-space:nowrap">${fmtMs(c.ms)}</td></tr>`).join('');
    partes.push(sec('Os 5 cenários mais demorados', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${l}</table>`));
  }

  /* etapas: tabela completa */
  const ico = r => ({ success: '✅ passou', failure: '❌ falhou', cancelled: '⚪ cancelada', skipped: '⏭️ não rodou' }[r] || '—');
  const porFonte = f => { const cs = porEtapa.filter(c => c.fonte === f); return cs.length ? ` · ${cs.filter(c => c.ok).length} de ${cs.length} cenários` : ''; };
  const fonteDaEtapa = { smoke: 'smoke', e2e: 'e2e', nuvem: 'nuvem', conferir: 'publicado' };
  const linhasEt = ETAPAS.filter(e => jobs[e.chave]).map(e => `<tr><td style="font-size:13px;color:${COR.texto};padding:5px 0;border-bottom:1px solid ${COR.linha}">${e.rotulo}</td><td style="font-size:13px;padding:5px 0 5px 8px;border-bottom:1px solid ${COR.linha};white-space:nowrap">${ico(jobs[e.chave])}<span style="color:${COR.texto2}">${fonteDaEtapa[e.chave] ? porFonte(fonteDaEtapa[e.chave]) : ''}</span></td></tr>`).join('');
  partes.push(sec('Etapas desta execução', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${linhasEt}</table>`, 'A rodada rápida vem primeiro; se ela falha, nada mais roda e o pacote não sobe.'));

  /* o que está subindo */
  if (commits.length) {
    const max = 20, l = commits.slice(0, max).map(c => `<li style="margin:0 0 6px 0;font-size:13px;color:${COR.texto}">${esc(c.titulo)} <a href="${esc(c.url)}" style="color:${COR.texto2};font-size:12px">${esc(c.sha.slice(0, 7))}</a></li>`).join('');
    partes.push(sec('O que está neste pacote', `<ul style="margin:0;padding-left:18px">${l}</ul>${commits.length > max ? `<div style="font-size:12px;color:${COR.texto2}">e mais ${commits.length - max} commits</div>` : ''}`, 'Commits desde a última execução deste ambiente.'));
  }
  if (promovidas.length || voltaram.length) {
    const l = [...promovidas.map(n => `🚀 <a href="${repoUrl}/issues/${n}" style="color:${COR.serie}">#${n}</a> está no ar na produção (fechada)`), ...voltaram.map(n => `✅ <a href="${repoUrl}/issues/${n}" style="color:${COR.serie}">#${n}</a> voltou a passar (marcada como done)`)].map(x => `<li style="font-size:13px;margin:0 0 4px 0">${x}</li>`).join('');
    partes.push(sec('Movimento no quadro', `<ul style="margin:0;padding-left:18px">${l}</ul>`));
  }

  /* evidências */
  const botoes = [linkBtn(runUrl, 'Ver esta execução no GitHub')];
  if (links.relatorio) botoes.push(linkBtn(links.relatorio, 'Relatório com a foto de cada cenário'));
  if (links.relatorioSmoke) botoes.push(linkBtn(links.relatorioSmoke, 'Relatório da rodada rápida'));
  if (links.relatorioNuvem) botoes.push(linkBtn(links.relatorioNuvem, 'Relatório da nuvem'));
  for (const z of links.zips || []) botoes.push(linkBtn(z.url, `Baixar evidências: ${z.nome} (.zip)`));
  partes.push(sec('Evidências', botoes.join(''), 'Todo cenário tem foto e passo a passo no relatório. Quando algo falha o site não muda, então as evidências da falha ficam no .zip (14 dias) e na issue.'));

  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(assunto(branch, st.passou))}</title></head>
<body style="margin:0;padding:0;background:${COR.fundo};font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COR.fundo}"><tr><td align="center" style="padding:16px 8px">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:${COR.cartao};border-radius:10px">
<tr><td style="padding:22px 24px 6px 24px;border-top:6px solid ${corSt};border-radius:10px 10px 0 0">
  <div style="font-size:13px;color:${COR.texto2}">${PROJETO} · ambiente ${amb === 'PROD' ? 'PRODUÇÃO' : 'DEV (teste)'}</div>
  <div style="font-size:24px;font-weight:700;color:${corSt};margin-top:4px">${st.passou ? '✅ PASSOU' : '❌ FALHOU'}</div>
  <div style="font-size:14px;color:${COR.texto};margin-top:6px">${esc(st.motivo)}</div>
  <div style="font-size:12px;color:${COR.texto2};margin-top:6px">${esc(fmtData(data))} (horário de Brasília) · branch ${esc(branch)} · commit <a href="${repoUrl}/commit/${esc(sha)}" style="color:${COR.texto2}">${esc(String(sha).slice(0, 7))}</a></div>
</td></tr>
${partes.join('\n')}
<tr><td style="padding:16px 24px 22px 24px;font-size:11px;color:${COR.texto2}">E-mail automático do CI: um por execução de DEV ou PROD (nunca em PR nem em execução cancelada). Gerado por tools/ci/relatar.js.</td></tr>
</table></td></tr></table></body></html>`;

  /* versão texto (quem não abre HTML, e o resumo da execução no GitHub) */
  const texto = [
    `## ${assunto(branch, st.passou)}`, '', st.motivo, '',
    `- Cenários aprovados: **${aprov} de ${total}**`,
    `- Tempo total: **${fmtDur(atual.total)}** (${variacao(cmp.pct)})`,
    ...ETAPAS.filter(e => jobs[e.chave]).map(e => `- ${e.rotulo}: ${ico(jobs[e.chave])}${atual.etapas[e.chave] != null ? ` em ${fmtDur(atual.etapas[e.chave])}` : ''}`),
    '', ...(falhas.length ? ['**Falhas:**', ...falhas.map(f => `- ❌ ${f.chave}${issues[f.chave] ? ` → #${issues[f.chave].numero}` : ''}`), `- [Quadro de bugs](${kanban})`, ''] : []),
    ...(commits.length ? ['**Neste pacote:**', ...commits.slice(0, 20).map(c => `- ${c.titulo} (${c.sha.slice(0, 7)})`), ''] : []),
    `[Ver a execução](${runUrl})${links.relatorio ? ` · [Relatório com fotos](${links.relatorio})` : ''}`,
  ].join('\n');

  return { assunto: assunto(branch, st.passou), html, texto, passou: st.passou };
}

module.exports = { montarEmail, assunto, situacao, duracoes, guardarNoHistorico, entradaHistorico, comparar, fmtDur, fmtMs, ambienteDe, ETAPAS, FONTES, MAX_HISTORICO, PROJETO, esc };
