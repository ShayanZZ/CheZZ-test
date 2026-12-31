from games import *
import os
PAIRS=[(650,900),(900,1100),(1100,1300),(1300,1500),(1500,1700),(1700,1900),(1900,2100),(2100,2300),(2300,2600),(2600,2900)]
N=40
done={}
if os.path.exists('ladder.jsonl'):
    for l in open('ladder.jsonl'):
        r=json.loads(l); done[(r['lo'],r['hi'],r['g'])]=r
start=time.time(); budget=float(sys.argv[1])
with open('ladder.jsonl','a') as f:
    for g in range(N):
        for lo,hi in PAIRS:
            if (lo,hi,g) in done: continue
            if time.time()-start>budget: raise SystemExit
            rng=np.random.default_rng([lo,hi,g])
            white_hi=g%2==0
            res,why=game(hi if white_hi else lo, lo if white_hi else hi, rng)
            r={'lo':lo,'hi':hi,'g':g,'hi_score':res if white_hi else 1-res,'why':why}
            done[(lo,hi,g)]=r; f.write(json.dumps(r)+'\n'); f.flush()
