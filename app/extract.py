import openpyxl, re, json
wb=openpyxl.load_workbook(r'C:/Users/debor/Downloads/Orçamento 2026.xlsx')
ws=wb.active
def num(s):
    s=s.strip()
    m=re.match(r'^(-?)\s*(?:R\$)?\s*(-?)\s*([\d][\d.,]*)$',s)
    if not m: return None
    neg=bool(m.group(1) or m.group(2)); d=m.group(3)
    seps=[i for i,ch in enumerate(d) if ch in '.,']
    if seps:
        last=seps[-1]
        if len(d)-last-1==2: v=float(re.sub(r'[.,]','',d[:last])+'.'+d[last+1:])
        else: v=float(re.sub(r'[.,]','',d))
    else: v=float(d)
    return -v if neg else v
def tonum(v):
    if v is None: return None
    if isinstance(v,(int,float)): return float(v)
    if isinstance(v,str):
        t=v.replace('#','').strip()
        return num(t)
    return None
def parse_note(t):
    items=[]
    for line in t.splitlines():
        line=line.strip()
        m=re.match(r'^(-?\s*(?:R\$)?\s*-?\s*[\d][\d.,]*)\s*[-–]\s*(.+)$',line)
        if m:
            v=num(m.group(1))
            if v is not None: items.append([v,m.group(2).strip()])
    return items
months=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']
cats=[]; data={}
def add(kind,r):
    name=ws.cell(r,3).value
    if not name or name in('TOTAL','Receber') and kind=='pagar' and False: return
    cid=f'{kind[0]}{r}'
    cats.append({'id':cid,'tipo':kind,'nome':str(name).strip(),'dia':ws.cell(r,2).value if isinstance(ws.cell(r,2).value,(int,float)) else None})
    for mi in range(12):
        col=4+2*mi
        c=ws.cell(r,col)
        v=tonum(c.value)
        ok=str(ws.cell(r,col+1).value or '').strip().upper()=='OK'
        if v is None and not c.comment: continue
        items=parse_note(c.comment.text) if c.comment else []
        v=v or 0.0
        tot=sum(i[0] for i in items)
        diff=round(v-tot,2)
        if items and abs(diff)>0.005: items.append([diff,'(sem detalhe / diferença)'])
        if not items and v!=0: items=[[v,'']]
        if not items and v==0 and not ok: continue
        data[f'{cid}|{mi}']={'items':[{'v':round(i[0],2),'d':i[1]} for i in items],'ok':ok}
for r in range(3,11): add('receber',r)
for r in range(14,30): add('pagar',r)
# saldos e dividas
saldos=[]
for r in range(5,20):
    n=ws.cell(r,31).value; v=ws.cell(r,33).value
    if isinstance(n,str) and n!='TOTAL' and isinstance(v,(int,float)): saldos.append({'nome':n,'valor':v})
bens=[];dividas=[]
for r in range(3,7):
    n=ws.cell(r,39).value; v=ws.cell(r,40).value
    if isinstance(n,str) and isinstance(v,(int,float)): bens.append({'nome':n,'valor':v})
for r in range(11,19):
    n=ws.cell(r,39).value; v=ws.cell(r,40).value
    if isinstance(n,str) and isinstance(v,(int,float)): dividas.append({'nome':n,'valor':v})
seed={'ano':2026,'saldoInicial':90000,'cats':cats,'data':data,'saldos':saldos,'dividas':dividas,'bens':bens}
json.dump(seed,open('seed.json','w',encoding='utf-8'),ensure_ascii=False)
print(len(cats),len(data)); print(saldos); print(dividas)
for k in ['r8|0','r8|1','p27|0','p20|0','r7|9']: print(k,data.get(k))
# check totals per month
for mi in range(12):
    R=sum(sum(i['v'] for i in data[k]['items']) for k in data if k.startswith('r') and k.endswith(f'|{mi}'))
    P=sum(sum(i['v'] for i in data[k]['items']) for k in data if k.startswith('p') and k.endswith(f'|{mi}'))
    print(months[mi],round(R,2),round(P,2))
