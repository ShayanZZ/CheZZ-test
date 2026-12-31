import json, collections
d=collections.defaultdict(list)
for l in open('ladder.jsonl'):
    r=json.loads(l); d[(r['lo'],r['hi'])].append(r['hi_score'])
for (lo,hi),s in sorted(d.items()):
    sc=sum(s)/len(s); exp=1/(1+10**((lo-hi)/400))
    print(f'{hi} v {lo}: {sc:.2f} over {len(s)} (rating gap predicts {exp:.2f})')
