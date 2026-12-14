/* E-MAIL DO RELATÓRIO DO CI (um por ciclo, em DEV e em PROD) + HISTÓRICO das últimas 5 execuções de cada ambiente.
   O layout é o MESMO do e-mail do CI do sistema D'Uvo Enterprise (pedido do dono em 07/12/2026, com prints):
   cartão do resultado → totais → rodadas de teste → últimas 3 rodadas → 10 cenários mais lentos → os que mais ficaram
   lentos / rápidos → o que está neste pacote → evidências.
   Tudo aqui é "puro" (sem rede): recebe os dados e devolve o assunto, o HTML e o texto. Testado em tests/ci-email.test.js.
   O HTML usa só tabelas e estilos na própria tag, porque o Gmail ignora boa parte do CSS e não roda JavaScript:
   os "gráficos" são barras desenhadas com <div> de largura proporcional, sempre com o número escrito ao lado. */

const PROJETO = 'Projeto Gerenciamento Orçamento';
const MAX_HISTORICO = 5;          // guardadas (pedido do dono); o e-mail mostra as 3 últimas, como o do D'Uvo
const MOSTRAR_ULTIMAS = 3;
const FONTE_CSS = "-apple-system,'Segoe UI',Roboto,Arial,sans-serif";
const COR = {
  texto: '#0f172a', texto2: '#64748b', texto3: '#94a3b8', fundo: '#f8fafc', cartao: '#ffffff', borda: '#e2e8f0',
  okFundo: '#dcfce7', okTitulo: '#166534', erroFundo: '#fee2e2', erroTitulo: '#991b1b',
  barraOk: '#16a34a', barraErro: '#dc2626', hoje: '#2563eb', antes: '#93c5fd', cenario: '#60a5fa', link: '#2563eb',
  lento: '#dc2626', rapido: '#16a34a', pulado: '#94a3b8',
};

/* etapas do CI (o nome é o que aparece no GitHub Actions) */
const ETAPAS = [
  { chave: 'smoke', rotulo: 'Rodada rápida (smoke + sanity)', job: /^Rodada rápida/ },
  { chave: 'testes', rotulo: 'Testes de lógica e regras do banco', job: /^Testes$/ },
  { chave: 'e2e', rotulo: 'Ponta a ponta completo (Chrome)', job: /^Testes de ponta a ponta/ },
  { chave: 'nuvem', rotulo: 'Nuvem (Chrome + emuladores)', job: /^Testes da nuvem/ },
  { chave: 'publicar', rotulo: 'Publicação do site', job: /^Publicar site/ },
  { chave: 'conferir', rotulo: 'Conferência no ar', job: /^Conferir o site publicado/ },
];
const FONTES = { smoke: '1ª rodada - Smoke', sanity: '2ª rodada - Sanity', e2e: 'Sistema completo', nuvem: 'Sistema completo (nuvem)', publicado: 'Pós-deploy (site no ar)' };

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ambienteDe = branch => (branch === 'main' ? 'PROD' : 'DEV');

/* tempos no formato do e-mail do D'Uvo: "44min 18s", "2min 04s", "31s", "5.7s" */
function fmtDur(seg) {
  if (seg == null || !isFinite(seg)) return '—';
  seg = Math.round(seg);
  if (seg < 60) return `${seg}s`;
  return `${Math.floor(seg / 60)}min ${String(seg % 60).padStart(2, '0')}s`;
}
const fmtMs = ms => (ms == null ? '—' : ms < 10_000 ? `${(ms / 1000).toFixed(1)}s` : fmtDur(ms / 1000));
const fmtData = iso => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

