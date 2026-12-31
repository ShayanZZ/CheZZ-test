import sys, json, random, time, math, numpy as np, chess
from sfeng import SFE, win_of
from maia import tokens, index
import onnxruntime as ort
so=ort.SessionOptions(); so.intra_op_num_threads=1
so.graph_optimization_level=ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
S=ort.InferenceSession('../../packages/engine/models/maia3-5m.fp16.onnx',so,providers=['CPUExecutionProvider'])
E=SFE(32)
# (lichess rating, maia rating, temperature, engine strictness 1/tau)
SCHED=[(650,500,1.0,0),(900,700,1.0,0),(1100,850,0.95,0),(1300,1200,1.0,0),(1500,1600,1.0,0),(1700,2000,1.0,0),
       (1900,2300,0.9,0),(2100,2500,0.85,1/60),(2300,2600,0.9,1/14),(2600,2600,0.9,1/9),(2900,2600,0.8,1/4),(3100,2600,0.7,1/2)]
def plan(L):
    xs=[s[0] for s in SCHED]
    return tuple(float(np.interp(L,xs,[s[k] for s in SCHED])) for k in (1,2,3))
def policy(b,elo):
    el=np.array([elo],np.float32)
    lg,v=S.run(['logits_move','logits_value'],{'tokens':tokens(b)[None],'elo_self':el,'elo_oppo':el})
    legal=list(b.legal_moves); z=lg[0,[index(m,b.turn) for m in legal]].astype(float)
    pv=np.exp(v[0]-v[0].max()); pv/=pv.sum()
    return legal,z,pv
def move(b,L,rng):
    elo,T,strict=plan(L)
    legal,z,v=policy(b,elo)
    z=z/T; z-=z.max(); p=np.exp(z); p/=p.sum()
    if strict>0 and len(legal)>1:
        hist=' '.join(m.uci() for m in b.move_stack)
        fen=chess.STARTING_FEN+((' moves '+hist) if hist else '')
        best=E.search(fen,'go depth 10',1)[0][2][0]
        cand=[legal[i].uci() for i in np.argsort(-p)[:8]]
        if best not in cand: cand.append(best)
        res=E.search(fen,'go depth 10',len(cand),cand)
        w={pv[0]:win_of(k,val) for k,val,pv in res}
        top=max(w.values())
        q=np.array([p[i]*math.exp(-(top-w[m.uci()])*strict) if m.uci() in w else 0 for i,m in enumerate(legal)])
        if q.sum()>0: p=q/q.sum()
    if v[2]>0.7:   # winning: do not wander into a repetition
        for i,m in enumerate(legal):
            if p[i]>0.001:
                b.push(m); rep=b.is_repetition(2); b.pop()
                if rep: p[i]*=0.1
        p/=p.sum()
    return legal[int(rng.choice(len(legal),p=p))]
def game(Lw,Lb,rng):
    b=chess.Board(); streak=0
    while True:
        o=b.outcome(claim_draw=True)
        if o: return 0.5 if o.winner is None else (1.0 if o.winner else 0.0), o.termination.name
        n=len(b.move_stack)
        if n>=40 and n%4==0:
            k,val,pv=E.search(b.fen(),'go depth 10',1)[0]
            w=val if b.turn else -val
            if (k=='mate' and abs(val)>0) or abs(w)>900:
                streak+=1
                if streak>=3: return (1.0 if w>0 else 0.0),'adjudicated'
            else: streak=0
            if n>=300: return (1.0 if w>300 else 0.0 if w<-300 else 0.5),'cap'
        b.push(move(b,Lw if b.turn else Lb,rng))
