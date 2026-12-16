import openpyxl, re, json, unicodedata, sys
sys.path.insert(0,'.')
SRC=r'C:/Users/debor/Downloads/Orçamento completo..xlsx'
wv=openpyxl.load_workbook(SRC,data_only=True); wf=openpyxl.load_workbook(SRC)
MES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro']
def num(s):
    s=s.strip()
    m=re.match(r'^(-?)\s*(?:R\$)?\s*(-?)\s*([\d][\d.,]*)$',s)
    if not m: return None
    neg=bool(m.group(1) or m.group(2)); d=m.group(3)
    seps=[i for i,ch in enumerate(d) if ch in '.,']
    if seps:
        last=seps[-1]
        v=float(re.sub(r'[.,]','',d[:last])+'.'+d[last+1:]) if len(d)-last-1==2 else float(re.sub(r'[.,]','',d))
    else: v=float(d)
    return -v if neg else v
def tonum(v):
    if isinstance(v,bool) or v is None: return None
    if isinstance(v,(int,float)): return float(v)
    if isinstance(v,str): return num(v.replace('#','').strip())
    return None
def parse_note(t):
    out=[]
    for line in t.splitlines():
        m=re.match(r'^(-?\s*(?:R\$)?\s*-?\s*[\d][\d.,]*)\s*[-–]\s*(.+)$',line.strip())
        if m:
            v=num(m.group(1))
            if v is not None: out.append([v,m.group(2).strip()])
    return out
def norm(s): return re.sub(r'\s+',' ',''.join(c for c in unicodedata.normalize('NFD',s.lower()) if unicodedata.category(c)!='Mn')).strip()

cats={}   # (tipo,norm)->dict
data={}; saldoIni={}; report={}
def catid(tipo,nome,dia):
    k=(tipo,norm(nome))
    if k not in cats: cats[k]={'id':f'i{len(cats)+1}','tipo':tipo,'nome':nome.strip(),'dia':dia}
    elif dia and not cats[k]['dia']: cats[k]['dia']=dia
    return cats[k]['id']
for year in range(2017,2027):
    ws=wv[str(year)]; wc=wf[str(year)]
    # cabeçalho dos meses
    hdr=None
    for r in range(1,5):
        if ws.cell(r,3).value=='Receber': hdr=r
    mcols={}
    for c in range(1,40):
        v=ws.cell(hdr,c).value
        if isinstance(v,str) and v.strip().lower() in MES: mcols[MES.index(v.strip().lower())]=c
    contiguous = mcols[1]==mcols[0]+1
    tipo='receber'; rows=[]; tot={'receber':None,'pagar':None}
    for r in range(hdr+1,ws.max_row+1):
        n=ws.cell(r,3).value
        if not isinstance(n,str) or not n.strip(): continue
        nn=n.strip()
        if nn.upper()=='PAGAR': tipo='pagar'; continue
        if nn.upper()=='TOTAL':
            tot[tipo]=r
            if tipo=='pagar': break
            continue
        rows.append((tipo,r,nn))
    stats={'cells':0,'adj':0,'noOK':0}
    mine={'receber':[0]*12,'pagar':[0]*12}
    for tipo,r,nn in rows:
        sobrou=norm(nn).startswith('sobrou')
        dia=ws.cell(r,2).value; dia=int(dia) if isinstance(dia,(int,float)) and 1<=dia<=31 else None
        cid=None
        for m,col in mcols.items():
            v=tonum(ws.cell(r,col).value); cm=wc.cell(r,col).comment
            ok=True if contiguous else str(ws.cell(r,col+1).value or '').strip().upper()=='OK'
            items=parse_note(cm.text) if cm else []
            raw=ws.cell(r,col).value
            info=isinstance(raw,str) and '#' in raw
            if v is None and not items: continue
            v=v or 0.0
            if sobrou:
                if v: saldoIni[year]=saldoIni.get(year,0)+v
                mine[tipo][m]+=v
                continue
            tt=sum(i[0] for i in items); diff=round(v-tt,2)
            if info:
                if not items: items=[[v,'(no cartão)']]
                if cid is None: cid=catid(tipo,nn,dia)
                data[f'{cid}|{year}|{m}']={'items':[{'v':round(i[0],2),'d':i[1],'ok':ok,'info':True} for i in items]}
                stats['info']=stats.get('info',0)+1
                continue
            if items and abs(diff)>0.005: items.append([diff,'(sem detalhe / diferença)']); stats['adj']+=1
            if not items:
                if v==0: continue
                items=[[v,'']]
            if cid is None: cid=catid(tipo,nn,dia)
            if not ok and v: stats['noOK']+=1
            data[f'{cid}|{year}|{m}']={'items':[{'v':round(i[0],2),'d':i[1],'ok':ok} for i in items]}
            stats['cells']+=1; mine[tipo][m]+=v
    # confere com TOTAL da planilha
    bad=[]
    for t in ('receber','pagar'):
        if tot[t] is None: continue
        for m,col in mcols.items():
            sv=tonum(ws.cell(tot[t],col).value) or 0
            if abs(sv-mine[t][m])>1: bad.append((t,MES[m][:3],round(sv,2),round(mine[t][m],2)))
    report[year]=(stats,bad)
    print(year,stats,'divergencias vs TOTAL da planilha:',bad[:6],'...' if len(bad)>6 else '')