/* duração de cada etapa (segundos) a partir dos jobs da API do GitHub; tempo do CI = do primeiro início ao último fim */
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
  if (r('smoke') === 'failure') return { passou: false, motivo: 'Pacote barrado na rodada rápida (smoke/sanity): a rodada completa não rodou e nada foi publicado.' };
  /* cancelada (tempo esgotado ou parada) sem chegar ao fim: quase sempre a preparação da máquina do GitHub (instalar
     peças do Chrome) travou. Continua FALHOU, mas o e-mail diz que não é defeito do app (sem cenário reprovado). */
  if (r('smoke') === 'cancelled') return { passou: false, motivo: 'Os testes não chegaram a rodar: a máquina do GitHub passou do tempo preparando o Chrome (problema de infraestrutura, não é defeito do app). O pacote foi barrado e nada foi publicado; o CI precisa rodar de novo.' };
  const canceladas = ['testes', 'e2e', 'nuvem', 'publicar', 'conferir'].filter(k => r(k) === 'cancelled');
  if (canceladas.length && !['testes', 'e2e', 'nuvem', 'publicar', 'conferir'].some(k => r(k) === 'failure')) {
    const nomes = canceladas.map(k => ETAPAS.find(e => e.chave === k).rotulo).join(', ');
    const site = r('publicar') === 'success' ? 'O site já foi publicado com os testes aprovados; só a conferência não terminou.' : 'O pacote foi barrado e nada foi publicado.';
    return { passou: false, motivo: `A máquina do GitHub passou do tempo em: ${nomes} (problema de infraestrutura, não é defeito do app). ${site} O CI precisa rodar de novo.` };
  }
  if (['testes', 'e2e', 'nuvem'].some(k => r(k) === 'failure')) return { passou: false, motivo: 'Pacote barrado no sistema completo: o site não foi publicado.' };
  if (r('publicar') === 'failure') return { passou: false, motivo: 'Os testes passaram, mas a publicação do site falhou.' };
  if (r('conferir') === 'failure') return { passou: false, motivo: 'O site foi publicado, mas a conferência no ar reprovou.' };
  const faltou = ['smoke', 'testes', 'e2e', 'nuvem', 'publicar', 'conferir'].filter(k => r(k) && r(k) !== 'success');
  if (faltou.length) return { passou: false, motivo: `Etapa que não terminou: ${faltou.map(k => ETAPAS.find(e => e.chave === k).rotulo).join(', ')}.` };
  return { passou: true, motivo: 'Pacote aprovado: o caminho principal e as regras de negócio continuam funcionando.' };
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

const chaveCenario = c => `${c.fonte === 'smoke' || c.fonte === 'sanity' ? 'e2e' : c.fonte}|${c.nome}`;
function entradaHistorico({ run, numero, sha, data, passou, tempos, cenarios }) {
  const porCenario = {};
  for (const c of cenarios) if (c.ms != null) porCenario[chaveCenario(c)] = Math.round(c.ms);
  return { run: String(run), numero: numero ? Number(numero) : null, sha, data, passou, total: tempos.total, etapas: tempos.etapas, aprovados: cenarios.filter(c => c.ok).length, cenarios: cenarios.length, tempos: porCenario };
}

/* Histórico incompleto (ex.: a PROD só começou a gravar na rodada #208): as rodadas que faltam para as 5 são recuperadas
   das execuções anteriores do GitHub, mais velhas que a mais velha gravada. Delas só se sabe o tempo (cenários não
   ficaram gravados), o que já basta para o "Tempo do CI vs. rodada anterior" e para o gráfico das últimas rodadas.
   Pedido do dono em 14/12/2026: "as últimas 5 rodadas devem ser gravadas". */
function faltamNoHistorico(historico, runAtual, max = MAX_HISTORICO) {
  const anteriores = (Array.isArray(historico) ? historico : []).filter(h => h && h.run !== String(runAtual));
  return Math.max(0, max - 1 - anteriores.length);
}
function execucoesParaRecuperar(execucoes, historico, numeroAtual, faltam) {
  const gravadas = new Set((historico || []).map(h => String(h.run)));
  const numeros = (historico || []).map(h => Number(h.numero)).filter(n => n > 0);
  const limite = Math.min(Number(numeroAtual), ...numeros);
  return (execucoes || []).filter(r => r.run_number < limite && !gravadas.has(String(r.id)) && ['success', 'failure'].includes(r.conclusion))
    .sort((a, b) => b.run_number - a.run_number).slice(0, Math.max(0, faltam)).reverse();
}
function entradaRecuperada(run, jobs) {
  const t = duracoes(jobs, run.updated_at);
  return { run: String(run.id), numero: run.run_number || null, sha: run.head_sha, data: run.updated_at, passou: run.conclusion === 'success', total: t.total, etapas: t.etapas, aprovados: null, cenarios: null, tempos: {}, recuperada: true };
}

