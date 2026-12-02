/* Janela de itens de uma célula */
/* ---------- DRAWER ---------- */
const dlg=document.getElementById('dlg');let cur=null;
function openCell(cid,y,m){cur={cid,y,m};drawDlg();if(!dlg.open)dlg.showModal()}
function totals(){dlg.querySelector('#dr').textContent=fmtC(V(cur.cid,cur.y,cur.m,'real'));dlg.querySelector('#dp').textContent=fmtC(V(cur.cid,cur.y,cur.m,'prev'))}
const fmtC=n=>moneyFor(catById(cur.cid).tipo,n);
function prevCellRef(){let y=cur.y,m=cur.m-1;if(m<0){m=11;y--}return[y,m]}
/* A janela é desenhada por peças (cabeçalho, itens, novo item, histórico, rodapé), cada uma numa função com nome. */
const rotuloPago=c=>c.tipo==='pagar'?'Pago':'Recebido';
function htmlCabecalho(c){
  const editar=readOnly?'':` <button type="button" class="btn sec sm" data-rencat title="Mudar o nome desta categoria" aria-label="Editar o nome da categoria">✏️ Editar nome</button>`;
  return `<div class="dh"><div><h3>${esc(c.nome)} · ${MESES[cur.m]} de ${cur.y}${editar}</h3>
    <div class="sub">${c.tipo==='pagar'?'Despesas':'Receitas'} — marque o que já foi ${c.tipo==='pagar'?'pago':'recebido'}; só isso entra no total</div></div><button class="btn sec" data-close>Fechar</button></div>`}
/* uma linha de item: marcar pago, valor, descrição, 💳 (já está na fatura) e remover */
function htmlItem(c,i,k){
  const marcar=`<input type="checkbox" class="ok" data-ik="${k}" ${i.ok&&!i.info?'checked':''} ${i.info?'disabled':''} title="${rotuloPago(c)}">`;
  const valor=`<input class="money" data-iv="${k}" value="${fmtN(i.v)}" inputmode="decimal" aria-label="valor" ${i.lock?'readonly title="Valor vindo do cartão: não se altera aqui"':''}>`;
  const desc=`<input data-id="${k}" value="${esc(i.d)}" placeholder="descrição" aria-label="descrição">`;
  const cartao=`<button data-info="${k}" class="cc ${i.info?'on':''}" ${i.lock?'disabled title="Este valor veio da fatura do cartão: o 💳 fica fixo (senão contaria duas vezes)"':'title="Marcar como já incluso na fatura do cartão (informativo, não soma)"'}>💳</button>`;
  return `<div class="item ${i.info?'info':i.ok?'':'prev'}">${marcar}${valor}${desc}${cartao}<button data-del="${k}" title="Remover">✕</button></div>${itemActions(c,i,k)}`}
const htmlItens=(c,x)=>x.items.length?x.items.map((i,k)=>htmlItem(c,i,k)).join(''):'<p class="hint">Nenhum item ainda. Adicione abaixo.</p>';
const htmlNovoItem=c=>`<div class="item" style="margin-top:10px"><input type="checkbox" class="ok" id="nk" checked title="Já ${c.tipo==='pagar'?'pago':'recebido'}"><input id="nv" class="money" placeholder="0,00" inputmode="decimal"><input id="nd" placeholder="descrição (Enter para adicionar)"><span></span><button class="btn" style="padding:4px" data-add title="Adicionar">＋</button></div>`;
const htmlHistorico=()=>`<details class="hist"><summary>📈 Últimos 6 meses desta categoria</summary><div class="histb">${tipCat(cur.cid,cur.y,cur.m)}</div></details>`;
function htmlTotais(c,temMesAnterior,pm){
  const copiar=temMesAnterior?`<button class="btn sec sm" data-copyprev title="Copia os itens de ${MESES[pm]} como previsão">Copiar do mês anterior</button>`:'';
  return `<div class="df"><div><span class="sub">${rotuloPago(c)}</span><div class="big" id="dr"></div><div class="sub">Previsto: <span id="dp"></span></div></div>
   <div class="row" style="margin:0"><button class="btn sec sm" data-allok>Marcar todos</button>${copiar}</div></div>`}
