
/* ---------- BUSCA DE CATEGORIA (combobox) ---------- */
const CBVAL={};
const combo=(id,o={})=>{const c=o.value?S.cats.find(x=>x.id===o.value):null;CBVAL[id]=c?c.id:null;
  return `<div class="cb" data-id="${id}" data-tipo="${o.tipo||''}" data-create="${o.create?1:0}" data-exclude="${o.exclude||''}"><input class="cbi" id="${id}in" autocomplete="off" placeholder="${o.ph||'Buscar categoria…'}" value="${c?esc(c.nome):''}"><div class="cbl" hidden></div></div>`};
function cbHtml(root,q){const t=root.dataset.tipo,ex=root.dataset.exclude,st=catStats(),nq=normName(q.trim());
  const list=S.cats.filter(c=>(!t||c.tipo===t)&&c.id!==ex),rec=c=>st[c.id]?.recent||0,lst=c=>st[c.id]?.last??-1;
  const row=c=>{const x=st[c.id],act=isActive(c,st);return `<div class="cbo" data-pick="${c.id}"><span class="dot ${c.tipo}"></span><span class="nm">${esc(c.nome)}</span><span class="tg">${x?(act?lastLabel(x.last):'antiga · '+lastLabel(x.last)):'nova'}</span></div>`};
  let h='';
  if(!nq){[['pagar','A pagar · mais usadas'],['receber','A receber · mais usadas']].forEach(([tp,lb])=>{
      const a=list.filter(c=>c.tipo===tp&&isActive(c,st)).sort((a,b)=>rec(b)-rec(a)||lst(b)-lst(a)).slice(0,8);if(a.length)h+=`<div class="cbh">${lb}</div>`+a.map(row).join('')});
    h+=`<div class="cbh">Digite para buscar entre as ${list.length} categorias</div>`}
  else{const toks=nq.split(' '),m=list.filter(c=>toks.every(x=>normName(c.nome).includes(x)))
      .sort((a,b)=>(normName(b.nome).startsWith(nq)-normName(a.nome).startsWith(nq))||(isActive(b,st)-isActive(a,st))||rec(b)-rec(a)||lst(b)-lst(a));
    h+=m.slice(0,30).map(row).join('')||'<div class="cbh">Nenhuma categoria encontrada</div>';
    if(m.length>30)h+=`<div class="cbh">+${m.length-30} — continue digitando para filtrar</div>`;
    if(root.dataset.create==='1'&&!list.some(c=>normName(c.nome)===nq))h+=`<div class="cbh">Não achou? Crie agora</div>`+['pagar','receber'].map(tp=>`<div class="cbo" data-new="${tp}"><span class="dot ${tp}"></span><span class="nm">＋ Criar “${esc(q.trim())}” em ${tp==='pagar'?'A pagar':'A receber'}</span></div>`).join('')}
  return h}
function cbOpen(root){const box=root.querySelector('.cbl');box.innerHTML=cbHtml(root,root.querySelector('.cbi').value);box.hidden=false;root._act=0;cbMark(root)}
function cbMark(root){const os=[...root.querySelectorAll('.cbo')];os.forEach((o,i)=>o.classList.toggle('act',i===root._act));os[root._act]?.scrollIntoView({block:'nearest'})}
function cbPick(root,cid){const c=S.cats.find(x=>x.id===cid);CBVAL[root.dataset.id]=cid;root.querySelector('.cbi').value=c.nome;root.querySelector('.cbl').hidden=true;
  root.dispatchEvent(new CustomEvent('cbpick',{bubbles:true,detail:{id:root.dataset.id,cid}}))}
function cbChoose(root,o){if(!o)return;if(o.dataset.pick)cbPick(root,o.dataset.pick);
  else if(o.dataset.new){const nome=root.querySelector('.cbi').value.trim().replace(/\s+/g,' ');const c={id:'c'+Date.now(),tipo:o.dataset.new,nome,dia:null};S.cats.push(c);save();cbPick(root,c.id)}}
