import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Chess, Move } from 'chess.js';
import { Check, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Copy, Crown, RotateCcw, SlidersHorizontal, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ChessSound, getSoundEnabled, getSoundVolume, playChessSound } from '@/lib/sound';

export const pieceGlyph: Record<string, string> = { p: '♟', r: '♜', n: '♞', b: '♝', q: '♛', k: '♚' };
const pieceMaterial: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export const TIME_CONTROLS = [
  { id: 'none', label: 'Untimed', initialMs: 0, incrementMs: 0 },
  { id: '3+2', label: '3 + 2', initialMs: 180_000, incrementMs: 2_000 },
  { id: '5+0', label: '5 min', initialMs: 300_000, incrementMs: 0 },
  { id: '10+0', label: '10 min', initialMs: 600_000, incrementMs: 0 },
] as const;

/** Formats remaining milliseconds as MM:SS (with tenths under 10 seconds). */
export function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped < 10_000) {
    const secs = Math.floor(clamped / 100) / 10;
    return `0:${secs < 10 ? '0' : ''}${secs.toFixed(1)}`;
  }
  const totalSecs = Math.ceil(clamped / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/** Returns net material lead (> 0) for the given color on the current board. */
export function materialAdvantage(game: Chess, color: 'w' | 'b'): number {
  let w = 0;
  let b = 0;
  for (const row of game.board()) {
    for (const p of row) {
      if (!p) continue;
      if (p.color === 'w') w += pieceMaterial[p.type] || 0;
      else b += pieceMaterial[p.type] || 0;
    }
  }
  return Math.max(0, color === 'w' ? w - b : b - w);
}

/** Replays a SAN move list up to the requested ply (null = live position). */
export function replayAtPly(moves: string[], ply: number | null): Chess {
  const target = ply === null ? moves.length : Math.max(0, Math.min(moves.length, ply));
  const g = new Chess();
  for (let i = 0; i < target; i++) g.move(moves[i]);
  return g;
}

/** Formats the opponent pieces captured by the given side in capture order. */
export function capturedPieces(history: Move[], color: 'w' | 'b') {
  return history
    .filter((m) => m.color === color && m.captured)
    .map((m) => pieceGlyph[m.captured!])
    .join(' ');
}

/** Maps the current board position after a move to the appropriate sound effect. */
export function moveSoundKind(game: Chess, captured: boolean): ChessSound {
  if (game.isCheckmate()) return 'checkmate';
  if (game.isDraw()) return 'draw';
  if (game.isCheck()) return 'check';
  return captured ? 'capture' : 'move';
}

export function ResultDialog({
  open,
  onOpenChange,
  title,
  description,
  score,
  drawn = false,
  primaryLabel,
  onPrimary,
  rematchLabel,
  onRematch,
  onCopyPgn,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  score: string | null | undefined;
  drawn?: boolean;
  primaryLabel: string;
  onPrimary: () => void;
  rematchLabel?: string;
  onRematch?: () => void;
  onCopyPgn?: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="result-dialog">
        <div className="result-trophy">{drawn ? <Crown size={40} /> : <Trophy size={40} />}</div>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <div className="result-score">{score}</div>
        <div className="dialog-actions">
          <button className="secondary" onClick={() => onOpenChange(false)}>
            Review board
          </button>
          {onCopyPgn && (
            <button className="secondary" onClick={onCopyPgn}>
              <Copy size={15} />
              Copy PGN
            </button>
          )}
          {onRematch && rematchLabel && (
            <button className="secondary" onClick={onRematch}>
              <RotateCcw size={15} />
              {rematchLabel}
            </button>
          )}
          <button className="primary" onClick={onPrimary}>
            {primaryLabel}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Animated sound level control with Low/High presets and mute toggle. */
export function VolumeControl({
  sound,
  volume,
  onSoundChange,
  onVolumeChange,
  showPreview = false,
}: {
  sound: boolean;
  volume: number;
  onSoundChange: (enabled: boolean) => void;
  onVolumeChange: (volume: number) => void;
  showPreview?: boolean;
}) {
  const [adjusting, setAdjusting] = useState(false);
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const effective = sound ? volume : 0;
  const bars = [20, 45, 70, 90];

  useEffect(() => () => clearTimeout(pulseTimer.current), []);

  function triggerPulse() {
    setAdjusting(true);
    clearTimeout(pulseTimer.current);
    pulseTimer.current = setTimeout(() => setAdjusting(false), 320);
  }

  function applyVolume(next: number, preview = false) {
    triggerPulse();
    if (next > 0 && !sound) onSoundChange(true);
    onVolumeChange(next);
    if (preview) playChessSound('move', { enabled: next > 0, volume: next });
  }

  return (
    <div className={`volume-control ${adjusting ? 'is-adjusting' : ''} ${effective === 0 ? 'is-muted' : ''}`}>
      <div className="volume-head">
        <button
          type="button"
          className="volume-mute"
          onClick={() => {
            triggerPulse();
            if (effective > 0) {
              onSoundChange(false);
            } else {
              const targetVolume = volume > 0 ? volume : 75;
              onSoundChange(true);
              if (volume <= 0) onVolumeChange(targetVolume);
              playChessSound('move', { enabled: true, volume: targetVolume });
            }
          }}
          aria-label={effective > 0 ? 'Mute game sound' : 'Unmute game sound'}
          title={effective > 0 ? 'Mute game sound' : 'Unmute game sound'}
        >
          {effective > 0 ? <Volume2 size={17} /> : <VolumeX size={17} />}
        </button>
        <div className="volume-bars" aria-hidden="true">
          {bars.map((threshold, idx) => (
            <span
              key={threshold}
              className={effective >= threshold ? 'lit' : ''}
              style={{ '--bar-h': `${42 + idx * 18}%` } as React.CSSProperties}
            />
          ))}
        </div>
        <span className="volume-value">{effective === 0 ? 'Muted' : effective <= 35 ? `Low · ${effective}%` : effective >= 80 ? `High · ${effective}%` : `${effective}%`}</span>
      </div>
      <div className="volume-track-wrap">
        <input
          type="range"
          min={0}
          max={100}
          value={effective}
          aria-label="Sound volume"
          className="volume-slider"
          style={{ '--vol': `${effective}%` } as React.CSSProperties}
          onChange={(e) => applyVolume(Number(e.target.value), false)}
          onPointerUp={() => {
            if (getSoundEnabled() && getSoundVolume() > 0) {
              playChessSound('move', { enabled: true, volume: getSoundVolume() });
            }
          }}
          onKeyUp={() => {
            if (getSoundEnabled() && getSoundVolume() > 0) {
              playChessSound('move', { enabled: true, volume: getSoundVolume() });
            }
          }}
        />
        <div className="volume-fill" style={{ width: `${effective}%` }} aria-hidden="true" />
      </div>
      <div className="volume-presets">
        {[
          ['Mute', 0],
          ['Low', 25],
          ['Medium', 60],
          ['High', 100],
        ].map(([label, preset]) => (
          <button
            key={label}
            type="button"
            className={effective === preset ? 'active' : ''}
            onClick={() => {
              if (preset === 0) {
                triggerPulse();
                onSoundChange(false);
              } else {
                applyVolume(preset as number, true);
              }
            }}
          >
            {label}
          </button>
        ))}
        {showPreview && (
          <button
            type="button"
            className="preview-btn"
            disabled={effective === 0}
            onClick={() => playChessSound('capture', { enabled: effective > 0, volume: effective })}
          >
            Preview capture
          </button>
        )}
      </div>
    </div>
  );
}

/** Shared adjustments modal for both Practice and Online modes. */
export function SettingsDialog({
  open,
  onOpenChange,
  sound,
  volume,
  onSoundChange,
  onVolumeChange,
  flipped,
  onToggleFlip,
  showHints,
  onShowHintsChange,
  autoPromote,
  onAutoPromoteChange,
  onOpenGameSetup,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sound: boolean;
  volume: number;
  onSoundChange: (enabled: boolean) => void;
  onVolumeChange: (volume: number) => void;
  flipped: boolean;
  onToggleFlip: () => void;
  showHints: boolean;
  onShowHintsChange: (show: boolean) => void;
  autoPromote: boolean;
  onAutoPromoteChange: (auto: boolean) => void;
  onOpenGameSetup?: () => void;
}) {
  const [boardMode, setBoardMode] = useState<'2d' | '3d'>(() =>
    localStorage.getItem('board-mode') === '2d' ? '2d' : '3d',
  );

  useEffect(() => {
    if (open) {
      setBoardMode(localStorage.getItem('board-mode') === '2d' ? '2d' : '3d');
    }
  }, [open]);

  useEffect(() => {
    const sync = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      if (next === '2d' || next === '3d') setBoardMode(next);
    };
    window.addEventListener('nocturne:board-mode', sync);
    return () => window.removeEventListener('nocturne:board-mode', sync);
  }, []);

  function pickBoardMode(next: '2d' | '3d') {
    setBoardMode(next);
    localStorage.setItem('board-mode', next);
    window.dispatchEvent(new CustomEvent('nocturne:board-mode', { detail: next }));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="settings-dialog">
        <DialogTitle>Table settings</DialogTitle>
        <DialogDescription>Adjust sound, board view, and gameplay preferences.</DialogDescription>

        <fieldset className="settings-field">
          <legend>Sound & volume</legend>
          <VolumeControl
            sound={sound}
            volume={volume}
            onSoundChange={onSoundChange}
            onVolumeChange={onVolumeChange}
            showPreview
          />
        </fieldset>

        <fieldset className="settings-field">
          <legend>Board view</legend>
          <div className="settings-pills">
            {(['3d', '2d'] as const).map((view) => (
              <button
                key={view}
                type="button"
                className={`option ${boardMode === view ? 'checked' : ''}`}
                onClick={() => pickBoardMode(view)}
              >
                {view.toUpperCase()} board
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="settings-field">
          <legend>Board orientation</legend>
          <div className="settings-pills">
            <button
              type="button"
              className={`option ${!flipped ? 'checked' : ''}`}
              onClick={() => {
                if (flipped) onToggleFlip();
              }}
            >
              Standard
            </button>
            <button
              type="button"
              className={`option ${flipped ? 'checked' : ''}`}
              onClick={() => {
                if (!flipped) onToggleFlip();
              }}
            >
              Flipped
            </button>
          </div>
        </fieldset>

        <fieldset className="settings-field">
          <legend>Legal move hints</legend>
          <div className="settings-pills">
            <button
              type="button"
              className={`option ${showHints ? 'checked' : ''}`}
              onClick={() => onShowHintsChange(true)}
            >
              Show hints
            </button>
            <button
              type="button"
              className={`option ${!showHints ? 'checked' : ''}`}
              onClick={() => onShowHintsChange(false)}
            >
              Hide hints
            </button>
          </div>
        </fieldset>

        <fieldset className="settings-field">
          <legend>Pawn promotion</legend>
          <div className="settings-pills">
            <button
              type="button"
              className={`option ${!autoPromote ? 'checked' : ''}`}
              onClick={() => onAutoPromoteChange(false)}
            >
              Ask piece
            </button>
            <button
              type="button"
              className={`option ${autoPromote ? 'checked' : ''}`}
              onClick={() => onAutoPromoteChange(true)}
            >
              Auto-Queen
            </button>
          </div>
        </fieldset>

        <div className="dialog-actions">
          {onOpenGameSetup && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                onOpenChange(false);
                onOpenGameSetup();
              }}
            >
              <SlidersHorizontal size={15} />
              Mode & difficulty
            </button>
          )}
          <button type="button" className="primary" onClick={() => onOpenChange(false)}>
            Done
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MoveHistory({
  moves,
  activePly = null,
  onSelectPly,
  onCopyPgn,
  onCopyFen,
}: {
  moves: string[];
  activePly?: number | null;
  onSelectPly?: (ply: number | null) => void;
  onCopyPgn?: () => void;
  onCopyFen?: () => void;
}) {
  const scrollBox = useRef<HTMLDivElement>(null);
  const currentPly = activePly === null ? moves.length : activePly;
  const viewingHistory = activePly !== null && activePly < moves.length;

  useEffect(() => {
    if (activePly === null && moves.length > 0 && scrollBox.current) {
      scrollBox.current.scrollTop = scrollBox.current.scrollHeight;
    }
  }, [moves.length, activePly]);

  function jump(next: number) {
    if (!onSelectPly) return;
    if (next >= moves.length) onSelectPly(null);
    else onSelectPly(Math.max(0, next));
  }

  return (
    <section className="score-sheet" aria-label="Move history">
      <div className="score-heading">
        <h3>Move history</h3>
        <div className="score-meta">
          <span>{moves.length} plies</span>
          {moves.length > 0 && onCopyPgn && (
            <button type="button" className="mini-copy" title="Copy PGN" aria-label="Copy PGN" onClick={onCopyPgn}>
              PGN
            </button>
          )}
          {onCopyFen && (
            <button type="button" className="mini-copy" title="Copy FEN" aria-label="Copy FEN" onClick={onCopyFen}>
              FEN
            </button>
          )}
        </div>
      </div>
      {viewingHistory && onSelectPly && (
        <div className="replay-banner">
          <span>Viewing move {currentPly} / {moves.length}</span>
          <button type="button" onClick={() => onSelectPly(null)}>
            Live
          </button>
        </div>
      )}
      <div className="score-columns">
        <span>#</span>
        <span>White</span>
        <span>Black</span>
      </div>
      <div className="score-scroll" ref={scrollBox}>
        {moves.length ? (
          Array.from({ length: Math.ceil(moves.length / 2) }, (_, i) => {
            const wPly = i * 2 + 1;
            const bPly = i * 2 + 2;
            const wMove = moves[i * 2];
            const bMove = moves[i * 2 + 1];
            return (
              <div className="score-row" key={i}>
                <span>{i + 1}.</span>
                {onSelectPly ? (
                  <button
                    type="button"
                    className={`move-cell ${currentPly === wPly ? 'latest' : ''}`}
                    onClick={() => jump(wPly)}
                  >
                    {wMove}
                  </button>
                ) : (
                  <span className={i * 2 === moves.length - 1 ? 'latest' : ''}>{wMove}</span>
                )}
                {bMove ? (
                  onSelectPly ? (
                    <button
                      type="button"
                      className={`move-cell ${currentPly === bPly ? 'latest' : ''}`}
                      onClick={() => jump(bPly)}
                    >
                      {bMove}
                    </button>
                  ) : (
                    <span className={i * 2 + 1 === moves.length - 1 ? 'latest' : ''}>{bMove}</span>
                  )
                ) : (
                  <span>—</span>
                )}
              </div>
            );
          })
        ) : (
          <p className="score-empty">Your story starts with the first move.</p>
        )}
      </div>
      {moves.length > 0 && onSelectPly && (
        <div className="replay-controls" role="group" aria-label="Move navigation">
          <button type="button" title="First move" aria-label="First move" disabled={currentPly <= 0} onClick={() => jump(0)}>
            <ChevronsLeft size={16} />
          </button>
          <button type="button" title="Previous move" aria-label="Previous move" disabled={currentPly <= 0} onClick={() => jump(currentPly - 1)}>
            <ChevronLeft size={16} />
          </button>
          <button type="button" title="Next move" aria-label="Next move" disabled={currentPly >= moves.length} onClick={() => jump(currentPly + 1)}>
            <ChevronRight size={16} />
          </button>
          <button type="button" title="Latest move" aria-label="Latest move" disabled={currentPly >= moves.length} onClick={() => onSelectPly(null)}>
            <ChevronsRight size={16} />
          </button>
        </div>
      )}
    </section>
  );
}

export function Toast({message,onClose}:{message:string;onClose:()=>void}) {
  useEffect(()=>{if(!message)return;const timer=setTimeout(onClose,5000);return()=>clearTimeout(timer);},[message,onClose]);
  return message?createPortal(<div className="club-toast" role="status"><Check size={18}/><span>{message}</span><button aria-label="Dismiss message" onClick={onClose}><X size={16}/></button></div>,document.fullscreenElement||document.body):null;
}

export function resultReason(game:Chess) {
  return game.isCheckmate()?'Checkmate':game.isStalemate()?'Stalemate':game.isThreefoldRepetition()?'Threefold repetition':game.isInsufficientMaterial()?'Insufficient material':game.isDrawByFiftyMoves()?'Fifty-move rule':'Draw';
}
