import json, numpy as np, collections
ELOS=[200,400,600,800,1000,1200,1400,1600,1800,2000,2200,2400,2600]
CENTRES=[900,1100,1300,1500,1700,1900,2100,2300]
R=[json.loads(l) for l in open('evals.jsonl')]
def feats(r):
    win=np.array(r['win']); cp=np.array(r['cp'],float); cap=np.array(r['cap'])
    wl=win.max()-win; cl=np.maximum(0,cp.max()-cp)
    acc=np.clip(103.1668*np.exp(-0.04354*wl)-3.1669,0,100)
    return np.stack([wl, np.minimum(cl,1000), wl>=5, wl>=10, wl>=15, (cl>=200)&(cap==1), cl>=250, acc, wl<0.5]).astype(float)
NAMES=['winloss','cploss','inacc+','mist+','blunder','piecedrop','cp250+','acc','best']
for r in R:
    r['F']=feats(r); r['LG']=np.array(r['lg'])
    r['pi']=r['moves'].index(r['played']) if r['played'] in r['moves'] else None
R=[r for r in R if r['pi'] is not None]
BY={c:[r for r in R if r['bucket']==c] for c in CENTRES}
def probs(r,e_i,T):
    z=r['LG'][e_i]/T; z=z-z.max(); p=np.exp(z); return p/p.sum()
def maia_stats(rows,elo,T,tau=None):
    i0=max(0,min(len(ELOS)-2,np.searchsorted(ELOS,elo,side='right')-1))
    a=(elo-ELOS[i0])/(ELOS[i0+1]-ELOS[i0])
    tot=np.zeros(len(NAMES))
    for r in rows:
        lg=r['LG'][i0]*(1-a)+r['LG'][i0+1]*a
        z=lg/T
        if tau is not None: z=z-r['F'][0]/tau
        z=z-z.max(); p=np.exp(z); p/=p.sum()
        tot+=r['F']@p
    return tot/len(rows)
def human_stats(rows):
    return np.mean([r['F'][:,r['pi']] for r in rows],0)
def fmt(v): return ' '.join(f'{n}={x:.3f}' if x<1 else f'{n}={x:.1f}' for n,x in zip(NAMES,v))