/* compara com a RODADA ANTERIOR (como o e-mail do D'Uvo): tempo do CI e cada cenário */
function comparar(historico, atual) {
  const anterior = [...historico].filter(h => h.run !== atual.run).pop() || null;
  const dif = (agora, antes) => (agora == null || antes == null ? null : { seg: agora - antes, pct: antes ? ((agora - antes) / antes) * 100 : 0 });
  const total = anterior ? dif(atual.total, anterior.total) : null;
  const cenarios = Object.entries(atual.tempos || {}).map(([k, ms]) => ({ chave: k, agora: ms, antes: anterior && anterior.tempos ? anterior.tempos[k] : undefined }))
    .map(c => ({ ...c, dif: c.antes == null ? null : dif(c.agora, c.antes) }));
  const mudou = c => c.dif && Math.abs(c.dif.seg) >= 500 && Math.abs(c.dif.pct) >= 5;   // menos de meio segundo ou 5% é "igual"
  return {
    anterior, total,
    lentos: [...cenarios].sort((a, b) => b.agora - a.agora).slice(0, 10),
    ficaramLentos: cenarios.filter(c => mudou(c) && c.dif.seg > 0).sort((a, b) => b.dif.seg - a.dif.seg).slice(0, 5),
    ficaramRapidos: cenarios.filter(c => mudou(c) && c.dif.seg < 0).sort((a, b) => a.dif.seg - b.dif.seg).slice(0, 5),
  };
}

/* as rodadas de teste na ordem em que acontecem: 1ª smoke, 2ª sanity, sistema completo, pós-deploy */
function montarRodadas({ brutos, segundos = {}, jobs, tempos, branch }) {
  const conta = fontes => { const cs = brutos.filter(c => fontes.includes(c.fonte)); return { total: cs.length, passaram: cs.filter(c => c.ok).length }; };
  const res = n => (n.total ? (n.passaram === n.total ? 'success' : 'failure') : 'skipped');
  const smoke = conta(['smoke']), sanity = conta(['sanity']), completo = conta(['e2e', 'nuvem']), prod = conta(['publicado']);
  const tCompleto = ['testes', 'e2e', 'nuvem'].map(k => tempos.etapas[k]).filter(x => x != null);
  const rapidaRodou = jobs.smoke === 'success' || jobs.smoke === 'failure';
  return [
    { chave: 'smoke', rotulo: '1ª rodada - Smoke', ...smoke, resultado: smoke.total ? res(smoke) : jobs.smoke === 'failure' ? 'failure' : 'skipped', segundos: segundos.smoke, vazio: jobs.smoke === 'failure' ? 'não chegou a rodar (veja o log)' : 'não rodou' },
    { chave: 'sanity', rotulo: '2ª rodada - Sanity (telas mexidas)', ...sanity, resultado: res(sanity), segundos: segundos.sanity, vazio: rapidaRodou ? 'nenhuma tela mexida além do que o smoke já cobre' : 'não rodou' },
    { chave: 'completo', rotulo: '2ª rodada - Sistema completo', ...completo, resultado: ['testes', 'e2e', 'nuvem'].some(k => jobs[k] === 'failure') ? 'failure' : res(completo), segundos: tCompleto.length ? Math.max(...tCompleto) : null, vazio: jobs.smoke === 'failure' ? 'não rodou: o pacote foi barrado na rodada rápida' : 'não rodou' },
    { chave: 'producao', rotulo: branch === 'main' ? 'Produção (pós-deploy)' : 'Site do DEV no ar (pós-deploy)', ...prod, resultado: jobs.conferir === 'failure' ? 'failure' : res(prod), segundos: tempos.etapas.conferir, vazio: jobs.publicar === 'success' ? 'não rodou' : 'só roda depois que o site é publicado' },
  ];
}

