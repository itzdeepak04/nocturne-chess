import { Chess } from 'chess.js';

const value = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 0 };

function evaluate(g) {
  let score = 0;
  let nonKingMaterial = 0;
  const kings = [];

  for (const row of g.board()) {
    for (const p of row) {
      if (!p) continue;
      const f = p.square.charCodeAt(0) - 97;
      const r = Number(p.square[1]) - 1;
      const center = 7 - (Math.abs(f - 3.5) + Math.abs(r - 3.5));
      const advance = p.color === 'w' ? r : 7 - r;

      if (p.type === 'k') {
        kings.push({ color: p.color, center });
        continue;
      }

      nonKingMaterial += value[p.type];
      const passedBonus = p.type === 'p' && advance >= 5 ? (advance - 4) * 28 : 0;
      const position =
        p.type === 'p'
          ? advance * 8 + center * 3 + passedBonus
          : ['n', 'b'].includes(p.type)
            ? center * 12
            : center * 2;
      score += (p.color === 'w' ? 1 : -1) * (value[p.type] + position);
    }
  }

  // Blend middlegame king safety into endgame king centralization as material drops.
  const endgameWeight = Math.max(0, Math.min(1, 1 - nonKingMaterial / 3600));
  for (const k of kings) {
    const kingScore = k.center * (-4 * (1 - endgameWeight) + 10 * endgameWeight);
    score += (k.color === 'w' ? 1 : -1) * kingScore;
  }

  if (g.isCheck()) {
    score += g.turn() === 'w' ? -25 : 25;
  }

  return score * (g.turn() === 'w' ? 1 : -1);
}

function ordered(g, pvMove = null) {
  return g.moves({ verbose: true }).sort((a, b) => {
    if (pvMove) {
      if (a.from === pvMove.from && a.to === pvMove.to && a.promotion === pvMove.promotion) return -1;
      if (b.from === pvMove.from && b.to === pvMove.to && b.promotion === pvMove.promotion) return 1;
    }
    const scoreA = (value[a.captured] || 0) * 10 + (a.promotion ? 900 : 0) - (value[a.piece] || 0);
    const scoreB = (value[b.captured] || 0) * 10 + (b.promotion ? 900 : 0) - (value[b.piece] || 0);
    return scoreB - scoreA;
  });
}

export function chooseMove(fen, level = 'medium', budget = 1100) {
  const g = new Chess(fen);
  let moves = ordered(g);
  if (g.isGameOver() || !moves.length) return null;

  if (level === 'easy' && Math.random() < 0.4) {
    const m = moves[Math.floor(Math.random() * moves.length)];
    return { from: m.from, to: m.to, promotion: m.promotion };
  }

  const deadline = Date.now() + budget;
  let nodes = 0;
  const timeout = Symbol('timeout');

  function search(depth, alpha, beta, ply) {
    if (++nodes % 64 === 0 && Date.now() > deadline) throw timeout;
    if (g.isCheckmate()) return -100000 + ply;
    if (g.isDraw()) {
      // Discourage drawing by repetition when significantly ahead in material.
      const staticEval = evaluate(g);
      return staticEval > 80 ? -45 : staticEval < -80 ? 45 : 0;
    }
    if (depth <= 0) return evaluate(g);

    let best = -Infinity;
    for (const m of ordered(g)) {
      g.move(m);
      let score;
      try {
        score = -search(depth - 1, -beta, -alpha, ply + 1);
      } finally {
        g.undo();
      }
      best = Math.max(best, score);
      alpha = Math.max(alpha, score);
      if (alpha >= beta) break;
    }
    return best;
  }

  let best = moves[0];
  const max = level === 'easy' ? 1 : level === 'hard' ? 4 : 2;
  for (let depth = 1; depth <= max; depth++) {
    moves = ordered(g, best);
    let candidate = best;
    let score = -Infinity;
    try {
      for (const m of moves) {
        if (Date.now() > deadline) throw timeout;
        g.move(m);
        let s;
        try {
          s = -search(depth - 1, -Infinity, -score, 1);
        } finally {
          g.undo();
        }
        if (s > score) {
          score = s;
          candidate = m;
        }
      }
      best = candidate;
    } catch (e) {
      if (e !== timeout) throw e;
      break;
    }
  }

  return { from: best.from, to: best.to, promotion: best.promotion };
}
