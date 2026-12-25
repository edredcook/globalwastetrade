"""Build site/data/stories_<page>.json for the Home, Plastics, Tyres, E-waste, Textiles and Slag and ash pages.

Reads the per-stream flow files written by build_site_data.py (site/data/flows*.json and the
country files) and pre-computes every series those pages draw, for each reporter type:
"0" exporters' reports, "1" importers' reports and "2" resolved (the reliability-weighted mean of
both reports on a route where both exist, otherwise whichever exists; see build_reliability.py). Exporter and importer figures are never added
together. Run after build_site_data.py; the monthly refresh workflow does this.

    python pipeline/build_stories.py
"""
import datetime
import glob
import json
import os

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site", "data") + os.sep
OUT = D + "stories_{}.json"

# Each page downloads only the series it draws (site/stories.js). A key not listed here goes to
# every page; an empty tuple means no page draws it (computed for the record, not published).
PAGES = ("home", "plastics", "tyres", "ewaste", "textiles", "slag", "landing")
ONLY = {
    "landing": ("landing",),
    "homeMat": ("home",), "paper": ("home",), "steel": ("home",),
    "dest": ("home", "plastics"), "destAll": ("home", "plastics"), "streams": ("home", "plastics"),
    "countries": ("plastics", "tyres"),
    "csel": ("plastics",), "hicX": ("plastics",), "rcTot": ("plastics",), "hicCN": ("plastics",),
    "tyreRoutes": ("tyres",), "tyresIndia": ("tyres",), "ewaste": ("ewaste",), "textiles": ("textiles",), "slag": ("slag",),
    "valPl": ("plastics",), "valTy": ("tyres",), "valEw": ("ewaste",),
    "routes": (), "routesAll": (), "hic": (), "hicNoHK": (), "hicAll": (), "recv": (), "indiaFrom": (),
    "materials": (), "world_trade_2023": (),
}


def pages(store):
    """{page: the part of the store that page draws}."""
    return {p: {k: v for k, v in store.items() if p in ONLY.get(k, PAGES)} for p in PAGES}

# Plastic share of each stream, as the Explorer's defaults (each one's source is named in the
# Explorer's Plastics pop-outs and on the Methods page, #embedded-materials),
# as site/api/v1/shares.csv lists them.
F = {'flows': 1, 'clothing': .64435, 'rags': .637, 'fibre': 1, 'weee': .274, 'weeeo': .274, 'rdf': .3325,
     'tyres': 1, 'rubber': 1, 'paper': .02}
GROUP = {'flows': 'Plastic scrap', 'clothing': 'Textiles', 'rags': 'Textiles', 'fibre': 'Textiles',
         'weee': 'E-waste', 'weeeo': 'E-waste', 'rdf': 'Refuse-derived fuel', 'tyres': 'Rubber and tyres',
         'rubber': 'Rubber and tyres', 'paper': 'Paper and card'}


# Reliability-weighted mean (see build_reliability.py): weights from each country's disagreement score.
_REL = json.load(open(D + 'reliability.json')) if os.path.exists(D + 'reliability.json') else {'scores': {}, 'median': {}}
_YEARS = json.load(open(D + 'flows.json'))['years']


def exweight(ex, rc, i):
    """Weight on the exporter's report where both sides report the route in year index i."""
    y = str(_YEARS[i]); sc = _REL['scores'].get(y, {}); med = _REL['median'].get(y, 0.5)
    se = sc.get(str(ex), med); si = sc.get(str(rc), med)
    return si / (se + si) if se + si > 0 else 0.5


def wmean(a, b, ex, rc, i):
    """Resolve one route in year index i: weighted mean where both report, else the one report."""
    if not (a > 0 and b > 0):
        return max(a, b)
    w = exweight(ex, rc, i)
    return w * a + (1 - w) * b


def with_china(x, m, i):
    """Resolved [t, usd] by route in year index i, Hong Kong counted with mainland China; x and m are the exporters' and
    importers' reports with the two apart. Each route is resolved before the two are added (Ed, 2026-12-25), and trade
    between them drops out."""
    out = {}
    for k in sorted(set(x) | set(m)):
        key = tuple('156' if c == '344' else c for c in k)
        if key[0] == key[1]:
            continue
        r = [wmean(x[k][j], m[k][j], k[0], k[1], i) for j in (0, 1)] if k in x and k in m else x.get(k, m.get(k))
        t, u = out.get(key, (0, 0)); out[key] = (t + r[0], u + r[1])
    return out


def L(s):
    return json.load(open(D + (s if s == 'flows' else 'flows_' + s) + '.json'))


# Stage 1: totals by material, paper imports of China and India, plastic destinations and routes
def stage1(store):
    pl=L('flows'); ys=pl['years']; n=len(ys)
    codes=pl['codes']; inc=pl['inc']
    def rows(d,v,i):
        for part in ('flows','imputed'):
            A=d.get(part,{}).get(v,[[]]*n)[i]
            for k in range(0,len(A),4): yield d['codes'][A[k]],d['codes'][A[k+1]],A[k+2],A[k+3]
    DEST={'156':'China','344':'Hong Kong','458':'SEA','704':'SEA','360':'SEA','764':'SEA','792':'Turkey','699':'India'}
    out={'years':ys,'modelled':[2026],'part':[2025]}
    dest={};hic={};routes={}
    cinc={}
    for c,s in zip(pl['codes'],pl['inc']): cinc[c]=s
    for v in '01':
        dd={k:[0]*n for k in ['China','Hong Kong','SEA','Turkey','India','Other']}
        hh=[[0,0,0,0] for _ in range(n)]
        rr=[]
        for i in range(n):
            agg={}
            for ex,rc,t,u in rows(pl,v,i):
                dd[DEST.get(rc,'Other')][i]+=t
                if cinc.get(ex,'N'*n)[i]=='H':
                    g='HUML'.find(cinc.get(rc,'N'*n)[i])
                    if g>=0: hh[i][g]+=t
                agg[(ex,rc)]=agg.get((ex,rc),0)+t
            top=sorted(agg.items(),key=lambda x:-x[1])[:220]
            rr.append([[a,b,round(t)] for (a,b),t in top])
        dest[v]={k:[round(x) for x in s] for k,s in dd.items()}
        hic[v]=[[round(x) for x in r] for r in hh]; routes[v]=rr
    out['dest']=dest; out['hic']=hic; out['routes']=routes
    G={'Metals':['fe','ss','al','cu','pb','zn','ni','sn','pm','om'],'Paper and card':['pkraft','pbleach','pmech','pmixed'],
    'Textiles':['clothing','rags','fibre','tartif','tcotton','twool','tsilk'],'Plastic':['flows'],'Rubber and tyres':['tyres','rubber'],'E-waste':['weee','weeeo','eprec','epcb'],'Batteries':['bpba','bpbo','bsort','bunsort','both','ball']}
    mat={'0':{},'1':{}}
    paper={}
    cache={}
    for g,ss in G.items():
        for v in '01':
            T=[0]*n;U=[0]*n
            for s in ss:
                d=cache.setdefault(s,L(s))
                for i in range(n):
                    for ex,rc,t,u in rows(d,v,i): T[i]+=t;U[i]+=u
            mat[v][g]={'t':[round(x) for x in T],'usd':[round(x*1000) for x in U]}
    out['materials']=mat
    for v in '01':
        P={'China':[0]*n,'India':[0]*n}
        for s in G['Paper and card']:
            d=cache[s]
            for i in range(n):
                for ex,rc,t,u in rows(d,v,i):
                    if rc=='156':P['China'][i]+=t
                    if rc=='699':P['India'][i]+=t
        paper[v]={k:[round(x) for x in s] for k,s in P.items()}
    out['paper']=paper
    out['world_trade_2023']={'0':22.79e12,'1':23.27e12}
    # country table
    need={c for v in '01' for yr in routes[v] for a,b,t in yr for c in (a,b)}
    ct={}
    for f in sorted(glob.glob(D+'plastic_20*.json')):
        for c,vv in json.load(open(f))['countries'].items():
            if c in need: ct[c]=vv
    cty={}
    for c in sorted(need):
        vv=ct.get(c); 
        if not vv: print('missing',c); continue
        cty[c]={'n':vv[1],'m':vv[3],'ll':vv[4:6] if len(vv)>4 else None,'inc':cinc.get(c,'N'*n)}
    out['countries']=cty
    store.update(out)