/* ---------- pedaços do HTML (cartões brancos com borda, como no e-mail do D'Uvo) ---------- */
const cartao = conteudo => `<tr><td style="padding:0 0 14px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COR.cartao};border:1px solid ${COR.borda};border-radius:10px"><tr><td style="padding:16px 18px">${conteudo}</td></tr></table></td></tr>`;
const titulo = (icone, txt, sub) => `<div style="font-size:16px;font-weight:700;color:${COR.texto}">${icone} ${txt}</div>${sub ? `<div style="font-size:12px;color:${COR.texto2};margin:6px 0 10px 0">${sub}</div>` : '<div style="height:10px;font-size:0;line-height:0">&nbsp;</div>'}`;
const barra = (pct, cor, altura = 10) => `<div style="background:${cor};height:${altura}px;width:${Math.max(1, Math.min(100, pct)).toFixed(1)}%;border-radius:2px;font-size:0;line-height:0">&nbsp;</div>`;
const numero = (valor, rotulo, cor = COR.texto) => `<td align="center" valign="top" style="padding:4px 2px"><div style="font-size:22px;font-weight:700;color:${cor}">${valor}</div><div style="font-size:11px;color:${COR.texto2};margin-top:2px">${rotulo}</div></td>`;

/* "▲ +2min 31s (+6%)" vermelho, "▼ -4.7s (-25%)" verde, "= igual"; emSeg: o valor vem em segundos (senão, em ms) */
function difTexto(dif, emSeg = true, semDado = 'sem rodada anterior') {
  if (!dif) return `<span style="color:${COR.texto3}">${semDado}</span>`;
  const seg = Math.abs(emSeg ? dif.seg : dif.seg / 1000);
  if (Math.abs(dif.pct) < 5 || seg < (emSeg ? 1 : 0.5)) return `<span style="color:${COR.texto2}">= igual</span>`;
  const val = seg < 10 && !emSeg ? `${seg.toFixed(1)}s` : fmtDur(seg);
  return dif.seg > 0 ? `<span style="color:${COR.lento}">▲ +${val} (+${Math.round(dif.pct)}%)</span>` : `<span style="color:${COR.rapido}">▼ -${val} (${Math.round(dif.pct)}%)</span>`;
}
const nomeCenario = k => k.split(/\|(.*)/s)[1] || k;