/* "Tirar do mês": só liberado quando a categoria não tem itens neste mês */
function htmlTirarDoMes(c,x){const vazio=!x.items.length;
  return `<div class="df rm"><span class="sub">${vazio?`Não vai usar “${esc(c.nome)}” em ${MESES[cur.m].toLowerCase()}?`:'Para tirar esta categoria do mês, apague antes todos os itens.'}</span>
   <button type="button" class="btn dan sm" data-rmmonth ${vazio?`title="Tira a categoria só deste mês; os outros meses não mudam"`:'disabled title="Tem lançamentos neste mês"'}>Tirar do mês</button></div>`}
function drawDlg(){const c=catById(cur.cid),x=ens(cur.cid,cur.y,cur.m),[py,pm]=prevCellRef(),temMesAnterior=(cellOf(cur.cid,py,pm)?.items||[]).length;
  dlg.innerHTML=`${htmlCabecalho(c)}
  <div class="db">${htmlItens(c,x)}
   ${htmlNovoItem(c)}</div>
   ${htmlHistorico()}
  ${htmlTotais(c,temMesAnterior,pm)}
  ${htmlTirarDoMes(c,x)}`;
  totals();if(readOnly)lockUi(dlg);else setTimeout(()=>dlg.querySelector('#nv')?.focus(),0)}
function addItem(){const v=parseV(dlg.querySelector('#nv').value),d=dlg.querySelector('#nd').value.trim();if(!v&&!d)return;
  ens(cur.cid,cur.y,cur.m).items.push({v,d,ok:dlg.querySelector('#nk').checked});save();drawDlg()}
/* ações dos botões da janela (cada uma grava e redesenha) */
function desfazerLigacaoCartao(item){unlinkCardItem(item);save();drawDlg()}
function alternarInformativo(item){if(item.lock)return;item.info=!item.info;if(!item.info)delete item.info;save();drawDlg()}
function marcarTodos(x){x.items.forEach(i=>{if(!i.info)i.ok=true});save();drawDlg()}
/* copia os itens do mês anterior como PREVISÃO (sem a linha de diferença "(sem detalhe...)" e sem a marca de pago) */
function copiarDoMesAnterior(){const[py,pm]=prevCellRef(),antes=cellOf(cur.cid,py,pm).items.filter(i=>!/sem detalhe/.test(i.d));
  ens(cur.cid,cur.y,cur.m).items=structuredClone(antes).map(i=>({...i,ok:false}));save();drawDlg()}
dlg.addEventListener('click',e=>{const t=e.target,x=cur&&ens(cur.cid,cur.y,cur.m);
  if(t.closest('[data-close]'))dlg.close();
  else if(t.closest('[data-add]'))addItem();
  else if(t.dataset.del!==undefined)delItem(+t.dataset.del)
  else if(t.dataset.tocat!==undefined)itemToCategory(+t.dataset.tocat)
  else if(t.dataset.toex!==undefined)itemToExisting(+t.dataset.toex)
  else if(t.dataset.unlink!==undefined)desfazerLigacaoCartao(x.items[+t.dataset.unlink])
  else if(t.dataset.info!==undefined)alternarInformativo(x.items[+t.dataset.info])
  else if(t.closest('[data-allok]'))marcarTodos(x)
  else if(t.closest('[data-copyprev]'))copiarDoMesAnterior()
  else if(t.closest('[data-rmmonth]'))removeFromMonthUi();
  else if(t.closest('[data-rencat]'))renameCatUi();
  else if(t===dlg)dlg.close()});
dlg.addEventListener('input',e=>{const t=e.target,x=ens(cur.cid,cur.y,cur.m);
  if(t.dataset.iv!==undefined){x.items[+t.dataset.iv].v=parseV(t.value);save();totals()}
  else if(t.dataset.id!==undefined){x.items[+t.dataset.id].d=t.value;save()}});
