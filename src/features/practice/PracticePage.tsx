'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { Volume2, VolumeX, RotateCcw, RefreshCw, FlipVertical2, Crown, Maximize2, Minimize2, Settings, Flag } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import Board from '@/components/chess/Board';
import {enterFullscreen,exitFullscreen} from '@/lib/fullscreen';
import ChessWorker from '@/engine/chess.worker?worker';
import { chooseMove } from '@/engine/engine.mjs';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { MoveHistory, ResultDialog, SettingsDialog, TIME_CONTROLS, VolumeControl, capturedPieces, formatClock, materialAdvantage, moveSoundKind, pieceGlyph, replayAtPly, resultReason } from '@/components/chess/MatchUi';
import { getSoundEnabled, getSoundVolume, playChessSound, setSoundEnabled, setSoundVolume } from '@/lib/sound';
import { setGameInProgress } from '@/lib/pwa';
const names: Record<string,string>={p:'Pawn',r:'Rook',n:'Knight',b:'Bishop',q:'Queen',k:'King'};
type TimeControlId = (typeof TIME_CONTROLS)[number]['id'];
export default function Home(){
 const game=useRef(new Chess()); const [fen,setFen]=useState(game.current.fen());const [selected,setSelected]=useState<Square|null>(null);const [sound,setSound]=useState(getSoundEnabled);const [volume,setVolume]=useState(getSoundVolume);const [flipped,setFlipped]=useState(false);const [view,setView]=useState(0);const [promotion,setPromotion]=useState<{from:Square,to:Square}|null>(null);const [reset,setReset]=useState(false);const [settingsOpen,setSettingsOpen]=useState(false);const [showHints,setShowHints]=useState(()=>localStorage.getItem('nocturne_hints')!=='off');const [autoPromote,setAutoPromote]=useState(()=>localStorage.getItem('nocturne_autopromote')==='queen');const [resultOpen,setResultOpen]=useState(false);const [notice,setNotice]=useState('Select a piece to see its legal moves.');const boardWrap=useRef<HTMLDivElement>(null);const [boardFullscreen,setBoardFullscreen]=useState(false);
 const [mode,setMode]=useState('computer');const [human,setHuman]=useState('w');const [difficulty,setDifficulty]=useState('medium');const [timeControlId,setTimeControlId]=useState<TimeControlId>('none');const [draftMode,setDraftMode]=useState('computer');const [draftHuman,setDraftHuman]=useState('w');const [draftDifficulty,setDraftDifficulty]=useState('medium');const [draftTimeControl,setDraftTimeControl]=useState<TimeControlId>('none');const [retry,setRetry]=useState(0);const [aiError,setAiError]=useState(false);
 const [viewPly,setViewPly]=useState<number|null>(null);const [clocks,setClocks]=useState({w:0,b:0});const [timeoutWinner,setTimeoutWinner]=useState<'w'|'b'|null>(null);const [resignedBy,setResignedBy]=useState<'w'|'b'|null>(null);
 const settings=useRef({mode,human,sound,volume,timeControlId});settings.current={mode,human,sound,volume,timeControlId};
 const g=game.current;const history=g.history({verbose:true});const sanMoves=useMemo(()=>history.map(m=>m.san),[fen]);
 const viewingHistory=viewPly!==null&&viewPly<history.length;
 const displayGame=useMemo(()=>(viewingHistory?replayAtPly(sanMoves,viewPly):g),[fen,viewPly]);
 const displayHistory=displayGame.history({verbose:true});
 const last=displayHistory.at(-1);
 const legal=!viewingHistory&&selected?g.moves({square:selected,verbose:true}).map(m=>m.to):[];
 const finished=g.isGameOver()||!!timeoutWinner||!!resignedBy;
 useEffect(()=>{setGameInProgress(history.length>0&&!finished);return()=>setGameInProgress(false);},[history.length,finished]);
 const activeTC=TIME_CONTROLS.find(t=>t.id===timeControlId)!;
 function updateSound(next:boolean){setSound(next);setSoundEnabled(next);if(next&&volume<=0){const restored=setSoundVolume(75);setVolume(restored);}}
 function updateVolume(next:number){const saved=setSoundVolume(next);setVolume(saved);if(saved>0&&!sound)setSound(true);}
 function updateHints(next:boolean){setShowHints(next);localStorage.setItem('nocturne_hints',next?'on':'off');}
 function updateAutoPromote(next:boolean){setAutoPromote(next);localStorage.setItem('nocturne_autopromote',next?'queen':'ask');}
 function copyText(text:string,labelText:string){void navigator.clipboard.writeText(text).then(()=>setNotice(`${labelText} copied to clipboard.`)).catch(()=>{});}
 function move(from:Square,to:Square,p='q',computer=false){if(g.isGameOver()||timeoutWinner||resignedBy)return {error:'The game is over.'};if(!computer&&settings.current.mode==='computer'&&g.turn()!==settings.current.human)return {error:'Wait for the computer to move.'};try{const hadMoves=g.history().length>=1;const m=g.move({from,to,promotion:p});const tc=TIME_CONTROLS.find(t=>t.id===settings.current.timeControlId);if(tc&&tc.initialMs>0&&hadMoves&&tc.incrementMs>0){setClocks(c=>({...c,[m.color]:c[m.color]+tc.incrementMs}));}setViewPly(null);setFen(g.fen());setSelected(null);setPromotion(null);setNotice(`${names[m.piece]} ${from} → ${to}${m.captured?' · '+names[m.captured]+' captured':''}`);const kind=moveSoundKind(g,!!m.captured);const castle=m.flags.includes('k')||m.flags.includes('q');const won=!g.isCheckmate()||settings.current.mode!=='computer'||m.color===settings.current.human;playChessSound(kind,{enabled:settings.current.sound,volume:settings.current.volume,capture:!!m.captured,castle,won});if(g.isGameOver())setResultOpen(true);return {san:m.san,fen:g.fen()};}catch{return {error:'That move is not legal.'};}}
 function tryMove(from:Square,to:Square){if(finished||(mode==='computer'&&g.turn()!==human))return;if(viewingHistory){setViewPly(null);return;}if(g.moves({square:from,verbose:true}).some(m=>m.to===to)){if(g.get(from)?.type==='p'&&(to[1]==='8'||to[1]==='1')&&!autoPromote)setPromotion({from,to});else move(from,to);return;}setSelected(null);}
 function pick(s:Square){if(finished||promotion||(mode==='computer'&&g.turn()!==human))return;if(viewingHistory){setViewPly(null);return;}if(selected&&legal.includes(s)){tryMove(selected,s);return;}if(g.get(s)?.color===g.turn())setSelected(s===selected?null:s);else setSelected(null);}
 useEffect(()=>{const context=(document as any).modelContext;if(!context?.registerTool)return;const life=new AbortController();const tools=[{name:'read_chess_position',description:'Read the current chess position and legal moves.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true},execute:()=>({fen:g.fen(),legalMoves:g.moves(),history:g.history()})},{name:'make_chess_move',description:'Play a legal chess move on the visible board.',inputSchema:{type:'object',properties:{from:{type:'string'},to:{type:'string'},promotion:{type:'string',enum:['q','r','b','n']}},required:['from','to'],additionalProperties:false},execute:(i:any)=>{if(g.isGameOver())return {error:'The game is over.'};if(!/^[a-h][1-8]$/.test(i.from)||!/^[a-h][1-8]$/.test(i.to))return {error:'Invalid square.'};return move(i.from,i.to,i.promotion||'q');}}];tools.forEach(t=>{try{Promise.resolve(context.registerTool(t,{signal:life.signal})).catch(()=>{});}catch{}});return()=>life.abort();},[sound]);
 useEffect(()=>{const onChange=()=>{if(!document.fullscreenElement)setBoardFullscreen(false);};document.addEventListener('fullscreenchange',onChange);return()=>document.removeEventListener('fullscreenchange',onChange);},[]);
 useEffect(()=>{document.body.classList.toggle('board-fullscreen-open',boardFullscreen);return()=>document.body.classList.remove('board-fullscreen-open');},[boardFullscreen]);
 async function toggleBoardFullscreen(){if(boardFullscreen){await exitFullscreen();setBoardFullscreen(false);return;}setBoardFullscreen(true);await enterFullscreen(boardWrap.current);}
 useEffect(()=>{
  if(timeControlId==='none'||history.length<1||finished)return;
  let lastTick=Date.now();
  const id=setInterval(()=>{
   const now=Date.now();const dt=now-lastTick;lastTick=now;
   const side=g.turn();
   setClocks(prev=>{
    const next=Math.max(0,prev[side]-dt);
    if(next===0){
     const winSide=side==='w'?'b':'w';
     setTimeout(()=>{setTimeoutWinner(winSide);playChessSound('checkmate',{enabled:settings.current.sound,volume:settings.current.volume,won:settings.current.mode!=='computer'||winSide===settings.current.human,skipImpact:true});setResultOpen(true);},0);
    }
    return {...prev,[side]:next};
   });
  },250);
  return()=>clearInterval(id);
 },[timeControlId,fen,finished]);
 const computerTurn=mode==='computer'&&g.turn()!==human&&!finished;
 useEffect(()=>{
  if(!computerTurn||reset)return;
  let cancelled=false,finishedMove=false,worker:Worker|undefined,watchdog:ReturnType<typeof setTimeout>|undefined;
  setAiError(false);const startFen=g.fen();
  const active=()=>!cancelled&&!finishedMove&&g.fen()===startFen;
  const finish=(m:{from:Square;to:Square;promotion?:string}|null)=>{
   if(!active())return;
   finishedMove=true;clearTimeout(watchdog);worker?.terminate();
   if(!m){setAiError(true);return;}
   const result=move(m.from,m.to,m.promotion||'q',true);if('error' in result)setAiError(true);
  };
  const fallback=()=>{if(!active())return;clearTimeout(watchdog);worker?.terminate();try{finish(chooseMove(startFen,'easy',25));}catch{const legalMove=g.moves({verbose:true})[0];finish(legalMove||null);}};
  const timer=setTimeout(()=>{try{
   worker=new ChessWorker();worker.onmessage=(event)=>{if(!active())return;if(event.data.move)finish(event.data.move);else fallback();};
   worker.onerror=(event)=>{event.preventDefault();fallback();};worker.onmessageerror=fallback;
   watchdog=setTimeout(fallback,4500);worker.postMessage({fen:startFen,difficulty});
  }catch{fallback();}},350);
  return()=>{cancelled=true;clearTimeout(timer);clearTimeout(watchdog);worker?.terminate();};
 },[fen,mode,human,difficulty,reset,retry,timeoutWinner,resignedBy]);
 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{
   const tag=(e.target as HTMLElement)?.tagName;
   if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||reset||settingsOpen||resultOpen||promotion)return;
   if(e.key==='ArrowLeft'){e.preventDefault();setViewPly(p=>Math.max(0,(p===null?sanMoves.length:p)-1));}
   else if(e.key==='ArrowRight'){e.preventDefault();setViewPly(p=>{if(p===null)return null;const n=p+1;return n>=sanMoves.length?null:n;});}
   else if(e.key==='f'||e.key==='F'){setFlipped(v=>!v);}
   else if(e.key==='m'||e.key==='M'){updateSound(!(sound&&volume>0));}
   else if(e.key==='Escape'){setSelected(null);setViewPly(null);}
  };
  window.addEventListener('keydown',onKey);
  return()=>window.removeEventListener('keydown',onKey);
 },[sanMoves.length,reset,settingsOpen,resultOpen,promotion,sound,volume]);
 function undo(){if(timeoutWinner||resignedBy)return;g.undo();if(mode==='computer'&&g.turn()!==human&&g.history().length)g.undo();setViewPly(null);setFen(g.fen());setSelected(null);setPromotion(null);setResultOpen(false);setAiError(false);setNotice('Your last turn was undone.');}
 function openSettings(){setDraftMode(mode);setDraftHuman(human);setDraftDifficulty(difficulty);setDraftTimeControl(timeControlId);setReset(true);}
 function newGame(){const tc=TIME_CONTROLS.find(t=>t.id===draftTimeControl)!;g.reset();setMode(draftMode);setHuman(draftHuman);setDifficulty(draftDifficulty);setTimeControlId(draftTimeControl);setClocks({w:tc.initialMs,b:tc.initialMs});setTimeoutWinner(null);setResignedBy(null);setViewPly(null);setFlipped(draftMode==='computer'&&draftHuman==='b');setFen(g.fen());setSelected(null);setPromotion(null);setReset(false);setResultOpen(false);setAiError(false);setNotice(draftMode==='computer'?'You play '+(draftHuman==='w'?'White. Your move.':'Black. The computer opens.'):'A fresh board. White moves first.');}
 function resign(){if(finished||!history.length)return;const loser=mode==='computer'?human as 'w'|'b':g.turn();setResignedBy(loser);playChessSound('checkmate',{enabled:sound,volume,won:false,skipImpact:true});setResultOpen(true);}
 function label(color:string){return mode==='computer'?(human===color?'You':'Computer'):(color==='w'?'Player 01':'Player 02');}
 const turn=g.turn()==='w'?'White':'Black';
 const status=timeoutWinner?`${timeoutWinner==='w'?'White':'Black'} wins on time`:resignedBy?`${resignedBy==='w'?'Black':'White'} wins by resignation`:g.isCheckmate()?`${turn==='White'?'Black':'White'} wins by checkmate`:g.isStalemate()?'Draw by stalemate':g.isThreefoldRepetition()?'Draw by repetition':g.isInsufficientMaterial()?'Draw · insufficient material':g.isDraw()?'Game drawn':computerTurn?(aiError?'Computer paused':'Computer thinking…'):`${turn} to move`;
 const gameOver=finished;
 const gameDrawn=gameOver&&!g.isCheckmate()&&!timeoutWinner&&!resignedBy;
 const winnerColor:'w'|'b'=timeoutWinner?timeoutWinner:resignedBy?(resignedBy==='w'?'b':'w'):(g.turn()==='w'?'b':'w');
 const winnerSide=winnerColor==='w'?'White':'Black';
 const winnerName=mode==='computer'?(winnerColor===human?'You':'Computer'):winnerSide;
 const winReasonText=timeoutWinner?'Flag fall':resignedBy?'Resignation':resultReason(g);
 const resultTitle=gameDrawn?'A well-played draw.':`${winnerSide} wins!`;
 const resultDescription=gameDrawn?`${resultReason(g)}. Both players share the result.`:`${winReasonText}. ${winnerName} won the match.`;
 const resultScore=gameDrawn?'1/2-1/2':winnerColor==='w'?'1-0':'0-1';
 function captured(color:'w'|'b'){return capturedPieces(displayHistory,color);}
 const bAdv=materialAdvantage(displayGame,'b'),wAdv=materialAdvantage(displayGame,'w');
 const soundActive=sound&&volume>0;
 return <main><header><a className="brand" href="/" aria-label="Nocturne Chess home"><Crown size={30}/><span>NOCTURNE<span className="brand-sub">CHESS CLUB</span></span></a><div className="header-note">A little quiet. A better move.</div><div className="header-actions">{!boardFullscreen&&<button className="icon-btn" onClick={()=>setSettingsOpen(true)} aria-label="Settings" title="Settings"><Settings size={20}/></button>}<button className="icon-btn" onClick={()=>updateSound(!soundActive)} aria-label={soundActive?'Mute sound':'Enable sound'} title={soundActive?'Mute sound':'Enable sound'}>{soundActive?<Volume2 size={20}/>:<VolumeX size={20}/>}</button></div></header>
 <div className="workspace"><section className="arena"><div className="arena-title"><div><span className="eyebrow">THE BOARD IS YOURS</span><h1>Your next move.</h1></div><span className="mode">{mode==='computer'?'VS COMPUTER · '+difficulty.toUpperCase():'LOCAL · TWO PLAYERS'}{activeTC.initialMs>0?` · ${activeTC.label.toUpperCase()}`:''}</span></div>
 <div className={`player top ${g.turn()==='b'&&!finished?'active':''}`}><div className="avatar black">♚</div><div><strong>Black <span className="who">· {label('b')}</span></strong><div className="captures-row"><span className="captures">{captured('b')||'All pieces on the board'}</span>{bAdv>0&&<b className="adv">+{bAdv}</b>}</div></div><span className="player-label">{g.turn()==='b'&&!finished?(mode==='computer'&&human!=='b'?'THINKING':'YOUR TURN'):label('b').toUpperCase()}</span>{activeTC.initialMs>0&&<span className={`player-clock ${g.turn()==='b'&&history.length>=1&&!finished?'is-ticking':''} ${clocks.b<20000?'is-low':''}`}>{formatClock(clocks.b)}</span>}</div>
 <div ref={boardWrap} className={`board-wrap ${boardFullscreen?'is-fullscreen':''}`}><Board fen={displayGame.fen()} selected={selected} legal={showHints?legal:[]} last={last?[last.from,last.to]:[]} onPick={pick} flipped={flipped} view={view}/><div className="board-controls">{boardFullscreen&&<button onClick={()=>setSettingsOpen(true)} title="Settings" aria-label="Settings"><Settings size={17}/></button>}<button onClick={()=>setFlipped(!flipped)} title="Flip board" aria-label="Flip board"><FlipVertical2 size={17}/></button><button onClick={toggleBoardFullscreen} title={boardFullscreen?'Exit fullscreen':'View board fullscreen'} aria-label={boardFullscreen?'Exit fullscreen board':'View board fullscreen'} aria-pressed={boardFullscreen}>{boardFullscreen?<Minimize2 size={17}/>:<Maximize2 size={17}/>}</button></div></div>
 <div className={`player ${g.turn()==='w'&&!finished?'active':''}`}><div className="avatar white">♔</div><div><strong>White <span className="who">· {label('w')}</span></strong><div className="captures-row"><span className="captures">{captured('w')||'All pieces on the board'}</span>{wAdv>0&&<b className="adv">+{wAdv}</b>}</div></div><span className="player-label">{g.turn()==='w'&&!finished?(mode==='computer'&&human!=='w'?'THINKING':'YOUR TURN'):label('w').toUpperCase()}</span>{activeTC.initialMs>0&&<span className={`player-clock ${g.turn()==='w'&&history.length>=1&&!finished?'is-ticking':''} ${clocks.w<20000?'is-low':''}`}>{formatClock(clocks.w)}</span>}</div><p className="gesture">Tap pieces to move · ← → replay moves · F flip · M mute</p></section>
 <aside><div className="game-status"><div className="match-heading"><span className="eyebrow">{mode==='computer'?'PLAY COMPUTER':'FRIENDLY MATCH'}</span><button className="change-mode" onClick={openSettings}>Change mode</button></div><div className="status-row"><span className={`turn-dot ${g.turn()}`}/><h2 aria-live="polite">{status}</h2></div><p>{g.isCheck()&&!g.isCheckmate()?'Check! Protect your king.':finished?'A good game. Ready for another?':'Take your time. Make it count.'}</p></div>
 {aiError&&computerTurn&&<button className="secondary retry" onClick={()=>setRetry(retry+1)}>Retry computer move</button>}<MoveHistory moves={sanMoves} activePly={viewPly} onSelectPly={setViewPly} onCopyPgn={()=>copyText(g.pgn(),'PGN')} onCopyFen={()=>copyText(displayGame.fen(),'FEN')}/>
 <div className="match-actions"><button className="secondary" disabled={!history.length||!!timeoutWinner||!!resignedBy||(mode==='computer'&&human==='b'&&history.length===1)} onClick={undo}><RotateCcw size={17}/>Undo move</button>{history.length>0&&!finished&&<button className="secondary" onClick={resign} title="Resign game"><Flag size={16}/>Resign</button>}<button className="primary" onClick={openSettings}><RefreshCw size={17}/>New game</button></div><div className="tip"><span className="eyebrow">AT THE TABLE</span><p aria-live="polite">{notice}</p><div className="legend"><span><i className="legal-dot"/>Legal move</span><span><i className="last-dot"/>Last move</span></div></div></aside></div>
 <footer><span>NOCTURNE / 01</span><span>Classic rules. A new perspective.</span><span>REACT · 3D CHESS</span></footer>
 <Dialog open={!!promotion} onOpenChange={v=>{if(!v)setPromotion(null);}}><DialogContent><DialogTitle>Choose your promotion</DialogTitle><DialogDescription>Your pawn has reached the final rank.</DialogDescription><div className="promotion">{['q','r','b','n'].map(p=><button key={p} onClick={()=>promotion&&move(promotion.from,promotion.to,p)}><span>{pieceGlyph[p]}</span>{names[p]}</button>)}</div></DialogContent></Dialog>
 <Dialog open={reset} onOpenChange={setReset}><DialogContent><DialogTitle>Set up a new game</DialogTitle><DialogDescription>Choose an opponent. Starting will clear the current game.</DialogDescription><fieldset className="settings-field"><legend>Play mode</legend><RadioGroup value={draftMode} onValueChange={setDraftMode} className="option-grid">{[['computer','Play computer'],['local','Two players']].map(([v,l])=><label key={v} className={draftMode===v?'option checked':'option'}><RadioGroupItem value={v}/>{l}</label>)}</RadioGroup></fieldset>{draftMode==='computer'&&<><fieldset className="settings-field"><legend>Your pieces</legend><RadioGroup value={draftHuman} onValueChange={setDraftHuman} className="option-grid">{[['w','White · first move'],['b','Black']].map(([v,l])=><label key={v} className={draftHuman===v?'option checked':'option'}><RadioGroupItem value={v}/>{l}</label>)}</RadioGroup></fieldset><fieldset className="settings-field"><legend>Difficulty</legend><RadioGroup value={draftDifficulty} onValueChange={setDraftDifficulty} className="option-grid three">{['easy','medium','hard'].map(v=><label key={v} className={draftDifficulty===v?'option checked':'option'}><RadioGroupItem value={v}/>{v[0].toUpperCase()+v.slice(1)}</label>)}</RadioGroup><p className="difficulty-note">{draftDifficulty==='easy'?'A relaxed opponent, with occasional mistakes.':draftDifficulty==='medium'?'Looks ahead and weighs material and position.':'A deeper search for a tougher casual game.'}</p></fieldset></>}<fieldset className="settings-field"><legend>Time control</legend><RadioGroup value={draftTimeControl} onValueChange={v=>setDraftTimeControl(v as TimeControlId)} className="option-grid four">{TIME_CONTROLS.map(tc=><label key={tc.id} className={draftTimeControl===tc.id?'option checked':'option'}><RadioGroupItem value={tc.id}/>{tc.label}</label>)}</RadioGroup></fieldset><fieldset className="settings-field"><legend>Sound volume</legend><VolumeControl sound={sound} volume={volume} onSoundChange={updateSound} onVolumeChange={updateVolume}/></fieldset><div className="dialog-actions"><button className="secondary" onClick={()=>setReset(false)}>Cancel</button><button className="primary" onClick={newGame}>Start game</button></div></DialogContent></Dialog>
 <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} sound={sound} volume={volume} onSoundChange={updateSound} onVolumeChange={updateVolume} flipped={flipped} onToggleFlip={()=>setFlipped(!flipped)} showHints={showHints} onShowHintsChange={updateHints} autoPromote={autoPromote} onAutoPromoteChange={updateAutoPromote} onOpenGameSetup={openSettings}/>
 <ResultDialog open={resultOpen} onOpenChange={setResultOpen} title={resultTitle} description={resultDescription} score={resultScore} drawn={gameDrawn} primaryLabel="New game" onPrimary={()=>{setResultOpen(false);openSettings();}} onCopyPgn={()=>copyText(g.pgn(),'PGN')}/>
 </main>;
}