def stage2(store):
    base=L('flows'); ys=base['years']; n=len(ys)
    inc={}
    DEST={'156':'China','344':'Hong Kong','458':'SEA','704':'SEA','360':'SEA','764':'SEA','792':'Turkey','699':'India'}
    out={'years':ys}
    streams={}; destAll={}; routesAll={}; recv={}; hicAll={}; tyresIndia={}; indiaFrom={}; hicNoHK={}; csel={}
    cache={s:L(s) for s in F}
    for s,d in cache.items():
        for c,ii in zip(d['codes'],d['inc']): inc[c]=ii
    names={}
    for s,d in cache.items():
        for c,nm in zip(d['codes'],d['names']): names[c]=nm[1]
    def rows(d,v,i):
        for part in ('flows','imputed'):
            A=d.get(part,{}).get(v,[[]]*n)[i]
            for k in range(0,len(A),4): yield d['codes'][A[k]],d['codes'][A[k+1]],A[k+2],A[k+3]
    for v in '01':
        st={}; dd={k:[0]*n for k in ['China','Hong Kong','SEA','Turkey','India','Other']}
        rr=[]; rc_tot=[{} for _ in range(n)]; hh={g:[[0,0,0,0] for _ in range(n)] for g in sorted(set(GROUP.values()))}; hx={g:[[0,0,0,0] for _ in range(n)] for g in sorted(set(GROUP.values()))}; cs={}
        ti=[0]*n; tworld=[0]*n; ifrom=[{} for _ in range(n)]
        for i in range(n):
            agg={}
            for s,f in F.items():
                g=GROUP[s]; st.setdefault(g,[0]*n)
                for ex,rc,t,u in rows(cache[s],v,i):
                    p=t*f; st[g][i]+=p
                    dd[DEST.get(rc,'Other')][i]+=p
                    agg[(ex,rc)]=agg.get((ex,rc),0)+p
                    rc_tot[i][rc]=rc_tot[i].get(rc,0)+p
                    if inc.get(ex,'N'*n)[i]=='H':
                        gi='HUML'.find(inc.get(rc,'N'*n)[i])
                        if gi>=0:
                            hh[g][i][gi]+=p
                            if ex!='344': hx[g][i][gi]+=p
                    cs.setdefault(rc,{}).setdefault(g,[0]*n)[i]+=p
                    if s in('tyres','rubber'):
                        tworld[i]+=t
                        if rc=='699': ti[i]+=t; ifrom[i][ex]=ifrom[i].get(ex,0)+t
            top=sorted(agg.items(),key=lambda x:-x[1])[:220]
            rr.append([[a,b,round(t)] for (a,b),t in top])
        streams[v]={k:[round(x) for x in s] for k,s in st.items()}
        destAll[v]={k:[round(x) for x in s] for k,s in dd.items()}
        routesAll[v]=rr
        # receivers: top 12 middle/low income receivers each year
        recv[v]=[sorted([[c,round(t)] for c,t in rc_tot[i].items() if inc.get(c,'N'*n)[i] in 'UML'],key=lambda x:-x[1])[:15] for i in range(n)]
        hicAll[v]={g:[[round(x) for x in r] for r in m] for g,m in hh.items()}
        hicNoHK[v]={g:[[round(x) for x in r] for r in m] for g,m in hx.items()}
        top=set(c for i in range(n) for c,_ in recv[v][i][:12])|{'156','344','792','458','704','360','764','699','586'}
        csel[v]={c:{g:[round(x) for x in ser] for g,ser in cs[c].items()} for c in sorted(top) if c in cs}
        tyresIndia[v]={'india':[round(x) for x in ti],'world':[round(x) for x in tworld]}
        indiaFrom[v]=[sorted([[c,round(t)] for c,t in ifrom[i].items()],key=lambda x:-x[1])[:8] for i in range(n)]
    out.update(hicNoHK=hicNoHK,csel=csel,streams=streams,destAll=destAll,routesAll=routesAll,recv=recv,hicAll=hicAll,tyresIndia=tyresIndia,indiaFrom=indiaFrom)
    need={c for v in '01' for yr in routesAll[v] for r in yr for c in r[:2]}|{c for v in '01' for yr in recv[v] for c,_ in yr}|{c for v in '01' for yr in indiaFrom[v] for c,_ in yr}|{c for v in '01' for c in csel[v]}
    d1=store
    cty=d1['countries']
    ct={}
    for fpath in sorted(glob.glob(D+'plastic_20*.json'))+sorted(glob.glob(D+'textiles_20*.json')):
        for c,vv in json.load(open(fpath))['countries'].items(): ct[c]=vv
    for c in sorted(need):
        if c in cty: continue
        vv=ct.get(c)
        if not vv: print('missing',c,names.get(c)); continue
        cty[c]={'n':vv[1],'m':vv[3],'ll':vv[4:6] if len(vv)>4 else None,'inc':inc.get(c,'N'*n)}
    d1['countries']=cty; d1.update(out)


def stage3(store):
    d=store; n=len(d['years'])
    cache={}
    def resolved(s,i):
        f=cache.setdefault(s,L(s)); out={}
        for v in '01':
            for part in ('flows','imputed'):
                A=f.get(part,{}).get(v,[[]]*n)[i]
                for k in range(0,len(A),4):
                    key=(f['codes'][A[k]],f['codes'][A[k+1]])
                    r=out.setdefault(key,[0,0,0,0]); r[int(v)]+=A[k+2]; r[2+int(v)]+=A[k+3]
        for key,r in out.items():
            t=wmean(r[0],r[1],key[0],key[1],i)
            u=wmean(r[2],r[3],key[0],key[1],i)
            yield key[0],key[1],t,u
    G={'Metals':['fe','ss','al','cu','pb','zn','ni','sn','pm','om'],'Paper and card':['pkraft','pbleach','pmech','pmixed'],
    'Textiles':['clothing','rags','fibre','tartif','tcotton','twool','tsilk'],'Plastic':['flows'],'Rubber and tyres':['tyres','rubber'],'E-waste':['weee','weeeo','eprec','epcb'],'Batteries':['bpba','bpbo','bsort','bunsort','both','ball']}
    mat={}
    for g,ss in G.items():
        T=[0]*n;U=[0]*n
        for s in ss:
            for i in range(n):
                for ex,rc,t,u in resolved(s,i): T[i]+=t;U[i]+=u
        mat[g]={'t':[round(x) for x in T],'usd':[round(x*1000) for x in U]}
    d['materials']['2']=mat
    DEST={'156':'China','344':'Hong Kong','458':'SEA','704':'SEA','360':'SEA','764':'SEA','792':'Turkey','699':'India'}
    st={}; da={k:[0]*n for k in ['China','Hong Kong','SEA','Turkey','India','Other']}; ds={k:[0]*n for k in da}
    for s,f in F.items():
        g=GROUP[s]; st.setdefault(g,[0]*n)
        for i in range(n):
            for ex,rc,t,u in resolved(s,i):
                st[g][i]+=t*f; da[DEST.get(rc,'Other')][i]+=t*f
                if s=='flows': ds[DEST.get(rc,'Other')][i]+=t
    d['streams']['2']={k:[round(x) for x in v] for k,v in st.items()}
    d['destAll']['2']={k:[round(x) for x in v] for k,v in da.items()}
    d['dest']['2']={k:[round(x) for x in v] for k,v in ds.items()}