dlg.addEventListener('change',e=>{const t=e.target;if(t.dataset.ik!==undefined){ens(cur.cid,cur.y,cur.m).items[+t.dataset.ik].ok=t.checked;save();t.closest('.item').classList.toggle('prev',!t.checked);totals()}});
dlg.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.target.id==='nv'||e.target.id==='nd')){e.preventDefault();addItem()}});
dlg.addEventListener('close',()=>{cur=null;render()});

/* tirar a categoria do mês: 2 passos (botão na janela + confirmação) e "Desfazer" depois, para não acontecer sem querer */
async function removeFromMonthUi(){if(readOnly||!cur)return;const{cid,y,m}=cur,c=catById(cid);
  if(!await confirmAsync(`Tirar “${c.nome}” de ${MESES[m]} de ${y}? Ela some só deste mês; os outros meses e a categoria continuam como estão.`,'Tirar do mês','Cancelar'))return;
  const antes=JSON.stringify(c);
  try{removeCatFromMonth(cid,y,m)}catch(e){return avisar(e.message)}
  save();dlg.close();
  snackbar(`“${c.nome}” saiu de ${MESES[m].toLowerCase()}/${y}.`,'Desfazer',()=>{const i=S.cats.findIndex(x=>x.id===cid);if(i>=0){S.cats[i]=JSON.parse(antes);save();render()}})}

/* editar o nome da categoria sem sair da janela: pergunta o nome e, se a categoria já existia antes deste mês, se vale para todos os meses ou daqui em diante */
async function renameCatUi(){if(readOnly||!cur)return;const{cid,y,m}=cur,c=catById(cid);let aviso='',nome=c.nome;
  for(;;){
    nome=await askText('Editar nome da categoria','Nome',nome,{aviso});if(!nome)return;
    if(normName(nome)===normName(c.nome)&&nome===c.nome)return;
    const err=validateCat({nome,dia:c.dia??''},c.tipo,y,m,cid);if(err){aviso=err;continue}break}
  const antes=versoesDe(cid).length>1||Object.keys(S.data).some(k=>k.startsWith(cid+'|')&&ym(parseKey(k).y,parseKey(k).m)<ym(y,m));
  let escopo='todos';
  if(antes){escopo=await askChoice({titulo:'Em quais meses vale o novo nome?',texto:`<p class="hint">“${esc(c.nome)}” → “${esc(nome)}”</p>`,opcoes:[{id:'todos',label:'Em todos os meses',cls:''},{id:'adiante',label:`Só de ${MESES[m].toLowerCase()}/${y} em diante`,cls:'sec'},{id:'',label:'Cancelar',cls:'dan'}]});if(!escopo)return}
  try{cur.cid=renomearCategoria(cid,nome,escopo,y,m).id}catch(e){return avisar(e.message)}
  save();drawDlg()}                                         // o título da janela já mostra o nome novo (o aviso flutuante ficaria escondido atrás desta janela)

/* ---- itens que vieram da importação (fatura do cartão / extrato da conta) ---- */
const nomeDe=key=>catById(parseKey(key).c)?.nome||'?';
/* linha de ações embaixo do item */
/* os dois botões de um item importado: "Virar categoria" e "Lançar em categoria" (só mudam os textos de ajuda) */
const botoesDoItem=(k,dicaCategoria,dicaExistente)=>`<div class="itact"><button type="button" class="btn sec sm" data-tocat="${k}" title="${dicaCategoria}">→ Virar categoria</button><button type="button" class="btn sec sm" data-toex="${k}" title="${dicaExistente}">→ Lançar em categoria</button></div>`;
function itemActions(c,i,k){
  if(readOnly)return'';
  if(i.lock)return`<div class="itact sub">💳 veio da fatura do cartão: por isso não soma. Para desfazer, apague este item (✕) ou use “Desfazer” no item do cartão.</div>`;
  if(!i.imp)return'';
  if(i.imp.startsWith('cartao|')){const ls=cardLinks(i);
    if(!ls.length)return botoesDoItem(k,'Cria uma categoria neste mês com este valor (💳, não soma)','Lança este valor (💳, não soma) numa categoria que já existe');
    return `<div class="itact">✓ Levado para <b>${ls.map(l=>esc(nomeDe(l.key))).join(', ')}</b> (só informativo; este valor continua somando aqui) <button type="button" class="btn sec sm" data-unlink="${k}" title="Apaga a cópia informativa">Desfazer</button></div>`}
  return botoesDoItem(k,'Tira daqui e cria uma categoria neste mês com este valor','Tira daqui e lança numa categoria que já existe')}
