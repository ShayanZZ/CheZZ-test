# Opponent calibration (Maia-3)

Fits the opponent's settings per rating against real rated games. Needs Python 3.12
(`pip install onnxruntime chess numpy`), an official Stockfish binary unpacked to `./stockfish/`
(release `sf_18`), and the game sample saved as `lichess20k.csv`:
<https://raw.githubusercontent.com/rfordatascience/tidytuesday/main/data/2024/2024-10-01/chess.csv>

Run from this folder: `sample.py` (positions), `collect.py <seconds>` (repeat until done, about 1 h on one
core; writes `evals.jsonl`), `fit.py` (imported by the fitting one-offs), `ladder.py <seconds>` + `report.py`
(games between neighbouring levels).

## Fitted settings (Lichess rapid scale)

`elo` = rating given to Maia-3 (self and opponent), `T` = sampling temperature, `strict` = 1/tau, the
weight of a move's Stockfish win-percentage loss (0 = Stockfish not used). Linear between rows.

| Lichess | elo                      | T    | strict |
| ------- | ------------------------ | ---- | ------ |
| 650     | 500                      | 1.0  | 0      |
| 900     | 700                      | 1.0  | 0      |
| 1100    | 850                      | 0.95 | 0      |
| 1300    | 1200                     | 1.0  | 0      |
| 1500    | 1600                     | 1.0  | 0      |
| 1700    | 2000                     | 1.0  | 0      |
| 1900    | 2300                     | 0.9  | 0      |
| 2100    | 2500                     | 0.85 | 1/60   |
| 2300    | 2600                     | 0.9  | 1/14   |
| 2600    | 2600                     | 0.9  | 1/9    |
| 2900    | 2600                     | 0.8  | 1/4    |
| 3100    | 2600                     | 0.7  | 1/2    |
| 3200    | Stockfish without limits |      |        |

With `strict` > 0 the candidates are Maia's 8 likeliest moves plus Stockfish's best (depth 10).
When the model's win chance is above 0.7, a move that repeats a position is weighted by 0.1.

## Chess.com rapid to Lichess rapid

From the ChessGoals comparison of July 2026 (from 815 up); **below 815 is an extrapolation**:
100:650, 250:830, 500:1060, 815:1290, 1085:1490, 1255:1615, 1500:1795, 1800:2015, 1995:2165,
2110:2260, 2260:2400, 2430:2615, 2800:2900, 3000:3100, 3200:3200.

## Model

`packages/engine/models/maia3-5m.fp16.onnx`: Maia-3 5M (CSSLab, AGPL-3.0), third-party ONNX conversion
(bqrio/maia3-onnx, taken from github.com/BastiQ/chessoracle-maia), sha256
`ca22fc3031975932e693f9758149302efc177749165443ed52de828add8864fa`. Its top move agreed with an independent
conversion (inprealpha/OpenChessCoach) in 297 of 299 random positions.