def old_layout(year):
    ws=wv[str(year)]; wc=wf[str(year)]
    group=None; tipo=None; mine={'receber':[0]*12,'pagar':[0]*12}; stats={'cells':0,'info':0}
    for r in range(1,ws.max_row+1):
        a=ws.cell(r,1).value; b=ws.cell(r,2).value
        if isinstance(a,str) and a.strip():
            group=a.strip()
            if group.upper().startswith('PLANILHA'): group=None
            tipo='receber' if group and group.upper()=='MINHA RENDA' else 'pagar'; continue
        if not isinstance(b,str) or not b.strip(): continue
        nn=b.strip()
        if nn.upper()=='TOTAIS': break
        if group is None or re.fullmatch(r'FIXO( \d+)?|Alguma coisa \d|Novo|Qualquer cartão',nn,re.I) and not any(tonum(ws.cell(r,c).value) for c in range(3,15)): continue
        cid=None
        for m in range(12):
            col=3+m; raw=ws.cell(r,col).value; v=tonum(raw); cm=wc.cell(r,col).comment
            items=parse_note(cm.text) if cm else []
            if v is None and not items: continue
            v=v or 0.0; info=isinstance(raw,str) and '#' in raw
            if not items:
                if v==0: continue
                items=[[v,'(no cartão)' if info else '']]
            elif not info:
                diff=round(v-sum(i[0] for i in items),2)
                if abs(diff)>0.005: items.append([diff,'(sem detalhe / diferença)'])
            if cid is None: cid=catid(tipo,nn,None)
            data[f'{cid}|{year}|{m}']={'items':[dict(v=round(i[0],2),d=i[1],ok=True,**({'info':True} if info else {})) for i in items]}
            stats['cells']+=1
            if info: stats['info']+=1
            else: mine[tipo][m]+=v
    # confere com Rendimentos / Gastos
    rr=[r for r in range(1,ws.max_row+1) if ws.cell(r,2).value=='Rendimentos'][0]
    bad=[]
    for m in range(12):
        for t,row in (('receber',rr),('pagar',rr+1)):
            sv=tonum(ws.cell(row,3+m).value) or 0
            if abs(sv-mine[t][m])>1: bad.append((t,MES[m][:3],round(sv,2),round(mine[t][m],2)))
    print(year,stats,'divergencias vs Rendimentos/Gastos:',bad)
for y in (2015,2016): old_layout(y)

saldoIni[2026]=90000
used={k.split('|')[0] for k in data}
out={'anos':list(range(2015,2027)),'saldoIni':{str(k):round(v,2) for k,v in saldoIni.items()},
     'cats':[c for c in cats.values() if c['id'] in used],'data':data}
json.dump(out,open('historico.json','w',encoding='utf-8'),ensure_ascii=False)
print('categorias',len(out['cats']),'celulas',len(data),'saldoIni',out['saldoIni'])
