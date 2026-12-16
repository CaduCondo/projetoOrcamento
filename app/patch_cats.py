p='template.html'; s=open(p,encoding='utf-8').read()
def rep(a,b,cnt=1):
    global s
    assert s.count(a)==cnt,(a[:90],s.count(a)); s=s.replace(a,b)

# ---------- CSS ----------
rep("</style>","""
.fld{display:flex;flex-direction:column;font-size:12px;color:var(--mut);gap:3px}
.cb{position:relative;min-width:230px}
.cb .cbi{width:100%}
.cbl{position:absolute;left:0;top:calc(100% + 4px);width:max(100%,340px);max-height:340px;overflow:auto;background:var(--card);border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.28);z-index:40;padding:4px}
.cbl[hidden]{display:none}
.cbh{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--mut);padding:8px 10px 4px}
.cbo{display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:8px;cursor:pointer;color:var(--ink);font-size:14px}
.cbo.act,.cbo:hover{background:var(--acc2)}
.cbo .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cbo .tg{font-size:11px;color:var(--mut);white-space:nowrap}
.dot{width:9px;height:9px;border-radius:50%;flex:none;background:var(--mut)}
.dot.pagar{background:var(--neg)}.dot.receber{background:var(--pos)}
.shortcuts{display:flex;gap:6px;flex-wrap:wrap;align-items:center;flex-basis:100%;margin-top:2px}
.shortcuts .sc{border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:999px;padding:3px 10px;font:inherit;font-size:12px;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.shortcuts .sc:hover{border-color:var(--acc);background:var(--acc2)}
.cr{display:grid;grid-template-columns:10px minmax(140px,1fr) 64px 120px 70px auto auto;gap:10px;align-items:center;padding:6px 4px;border-bottom:1px solid var(--line)}
.cr:last-child{border-bottom:0}
.cr input.cn{border-color:transparent;background:transparent;padding:5px 7px;width:100%}
.cr input.cn:hover,.cr input.cn:focus{border-color:var(--line);background:var(--bg)}
.cr input.cd{width:100%;text-align:center}
@media(max-width:760px){.cr{grid-template-columns:10px 1fr auto auto}.cr .xs{display:none}}
</style>""")

# ---------- visibilidade sem checkbox ----------
rep("let showAll=false;\n","")
rep("const visCats=(t,y)=>cats(t).filter(c=>showAll||yearEmpty(y)||yearHas(c,y)||!anyHas(c));",
"""const nowIdx=()=>{const d=new Date();return d.getFullYear()*12+d.getMonth()};
function catStats(){const st={},n=nowIdx();for(const[k,v]of Object.entries(S.data)){if(!v.items.length)continue;const[c,y,m]=k.split('|'),i=(+y)*12+(+m),x=st[c]??={n:0,last:-1,recent:0};
  x.n+=v.items.length;if(i>x.last)x.last=i;if(i>n-6&&i<=n)x.recent+=v.items.length}return st}
const isActive=(c,st)=>{const x=st[c.id];return !x||x.last>=nowIdx()-23};
const lastLabel=i=>`${MC[i%12].toLowerCase()}/${Math.floor(i/12)}`;
const visCats=(t,y)=>{const st=catStats();return cats(t).filter(c=>yearEmpty(y)?isActive(c,st):(yearHas(c,y)||!st[c.id]))};""")
rep("""const showToggle=()=>`<label class="sub row" style="margin:0"><input type="checkbox" id="sa" class="ok" ${showAll?'checked':''}> mostrar categorias sem uso em ${selY}</label>`;\n""","")
rep("""<span class="sub" style="margin-left:8px">${MESES[m]} de ${y}</span><span style="margin-left:auto">${showToggle()}</span></div>""","""<span class="sub" style="margin-left:8px">${MESES[m]} de ${y}</span></div>""")
rep("""<span class="sub">Ano ${y}</span><span style="margin-left:auto">${showToggle()}</span></div>""","""<span class="sub">Ano ${y}</span></div>""")
rep("  else if(t.id==='sa'){showAll=t.checked;render()}\n","")

# ---------- combobox + gerenciador ----------
combo_js = open('combo.js',encoding='utf-8').read()
rep("/* ---------- EVENTOS ---------- */", combo_js+"\n/* ---------- EVENTOS ---------- */")
rep('<dialog id="dlg"></dialog>','<dialog id="dlg"></dialog>\n<dialog id="dlg2"></dialog>')

