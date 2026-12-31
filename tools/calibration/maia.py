import numpy as np, onnxruntime as ort, chess
PC={chess.PAWN:0,chess.KNIGHT:1,chess.BISHOP:2,chess.ROOK:3,chess.QUEEN:4,chess.KING:5}
PR={chess.QUEEN:0,chess.ROOK:1,chess.BISHOP:2,chess.KNIGHT:3}
def tokens(b):
    t=np.zeros((64,12),np.float32)
    bb=b if b.turn==chess.WHITE else b.mirror()
    for sq,p in bb.piece_map().items():
        t[sq, PC[p.piece_type]+(0 if p.color==chess.WHITE else 6)]=1
    return t
def index(m,turn):
    f,to=m.from_square,m.to_square
    if turn==chess.BLACK: f^=56; to^=56
    if m.promotion is None: return f*64+to
    return 4096+chess.square_file(f)*32+chess.square_file(to)*4+PR[m.promotion]
class Maia:
    def __init__(s,path='../../packages/engine/models/maia3-5m.fp16.onnx'):
        o=ort.SessionOptions(); o.graph_optimization_level=ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
        o.intra_op_num_threads=1
        s.s=ort.InferenceSession(path,o,providers=['CPUExecutionProvider'])
    def policy(s,board,elos):
        """probabilities over legal moves for each elo (rows)"""
        legal=list(board.legal_moves)
        idx=[index(m,board.turn) for m in legal]
        n=len(elos)
        x=np.repeat(tokens(board)[None],n,0)
        e=np.array(elos,np.float32)
        ins=s.s.get_inputs()
        feed={}
        width=ins[0].shape[2]
        t=x if width==12 else np.concatenate([np.tile(x,(1,1,8)),np.zeros((n,64,1),np.float32)],2)
        feed[ins[0].name]=t
        for i in ins[1:3]:
            feed[i.name]=e.astype(np.int64) if 'int64' in i.type else e
        lg=s.s.run([s.s.get_outputs()[0].name],feed)[0]
        lg=lg[:,idx].astype(np.float64)
        lg-=lg.max(1,keepdims=True)
        p=np.exp(lg); p/=p.sum(1,keepdims=True)
        return legal,p