document.addEventListener('focusin',e=>{const r=e.target.closest?.('.cb');if(r&&e.target.classList.contains('cbi')){e.target.select();cbOpen(r)}});
document.addEventListener('focusout',e=>{const r=e.target.closest?.('.cb');if(r&&!r.contains(e.relatedTarget))r.querySelector('.cbl').hidden=true});
document.addEventListener('input',e=>{const r=e.target.closest?.('.cb');if(r&&e.target.classList.contains('cbi')){CBVAL[r.dataset.id]=null;cbOpen(r)}});
document.addEventListener('keydown',e=>{const r=e.target.closest?.('.cb');if(!r||!e.target.classList.contains('cbi'))return;
  const n=r.querySelectorAll('.cbo').length;
  if(e.key==='ArrowDown'){e.preventDefault();if(r.querySelector('.cbl').hidden)cbOpen(r);else{r._act=Math.min(n-1,r._act+1);cbMark(r)}}
  else if(e.key==='ArrowUp'){e.preventDefault();r._act=Math.max(0,r._act-1);cbMark(r)}
  else if(e.key==='Enter'){e.preventDefault();cbChoose(r,r.querySelectorAll('.cbo')[r._act])}
  else if(e.key==='Escape'){r.querySelector('.cbl').hidden=true}});
document.addEventListener('mousedown',e=>{const o=e.target.closest?.('.cbo');if(o){e.preventDefault();cbChoose(o.closest('.cb'),o)}});
document.addEventListener('cbpick',e=>{const{id,cid}=e.detail;
  if(id==='qc')document.getElementById('qv')?.focus();
  else if(id==='cs'){catSel=cid;render()}
  else if(id==='mg')mgPicked(cid)});
function mergeCat(src,dst){Object.keys(S.data).filter(k=>k.startsWith(src+'|')).forEach(k=>{const[,y,m]=k.split('|'),nk=`${dst}|${y}|${m}`,v=S.data[k];
    if(S.data[nk])S.data[nk].items.push(...v.items);else S.data[nk]=v;delete S.data[k]});
  const a=S.cats.find(c=>c.id===src),b=S.cats.find(c=>c.id===dst);if(b&&!b.dia&&a?.dia)b.dia=a.dia;S.cats=S.cats.filter(c=>c.id!==src);if(catSel===src)catSel=dst}
let mgSrc=null,mgDst=null;
const dlg2=document.getElementById('dlg2');
function openMerge(id){mgSrc=id;mgDst=null;const c=S.cats.find(x=>x.id===id),n=catStats()[id]?.n||0;
  dlg2.innerHTML=`<div class="dh"><div><h3>Mesclar “${esc(c.nome)}”</h3><div class="sub">${n} lançamento(s) serão movidos para a categoria que você escolher, e “${esc(c.nome)}” deixa de existir.</div></div></div>
   <div class="db" style="min-height:230px"><div class="fld">Mesclar dentro de…${combo('mg',{tipo:c.tipo,exclude:id,ph:'Buscar a categoria que vai ficar'})}</div><p class="hint" id="mgsum" style="margin-top:14px"></p></div>
   <div class="df"><button class="btn dan" data-mgcancel>Cancelar</button><button class="btn" id="mgok" data-mgok disabled>Mesclar</button></div>`;
  dlg2.showModal();setTimeout(()=>dlg2.querySelector('#mgin').focus(),0)}
function mgPicked(cid){mgDst=cid;const a=S.cats.find(c=>c.id===mgSrc),b=S.cats.find(c=>c.id===cid);
  dlg2.querySelector('#mgsum').innerHTML=`“<b>${esc(a.nome)}</b>” → “<b>${esc(b.nome)}</b>”`;dlg2.querySelector('#mgok').disabled=false}
