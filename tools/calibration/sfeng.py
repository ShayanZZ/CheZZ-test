import subprocess, chess, glob, math
SF=glob.glob('stockfish/stockfish-ubuntu*')[0]
class SFE:
    def __init__(s,hash_mb=64):
        s.p=subprocess.Popen([SF],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
        s.send('uci'); s.wait('uciok'); s.send(f'setoption name Hash value {hash_mb}'); s.send('isready'); s.wait('readyok')
        s.mpv=1
    def send(s,c): s.p.stdin.write(c+'\n')
    def wait(s,tok):
        lines=[]
        for l in s.p.stdout:
            lines.append(l)
            if l.startswith(tok): return lines
    def search(s,fen,go,multipv=1,searchmoves=None):
        if multipv!=s.mpv: s.send(f'setoption name MultiPV value {multipv}'); s.mpv=multipv
        s.send(f'position fen {fen}')
        s.send(go+(' searchmoves '+' '.join(searchmoves) if searchmoves else ''))
        out={}
        for l in s.wait('bestmove'):
            if l.startswith('info') and ' pv ' in l and ' score ' in l and 'bound' not in l:
                t=l.split()
                k=int(t[t.index('multipv')+1]) if 'multipv' in t else 1
                i=t.index('score'); kind,v=t[i+1],int(t[i+2])
                pv=t[t.index('pv')+1:]
                out[k]=(kind,v,pv)
        return [out[k] for k in sorted(out)]
def cp_of(kind,v):
    if kind=='cp': return max(-1000,min(1000,v))
    if v==0: return -1000
    return (1 if v>0 else -1)*(1000-min(abs(v),50)*5)
def win_of(kind,v):
    if kind=='mate': return 100.0 if v>0 else 0.0
    cp=max(-1000,min(1000,v))
    return 50+50*(2/(1+math.exp(-0.00368208*cp))-1)