def stage4(store):
    # Resolved view ("2") for the Plastics page datasets: per route, reliability-weighted mean where both report, else whichever exists.
    cache={s:json.load(open(D+('flows.json' if s=='flows' else f'flows_{s}.json'))) for s in F}
    ys=cache['flows']['years']; n=len(ys)
    inc={}
    for d in cache.values():
        for c,ii in zip(d['codes'],d['inc']): inc[c]=ii
    def view(d,v,i):
        out={}
        for part in ('flows','imputed'):
            A=d.get(part,{}).get(v,[[]]*n)[i]
            for k in range(0,len(A),4):
                key=(d['codes'][A[k]],d['codes'][A[k+1]]); out[key]=out.get(key,0)+A[k+2]
        return out
    def resolved(d,i):
        x=view(d,'0',i); m=view(d,'1',i)
        return {k:(wmean(x[k],m[k],k[0],k[1],i) if k in x and k in m else x.get(k,m.get(k))) for k in sorted(set(x)|set(m))}
    d1=store
    hh={g:[[0,0,0,0] for _ in range(n)] for g in sorted(set(GROUP.values()))}; hx={g:[[0,0,0,0] for _ in range(n)] for g in sorted(set(GROUP.values()))}
    cs={}; ti=[0]*n; tworld=[0]*n; ifrom=[{} for _ in range(n)]; rr=[]; rs=[]
    for i in range(n):
        agg={}; sc={}
        for s,f in F.items():
            g=GROUP[s]
            for (ex,rc),t in resolved(cache[s],i).items():
                p=t*f
                agg[(ex,rc)]=agg.get((ex,rc),0)+p
                if s=='flows': sc[(ex,rc)]=sc.get((ex,rc),0)+p
                if inc.get(ex,'N'*n)[i]=='H':
                    gi='HUML'.find(inc.get(rc,'N'*n)[i])
                    if gi>=0:
                        hh[g][i][gi]+=p
                        if ex!='344': hx[g][i][gi]+=p
                cs.setdefault(rc,{}).setdefault(g,[0]*n)[i]+=p
                if s in('tyres','rubber'):
                    tworld[i]+=t
                    if rc=='699': ti[i]+=t; ifrom[i][ex]=ifrom[i].get(ex,0)+t
        rr.append([[a,b,round(t)] for (a,b),t in sorted(agg.items(),key=lambda x:-x[1])[:220]])
        rs.append([[a,b,round(t)] for (a,b),t in sorted(sc.items(),key=lambda x:-x[1])[:220]])
    d1['routesAll']['2']=rr; d1['routes']['2']=rs
    d1['hicAll']['2']={g:[[round(x) for x in r] for r in m] for g,m in hh.items()}
    d1['hicNoHK']['2']={g:[[round(x) for x in r] for r in m] for g,m in hx.items()}
    d1['csel']['2']={c:{g:[round(x) for x in ser] for g,ser in cs[c].items()} for c in d1['csel']['0'] if c in cs}
    d1['tyresIndia']['2']={'india':[round(x) for x in ti],'world':[round(x) for x in tworld]}
    d1['indiaFrom']['2']=[sorted([[c,round(t)] for c,t in ifrom[i].items()],key=lambda x:-x[1])[:8] for i in range(n)]
    # countries needed for map routes/labels
    names={}
    for d in cache.values():
        for c,nm in zip(d['codes'],d['names']): names[c]=nm[1]
    miss={c for yr in rr+rs for a,b,t in yr for c in (a,b)}|{c for yr in d1['indiaFrom']['2'] for c,_ in yr}
    miss-=set(d1['countries'])


def stage5(store):
    # HIC exporter -> material -> recipient income group, per view and year, for the three-column Sankey.
    cache={s:json.load(open(D+('flows.json' if s=='flows' else f'flows_{s}.json'))) for s in F}
    ys=cache['flows']['years']; n=len(ys)
    inc={}; names={}
    for d in cache.values():
        for c,ii in zip(d['codes'],d['inc']): inc[c]=ii
        for c,nm in zip(d['codes'],d['names']): names[c]=nm
    def view(d,v,i):
        out={}
        for part in ('flows','imputed'):
            A=d.get(part,{}).get(v,[[]]*n)[i]
            for k in range(0,len(A),4):
                key=(d['codes'][A[k]],d['codes'][A[k+1]]); out[key]=out.get(key,0)+A[k+2]
        return out
    def rows(s,v,i):
        d=cache[s]
        if v!='2': return view(d,v,i)
        x=view(d,'0',i); m=view(d,'1',i)
        return {k:(wmean(x[k],m[k],k[0],k[1],i) if k in x and k in m else x.get(k,m.get(k))) for k in sorted(set(x)|set(m))}
    cube={v:[{} for _ in range(n)] for v in '012'}   # (ex, material, gi) -> t
    tot={}
    for v in '012':
        for i in range(n):
            C=cube[v][i]
            for s,f in F.items():
                for (ex,rc),t in rows(s,v,i).items():
                    if ex=='344' or inc.get(ex,'N'*n)[i]!='H': continue
                    gi='HUML'.find(inc.get(HKCN.get(rc,rc),'N'*n)[i])
                    if gi<0: continue
                    k=(ex,GROUP[s],gi); C[k]=C.get(k,0)+t*f
                    if v=='2': tot[ex]=tot.get(ex,0)+t*f
    top=[c for c,_ in sorted(tot.items(),key=lambda x:-x[1])[:10]]
    out={}
    for v in '012':
        out[v]=[]
        for i in range(n):
            agg={}
            for (ex,m,gi),t in cube[v][i].items():
                e=ex if ex in top else 'other'; k=(e,m,gi); agg[k]=agg.get(k,0)+t
            out[v].append([[e,m,gi,round(t)] for (e,m,gi),t in agg.items() if t>=500])
    d1=store
    d1['hicX']={'top':top,'names':{c:[names[c][0],names[c][1]] for c in top},'data':out}


def stage6(store):
    # Destination chart: named destinations + EU-27 + rest split by the receiver's income group that year.
    cache={s:L(s) for s in F}; n=len(cache['flows']['years'])
    inc={}
    for d in cache.values():
        for c,ii in zip(d['codes'],d['inc']): inc[c]=ii
    DEST={'156':'China','344':'Hong Kong','458':'SEA','704':'SEA','360':'SEA','764':'SEA','792':'Turkey','699':'India','586':'Pakistan'}
    EU={'40','56','100','191','196','203','208','233','246','251','276','300','348','372','380','428','440','442','470','528','616','620','642','703','705','724','752'}
    KEYS=['China','Hong Kong','SEA','Turkey','India','Pakistan','EU','OtherM','OtherH']
    def view(f,v,i):
        out={}
        for part in ('flows','imputed'):
            A=f.get(part,{}).get(v,[[]]*n)[i]
            for k in range(0,len(A),4):
                key=(f['codes'][A[k]],f['codes'][A[k+1]]); out[key]=out.get(key,0)+A[k+2]
        return out
    def rows(f,v,i):
        if v!='2': return view(f,v,i)
        x=view(f,'0',i); m=view(f,'1',i)
        return {k:(wmean(x[k],m[k],k[0],k[1],i) if k in x and k in m else x.get(k,m.get(k))) for k in sorted(set(x)|set(m))}
    def key(rc,i):
        if rc in DEST: return DEST[rc]
        if rc in EU: return 'EU'
        return 'OtherM' if inc.get(rc,'N'*n)[i] in 'UML' else 'OtherH'
    d=store; unc=[0]*n
    for v in '012':
        da={k:[0]*n for k in KEYS}; ds={k:[0]*n for k in KEYS}
        for s,f in F.items():
            for i in range(n):
                for (ex,rc),t in rows(cache[s],v,i).items():
                    k=key(rc,i); da[k][i]+=t*f
                    if s=='flows': ds[k][i]+=t
                    if v=='2' and k=='OtherH' and inc.get(rc,'N'*n)[i]!='H': unc[i]+=t*f
        d['destAll'][v]={k:[round(x) for x in s] for k,s in da.items()}
        d['dest'][v]={k:[round(x) for x in s] for k,s in ds.items()}


