import json, time, sys, chess, numpy as np
from sfeng import SFE, win_of, cp_of
from maia import Maia
ELOS=[200,400,600,800,1000,1200,1400,1600,1800,2000,2200,2400,2600]
pos=json.load(open('positions.json'))
done=0
try:
    with open('evals.jsonl') as f: done=sum(1 for _ in f)
except FileNotFoundError: pass
e=SFE(); m=Maia()
def logits(b):
    legal=list(b.legal_moves)
    from maia import tokens,index
    x=np.repeat(tokens(b)[None],len(ELOS),0); el=np.array(ELOS,np.float32)
    ins=m.s.get_inputs()
    lg=m.s.run([m.s.get_outputs()[0].name],{ins[0].name:x,ins[1].name:el,ins[2].name:el})[0]
    return legal, lg[:,[index(mv,b.turn) for mv in legal]]
start=time.time()
with open('evals.jsonl','a') as f:
    for i in range(done,len(pos)):
        if time.time()-start>float(sys.argv[1]): break
        p=pos[i]; b=chess.Board(p['fen'])
        legal,lg=logits(b)
        res=e.search(p['fen'],'go depth 10',multipv=len(legal),searchmoves=[x.uci() for x in legal])
        ev={}
        for kind,v,pv in res:
            mv=pv[0]; hang=0
            if len(pv)>1:
                bb=b.copy(); bb.push_uci(mv)
                r=chess.Move.from_uci(pv[1])
                if r in bb.legal_moves and bb.is_capture(r): hang=1
            ev[mv]=(win_of(kind,v),cp_of(kind,v),hang,kind)
        moves=[x.uci() for x in legal if x.uci() in ev]
        keep=[k for k,x in enumerate(legal) if x.uci() in ev]
        rec={'i':i,'bucket':p['bucket'],'played':p['played'],'ply':p['ply'],'moves':moves,
             'win':[round(ev[x][0],2) for x in moves],'cp':[ev[x][1] for x in moves],
             'cap':[ev[x][2] for x in moves],'mate':[1 if ev[x][3]=='mate' else 0 for x in moves],
             'lg':[[round(float(lg[r,k]),3) for k in keep] for r in range(len(ELOS))]}
        f.write(json.dumps(rec)+'\n')
        done=i+1
print(done,len(pos))