function tabelaCenarios(lista, max, semDado) {
  const cab = `<tr><td style="font-size:11px;color:${COR.texto2};padding:0 0 6px 0">Cenário</td><td></td><td style="font-size:11px;color:${COR.texto2};padding:0 0 6px 8px">Hoje</td><td style="font-size:11px;color:${COR.texto2};padding:0 0 6px 8px">vs. rodada anterior</td></tr>`;
  const linhas = lista.map(c => `<tr><td style="font-size:13px;color:${COR.texto};padding:5px 8px 5px 0">${esc(nomeCenario(c.chave))}</td><td width="26%" style="padding:5px 0">${barra((c.agora / max) * 100, COR.cenario)}</td><td style="font-size:13px;font-weight:700;color:${COR.texto};padding:5px 0 5px 8px;white-space:nowrap">${fmtMs(c.agora)}</td><td style="font-size:12px;padding:5px 0 5px 8px;white-space:nowrap">${difTexto(c.dif, false, semDado)}</td></tr>`).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${cab}${linhas}</table>`;
}

function montarEmail(d) {
  const { branch, sha, repo, runUrl, runNumero, data, jobs, cenarios, rodadas = [], historico, atual, falhas, issues, commits, links = {}, promovidas = [], voltaram = [], issueProcesso = 101 } = d;
  const st = situacao(jobs);
  const amb = ambienteDe(branch);
  const cmp = comparar(historico, atual);
  const repoUrl = `https://github.com/${repo}`;
  const kanban = `${repoUrl}/issues?q=${encodeURIComponent('is:issue is:open label:bug')}`;
  const total = cenarios.length, passaram = cenarios.filter(c => c.ok).length, instaveis = cenarios.filter(c => /flaky/.test(c.status || '')).length;
  const sucesso = total ? (passaram / total) * 100 : 0;
  const ico = r => ({ success: '✅', failure: '❌' }[r] || '⏭️');
  const partes = [];

  /* 1) cartão do resultado */
  partes.push(`<tr><td style="padding:0 0 14px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${st.passou ? COR.okFundo : COR.erroFundo};border-radius:10px"><tr><td style="padding:18px 20px">
    <div style="font-size:21px;font-weight:800;color:${st.passou ? COR.okTitulo : COR.erroTitulo}">${esc(assunto(branch, st.passou))}</div>
    <div style="font-size:13px;color:${COR.texto};margin-top:8px">${esc(st.motivo)}</div>
    <div style="font-size:12px;color:${COR.texto2};margin-top:8px">Rodada${runNumero ? ' #' + esc(runNumero) : ''} · branch <b>${esc(branch)}</b> · commit <a href="${repoUrl}/commit/${esc(sha)}" style="color:${COR.link}">${esc(String(sha).slice(0, 7))}</a> · ${esc(fmtData(data))}</div>
  </td></tr></table></td></tr>`);

  /* 2) totais */
  partes.push(cartao(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    ${numero(total, 'cenários')}${numero(passaram, 'passaram', COR.barraOk)}${numero(total - passaram, 'falharam', total - passaram ? COR.barraErro : COR.texto)}${numero(instaveis, 'instáveis')}${numero(`${Number(sucesso.toFixed(1))}%`, 'sucesso')}${numero(fmtDur(atual.total), 'tempo do CI')}
  </tr></table><div style="text-align:center;font-size:12px;color:${COR.texto};margin-top:8px">Tempo do CI vs. rodada anterior: ${difTexto(cmp.total)}</div>`));

  /* 3) falhas (só quando há) */
  if (falhas.length) {
    const l = falhas.map(f => { const is = issues[f.chave]; return `<tr><td style="font-size:13px;color:${COR.texto};padding:5px 8px 5px 0;border-bottom:1px solid ${COR.borda}">❌ ${esc(f.chave)}<div style="font-size:11px;color:${COR.texto2}">${esc(FONTES[f.fonte] || '')}${f.funcionalidade ? ' · ' + esc(f.funcionalidade) : ''}</div></td><td align="right" style="font-size:13px;padding:5px 0;border-bottom:1px solid ${COR.borda};white-space:nowrap">${is ? `<a href="${esc(is.url)}" style="color:${COR.link}">issue #${esc(is.numero)}${is.nova ? ' (nova)' : ''}</a>` : '—'}</td></tr>`; }).join('');
    partes.push(cartao(`${titulo('🐞', `O que falhou (${falhas.length})`, 'Cada falha virou uma issue com o passo a passo, a massa usada, as fotos e o vídeo.')}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${l}</table><div style="margin-top:10px;font-size:13px"><a href="${kanban}" style="color:${COR.link};font-weight:600">Abrir o Kanban de bugs</a></div>`));
  }

  /* 4) rodadas de teste */
  const linhasR = rodadas.map(r => r.total
    ? `<tr><td style="font-size:13px;font-weight:700;color:${COR.texto};padding:8px 0 4px 0">${ico(r.resultado)} ${esc(r.rotulo)}</td><td style="font-size:12px;color:${COR.texto};padding:8px 0 4px 0">${r.passaram}/${r.total} passaram</td><td align="right" style="font-size:12px;color:${COR.texto};padding:8px 0 4px 0;white-space:nowrap">⏱️ ${fmtDur(r.segundos)}</td></tr><tr><td colspan="3" style="padding:0 0 6px 0">${barra((r.passaram / r.total) * 100, r.resultado === 'success' ? COR.barraOk : COR.barraErro)}</td></tr>`
    : `<tr><td style="font-size:13px;color:${COR.pulado};padding:8px 0">${r.resultado === 'failure' ? '❌' : '⏭️'} ${esc(r.rotulo)}</td><td colspan="2" style="font-size:12px;color:${COR.pulado};padding:8px 0">${esc(r.vazio)}</td></tr>`).join('');
  partes.push(cartao(`${titulo('🧪', 'Rodadas de teste')}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${linhasR}</table>`));

  /* 5) últimas 3 rodadas: tempo e sucesso */
  const ult = historico.slice(-MOSTRAR_ULTIMAS);
  const rot = h => `${h.numero ? '#' + h.numero + ' · ' : ''}${esc(fmtData(h.data))}`;
  const maxT = Math.max(...ult.map(h => h.total || 0), 1);
  const negrito = h => (h.run === atual.run ? 'font-weight:700;' : '');
  const lt = ult.map(h => `<tr><td width="40%" style="font-size:12px;color:${COR.texto};padding:4px 8px 4px 0;white-space:nowrap;${negrito(h)}">${rot(h)} ${h.passou ? '✅' : '❌'}</td><td style="padding:4px 0">${h.total != null ? barra((h.total / maxT) * 100, h.run === atual.run ? COR.hoje : COR.antes, 12) : ''}</td><td width="90" align="right" style="font-size:12px;color:${COR.texto};padding:4px 0 4px 8px;white-space:nowrap;${negrito(h)}">${fmtDur(h.total)}</td></tr>`).join('');
  const ls = ult.map(h => { if (h.cenarios == null) return `<tr><td width="40%" style="font-size:12px;color:${COR.texto};padding:4px 8px 4px 0;white-space:nowrap;${negrito(h)}">${rot(h)}</td><td colspan="2" style="font-size:12px;color:${COR.texto3};padding:4px 0">não registrado (rodada de antes do histórico)</td></tr>`; const p = h.cenarios ? (h.aprovados / h.cenarios) * 100 : 0; return `<tr><td width="40%" style="font-size:12px;color:${COR.texto};padding:4px 8px 4px 0;white-space:nowrap;${negrito(h)}">${rot(h)}</td><td style="padding:4px 0">${barra(p, p === 100 ? COR.barraOk : COR.barraErro, 12)}</td><td width="110" align="right" style="font-size:12px;color:${COR.texto};padding:4px 0 4px 8px;white-space:nowrap;${negrito(h)}">${p.toFixed(1)}% (${h.aprovados}/${h.cenarios})</td></tr>`; }).join('');
  partes.push(cartao(`${titulo('📈', `Últimas ${ult.length} rodadas (${amb})`, 'Tempo total do CI (do início ao relatório) — a barra azul forte é a de hoje')}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lt}</table>
    <div style="font-size:12px;color:${COR.texto2};margin:14px 0 6px 0">Taxa de sucesso (cenários que passaram)</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${ls}</table>`));

  /* 6) 10 mais lentos; 7) os que mais ficaram lentos; 8) os que mais ficaram rápidos */
  if (cmp.lentos.length) partes.push(cartao(`${titulo('🐢', `Os ${cmp.lentos.length} cenários mais lentos`, 'Tempo de hoje e a diferença para a rodada anterior (▲ vermelho = ficou mais lento).')}${tabelaCenarios(cmp.lentos, cmp.lentos[0].agora || 1, cmp.anterior ? 'sem tempo anterior' : undefined)}`));
  if (cmp.ficaramLentos.length) partes.push(cartao(`${titulo('⏫', 'Os que mais ficaram lentos', 'Maior aumento de tempo em relação à rodada anterior.')}${tabelaCenarios(cmp.ficaramLentos, Math.max(...cmp.ficaramLentos.map(c => c.agora), 1))}`));
  if (cmp.ficaramRapidos.length) partes.push(cartao(`${titulo('⏬', 'Os que mais ficaram rápidos', 'Maior ganho de tempo em relação à rodada anterior.')}${tabelaCenarios(cmp.ficaramRapidos, Math.max(...cmp.ficaramRapidos.map(c => c.agora), 1))}`));

  /* 9) movimento no quadro */
  if (promovidas.length || voltaram.length) {
    const l = [...promovidas.map(n => `🚀 <a href="${repoUrl}/issues/${n}" style="color:${COR.link}">#${n}</a> está no ar na produção (fechada)`), ...voltaram.map(n => `✅ <a href="${repoUrl}/issues/${n}" style="color:${COR.link}">#${n}</a> voltou a passar (marcada como done)`)].map(x => `<div style="font-size:13px;margin:0 0 4px 0">${x}</div>`).join('');
    partes.push(cartao(`${titulo('🗂️', 'Movimento no quadro')}${l}`));
  }

  /* 10) o que está neste pacote */
  if (commits.length) {
    const max = 20, l = commits.slice(0, max).map(c => `<tr><td valign="top" style="font-size:12px;padding:3px 14px 3px 0;white-space:nowrap"><a href="${esc(c.url)}" style="color:${COR.link}">${esc(c.sha.slice(0, 7))}</a></td><td style="font-size:13px;color:${COR.texto};padding:3px 0">${esc(c.titulo)}</td></tr>`).join('');
    partes.push(cartao(`${titulo('📦', `O que está neste pacote (${commits.length} commit${commits.length > 1 ? 's' : ''})`)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${l}</table>${commits.length > max ? `<div style="font-size:12px;color:${COR.texto2};margin-top:4px">e mais ${commits.length - max}</div>` : ''}`));
  }

  /* 11) evidências */
  const extras = [`<a href="${esc(runUrl)}" style="color:${COR.link}">Ver a rodada no GitHub Actions</a>`, `<a href="${kanban}" style="color:${COR.link}">Kanban</a>`, ...(links.zips || []).map(z => `<a href="${esc(z.url)}" style="color:${COR.link}">evidências da ${esc(z.nome)} (.zip)</a>`)];
  partes.push(cartao(`${titulo('📎', 'Evidências')}<div style="font-size:13px;color:${COR.texto}">Cada cenário tem a foto da tela (prova de que validou). Quem falhou tem também o vídeo, o passo a passo e a massa usada.</div>
    <div style="margin:10px 0 6px 0"><a href="${esc(links.relatorio || runUrl)}" style="color:${COR.link};font-weight:700;font-size:14px">📊 ${links.relatorio ? 'Abrir o relatório com TODOS os cenários e suas evidências' : 'Abrir as evidências desta rodada no GitHub Actions'}</a></div>
    <div style="font-size:12px">${extras.join(' · ')}</div>`));

  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(assunto(branch, st.passou))}</title></head>