def stage7(store):
    # Race chart data: every receiver's plastic by material for each view; keep the top 20 middle- and low-income receivers of any year,
    # plus world, middle-/low-income and high-income totals so the chart can show the whole world.
    cache={s:json.load(open(D+('flows.json' if s=='flows' else f'flows_{s}.json'))) for s in F}
    n=len(cache['flows']['years']); inc={}; names={}
    for d in cache.values():
        for c,ii,nm in zip(d['codes'],d['inc'],d['names']): inc[c]=ii; names[c]=nm
    def view(d,v,i):
        out={}
        for part in ('flows','imputed'):
            A=d.get(part,{}).get(v,[[]]*n)[i]
            for k in range(0,len(A),4):
                key=(d['codes'][A[k]],d['codes'][A[k+1]]); out[key]=out.get(key,0)+A[k+2]
        return out
    def rows(d,v,i):
        if v!='2': return view(d,v,i)
        x=view(d,'0',i); m=view(d,'1',i)
        return {k:(wmean(x[k],m[k],k[0],k[1],i) if k in x and k in m else x.get(k,m.get(k))) for k in sorted(set(x)|set(m))}
    d1=store; CS={}; TOT={}; keep=set()
    for v in '012':
        cs={}; tot={'world':[0]*n,'mlic':[0]*n,'hic':[0]*n}
        for s,f in F.items():
            g=GROUP[s]
            for i in range(n):
                for (ex,rc),t in rows(cache[s],v,i).items():
                    p=t*f; cs.setdefault(rc,{}).setdefault(g,[0]*n)[i]+=p
                    tot['world'][i]+=p; ig=inc.get(rc,'N'*n)[i]
                    if ig in 'UML': tot['mlic'][i]+=p
                    elif ig=='H': tot['hic'][i]+=p
        for i in range(n):
            ml=[c for c in cs if inc.get(c,'N'*n)[i] in 'UML']
            keep|=set(sorted(ml,key=lambda c:-sum(s[i] for s in cs[c].values()))[:20])
        CS[v]=cs; TOT[v]={k:[round(x) for x in a] for k,a in tot.items()}
    for v in '012':
        d1['csel'][v]={c:{g:[round(x) for x in ser] for g,ser in CS[v][c].items()} for c in sorted(keep|set(d1['csel'][v])) if c in CS[v]}
    d1['rcTot']=TOT
    miss=[c for c in sorted(keep) if c not in d1['countries']]
    for c in miss: d1['countries'][c]={'n':names[c][1],'m':c,'ll':None,'inc':inc[c]}


def stage8(store):
    # Tyre and rubber routes (HS 4012.20, 4004) for the tyres map: every view, every year, top routes worldwide.
    S=['tyres','rubber']
    cache={s:json.load(open(D+f'flows_{s}.json')) for s in S}
    ys=cache['tyres']['years']; n=len(ys)
    inc={}; names={}
    for d in cache.values():
        for c,ii,nm in zip(d['codes'],d['inc'],d['names']): inc[c]=ii; names[c]=nm[1]
    def view(d,v,i):
        out={}
        for part in ('flows','imputed'):
            A=d.get(part,{}).get(v,[[]]*n)[i]
            for k in range(0,len(A),4):
                key=(d['codes'][A[k]],d['codes'][A[k+1]]); out[key]=out.get(key,0)+A[k+2]
        return out
    def res(d,i):
        x=view(d,'0',i); m=view(d,'1',i)
        return {k:(wmean(x[k],m[k],k[0],k[1],i) if k in x and k in m else x.get(k,m.get(k))) for k in sorted(set(x)|set(m))}
    tr={}
    for v in '012':
        tr[v]=[]
        for i in range(n):
            agg={}
            for s in S:
                for k,t in (res(cache[s],i) if v=='2' else view(cache[s],v,i)).items():
                    if k[0]!=k[1]: agg[k]=agg.get(k,0)+t
            ind=[[a,b,round(t)] for (a,b),t in agg.items() if b=='699' and t>=500]
            oth=[[a,b,round(t)] for (a,b),t in sorted(agg.items(),key=lambda x:-x[1]) if b!='699'][:90]
            tr[v].append(sorted(ind,key=lambda r:-r[2])+oth)
    d1=store; cty=d1['countries']
    ct={}
    for fpath in sorted(glob.glob(D+'plastic_20*.json'))+sorted(glob.glob(D+'textiles_20*.json')):
        for c,vv in json.load(open(fpath))['countries'].items(): ct[c]=vv
    need={c for v in tr for yr in tr[v] for r in yr for c in r[:2]}
    for c in sorted(need):
        if c in cty: continue
        vv=ct.get(c)
        if not vv: print('missing',c,names.get(c)); continue
        cty[c]={'n':vv[1],'m':vv[3],'ll':vv[4:6] if len(vv)>4 else None,'inc':inc.get(c,'N'*n)}
    d1['countries']=cty; d1['tyreRoutes']=tr



# Home page "By material" block: every material group, each stream counted once (whole shipments),
# for all trade and for exports from high-income to middle- and low-income countries (World Bank
# income group of each country in that year; Hong Kong's exports count as it is high-income).
# Also the importers' reports of iron and steel scrap for the home page's second story chart.
HOME_GROUPS = [
    ('Metals', ['fe', 'ss', 'al', 'cu', 'pb', 'zn', 'ni', 'sn', 'pm', 'om', 'omix']),
    ('Slag and ash', ['sgran', 'sslag', 'sash', 'sinc', 'sother', 'smac', 'smica']),
    ('Paper and card', ['pkraft', 'pbleach', 'pmech', 'pmixed']),
    ('Wood', ['wsaw', 'wpellet', 'wagglo', 'wcork']),
    ('Textiles', ['clothing', 'rags', 'fibre', 'tartif', 'tcotton', 'twool', 'tsilk']),
    ('Plastic scrap', ['flows']),
    ('Glass', ['gcullet']),
    ('Rubber and tyres', ['tyres', 'rubber']),
    ('Animal and organic', ['ohair', 'ofeath', 'obone', 'oanim', 'odegras', 'oleather']),
    ('Refuse-derived fuel', ['rdf']),
    ('E-waste', ['weee', 'weeeo', 'eprec', 'epcb']),
    ('Batteries', ['bpba', 'bpbo', 'bsort', 'bunsort', 'both', 'ball']),
    ('Hazardous', ['zoil', 'zsludge', 'zclin', 'zsolv', 'zfluid', 'zchem', 'zpharm', 'zrad']),
    ('Ships for breaking', ['vship']),
]


