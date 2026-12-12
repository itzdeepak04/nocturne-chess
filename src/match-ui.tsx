import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Chess, Move } from 'chess.js';
import { Check, Crown, SlidersHorizontal, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ChessSound, getSoundEnabled, getSoundVolume, playChessSound } from './sound';

export const pieceGlyph: Record<string, string> = { p: '♟', r: '♜', n: '♞', b: '♝', q: '♛', k: '♚' };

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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  score: string | null | undefined;
  drawn?: boolean;
  primaryLabel: string;
  onPrimary: () => void;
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

export function MoveHistory({moves}:{moves:string[]}) {
  const end=useRef<HTMLDivElement>(null);
  useEffect(()=>{end.current?.scrollIntoView({block:'nearest'});},[moves.length]);
  return <section className="score-sheet" aria-label="Move history"><div className="score-heading"><h3>Move history</h3><span>{moves.length} plies</span></div><div className="score-columns"><span>#</span><span>White</span><span>Black</span></div><div className="score-scroll">{moves.length?Array.from({length:Math.ceil(moves.length/2)},(_,i)=><div className="score-row" key={i}><span>{i+1}.</span><span className={i*2===moves.length-1?'latest':''}>{moves[i*2]}</span><span className={i*2+1===moves.length-1?'latest':''}>{moves[i*2+1]||'—'}</span></div>):<p className="score-empty">Your story starts with the first move.</p>}<div ref={end}/></div></section>;
}

export function Toast({message,onClose}:{message:string;onClose:()=>void}) {
  useEffect(()=>{if(!message)return;const timer=setTimeout(onClose,5000);return()=>clearTimeout(timer);},[message,onClose]);
  return message?createPortal(<div className="club-toast" role="status"><Check size={18}/><span>{message}</span><button aria-label="Dismiss message" onClick={onClose}><X size={16}/></button></div>,document.fullscreenElement||document.body):null;
}

export function resultReason(game:Chess) {
  return game.isCheckmate()?'Checkmate':game.isStalemate()?'Stalemate':game.isThreefoldRepetition()?'Threefold repetition':game.isInsufficientMaterial()?'Insufficient material':game.isDrawByFiftyMoves()?'Fifty-move rule':'Draw';
}