dlg2.addEventListener('click',e=>{if(e.target.closest('[data-mgcancel]')||e.target===dlg2)dlg2.close();
  else if(e.target.closest('[data-mgok]')&&mgDst){mergeCat(mgSrc,mgDst);save();dlg2.close();render()}});

/* ---------- GERENCIADOR DE CATEGORIAS (Ajustes) ---------- */
let catUI={q:'',filtro:'ativas',tipo:'',lim:40};
function catRows(){const st=catStats(),nq=normName(catUI.q);
  let l=S.cats.filter(c=>(!catUI.tipo||c.tipo===catUI.tipo));
  if(nq){const tk=nq.split(' ');l=l.filter(c=>tk.every(x=>normName(c.nome).includes(x)))}
  else if(catUI.filtro==='ativas')l=l.filter(c=>isActive(c,st));
  else if(catUI.filtro==='sem')l=l.filter(c=>!st[c.id]);
  else if(catUI.filtro==='antigas')l=l.filter(c=>st[c.id]&&!isActive(c,st));
  l.sort((a,b)=>(st[b.id]?.last??-1)-(st[a.id]?.last??-1)||normName(a.nome).localeCompare(normName(b.nome)));
  const tot=l.length;
  const html=l.slice(0,catUI.lim).map(c=>{const x=st[c.id];return `<div class="cr"><span class="dot ${c.tipo}" title="${c.tipo==='pagar'?'A pagar':'A receber'}"></span>
   <input class="cn" data-cn="${c.id}" value="${esc(c.nome)}" aria-label="Nome"><input class="cd xs" data-cd="${c.id}" value="${c.dia??''}" placeholder="dia" title="Dia do vencimento" aria-label="Dia">
   <span class="sub xs">${x?'último uso '+lastLabel(x.last):'sem lançamentos'}</span><span class="sub xs">${x?x.n+' lanç.':''}</span>
   <button class="btn sec sm" data-cmerge="${c.id}" title="Juntar com outra categoria">Mesclar</button><button class="btn dan sm" data-cdel="${c.id}" title="Excluir">✕</button></div>`}).join('')||'<p class="hint" style="padding:14px 4px">Nenhuma categoria com esse filtro.</p>';
  return{html:html+(tot>catUI.lim?`<div style="padding:10px 4px"><button class="btn sec sm" data-cmore>Mostrar mais ${Math.min(40,tot-catUI.lim)} (${tot-catUI.lim} restantes)</button></div>`:''),tot}}
function renderCatList(){const r=catRows(),el=document.getElementById('cl');if(!el)return;el.innerHTML=r.html;document.getElementById('cc').textContent=`${r.tot} de ${S.cats.length}`}
function catPanel(){const r=catRows(),sg=(k,opts)=>`<div class="seg">${opts.map(([v,l])=>`<button data-cf="${k}|${v}" class="${catUI[k]===v?'on':''}">${l}</button>`).join('')}</div>`;
  return `<div class="panel" style="margin-top:16px"><h2>Categorias <span class="sub" id="cc">${r.tot} de ${S.cats.length}</span></h2><div style="padding:12px 14px">
   <div class="row"><input id="cq" type="search" placeholder="🔍 Buscar categoria…" value="${esc(catUI.q)}" style="flex:1;min-width:200px">
    ${sg('filtro',[['ativas','Ativas'],['antigas','Antigas'],['sem','Sem lançamentos'],['todas','Todas']])}${sg('tipo',[['','Todas'],['receber','A receber'],['pagar','A pagar']])}</div>
   <p class="hint" style="margin:2px 0 8px">“Ativas” = usadas nos últimos 24 meses. Ao buscar, aparecem todas. Clique no nome para renomear.</p>
   <div class="row"><input id="ncn" placeholder="Nova categoria…" style="min-width:200px"><select id="nct"><option value="pagar">A pagar</option><option value="receber">A receber</option></select><button class="btn sec sm" data-cnew>＋ Criar</button></div>
   <div id="cl">${r.html}</div></div></div>`}