# Hong Kong counted as part of China, as the site does by default: in the high-income to middle- and
# low-income series Hong Kong is not a high-income exporter, and as a recipient it takes China's group.
HKCN = {'344': '156'}


def hic_to_mlic(inc, ex, rc, i, n):
    """True when ex is high-income and rc middle- or low-income in year index i, Hong Kong as part of China."""
    return ex != '344' and inc.get(ex, 'N' * n)[i] == 'H' and inc.get(HKCN.get(rc, rc), 'N' * n)[i] in 'UML'


def within_china(ex, rc):
    """True for trade between mainland China and Hong Kong, which drops out where the two are counted as one economy: the
    totals on Home and Overview leave it out, as the Data Explorer and the API do."""
    return HKCN.get(ex, ex) == HKCN.get(rc, rc)


def _mean_pair(a, b, ex, rc, i):
    return (a + b) / 2 if a > 0 and b > 0 else max(a, b)


def stage9(store):
    resolve = globals().get('wmean', _mean_pair)   # the site's resolved method where defined
    n = len(store['years'])
    def view(d, v, i):
        out = {}
        for part in ('flows', 'imputed'):
            A = d.get(part, {}).get(v, [[]] * n)[i]
            for k in range(0, len(A), 4):
                key = (d['codes'][A[k]], d['codes'][A[k + 1]])
                if within_china(*key):
                    continue
                r = out.setdefault(key, [0, 0]); r[0] += A[k + 2]; r[1] += A[k + 3]
        return out
    def rows(d, v, i):
        if v != '2':
            return view(d, v, i)
        x = view(d, '0', i); m = view(d, '1', i)
        return {k: [resolve(x.get(k, [0, 0])[j], m.get(k, [0, 0])[j], k[0], k[1], i) for j in (0, 1)]
                for k in set(x) | set(m)}
    out = {v: {} for v in '012'}
    steel = {v: {'Turkey': [0] * n, 'India': [0] * n} for v in '012'}
    for g, ss in HOME_GROUPS:
        acc = {v: [[0, 0, 0, 0] for _ in range(n)] for v in '012'}   # t, usd, t HIC to M/L, usd HIC to M/L
        for s in ss:
            if not os.path.exists(D + ('flows.json' if s == 'flows' else f'flows_{s}.json')):
                continue
            d = L(s)
            inc = dict(zip(d['codes'], d['inc']))
            for v in '012':
                for i in range(n):
                    a = acc[v][i]
                    for (ex, rc), (t, u) in rows(d, v, i).items():
                        a[0] += t; a[1] += u
                        if hic_to_mlic(inc, ex, rc, i, n):
                            a[2] += t; a[3] += u
                        if s in ('fe', 'ss') and rc in ('792', '699'):
                            steel[v]['Turkey' if rc == '792' else 'India'][i] += t
        for v in '012':
            out[v][g] = {'t': [round(a[0]) for a in acc[v]], 'usd': [round(a[1] * 1000) for a in acc[v]],
                         'hm': [round(a[2]) for a in acc[v]], 'hmusd': [round(a[3] * 1000) for a in acc[v]]}
    store['homeMat'] = out
    # Plastic, including embedded plastic, from high-income to middle- and low-income countries by stream group
    hc = {v: {} for v in '012'}
    for s, f in F.items():
        d = L(s); inc = dict(zip(d['codes'], d['inc'])); g = GROUP[s]
        for v in '012':
            ser = hc[v].setdefault(g, [0] * n)
            for i in range(n):
                for (ex, rc), (t, u) in rows(d, v, i).items():
                    if hic_to_mlic(inc, ex, rc, i, n):
                        ser[i] += t * f
    store['hicCN'] = {v: {g: [round(x) for x in ser] for g, ser in d.items()} for v, d in hc.items()}
    store['steel'] = {v: {k: [round(x) for x in s] for k, s in d.items()} for v, d in steel.items()}

# Stage 10: the E-waste page
def stage10(store):
    # E-waste page: customs e-waste and circuit-board scrap by stream, by the receiver's income
    # group and by sender and receiver; waste batteries by type; every view, every year.
    EW = ['eprec', 'weee', 'weeeo', 'epcb']
    BT = ['bpba', 'bpbo', 'bsort', 'bunsort', 'both', 'ball']
    cache = {s: json.load(open(D + f'flows_{s}.json')) for s in EW + BT if os.path.exists(D + f'flows_{s}.json')}
    if not all(s in cache for s in EW):
        return
    ys = cache['epcb']['years']; n = len(ys)
    inc = {}
    for d in cache.values():
        for c, ii in zip(d['codes'], d['inc']): inc[c] = ii
    def view(d, v, i):
        out = {}
        for part in ('flows', 'imputed'):
            A = d.get(part, {}).get(v, [[]] * n)[i]
            for k in range(0, len(A), 4):
                key = (d['codes'][A[k]], d['codes'][A[k + 1]]); out[key] = out.get(key, 0) + A[k + 2]
        return out
    def routes(s, v, i):
        if v != '2':
            return view(cache[s], v, i)
        x = view(cache[s], '0', i); m = view(cache[s], '1', i)
        return {k: (wmean(x[k], m[k], k[0], k[1], i) if k in x and k in m else x.get(k, m.get(k))) for k in set(x) | set(m)}
    ew = {'streams': {}, 'toInc': {}, 'from': {}, 'to': {}, 'batteries': {}}
    for v in '012':
        st = {s: [0] * n for s in EW}; ti = {g: [0] * n for g in 'HUML'}
        fr = [dict() for _ in range(n)]; to = [dict() for _ in range(n)]
        bt = {s: [0] * n for s in BT if s in cache}
        for i in range(n):
            for s in EW:
                for (a, b), t in routes(s, v, i).items():
                    if a == b: continue
                    st[s][i] += t
                    g = (inc.get(b) or 'N' * n)[i]
                    if g in ti: ti[g][i] += t
                    fr[i][a] = fr[i].get(a, 0) + t; to[i][b] = to[i].get(b, 0) + t
            for s in bt:
                for (a, b), t in routes(s, v, i).items():
                    if a != b: bt[s][i] += t
        top = lambda dd: [[c, round(t)] for c, t in sorted(dd.items(), key=lambda kv: -kv[1])[:15] if t >= 500]
        ew['streams'][v] = {s: [round(x) for x in a] for s, a in st.items()}
        ew['toInc'][v] = {g: [round(x) for x in a] for g, a in ti.items()}
        ew['from'][v] = [top(dd) for dd in fr]; ew['to'][v] = [top(dd) for dd in to]
        ew['batteries'][v] = {s: [round(x) for x in a] for s, a in bt.items()}
    names = {}
    for d in cache.values():
        for c, nm in zip(d['codes'], d['names']): names[c] = nm[1]
    ew['names'] = names
    ew['inc'] = {c: ii for c, ii in inc.items()}
    store['ewaste'] = ew


# Textiles page streams: used clothing, rags, and textile fibre waste (the Textiles group's own streams).
TX = ['clothing', 'rags', 'fibre', 'tartif', 'tcotton', 'twool', 'tsilk']


