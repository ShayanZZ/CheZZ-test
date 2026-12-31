# Sample positions from rated human games, by the mover's Lichess rating.
import csv, random, chess, json
rows=list(csv.DictReader(open('lichess20k.csv')))
CENTRES=[900,1100,1300,1500,1700,1900,2100,2300]
random.seed(42)
pool={c:[] for c in CENTRES}
for r in rows:
    if r['rated']!='TRUE': continue
    base,inc=map(int,r['time_increment'].split('+'))
    if base*60+40*inc<480: continue
    moves=r['moves'].split()
    for side,off in (('white',0),('black',1)):
        elo=int(r[side+'_rating'])
        if elo==1500: continue   # provisional accounts sit exactly on 1500
        c=min(CENTRES,key=lambda x:abs(x-elo))
        if abs(c-elo)>100: continue
        plies=[i for i in range(6,len(moves)) if i%2==off]
        if not plies: continue
        for i in random.sample(plies,min(3,len(plies))):
            pool[c].append((r['game_id'],moves[:i+1],elo))
out=[]
for c in CENTRES:
    random.shuffle(pool[c])
    print(c,len(pool[c]))
    for gid,mv,elo in pool[c][:1300]:
        b=chess.Board()
        for s in mv[:-1]: b.push_san(s)
        played=b.parse_san(mv[-1]).uci()
        out.append({'bucket':c,'elo':elo,'fen':b.fen(),'played':played,'ply':len(mv)-1,'hist':[m.uci() for m in b.move_stack]})
random.shuffle(out)
json.dump(out,open('positions.json','w'))
print(len(out))