/* nome sugerido: tira a data do começo e o "03/12" de parcela */
const nomeSugerido=d=>d.replace(/^\d{2}\/\d{2}\s+/,'').replace(/\s+\d{2}\/\d{2}$/,'').trim();
async function itemToCategory(k){const x=ens(cur.cid,cur.y,cur.m),it=x.items[k],cartao=it.imp.startsWith('cartao|');
  const nome=await askText(cartao?'Virar categoria (só informativa)':'Virar categoria',cartao?'Nome da categoria (aparece nas Despesas do mês com 💳 e não soma)':'Nome da categoria',nomeSugerido(it.d));
  if(!nome)return;
  try{cartao?cardItemToCategory(cur.cid,cur.y,cur.m,k,nome):contaItemMove(cur.cid,cur.y,cur.m,k,{nome})}catch(e){return avisar(e.message)}
  save();drawDlg();snackbar(`Categoria “${nome}” criada em ${MESES[cur.m].toLowerCase()}/${cur.y}${cartao?' (com 💳: não soma; o valor continua no cartão)':' (o valor saiu da Movimentação)'}.`)}
async function itemToExisting(k){const x=ens(cur.cid,cur.y,cur.m),it=x.items[k],cartao=it.imp.startsWith('cartao|');
  const orig=catById(cur.cid),qual=`o valor <b>${R$(it.v)}</b> da movimentação <b>“${esc(it.d)}”</b>`;
  const r=await askChoice({titulo:'Lançar em qual categoria?',texto:`<p class="hint">${cartao?`Vai levar ${qual} para a categoria escolhida, com o 💳 (informativo, não soma); ele continua somando em “${esc(orig.nome)}”.`:`Ao confirmar, ${qual} sai da categoria “${esc(orig.nome)}” e passa a somar na categoria escolhida.`}</p>${combo('mvc',{tipo:orig.tipo,ph:`Buscar categoria de ${orig.tipo==='pagar'?'despesa':'receita'}…`})}`,
    opcoes:[{id:'ok',label:'Lançar nesta categoria',cls:'',chk:true},{id:'',label:'Cancelar',cls:'dan'}],
    validar:()=>Combobox.get('mvc')?'':el('mvcin')?.value.trim()?'Não existe categoria com esse nome. Escolha uma da lista que aparece ao digitar (para criar uma nova, use a página Categorias).':'Escolha uma categoria da lista antes de continuar.'});
  if(r!=='ok')return;const dest=Combobox.get('mvc');if(!dest)return;
  try{cartao?cardItemToExisting(cur.cid,cur.y,cur.m,k,dest):contaItemMove(cur.cid,cur.y,cur.m,k,dest)}catch(e){return avisar(e.message)}
  save();drawDlg();snackbar(`Lançado em “${catById(dest).nome}”.`)}
/* apagar item: se for do cartão e já foi levado para outras categorias, apaga as cópias junto (com confirmação) */
async function delItem(k){const x=ens(cur.cid,cur.y,cur.m),it=x.items[k],liga=it.imp&&cardLinks(it).length;
  if(!await confirmAsync(`Apagar ${it.d?`“${it.d}” `:'este item '}(${R$(it.v)}) de “${catById(cur.cid).nome}”?${liga?' Ele foi levado para outra categoria: a cópia informativa de lá também será apagada.':''}`,'Apagar','Cancelar'))return;
  if(liga)unlinkCardItem(it);
  x.items.splice(k,1);save();drawDlg()}