def stage11(store):
    # Textiles page: every textile stream by year, with its value; used clothing (HS 6309) by the
    # receiver's income group and World Bank region, and its largest senders and receivers.
    # Hong Kong is counted with mainland China, as across the site by default.
    cache = {s: json.load(open(D + f'flows_{s}.json')) for s in TX if os.path.exists(D + f'flows_{s}.json')}
    if 'clothing' not in cache:
        return
    ys = cache['clothing']['years']; n = len(ys)
    inc, reg, names = {}, {}, {}
    for d in cache.values():
        for c, ii, rg, nm in zip(d['codes'], d['inc'], d['regions']['wb'], d['names']):
            inc[c] = ii; reg[c] = rg; names[c] = nm[1]
    def view(d, v, i, hk=lambda c: '156' if c == '344' else c):
        out = {}
        for part in ('flows', 'imputed'):
            A = d.get(part, {}).get(v, [[]] * n)[i]
            for k in range(0, len(A), 4):
                key = (hk(d['codes'][A[k]]), hk(d['codes'][A[k + 1]]))
                if key[0] == key[1]:
                    continue
                t, u = out.get(key, (0, 0)); out[key] = (t + A[k + 2], u + A[k + 3])
        return out
    def routes(s, v, i):
        if v != '2':
            return view(cache[s], v, i)
        return with_china(view(cache[s], '0', i, str), view(cache[s], '1', i, str), i)
    REG = ['Sub-Saharan Africa', 'Middle East & North Africa', 'South Asia',
           'East Asia & Pacific', 'Latin America & Caribbean', 'Europe & Central Asia', 'North America']
    tx = {'streams': {}, 'usd': {}, 'toInc': {}, 'toReg': {}, 'hm': {}, 'from': {}, 'to': {}, 'regions': REG}
    for v in '012':
        st = {s: [0] * n for s in cache}; us = {s: [0] * n for s in cache}
        ti = {g: [0] * n for g in 'HUML'}; tr = {r: [0] * n for r in REG}; hm = [0] * n
        fr = [dict() for _ in range(n)]; to = [dict() for _ in range(n)]
        for i in range(n):
            for s in cache:
                for (a, b), (t, u) in routes(s, v, i).items():
                    st[s][i] += t; us[s][i] += u
                    if s != 'clothing':
                        continue
                    g = (inc.get(b) or 'N' * n)[i]
                    if g in ti: ti[g][i] += t
                    if reg.get(b) in tr: tr[reg[b]][i] += t
                    if (inc.get(a) or 'N' * n)[i] == 'H' and g in 'UML': hm[i] += t
                    fr[i][a] = fr[i].get(a, 0) + t; to[i][b] = to[i].get(b, 0) + t
        top = lambda dd: [[c, round(t)] for c, t in sorted(dd.items(), key=lambda kv: -kv[1])[:15] if t >= 500]
        r = lambda a: [round(x) for x in a]
        tx['streams'][v] = {s: r(a) for s, a in st.items()}
        tx['usd'][v] = {s: r(a) for s, a in us.items()}  # thousand US$, as reported (exporters FOB, importers CIF)
        tx['toInc'][v] = {g: r(a) for g, a in ti.items()}
        tx['toReg'][v] = {g: r(a) for g, a in tr.items()}
        tx['hm'][v] = r(hm)
        tx['from'][v] = [top(dd) for dd in fr]; tx['to'][v] = [top(dd) for dd in to]
    tx['names'] = {c: ('China' if c == '156' else nm) for c, nm in names.items() if c != '344'}
    store['textiles'] = tx


# Slag and ash page streams (the Slag and ash group's own streams), and the two uses the page follows.
SL = ['sgran', 'sslag', 'sash', 'sinc', 'sother', 'smac', 'smica']
SL_USE = {'cement': ('sgran', 'sother'), 'metal': ('sash',)}


def stage13(store):
    # Slag and ash page: every stream by year with its value; the whole group by the receiver's income
    # group; largest senders, receivers and routes for the whole group and for each use, every view.
    # Hong Kong is counted with mainland China, as across the site by default.
    cache = {s: json.load(open(D + f'flows_{s}.json')) for s in SL if os.path.exists(D + f'flows_{s}.json')}
    if 'sgran' not in cache:
        return
    n = len(cache['sgran']['years'])
    inc, names = {}, {}
    for d in cache.values():
        for c, ii, nm in zip(d['codes'], d['inc'], d['names']):
            inc[c] = ii; names[c] = nm[1]
    def view(d, v, i, hk=lambda c: '156' if c == '344' else c):
        out = {}
        for part in ('flows', 'imputed'):
            A = d.get(part, {}).get(v, [[]] * n)[i]
            for k in range(0, len(A), 4):
                key = (hk(d['codes'][A[k]]), hk(d['codes'][A[k + 1]]))
                if key[0] == key[1]:
                    continue
                t, u = out.get(key, (0, 0)); out[key] = (t + A[k + 2], u + A[k + 3])
        return out
    def routes(s, v, i):
        if v != '2':
            return view(cache[s], v, i)
        return with_china(view(cache[s], '0', i, str), view(cache[s], '1', i, str), i)
    top = lambda dd, m=15: [[c, round(t)] for c, t in sorted(dd.items(), key=lambda kv: -kv[1])[:m] if t >= 500]
    r = lambda a: [round(x) for x in a]
    sl = {'streams': {}, 'usd': {}, 'toInc': {}, 'hm': {}, 'from': {}, 'to': {}, 'use': {}}
    for v in '012':
        st = {s: [0] * n for s in cache}; us = {s: [0] * n for s in cache}
        ti = {g: [0] * n for g in 'HUML'}; hm = [0] * n
        fr = [dict() for _ in range(n)]; to = [dict() for _ in range(n)]
        uf = {u: [dict() for _ in range(n)] for u in SL_USE}; ut = {u: [dict() for _ in range(n)] for u in SL_USE}
        ur = {u: [dict() for _ in range(n)] for u in SL_USE}
        for i in range(n):
            for s in cache:
                for (a, b), (t, u) in routes(s, v, i).items():
                    st[s][i] += t; us[s][i] += u
                    g = (inc.get(b) or 'N' * n)[i]
                    if g in ti: ti[g][i] += t
                    if (inc.get(a) or 'N' * n)[i] == 'H' and g in 'UML': hm[i] += t
                    fr[i][a] = fr[i].get(a, 0) + t; to[i][b] = to[i].get(b, 0) + t
                    for use, ss in SL_USE.items():
                        if s in ss:
                            uf[use][i][a] = uf[use][i].get(a, 0) + t; ut[use][i][b] = ut[use][i].get(b, 0) + t
                            ur[use][i][(a, b)] = ur[use][i].get((a, b), 0) + t
        sl['streams'][v] = {s: r(a) for s, a in st.items()}
        sl['usd'][v] = {s: r(a) for s, a in us.items()}  # thousand US$, as reported (exporters FOB, importers CIF)
        sl['toInc'][v] = {g: r(a) for g, a in ti.items()}
        sl['hm'][v] = r(hm)
        sl['from'][v] = [top(dd) for dd in fr]; sl['to'][v] = [top(dd) for dd in to]
        sl['use'][v] = {u: {'from': [top(dd, 12) for dd in uf[u]], 'to': [top(dd, 12) for dd in ut[u]],
                            'routes': [[[a, b, round(t)] for (a, b), t in sorted(dd.items(), key=lambda kv: -kv[1])[:12]] for dd in ur[u]]}
                        for u in SL_USE}
    sl['names'] = {c: ('China' if c == '156' else nm) for c, nm in names.items() if c != '344'}
    # every material group together, each stream counted once as whole shipments (as Home's By material)
    hm_all = store.get('homeMat', {})
    sl['allT'] = {v: [round(sum(g['t'][i] for g in hm_all[v].values())) for i in range(n)] for v in hm_all}
    store['slag'] = sl


# Weight and value by stream, for the 'Share of the weight and of the value' chart on each story page (site/valuebars.js).
# Slag and ash and Textiles already carry their streams' tonnes and values (stage11, stage13).
VALUE = {
    'valPl': ['pe', 'ps', 'pvc', 'pother', 'tyres', 'rubber'],
    'valTy': ['tyres', 'rubber'],
    'valEw': ['epcb', 'eprec', 'weee', 'weeeo', 'ball', 'bpba', 'bpbo', 'bsort', 'bunsort', 'both'],
}