<body style="margin:0;padding:0;background:${COR.fundo};font-family:${FONTE_CSS}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COR.fundo}"><tr><td align="center" style="padding:16px 8px">
<table role="presentation" width="720" cellpadding="0" cellspacing="0" style="max-width:720px;width:100%;font-family:${FONTE_CSS}">
${partes.join('\n')}
<tr><td style="font-size:11px;color:${COR.texto3};padding:2px 4px 10px 4px">E-mail automático do CI (issue #${esc(issueProcesso)}). Só a última rodada de uma sequência de pushes manda e-mail.</td></tr>
</table></td></tr></table></body></html>`;

  /* versão texto (quem não abre HTML, e o resumo da execução no GitHub) */
  const texto = [
    `## ${assunto(branch, st.passou)}`, '', st.motivo, '',
    `- Cenários: **${total}** · passaram **${passaram}** · falharam **${total - passaram}** · instáveis ${instaveis} · sucesso ${sucesso.toFixed(1)}%`,
    `- Tempo do CI: **${fmtDur(atual.total)}**${cmp.total ? ` (${cmp.total.seg >= 0 ? '+' : '-'}${fmtDur(Math.abs(cmp.total.seg))} vs. rodada anterior)` : ''}`,
    ...rodadas.map(r => `- ${r.rotulo}: ${r.total ? `${ico(r.resultado)} ${r.passaram}/${r.total} em ${fmtDur(r.segundos)}` : `⏭️ ${r.vazio}`}`),
    '', ...(falhas.length ? ['**Falhas:**', ...falhas.map(f => `- ❌ ${f.chave}${issues[f.chave] ? ` → #${issues[f.chave].numero}` : ''}`), `- [Kanban de bugs](${kanban})`, ''] : []),
    ...(commits.length ? ['**Neste pacote:**', ...commits.slice(0, 20).map(c => `- ${c.titulo} (${c.sha.slice(0, 7)})`), ''] : []),
    `[Ver a rodada](${runUrl})${links.relatorio ? ` · [Relatório com todos os cenários](${links.relatorio})` : ''}`,
  ].join('\n');

  return { assunto: assunto(branch, st.passou), html, texto, passou: st.passou };
}

module.exports = { faltamNoHistorico, execucoesParaRecuperar, entradaRecuperada, montarEmail, montarRodadas, assunto, situacao, duracoes, guardarNoHistorico, entradaHistorico, comparar, difTexto, fmtDur, fmtMs, ambienteDe, ETAPAS, FONTES, MAX_HISTORICO, MOSTRAR_ULTIMAS, PROJETO, esc };