# ---------- quick-add ----------
rep("""<label>Categoria *<select id="qc" required><option value="" selected disabled>Selecione…</option><optgroup label="A pagar">${opt('pagar')}</optgroup><optgroup label="A receber">${opt('receber')}</optgroup></select></label>""",
"""<div class="fld">Categoria *${combo('qc',{create:1,ph:'Buscar ou criar…'})}</div>""")
rep("""<button class="btn">Adicionar em ${MC[m]}/${y}</button></form>""","""<button class="btn">Adicionar em ${MC[m]}/${y}</button>${shortcuts()}</form>""")
rep("function vMes(){","""function shortcuts(){const st=catStats(),top=S.cats.filter(c=>st[c.id]?.recent).sort((a,b)=>st[b.id].recent-st[a.id].recent).slice(0,7);
  return top.length?`<div class="shortcuts"><span class="sub">Atalhos:</span>${top.map(c=>`<button type="button" class="sc" data-sc="${c.id}"><span class="dot ${c.tipo}"></span>${esc(c.nome)}</button>`).join('')}</div>`:''}
function vMes(){""")
rep("const opt=t=>cats(t).map(c=>`<option value=\"${c.id}\">${esc(c.nome)}</option>`).join('');","")
rep("const c=qc.value,v=parseV(qv.value),d=qd.value.trim();if(!c){qc.focus();return}","const c=CBVAL.qc,v=parseV(qv.value),d=qd.value.trim();if(!c){document.getElementById('qcin').focus();return}")
rep("save();render();document.getElementById('qc').focus()}});","save();render();document.getElementById('qcin').focus()}});")

# ---------- gráfico ----------
rep("""  const co=S.cats.map(c=>`<option value="${c.id}" ${c.id===catSel?'selected':''}>${esc(c.nome)} (${c.tipo})</option>`).join('');\n""","")
rep("""<p><select id="cs">${co}</select></p>""","""<p style="max-width:360px">${combo('cs',{value:catSel,ph:'Buscar categoria…'})}</p>""")
rep("  else if(t.id==='cs'){catSel=t.value;render()}\n","")

# ---------- Ajustes ----------
a=s.index('  <div class="panel"><h2>Categorias a receber</h2>')
b=s.index("`}",a)
s=s[:a]+"</div>${catPanel()}`}"+s[b+2:]
rep("function vAj(){const cr=t=>cats(t).map(c=>`<div class=\"row\"><input data-cn=\"${c.id}\" value=\"${esc(c.nome)}\" style=\"flex:1;min-width:160px\"><label class=\"sub\">dia <input data-cd=\"${c.id}\" value=\"${c.dia??''}\" size=\"3\"></label><button class=\"btn dan\" data-cdel=\"${c.id}\">Excluir</button></div>`).join('');\n","function vAj(){\n")

rep("  else if(b=t.closest('[data-cadd]')){S.cats.push({id:'c'+Date.now(),tipo:b.dataset.cadd,nome:'Nova categoria',dia:null});save();render()}\n",
"""  else if(b=t.closest('[data-sc]')){const c=S.cats.find(x=>x.id===b.dataset.sc);CBVAL.qc=c.id;document.getElementById('qcin').value=c.nome;document.getElementById('qv').focus()}
  else if(b=t.closest('[data-cf]')){const[k,v]=b.dataset.cf.split('|');catUI[k]=v;catUI.lim=40;render()}
  else if(t.closest('[data-cmore]')){catUI.lim+=40;renderCatList()}
  else if(b=t.closest('[data-cmerge]'))openMerge(b.dataset.cmerge)
  else if(t.closest('[data-cnew]')){const n=document.getElementById('ncn').value.trim().replace(/\\s+/g,' ');if(!n){document.getElementById('ncn').focus();return}
    S.cats.push({id:'c'+Date.now(),tipo:document.getElementById('nct').value,nome:n,dia:null});save();catUI.q=n;catUI.filtro='ativas';render()}
""")
rep("if(confirm(`Excluir “${c.nome}” e todos os lançamentos dela (em todos os anos)?`))","const nl=catStats()[c.id]?.n||0;if(confirm(nl?`Excluir “${c.nome}” e os ${nl} lançamentos dela (em todos os anos)? Para juntar com outra categoria, use Mesclar.`:`Excluir “${c.nome}”?`))")
rep("document.getElementById('hr').addEventListener('change'","""document.addEventListener('input',e=>{if(e.target.id==='cq'){catUI.q=e.target.value;catUI.lim=40;renderCatList()}});
document.getElementById('hr').addEventListener('change'""")
open(p,'w',encoding='utf-8').write(s)
print('ok')