def stream_totals(streams):
    """{'streams': {view: {stream: tonnes by year}}, 'usd': {view: {stream: thousand US$ by year}}}.

    Every route between two countries once (Hong Kong counted with mainland China, so trade between
    them is left out); imputed reports included; resolved is the reliability-weighted mean of the two
    reports on a route, tonnes and value each, where both exist. Values in thousand US$, free on board
    (importers' values put on that basis by build_site_data.py)."""
    cache = {s: L(s) for s in streams if os.path.exists(D + f'flows_{s}.json')}
    if not cache:
        return None
    n = len(next(iter(cache.values()))['years'])
    def view(d, v, i, hk=lambda c: '156' if c == '344' else c):
        out = {}
        for part in ('flows', 'imputed'):
            A = d.get(part, {}).get(v, [[]] * n)[i]
            for k in range(0, len(A), 4):
                key = (hk(d['codes'][A[k]]), hk(d['codes'][A[k + 1]]))
                if key[0] == key[1]:
                    continue
                t, u = out.get(key, (0, 0)); out[key] = (t + A[k + 2], u + A[k + 3])
        return out
    out = {'streams': {}, 'usd': {}}
    for v in '012':
        st = {s: [0] * n for s in cache}; us = {s: [0] * n for s in cache}
        for s, d in cache.items():
            for i in range(n):
                if v == '2':
                    rs = with_china(view(d, '0', i, str), view(d, '1', i, str), i)
                else:
                    rs = view(d, v, i)
                for t, u in rs.values():
                    st[s][i] += t; us[s][i] += u
        out['streams'][v] = {s: [round(x) for x in a] for s, a in st.items()}
        out['usd'][v] = {s: [round(x) for x in a] for s, a in us.items()}
    return out


def stage14(store):
    for key, ss in VALUE.items():
        r = stream_totals(ss)
        if r:
            store[key] = r


# Plastic-bearing streams for the Monte Carlo band on the landing Home: whole-shipment tonnes per year, stream and
# Resolve by method. The page draws a method and each stream's share of plastic in every run (landing.js).
MC_STREAMS = ['pe', 'ps', 'pvc', 'pother', 'fibre', 'clothing', 'rags', 'weee', 'weeeo', 'rdf', 'paper',
              'tyres', 'rubber', 'fe', 'al', 'cu', 'gcullet', 'wsaw', 'bpba', 'vship']
MC_METHODS = ['rel', 'mean', 'exp', 'imp', 'high', 'max']


def both_reports(s, i):
    """{(exporter, importer): [exporter's tonnes, importer's tonnes]} of stream s in year index i, imputed reports
    included, less trade between mainland China and Hong Kong."""
    d = L(s); n = len(d['years']); r = {}
    for v in '01':
        for part in ('flows', 'imputed'):
            A = d.get(part, {}).get(v, [[]] * n)[i]
            for k in range(0, len(A), 4):
                key = (d['codes'][A[k]], d['codes'][A[k + 1]])
                if not within_china(*key):
                    r.setdefault(key, [0, 0])[int(v)] += A[k + 2]
    return r


def by_method(s, i, hc):
    """[tonnes by each of MC_METHODS] for every route of stream s in year index i; hc is that year's high-case file."""
    hm = (hc.get('plastic', {}).get('routes') if s in ('flows', 'pe', 'ps', 'pvc', 'pother') else
          next((g['hidden'][s] for g in hc.values() if s in (g.get('hidden') or {})), None)) or {}
    for (ex, rc), (a, b) in both_reports(s, i).items():
        if not (a > 0 and b > 0):
            yield [max(a, b)] * len(MC_METHODS)
            continue
        mean = (a + b) / 2; f = hm.get(f'{ex}>{rc}', 0)
        yield [wmean(a, b, ex, rc, i), mean, a, b, mean + f * (max(a, b) - mean) if f > 0 else mean, max(a, b)]


def home_plastic(i):
    """{view: {stream group: tonnes of plastic}} in year index i for the landing Home: the Plastics page's streams, less
    trade between mainland China and Hong Kong."""
    out = {v: {g: 0.0 for g in GROUP.values()} for v in '012'}
    for s, f in F.items():
        for (ex, rc), (a, b) in both_reports(s, i).items():
            for v, t in (('0', a), ('1', b), ('2', wmean(a, b, ex, rc, i))):
                out[v][GROUP[s]] += t * f
    return {v: {g: round(t) for g, t in d.items()} for v, d in out.items()}


def high_case(y):
    f = D + f'highcase_{y}.json'
    return json.load(open(f)) if os.path.exists(f) else {}


def monte_carlo_input(ys):
    hc = {y: high_case(y) for y in ys}
    t = [[[sum(x) for x in zip(*by_method(s, i, hc[y]))] or [0.0] * len(MC_METHODS) for s in MC_STREAMS]
         for i, y in enumerate(ys)]
    return {'methods': MC_METHODS, 'streams': MC_STREAMS,
            't': [[[round(x / 1e3, 1) for x in m] for m in yr] for yr in t]}   # thousand tonnes


def resolved_by(i, y):
    """{method: tonnes} for every waste in year y, each stream once: the Resolved bar on the landing Home."""
    hc = high_case(y); acc = [0.0] * len(MC_METHODS)
    for _, ss in HOME_GROUPS:
        for s in ss:
            if os.path.exists(D + ('flows.json' if s == 'flows' else f'flows_{s}.json')):
                for row in by_method(s, i, hc):
                    acc = [p + q for p, q in zip(acc, row)]
    return {m: round(x) for m, x in zip(MC_METHODS, acc)}


def imputed_percent(ys):
    """Percentage of each year's tonnes that is imputed, every waste, each stream once: the year blocks on the
    landing Home. As the Explorer's Resolved view counts it: annual returns and the months filed are reported, and the
    rest of a part year, scaled up from those months, is imputed. The base is the whole year."""
    tot, imp = [0.0] * len(ys), [0.0] * len(ys)
    for _, ss in HOME_GROUPS:
        for s in ss:
            if not os.path.exists(D + ('flows.json' if s == 'flows' else f'flows_{s}.json')):
                continue
            d = L(s); at = {y: j for j, y in enumerate(d['years'])}
            for i, y in enumerate(ys):
                if y not in at:
                    continue
                r = {}   # route -> {view: (tonnes, tonnes of those imputed)}
                for v in '01':
                    p = (d.get('reported_part') or {}).get(v) or [[]] * len(at)
                    part = dict(zip(p[at[y]][::2], p[at[y]][1::2])); A = d['flows'][v][at[y]]
                    for k in range(0, len(A), 4):
                        r.setdefault((d['codes'][A[k]], d['codes'][A[k + 1]]), {})[v] = (
                            A[k + 2], A[k + 2] * (1 - part.get(A[k + int(v)], 1)))
                for (ex, rc), o in r.items():
                    if within_china(ex, rc):
                        continue
                    (a, ma), (b, mb) = o.get('0', (0, 0)), o.get('1', (0, 0))
                    w = exweight(ex, rc, i) if a > 0 and b > 0 else float(a >= b)
                    tot[i] += w * a + (1 - w) * b; imp[i] += w * ma + (1 - w) * mb
    return [round(100 * m / t, 1) if t else 0.0 for t, m in zip(tot, imp)]


