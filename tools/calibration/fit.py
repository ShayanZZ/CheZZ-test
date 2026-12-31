from stats import *
import itertools, pickle
M=max(len(r['moves']) for r in R)
def pack(rows):
    n=len(rows)
    LG=np.full((len(ELOS),n,M),-1e9,np.float32); F=np.zeros((len(NAMES),n,M),np.float32); WL=np.full((n,M),1e4,np.float32)
    for i,r in enumerate(rows):
        k=len(r['moves']); LG[:,i,:k]=r['LG']; F[:,i,:k]=r['F']; WL[i,:k]=r['F'][0]
    return LG,F,WL
P={c:pack(BY[c]) for c in CENTRES}
H={c:human_stats(BY[c]) for c in CENTRES}
def stats(c,elo,T,tau):
    LG,F,WL=P[c]
    i0=max(0,min(len(ELOS)-2,np.searchsorted(ELOS,elo,side='right')-1)); a=np.float32((elo-ELOS[i0])/(ELOS[i0+1]-ELOS[i0]))
    z=(LG[i0]*(1-a)+LG[i0+1]*a)/np.float32(T)
    if tau is not None: z=z-WL/np.float32(tau)
    z-=z.max(1,keepdims=True); p=np.exp(z); p/=p.sum(1,keepdims=True)
    return np.einsum('knm,nm->k',F,p,optimize=True)/len(p)
# weights of the error profile: blunders and lost pieces matter most for how strong a bot feels
W={'blunder':3,'mist+':2,'winloss':3,'piecedrop':2,'inacc+':1,'cp250+':1,'cploss':1,'acc':0,'best':0.5}
def loss(c,v,T,tau):
    h=H[c]; s=0; tw=0
    for k,n in enumerate(NAMES):
        w=W.get(n,0)
        if w: s+=w*((v[k]-h[k])/h[k])**2; tw+=w
    return s/tw + 0.004*(np.log(T))**2/(np.log(1.3))**2 + (0 if tau is None else 0.002)