# Stage 12: the landing Home page: the counts in its statements and the routes on its map
# Countries each national source reports for, by the source names model_part_year.py writes in the data notes
NATIONAL = {"Eurostat Comext": 27, "UK HMRC": 1, "US Census Bureau": 1, "Japan Customs (e-Stat)": 1,
            "Korea Customs Service": 1, "Hong Kong Census and Statistics Department": 1,
            "Thailand Ministry of Commerce": 1, "Philippine Statistics Authority": 1,
            "Singapore Department of Statistics": 1,
            "South African Revenue Service": 1, "SUNAT (Peru customs)": 1, "TurkStat": 1}
MAP_ROUTES = 70


def stage12(store):
    import build_site_data as bsd
    man = json.load(open(D + 'manifest.json'))
    ys = store['years']; n = len(ys); y = man['default']; i = ys.index(y); last = ys[-1]
    out = {'year': y, 'first': ys[0], 'last': last, 'nyears': n, 'imputed_pct': imputed_percent(ys)}
    # Streams, groups and HS codes as the pipeline selects them. Plastics counts its polymers, tyres and rubber; the data
    # API keeps plastic scrap as one stream, so it lists 3 fewer (test_api.py checks this). The paper total repeats its
    # four grades, so it is not a stream of its own.
    from polymers import KEYS
    streams = {'plastic': list(KEYS) + ['tyres', 'rubber']}
    for g, m in bsd.MATERIALS.items():
        streams[g] = list(m['streams'])
    for k, g in (('clothing', 'textiles'), ('rags', 'textiles'), ('fibre', 'textiles'), ('weee', 'ewaste'),
                 ('weeeo', 'ewaste'), ('rdf', 'rdf')):
        streams[g].append(k)
    codes = {c.split('@')[0] for v in bsd.STREAMS.values() for c in v} | {'391510', '391520', '391530', '391590'}
    for m in bsd.MATERIALS.values():
        for v in m['streams'].values():
            codes |= {c.split('@')[0] for c in v}
    out['streams'] = sum(len(v) for v in streams.values()); out['groups'] = len(streams)
    out['codes'] = len(codes)
    # Totals in the default year, each view
    hm = store['homeMat']
    out['total'] = {v: [sum(g['t'][i] for g in hm[v].values()), sum(g['usd'][i] for g in hm[v].values())] for v in hm}
    st = home_plastic(i)
    out['plastic'] = {v: [st[v]['Plastic scrap'], sum(st[v].values())] for v in st}
    # Months filed for the latest year, and the national sources that filled months not yet in UN Comtrade
    meta = json.load(open(D + f'plastic_{last}.json'))['meta']
    out['months'] = len(json.loads(meta.get('months', '[]')) if isinstance(meta.get('months'), str) else meta.get('months') or [])
    srcs = set()
    for f in glob.glob(D + f'*_{last}.json') + glob.glob(D + f'*_{last - 1}.json'):
        txt = json.dumps(json.load(open(f)).get('meta', {}))
        srcs |= {k for k in NATIONAL if k in txt}
    out['national'] = {'sources': sorted(srcs), 'countries': sum(NATIONAL[k] for k in srcs)}
    # Missing reports filled in (Imputed) in the default year, every group, each stream once (in its home group)
    import sitefiles
    imp = {}
    for f in glob.glob(D + f'imputed_{y}.json') + glob.glob(D + f'imputed_*_{y}.json'):
        g = 'plastic' if os.path.basename(f) == f'imputed_{y}.json' else os.path.basename(f)[8:].rsplit('_', 1)[0]
        for k, rows in json.load(open(f)).items():
            if not sitefiles.is_claim(g, k) and not (g == 'paper' and k == 'paper'):
                imp[g] = imp.get(g, 0) + len(rows)
    out['imputed'] = sum(imp.values())
    out['scored'] = len(_REL['scores'].get(str(y), {}))
    # Resolved total by each Resolve by method in the Explorer: the method buttons on the Home page
    out['resolved_by'] = resolved_by(i, y)
    out['resolve_methods'] = len(out['resolved_by'])
    # Published values matched to within 10% by either report (validation.json)
    chk = json.load(open(D + 'validation.json'))['checks']
    near = [c for c in chk if any(c.get(k) is not None and abs(c[k]) <= 0.1 for k in ('dx', 'dm'))]
    out['validation'] = [len(near), len(chk)]
    # The largest routes in the default year, all wastes, resolved
    acc = {}
    for g, ss in HOME_GROUPS:
        for s in ss:
            if not os.path.exists(D + ('flows.json' if s == 'flows' else f'flows_{s}.json')):
                continue
            d = L(s)
            def view(v):
                r = {}
                for part in ('flows', 'imputed'):
                    A = d.get(part, {}).get(v, [[]] * n)[i]
                    for k in range(0, len(A), 4):
                        key = (d['codes'][A[k]], d['codes'][A[k + 1]]); r[key] = r.get(key, 0) + A[k + 2]
                return r
            x, m = view('0'), view('1')
            for k in set(x) | set(m):
                t = wmean(x.get(k, 0), m.get(k, 0), k[0], k[1], i)
                a = acc.setdefault(k, {}); a[g] = a.get(g, 0) + t
    top = sorted(acc.items(), key=lambda kv: -sum(kv[1].values()))[:MAP_ROUTES]
    C = json.load(open(D + f'plastic_{y}.json'))['countries']
    def loc(c):
        e = C.get(c) or [None, c, None, None]
        return [bsd.MAP_ID.get(c, e[3]), e[4:6] if len(e) > 5 else None, e[1]]
    # Reports cleaned and consolidated: one per reporter, flow, partner, stream and year, as each
    # group file keeps them (before imputation; the paper total that repeats its four grades is left out)
    rec = {}
    for f in glob.glob(D + '*_[12][0-9][0-9][0-9].json'):
        g = sitefiles.group_of(f)
        if g not in streams:
            continue
        d = sitefiles.read(f)
        rec[g] = rec.get(g, 0) + len(d.get('routes', [])) + sum(
            len(r) for k, r in (d.get('hidden') or {}).items()
            if not sitefiles.is_claim(g, k) and not (g == 'paper' and k == 'paper'))
    out['records'] = sum(rec.values())
    names = {g: m['name'] for g, m in bsd.MATERIALS.items()}; names['plastic'] = 'Plastics'
    out['records_by'] = {names[g]: c for g, c in sorted(rec.items(), key=lambda kv: -kv[1])}
    # Charts beside the numbers: streams per group, tonnes by material, plastic by stream, coverage
    out['streams_by'] = {names[g]: len(v) for g, v in streams.items()}
    out['imputed_by'] = {names[g]: c for g, c in sorted(imp.items(), key=lambda kv: -kv[1])}
    out['mat'] = {g: hm['2'][g]['t'][i] for g in sorted(hm['2'], key=lambda g: -hm['2'][g]['t'][i])}
    out['plastic_by'] = st['2']
    comp = json.load(open(D + 'completeness.json'))
    out['universe'] = comp['universe'][comp['years'].index(y)]
    out['national']['by'] = {k: NATIONAL[k] for k in sorted(srcs)}
    out['routes'] = [loc(a) + loc(b) + [round(sum(g.values())), max(g, key=g.get)] for (a, b), g in top]
    out['mc'] = monte_carlo_input(ys)
    store['landing'] = out


def build():
    store = {}
    for stage in (stage1, stage2, stage3, stage4, stage5, stage6, stage7, stage8, stage9, stage10, stage11, stage12, stage13, stage14):
        stage(store)
    store["built"] = datetime.date.today().isoformat()
    return store


if __name__ == "__main__":
    for page, part in pages(build()).items():
        with open(OUT.format(page), "w") as f:
            json.dump(part, f, separators=(",", ":"))
        print("wrote", OUT.format(page), os.path.getsize(OUT.format(page)), "bytes")
