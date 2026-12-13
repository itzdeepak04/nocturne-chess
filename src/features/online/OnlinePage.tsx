import {useEffect,useMemo,useRef,useState} from 'react';
import {Chess,Square} from 'chess.js';
import Board from '@/components/chess/Board';
import {Crown,Users,Plus,ArrowRight,Copy,ArrowLeft,FlipVertical2,Maximize2,Minimize2,Mic,MicOff,Volume2,VolumeX,Headphones,HeadphoneOff,MessageSquare,History,RotateCcw,UserPlus,UserMinus,Check,X,Wifi,WifiOff,Send,Settings,Flag,PanelRightClose,PanelRightOpen,Search} from 'lucide-react';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {MoveHistory,ResultDialog,SettingsDialog,TIME_CONTROLS,Toast,capturedPieces,formatClock,materialAdvantage,moveSoundKind,replayAtPly,resultReason} from '@/components/chess/MatchUi';
import {getSoundEnabled,getSoundVolume,playChessSound,setSoundEnabled,setSoundVolume} from '@/lib/sound';
import {setGameInProgress} from '@/lib/pwa';
import {enterFullscreen,exitFullscreen} from '@/lib/fullscreen';
import {api,Session} from '@/services/apiClient';
import {getRealtime} from '@/services/realtime';
import {useCommunication} from './useCommunication';
import '@/styles/online.css';
type TimeControl={initialMs:number;incrementMs:number};
type Match={id:string;code:string;white:string;black:string|null;fen:string;moves:string[];status:string;result:string|null;endReason?:string|null;timeControl?:TimeControl|null;whiteTimeMs?:number|null;blackTimeMs?:number|null;turnStartedAt?:string|null;drawOfferBy?:string|null;updatedAt?:string|null};
type MatchSummary={active:Match|null;recent:Match[];stats:{wins:number;draws:number;losses:number}};
type Friend={id:string;name:string;publicId:string};
type PlayerStats={played:number;wins:number;draws:number;losses:number;winRate:number};
type PlayerLookup={user:Friend;isSelf:boolean;isFriend:boolean;stats:PlayerStats;myStats:PlayerStats;headToHead:{played:number;viewerWins:number;targetWins:number;draws:number}};
type Request={_id:string;sender:{name:string;publicId:string}};
type TimeControlId=(typeof TIME_CONTROLS)[number]['id'];
export default function Online(){
 const session:Session=JSON.parse(localStorage.getItem('nocturne_session')!);
 const [match,setMatch]=useState<Match|null>(null),[friends,setFriends]=useState<Friend[]>([]),[requests,setRequests]=useState<Request[]>([]),[online,setOnline]=useState<Record<string,boolean>>({});
 const [opponent,setOpponent]=useState<Friend|null>(null);
 const [historySummary,setHistorySummary]=useState<{recent:Match[];stats:{wins:number;draws:number;losses:number}}>({recent:[],stats:{wins:0,draws:0,losses:0}});
 const [code,setCode]=useState(''),[friendId,setFriendId]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[invite,setInvite]=useState<any>(null);
 const [lookup,setLookup]=useState<PlayerLookup|null>(null),[lookupError,setLookupError]=useState(''),[lookupSent,setLookupSent]=useState(false);
 const [timeControlId,setTimeControlId]=useState<TimeControlId>('none');
 const [selected,setSelected]=useState<Square|null>(null),[premove,setPremove]=useState<{from:Square;to:Square}|null>(null),[promotion,setPromotion]=useState<{from:Square;to:Square}|null>(null),[expanded,setExpanded]=useState(false),[sidebarHidden,setSidebarHidden]=useState(false),[flipped,setFlipped]=useState(false);
 const [viewPly,setViewPly]=useState<number|null>(null),[nowTick,setNowTick]=useState(()=>Date.now());
 const [confirmJoin,setConfirmJoin]=useState<string|null>(null),[confirmQuit,setConfirmQuit]=useState(false),[confirmRemove,setConfirmRemove]=useState<Friend|null>(null);
 const [friendsOpen,setFriendsOpen]=useState(false),[settingsOpen,setSettingsOpen]=useState(false),[resultOpen,setResultOpen]=useState(false),[connected,setConnected]=useState(false);
 const [sound,setSound]=useState(getSoundEnabled),[volume,setVolume]=useState(getSoundVolume);
 const [showHints,setShowHints]=useState(()=>localStorage.getItem('nocturne_hints')!=='off'),[autoPromote,setAutoPromote]=useState(()=>localStorage.getItem('nocturne_autopromote')==='queen');
 const finished=useRef<string|null>(null);
 const timeoutClaimed=useRef<string|null>(null);
 const prevMatch=useRef<{id:string;movesLen:number;status:string}|null>(null);
 const [panel,setPanel]=useState<'history'|'messages'>('history'),[draft,setDraft]=useState('');
 const chatScroll=useRef<HTMLDivElement>(null),lastRead=useRef<string|null>(null);
 const current=useRef(match),board=useRef<HTMLDivElement>(null);current.current=match;
 const comm=useCommunication(match?.id,match?.status==='active',match?.white===session.user.id,setNotice);
 const unread=panel!=='messages'&&comm.messages.length>0&&comm.messages.at(-1)?.id!==lastRead.current;
 useEffect(()=>{if(panel==='messages'){lastRead.current=comm.messages.at(-1)?.id||null;if(comm.messages.length>0&&chatScroll.current)chatScroll.current.scrollTop=chatScroll.current.scrollHeight;}},[comm.messages,panel]);
 const {game,history}=useMemo(()=>{const g=new Chess();match?.moves.forEach(m=>g.move(m));return {game:g,history:g.history({verbose:true})};},[match?.id,match?.moves.length,match?.fen]);
 const viewingHistory=viewPly!==null&&viewPly<(match?.moves.length??0);
 const displayGame=useMemo(()=>(viewingHistory&&match?replayAtPly(match.moves,viewPly):game),[game,viewingHistory,viewPly,match?.moves]);
 const displayHistory=useMemo(()=>displayGame.history({verbose:true}),[displayGame]);
 const color:'w'|'b'=match?.white===session.user.id?'w':'b';const otherColor:'w'|'b'=color==='w'?'b':'w';const other=match?(color==='w'?match.black:match.white):null;
 function logout(){localStorage.removeItem('nocturne_token');localStorage.removeItem('nocturne_session');location.reload();}
 async function run(fn:()=>Promise<void>){setBusy(true);setNotice('');try{await fn();}catch(e){setNotice(e instanceof Error?e.message:'Request failed');}finally{setBusy(false);}}
 function save(m:Match){setMatch(m);localStorage.setItem(`match:${session.user.id}`,m.id);}
 function copyText(text:string,labelText:string){void navigator.clipboard.writeText(text).then(()=>setNotice(`${labelText} copied`)).catch(()=>{});}
 async function refresh(){const [f,r]=await Promise.all([api<Friend[]>('/friends'),api<Request[]>('/friends/requests')]);setFriends(f);setRequests(r);getRealtime()?.emit('presence:check',f.map(x=>x.id),(v:Record<string,boolean>)=>setOnline(v));}
 async function findPlayer(){
  const id=friendId.trim().toUpperCase();
  if(!id)return;
  setBusy(true);setLookupError('');setLookupSent(false);
  try{
   setLookup(await api<PlayerLookup>(`/users/lookup/${encodeURIComponent(id)}`));
  }catch(e){
   setLookup(null);
   setLookupError(e instanceof Error?e.message:'Player not found.');
  }finally{setBusy(false);}
 }
 async function loadMatches(live:boolean,hasSaved:boolean){try{const summary=await api<MatchSummary>('/matches');if(!live||!summary)return;if('stats'in summary&&summary.stats&&Array.isArray(summary.recent))setHistorySummary({recent:summary.recent,stats:summary.stats});if(!hasSaved&&summary.active&&!current.current)save(summary.active);}catch{}}
 useEffect(()=>{document.body.classList.toggle('board-fullscreen-open',expanded);const exit=()=>{if(!document.fullscreenElement)setExpanded(false);};document.addEventListener('fullscreenchange',exit);return()=>{document.body.classList.remove('board-fullscreen-open');document.removeEventListener('fullscreenchange',exit);};},[expanded]);
 useEffect(()=>{let live=true;const saved=localStorage.getItem(`match:${session.user.id}`);if(saved)void api<Match>(`/matches/${saved}`).then(m=>{if(live)save(m);}).catch(()=>{});void loadMatches(live,!!saved);void refresh().catch(e=>setNotice(e.message));const timer=setInterval(()=>{const m=current.current;if(!m||m.status==='waiting')void refresh().catch(()=>{});if(m&&(m.status==='waiting'||m.status==='active'))void api<Match>(`/matches/${m.id}`).then(value=>{if(live&&current.current?.id===value.id)setMatch(value);}).catch(()=>{});},1500);const expiration=JSON.parse(atob(session.accessToken.split('.')[1])).exp*1000;let expiry:ReturnType<typeof setTimeout>;const armExpiry=()=>{const remaining=Math.max(0,expiration-Date.now());if(remaining>2147483647){expiry=setTimeout(armExpiry,2147483647);return;}expiry=setTimeout(logout,remaining);};armExpiry();return()=>{live=false;clearInterval(timer);clearTimeout(expiry);};},[]);
 useEffect(()=>{const timer=setTimeout(()=>{const s=getRealtime();if(!s)return;setConnected(s.connected);s.on('connect',onConnect);s.on('disconnect',onDisconnect);s.on('invite:received',setInvite);s.on('invite:responded',onInviteResponded);s.on('presence:changed',onPresenceChanged);},0);function onConnect(){setConnected(true);}function onDisconnect(){setConnected(false);}function onInviteResponded(payload:{from?:{publicId?:string};accepted?:boolean}){if(payload&&payload.accepted===false)setNotice(`${payload.from?.publicId||'Your friend'} declined your match invitation.`);}function onPresenceChanged(payload:{userId:string;online:boolean}){setOnline(prev=>({...prev,[payload.userId]:payload.online}));}return()=>{clearTimeout(timer);getRealtime()?.off('connect',onConnect);getRealtime()?.off('disconnect',onDisconnect);getRealtime()?.off('invite:received',setInvite);getRealtime()?.off('invite:responded',onInviteResponded);getRealtime()?.off('presence:changed',onPresenceChanged);};},[]);
 useEffect(()=>{const s=getRealtime();if(!s||!match)return;const update=(m:Match)=>{if(m.id===current.current?.id)setMatch(m);};const subscribe=()=>s.emit('match:subscribe',{matchId:match.id});s.on('match:updated',update);s.on('connect',subscribe);subscribe();return()=>{s.off('match:updated',update);s.off('connect',subscribe);s.emit('match:unsubscribe',{matchId:match.id});};},[match?.id]);
 useEffect(()=>{let active=true;setOpponent(null);if(other)void api<Friend>(`/users/${other}`).then(value=>{if(active)setOpponent(value);}).catch(()=>{});return()=>{active=false;};},[other]);
 function selectedTimeControl():TimeControl|null{const tc=TIME_CONTROLS.find(t=>t.id===timeControlId);return tc&&tc.initialMs>0?{initialMs:tc.initialMs,incrementMs:tc.incrementMs}:null;}
 async function createRoom(tc:TimeControl|null=selectedTimeControl()){const room=await api<Match>('/matches',{method:'POST',body:JSON.stringify({timeControl:tc})});save(room);setViewPly(null);setPremove(null);return room;}
 async function join(c:string){const normalized=c.trim().toUpperCase();if(current.current?.status==='waiting'&&current.current.code!==normalized){await api(`/matches/${current.current.id}/quit`,{method:'POST'}).catch(()=>{});}save(await api<Match>('/matches/join',{method:'POST',body:JSON.stringify({code:normalized})}));setViewPly(null);setPremove(null);setInvite(null);setConfirmJoin(null);setNotice('You joined the match. Good luck!');}
 async function move(from:Square,to:Square,promotion='q'){await run(async()=>{const s=getRealtime();if(!s?.connected)throw new Error('Reconnecting. Please try again.');const updated=await new Promise<Match>((resolve,reject)=>s.timeout(7000).emit('match:move',{matchId:match!.id,from,to,promotion},(err:Error|null,value:Match&{error?:string})=>{if(err)reject(new Error('Move not confirmed. Refreshing position.'));else if(value?.error)reject(new Error(value.error));else resolve(value);}));save(updated);setSelected(null);setPromotion(null);setViewPly(null);});}
 function updateSound(next:boolean){setSound(next);setSoundEnabled(next);if(next&&volume<=0){const restored=setSoundVolume(75);setVolume(restored);}}
 function updateVolume(next:number){const saved=setSoundVolume(next);setVolume(saved);if(saved>0&&!sound)setSound(true);}
 function updateHints(next:boolean){setShowHints(next);localStorage.setItem('nocturne_hints',next?'on':'off');}
 function updateAutoPromote(next:boolean){setAutoPromote(next);localStorage.setItem('nocturne_autopromote',next?'queen':'ask');}
 function tryMoveOrPremove(from:Square,to:Square){
  if(busy||match?.status!=='active')return;
  if(viewingHistory){setViewPly(null);return;}
  if(game.turn()===color){
   if(game.moves({square:from,verbose:true}).some(m=>m.to===to)){
    if(game.get(from)?.type==='p'&&['1','8'].includes(to[1])&&!autoPromote)setPromotion({from,to});
    else void move(from,to);
   }else setSelected(null);
  }else{
   if(game.get(from)?.color===color&&from!==to){setPremove({from,to});setSelected(null);}
   else setSelected(null);
  }
 }
 function pick(s:Square){
  if(busy||promotion||match?.status!=='active')return;
  if(viewingHistory){setViewPly(null);return;}
  if(game.turn()===color){
   if(selected&&game.moves({square:selected,verbose:true}).some(m=>m.to===s)){tryMoveOrPremove(selected,s);return;}
   setSelected(game.get(s)?.color===color?s:null);
   return;
  }
  if(premove&&(premove.from===s||premove.to===s)){setPremove(null);setSelected(null);return;}
  if(selected&&selected!==s){setPremove({from:selected,to:s});setSelected(null);return;}
  setSelected(game.get(s)?.color===color?s:null);
 }

 useEffect(()=>{
  if(match?.status!=='active'||game.turn()!==color||!premove||busy)return;
  const queued=premove;
  setPremove(null);
  if(game.moves({square:queued.from,verbose:true}).some(m=>m.to===queued.to)){
   void move(queued.from,queued.to,'q');
  }
 },[match?.moves.length,match?.status,color,busy]);

 useEffect(()=>{
  if(!match?.timeControl||match.status!=='active'||match.moves.length<1||!match.turnStartedAt)return;
  setNowTick(Date.now());
  const id=setInterval(()=>setNowTick(Date.now()),250);
  return()=>clearInterval(id);
 },[match?.id,match?.status,match?.moves.length,match?.turnStartedAt]);

 const turnSide=game.turn();
 const clockRunning=!!match?.timeControl&&match.status==='active'&&match.moves.length>=1&&!!match.turnStartedAt;
 const elapsedMs=clockRunning?Math.max(0,nowTick-new Date(match!.turnStartedAt!).getTime()):0;
 const whiteClockMs=match?.timeControl?(Math.max(0,(match.whiteTimeMs??match.timeControl.initialMs)-(turnSide==='w'?elapsedMs:0))):null;
 const blackClockMs=match?.timeControl?(Math.max(0,(match.blackTimeMs??match.timeControl.initialMs)-(turnSide==='b'?elapsedMs:0))):null;

 useEffect(()=>{
  if(!clockRunning||!match)return;
  const activeRemaining=turnSide==='w'?whiteClockMs:blackClockMs;
  const key=`${match.id}:${match.moves.length}`;
  if(activeRemaining===0&&timeoutClaimed.current!==key){
   timeoutClaimed.current=key;
   void api<Match>(`/matches/${match.id}/timeout`,{method:'POST'}).then(updated=>{if(current.current?.id===updated.id)setMatch(updated);}).catch(()=>{});
  }
 },[clockRunning,whiteClockMs,blackClockMs,match?.id,match?.moves.length,turnSide]);

 useEffect(()=>{
  if(!match){prevMatch.current=null;return;}
  const prev=prevMatch.current;
  const soundEnabled=getSoundEnabled();
  const soundVol=getSoundVolume();
  if(prev&&prev.id===match.id){
   const newMove=match.moves.length>prev.movesLen;
   const justFinished=match.status==='finished'&&prev.status!=='finished';
   if(newMove){
    const lastMove=history.at(-1);
    const kind=moveSoundKind(game,!!lastMove?.captured);
    const castle=!!lastMove&&(lastMove.flags.includes('k')||lastMove.flags.includes('q'));
    const won=!game.isCheckmate()||match.result===(color==='w'?'1-0':'0-1');
    playChessSound(kind,{enabled:soundEnabled,volume:soundVol,capture:!!lastMove?.captured,castle,won});
   }else if(justFinished){
    if(match.result==='1/2-1/2')playChessSound('draw',{enabled:soundEnabled,volume:soundVol,skipImpact:true});
    else if(match.result)playChessSound('checkmate',{enabled:soundEnabled,volume:soundVol,won:match.result===(color==='w'?'1-0':'0-1'),skipImpact:true});
   }
  }
  prevMatch.current={id:match.id,movesLen:match.moves.length,status:match.status};
 },[match?.id,match?.moves.length,match?.status]);
 useEffect(()=>{
  setGameInProgress(match?.status==='active');
  return()=>setGameInProgress(false);
 },[match?.status]);
 useEffect(()=>{
  if(match?.status==='active')setFriendsOpen(false);
 },[match?.status]);
 useEffect(()=>{
  if(match?.status==='finished'&&finished.current!==match.id){
   finished.current=match.id;setResultOpen(true);setSelected(null);setPromotion(null);setPremove(null);
   localStorage.removeItem(`match:${session.user.id}`);
   void loadMatches(true,false);
  }
 },[match?.id,match?.status]);
 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{
   const tag=(e.target as HTMLElement)?.tagName;
   if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||friendsOpen||settingsOpen||resultOpen||!!promotion||!!invite||!!confirmJoin||confirmQuit)return;
   if(e.key==='Escape'){if(expanded){void exitFullscreen();setExpanded(false);}setSelected(null);setPremove(null);setViewPly(null);return;}
   if(!match)return;
   if(e.key==='ArrowLeft'){e.preventDefault();setViewPly(p=>Math.max(0,(p===null?match.moves.length:p)-1));}
   else if(e.key==='ArrowRight'){e.preventDefault();setViewPly(p=>{if(p===null)return null;const n=p+1;return n>=match.moves.length?null:n;});}
   else if(e.key==='f'||e.key==='F'){setFlipped(v=>!v);}
   else if(e.key==='m'||e.key==='M'){updateSound(!(sound&&volume>0));}
  };
  window.addEventListener('keydown',onKey);
  return()=>window.removeEventListener('keydown',onKey);
 },[expanded,match?.moves.length,friendsOpen,settingsOpen,resultOpen,promotion,invite,confirmJoin,confirmQuit,sound,volume]);
 async function toggleFullscreen(){if(expanded){await exitFullscreen();setExpanded(false);}else{setExpanded(true);await enterFullscreen(board.current);}}
 async function leave(){await exitFullscreen();setExpanded(false);setSidebarHidden(false);setMatch(null);setSelected(null);setPremove(null);setViewPly(null);setPromotion(null);setResultOpen(false);finished.current=null;localStorage.removeItem(`match:${session.user.id}`);void loadMatches(true,false);}
 function requestLeave(){if(match&&['active','waiting'].includes(match.status))setConfirmQuit(true);else void leave();}
 async function quit(){await run(async()=>{
  if(match)await api(`/matches/${match.id}/quit`,{method:'POST'});
  setConfirmQuit(false);await leave();setNotice('You left the match.');
 });}
 async function handleDraw(action:'offer'|'accept'|'decline'){await run(async()=>{
  if(!match)return;
  const updated=await api<Match>(`/matches/${match.id}/draw`,{method:'POST',body:JSON.stringify({action})});
  save(updated);
  if(action==='offer')setNotice('Draw offer sent.');
 });}
 async function rematch(){await run(async()=>{
  if(!other)return;
  if(!getRealtime()?.connected)throw new Error('Reconnect before sending a rematch.');
  const tc=match?.timeControl??null;
  await leave();
  const room=await createRoom(tc);
  getRealtime()?.emit('invite:send',{userId:other,matchId:room.id,code:room.code});
  setNotice(`Rematch invitation sent to ${opponent?.name||'your opponent'}.`);
 });}
 async function inviteFriend(friend:Friend){await run(async()=>{
  let room=match;
  if(!room||room.status!=='waiting'){room=await createRoom();}
  if(!getRealtime()?.connected)throw new Error('Reconnect before sending an invitation.');
  getRealtime()?.emit('invite:send',{userId:friend.id,matchId:room.id,code:room.code});
  setNotice(`Invitation sent to ${friend.name}`);setFriendsOpen(false);
 });}
 const myTurn=match?.status==='active'&&game.turn()===color;
 const drawn=match?.result==='1/2-1/2';
 const winner=match?.result==='1-0'?'White':'Black';
 const iWon=match?.result===(color==='w'?'1-0':'0-1');
 const resultTitle=drawn?'A well-played draw.':`${winner} wins!`;
 const reason=match?.endReason==='resignation'?(iWon?'Opponent resigned':'You resigned'):match?.endReason==='timeout'?(iWon?'Opponent ran out of time':'You ran out of time'):match?.endReason==='agreement'?'Draw by agreement':resultReason(game);
 const pieceSymbols=color==='w'?['♕','♖','♗','♘']:['♛','♜','♝','♞'];
 const soundActive=sound&&volume>0;
 const otherAdv=materialAdvantage(displayGame,otherColor);
 const myAdv=materialAdvantage(displayGame,color);
 const otherClock=otherColor==='w'?whiteClockMs:blackClockMs;
 const myClock=color==='w'?whiteClockMs:blackClockMs;
 const totalHistory=historySummary.stats.wins+historySummary.stats.draws+historySummary.stats.losses;
 return <main className="club-page">
  <div className="lobby-heading"><div><span className="eyebrow">THE ONLINE CLUB</span><h1>A worthy opponent awaits.</h1><p>One board. Two minds. Your next great game.</p></div><div className="lobby-actions">{!match&&<button className="club-icon" aria-label="Settings" title="Settings" onClick={()=>setSettingsOpen(true)}><Settings size={20}/></button>}{(!match||match.status==='waiting')&&<button className="friends-launch" aria-label="Friends" title="Friends" onClick={()=>setFriendsOpen(true)}><Users size={21}/><span>Friends</span>{requests.length>0&&<b>{requests.length}</b>}</button>}</div></div>
  <div className="identity-strip"><span className="identity-avatar">{session.user.name.slice(0,1).toUpperCase()}</span><div><strong>{session.user.name}</strong><small>{session.user.publicId}</small></div><button className="club-icon" title="Copy your user ID" aria-label="Copy your user ID" onClick={()=>void run(async()=>{await navigator.clipboard.writeText(session.user.publicId);setNotice('User ID copied');})}><Copy size={16}/></button><span className={connected?'connection online':'connection'}>{connected?<Wifi size={15}/>:<WifiOff size={15}/>} {connected?'Connected':'Reconnecting'}</span></div>
  {!match?<><section className="lobby-options"><div className="create-room"><div className="lobby-art" aria-hidden="true"><span>♞</span><span>♔</span></div><span className="eyebrow">MAKE THE FIRST MOVE</span><h2>Your table. Your invitation.</h2><p>Create a private match and share its code with a friend.</p><div className="tc-row" role="group" aria-label="Time control">{TIME_CONTROLS.map(tc=><button key={tc.id} type="button" className={timeControlId===tc.id?'active':''} onClick={()=>setTimeControlId(tc.id)}>{tc.label}</button>)}</div><button className="primary" disabled={busy} onClick={()=>void run(async()=>{await createRoom();setNotice('Your table is ready. Share the match code.');})}><Plus size={18}/>Create match</button></div><div className="join-room"><span className="eyebrow">HAVE AN INVITATION?</span><h2>Take your seat.</h2><p>Enter the six-character code from your opponent.</p><form onSubmit={e=>{e.preventDefault();setConfirmJoin(code);}}><label htmlFor="room-code">Match code</label><div className="code-input"><input id="room-code" required minLength={6} maxLength={6} autoComplete="off" placeholder="A B C 1 2 3" value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,''))}/><button className="primary" title="Join match" aria-label="Join match" disabled={busy||code.length!==6}><ArrowRight size={21}/></button></div></form><div className="lobby-note"><Users size={20}/><span>Find your friends, see who’s online, and invite them to play.</span></div></div></section>
  {totalHistory>0&&<section className="club-history"><div className="club-history-head"><div><span className="eyebrow">YOUR RECORD</span><h2>Recent games</h2></div><div className="record-pills"><span>{historySummary.stats.wins} Wins</span><span>{historySummary.stats.draws} Draws</span><span>{historySummary.stats.losses} Losses</span></div></div><div className="recent-list">{historySummary.recent.slice(0,5).map(m=>{const wasWhite=m.white===session.user.id;const outcome=m.result==='1/2-1/2'?'Draw':((wasWhite&&m.result==='1-0')||(!wasWhite&&m.result==='0-1'))?'Won':'Lost';return <div className="recent-item" key={m.id}><div><strong>{outcome} · {m.result}</strong><small>Table {m.code} · {m.moves.length} plies{m.endReason?` · ${m.endReason}`:''}</small></div><button type="button" className="secondary" onClick={()=>save(m)}>Review</button></div>;})}</div></section>}</>:
  <section ref={board} className={`match-stage ${expanded?'stage-fullscreen':''} ${expanded&&sidebarHidden?'stage-sidebar-hidden':''}`}>
   <div className="match-toolbar"><button className="club-icon" title="Back to lobby" aria-label="Back to lobby" onClick={requestLeave}><ArrowLeft size={19}/></button><span className="match-code">TABLE <strong>{match.code}</strong></span><button className="club-icon" title="Copy match code" aria-label="Copy match code" onClick={()=>void run(async()=>{await navigator.clipboard.writeText(match.code);setNotice('Match code copied');})}><Copy size={17}/></button><div className="toolbar-spacer"/><button className="club-icon" title={soundActive?'Mute game sound':'Enable game sound'} aria-label={soundActive?'Mute game sound':'Enable game sound'} onClick={()=>updateSound(!soundActive)}>{soundActive?<Volume2 size={19}/>:<VolumeX size={19}/>}</button><button className="club-icon" title="Settings" aria-label="Settings" onClick={()=>setSettingsOpen(true)}><Settings size={19}/></button>{match.status==='waiting'&&<button className="club-icon" title="Friends" aria-label="Open friends" onClick={()=>setFriendsOpen(true)}><Users size={19}/></button>}{other&&<><button className="club-icon" aria-label={comm.mic?'Turn microphone off':'Turn microphone on'} title={comm.mic?'Turn microphone off':'Turn microphone on'} aria-pressed={comm.mic} disabled={comm.voiceBusy||match.status!=='active'||comm.voiceStatus==='unavailable'} onClick={()=>void comm.toggleMic()}>{comm.mic?<Mic size={19}/>:<MicOff size={19}/>}</button><button className="club-icon" aria-label={comm.speaker?'Turn speaker off':'Turn speaker on'} title={comm.speaker?'Turn opponent voice off':'Turn opponent voice on'} aria-pressed={comm.speaker} disabled={match.status!=='active'||comm.voiceStatus==='unavailable'} onClick={comm.toggleSpeaker}>{comm.speaker?<Headphones size={19}/>:<HeadphoneOff size={19}/>}</button><button className="club-icon chat-toggle" aria-label="Open messages" title="Messages" aria-pressed={panel==='messages'&&!sidebarHidden} onClick={()=>{if(expanded&&sidebarHidden){setSidebarHidden(false);setPanel('messages');}else setPanel(panel==='messages'?'history':'messages');}}><MessageSquare size={19}/>{unread&&<i/>}</button></>}{expanded&&<button className="club-icon chat-toggle" title={sidebarHidden?'Show sidebar':'Hide sidebar'} aria-label={sidebarHidden?'Show sidebar':'Hide sidebar'} aria-pressed={!sidebarHidden} onClick={()=>setSidebarHidden(v=>!v)}>{sidebarHidden?<PanelRightOpen size={19}/>:<PanelRightClose size={19}/>}{sidebarHidden&&(unread||(match.status==='active'&&match.drawOfferBy&&match.drawOfferBy!==session.user.id))&&<i/>}</button>}<button className="club-icon" title="Flip board" aria-label="Flip board" onClick={()=>setFlipped(!flipped)}><FlipVertical2 size={19}/></button><button className="club-icon" title={expanded?'Exit fullscreen':'Fullscreen'} aria-label={expanded?'Exit fullscreen':'Fullscreen'} onClick={()=>void toggleFullscreen()}>{expanded?<Minimize2 size={19}/>:<Maximize2 size={19}/>}</button></div>
   <div className="match-layout"><div className="match-play">
    <div className={`seat ${match.status==='active'&&!myTurn?'seat-active':''}`}><div className={`seat-piece ${color==='w'?'black':'white'}`}>{color==='w'?'♚':'♔'}</div><div><strong>{opponent?.name||'Waiting for a friend'} <span className="who">· {otherColor==='w'?'White':'Black'}</span></strong><div className="captures-row"><span className="captures">{capturedPieces(displayHistory,otherColor)||'All pieces on the board'}</span>{otherAdv>0&&<b className="adv">+{otherAdv}</b>}</div></div><div className="seat-right">{otherClock!==null&&<span className={`seat-clock ${clockRunning&&turnSide===otherColor?'is-ticking':''} ${otherClock<20000?'is-low':''}`}>{formatClock(otherClock)}</span>}<span className="seat-status">{match.status==='waiting'?'OPEN SEAT':match.status==='finished'?'FINISHED':!myTurn?'THEIR TURN':'WAITING'}</span></div></div>
    <div className="online-board"><Board fen={displayGame.fen()} selected={selected} legal={!viewingHistory&&myTurn&&selected&&showHints?game.moves({square:selected,verbose:true}).map(m=>m.to):[]} last={displayHistory.slice(-1).flatMap(m=>[m.from,m.to])} premove={!viewingHistory?premove:null} onPick={pick} flipped={(color==='b')!==flipped} view={0}/></div>
    <div className={`seat ${myTurn?'seat-active':''}`}><div className={`seat-piece ${color==='w'?'white':'black'}`}>{color==='w'?'♔':'♚'}</div><div><strong>You <span className="who">· {color==='w'?'White':'Black'}</span></strong><div className="captures-row"><span className="captures">{capturedPieces(displayHistory,color)||'All pieces on the board'}</span>{myAdv>0&&<b className="adv">+{myAdv}</b>}</div></div><div className="seat-right">{myClock!==null&&<span className={`seat-clock ${clockRunning&&turnSide===color?'is-ticking':''} ${myClock<20000?'is-low':''}`}>{formatClock(myClock)}</span>}<span className="seat-status" aria-live="polite">{match.status==='finished'?'FINISHED':myTurn?(game.isCheck()?'YOUR TURN · CHECK':'YOUR TURN'):premove?'PREMOVE SET':'WAITING'}</span></div></div>
   </div><div className="match-sidebar"><div className="turn-banner" aria-live="polite"><span className={`turn-dot ${game.turn()}`}/><div><h2>{match.status==='waiting'?'Your table is ready':match.status==='finished'?resultTitle:myTurn?'Your move.':'Their move.'}</h2><p>{match.status==='waiting'?'Share the code or invite an online friend.':match.status==='finished'?reason:game.isCheck()?'Check — protect the king.':'Take your time. Make it count.'}</p></div></div><div className="match-panel-tabs" role="tablist" aria-label="Match panel"><button role="tab" aria-selected={panel==='history'} onClick={()=>setPanel('history')}><History size={16}/>Moves</button><button role="tab" aria-selected={panel==='messages'} onClick={()=>setPanel('messages')}><MessageSquare size={16}/>Messages{unread&&<span className="unread-dot"/>}</button></div>
    {other&&match.status==='active'&&<div className="voice-status"><span>{comm.voiceStatus==='connected'?'Voice ready':comm.voiceStatus==='connecting'?'Connecting voice…':comm.voiceStatus==='new'?'Waiting for opponent audio':comm.voiceStatus==='off'?'Preparing voice…':'Voice: '+comm.voiceStatus}</span><button className="club-icon" title="Retry voice" aria-label="Retry voice" onClick={comm.retryVoice}><RotateCcw size={14}/></button></div>}
    {match.status==='active'&&match.drawOfferBy&&match.drawOfferBy!==session.user.id&&<div className="draw-banner" role="alert"><span>{opponent?.name||'Opponent'} offers a draw.</span><div><button type="button" className="primary" disabled={busy} onClick={()=>void handleDraw('accept')}>Accept</button><button type="button" className="secondary" disabled={busy} onClick={()=>void handleDraw('decline')}>Decline</button></div></div>}
    {panel==='history'?<MoveHistory moves={match.moves} activePly={viewPly} onSelectPly={setViewPly} onCopyPgn={()=>copyText(game.pgn(),'PGN')} onCopyFen={()=>copyText(displayGame.fen(),'FEN')}/>:<section className="match-chat" role="tabpanel" aria-label="Messages"><div className="chat-scroll" ref={chatScroll} aria-live="polite">{comm.messages.length===0&&<p className="score-empty">Say hello to your opponent.</p>}{comm.messages.map(message=><div key={message.id} className={`chat-bubble ${message.sender===session.user.id?'mine':''}`}><small>{message.sender===session.user.id?'You':opponent?.name||'Opponent'} · {new Date(message.createdAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</small><p>{message.content}</p></div>)}</div><form className="chat-compose" onSubmit={event=>{event.preventDefault();const text=draft.trim();if(text)void comm.sendMessage(text).then(sent=>{if(sent)setDraft('');});}}><input aria-label="Message to opponent" placeholder={match.status==='active'?'Write a message…':'Match ended'} maxLength={500} value={draft} disabled={match.status!=='active'||comm.sending} onChange={event=>setDraft(event.target.value)}/><button className="club-icon" aria-label="Send message" title="Send message" disabled={!draft.trim()||comm.sending||match.status!=='active'}><Send size={17}/></button></form></section>}
    <div className="sidebar-actions">{match.status==='finished'?<>{other&&<button className="secondary" disabled={busy} onClick={()=>void rematch()}><RotateCcw size={16}/>Rematch</button>}<button className="primary" onClick={()=>void leave()}><Plus size={17}/>New match</button></>:match.status==='active'?<><button className="secondary" disabled={busy||match.drawOfferBy===session.user.id} onClick={()=>void handleDraw('offer')}>{match.drawOfferBy===session.user.id?'Draw offered…':'Offer draw'}</button><button className="secondary" disabled={busy} onClick={()=>setConfirmQuit(true)}><Flag size={16}/>Resign</button>{other&&!friends.some(f=>f.id===other)&&<button className="secondary" disabled={!opponent||busy} onClick={()=>void run(async()=>{await api('/friends/requests',{method:'POST',body:JSON.stringify({publicId:opponent!.publicId})});setNotice('Friend request sent');})}><UserPlus size={17}/>Add to friend list</button>}</>:null}</div>
   </div></div>
   <audio ref={comm.audio} autoPlay playsInline muted={!comm.speaker}/>
  </section>}
  <Dialog open={friendsOpen} onOpenChange={open=>{setFriendsOpen(open);if(!open)setLookupError('');}}><DialogContent className="friends-dialog"><DialogTitle>At your table</DialogTitle><DialogDescription>Search players by user ID to compare online stats or send a friend request.</DialogDescription><form className="friend-search" onSubmit={e=>{e.preventDefault();void findPlayer();}}><input aria-label="Friend user ID" required placeholder="User ID · NC-A1B2C3" value={friendId} onChange={e=>{const next=e.target.value.toUpperCase();setFriendId(next);setLookupError('');if(lookup&&lookup.user.publicId!==next.trim()){setLookup(null);setLookupSent(false);}}}/><button className="primary" title="Find player" aria-label="Find player" disabled={busy||!friendId.trim()}><Search size={19}/></button></form>{lookupError&&<p className="lookup-error" role="alert">{lookupError}</p>}{lookup&&(()=>{const alreadyFriend=lookup.isFriend||friends.some(f=>f.id===lookup.user.id);const incoming=requests.find(r=>r.sender.publicId===lookup.user.publicId);return <section className="player-lookup-card" aria-label="Player stats comparison"><div className="lookup-head"><span className="identity-avatar">{lookup.user.name.slice(0,1).toUpperCase()}</span><div><strong>{lookup.user.name}</strong><small>{lookup.user.publicId}</small></div><button type="button" className="club-icon" title="Clear preview" aria-label="Clear preview" onClick={()=>{setLookup(null);setLookupSent(false);setLookupError('');}}><X size={16}/></button></div><div className="compare-grid"><div className="compare-row compare-header"><span>Online stats</span><span>You</span><span>{lookup.user.name}</span></div><div className="compare-row"><span>Games</span><span>{lookup.myStats.played}</span><span>{lookup.stats.played}</span></div><div className="compare-row"><span>Wins</span><span className={lookup.myStats.wins>lookup.stats.wins?'better':''}>{lookup.myStats.wins}</span><span className={lookup.stats.wins>lookup.myStats.wins?'better':''}>{lookup.stats.wins}</span></div><div className="compare-row"><span>Draws</span><span>{lookup.myStats.draws}</span><span>{lookup.stats.draws}</span></div><div className="compare-row"><span>Losses</span><span>{lookup.myStats.losses}</span><span>{lookup.stats.losses}</span></div><div className="compare-row"><span>Win rate</span><span className={lookup.myStats.winRate>lookup.stats.winRate?'better':''}>{lookup.myStats.winRate}%</span><span className={lookup.stats.winRate>lookup.myStats.winRate?'better':''}>{lookup.stats.winRate}%</span></div></div><p className="compare-h2h">{lookup.isSelf?'This is your player ID.':lookup.headToHead.played>0?`Head-to-head: You ${lookup.headToHead.viewerWins} – ${lookup.headToHead.draws} – ${lookup.headToHead.targetWins} ${lookup.user.name} (${lookup.headToHead.played} games)`:'Head-to-head: No online matches played together yet.'}</p>{!lookup.isSelf&&<div className="lookup-actions">{alreadyFriend?<span className="lookup-badge">Already friends</span>:incoming?<button type="button" className="primary" disabled={busy} onClick={()=>void run(async()=>{await api(`/friends/requests/${incoming._id}/accept`,{method:'PATCH'});await refresh();setLookup(v=>v?{...v,isFriend:true}:v);setNotice('Friend request accepted');})}>Accept friend request</button>:<button type="button" className="primary" disabled={busy||lookupSent} onClick={()=>void run(async()=>{await api('/friends/requests',{method:'POST',body:JSON.stringify({publicId:lookup.user.publicId})});setLookupSent(true);setNotice('Friend request sent');})}><UserPlus size={17}/>{lookupSent?'Request sent':'Send friend request'}</button>}</div>}</section>;})()}<div className="friends-scroll">{requests.map(r=><div className="friend-row" key={r._id}><span className="identity-avatar">{r.sender.name[0]}</span><div><strong>{r.sender.name}</strong><small>Wants to be friends</small></div><button className="club-icon" title="Accept friend request" aria-label={`Accept request from ${r.sender.name}`} disabled={busy} onClick={()=>void run(async()=>{await api(`/friends/requests/${r._id}/accept`,{method:'PATCH'});await refresh();setNotice('Friend request accepted');})}><Check size={19}/></button><button className="club-icon danger" title="Decline friend request" aria-label={`Decline request from ${r.sender.name}`} disabled={busy} onClick={()=>void run(async()=>{await api(`/friends/requests/${r._id}/decline`,{method:'PATCH'});await refresh();setNotice('Friend request declined');})}><X size={19}/></button></div>)}<span className="eyebrow">YOUR FRIENDS · {friends.length}</span>{friends.length===0&&<div className="friends-empty"><Users size={32}/><p>Good games start with good company.</p><small>Share {session.user.publicId} to find your friends.</small></div>}{[...friends].sort((a,b)=>Number(online[b.id]||false)-Number(online[a.id]||false)).map(f=><div className="friend-row" key={f.id}><span className="identity-avatar">{f.name[0]}<i className={online[f.id]?'presence-dot live':'presence-dot'}/></span><div><strong>{f.name}</strong><small>{online[f.id]?'Online':'Offline'} · {f.publicId}</small></div><button className="club-icon" disabled={busy||!online[f.id]||match?.status==='active'} title={online[f.id]?'Invite to match':'Friend is offline'} aria-label={`Invite ${f.name}`} onClick={()=>void inviteFriend(f)}><Send size={18}/></button><button className="club-icon danger" disabled={busy} title={`Remove ${f.name}`} aria-label={`Remove ${f.name}`} onClick={()=>setConfirmRemove(f)}><UserMinus size={18}/></button></div>)}</div></DialogContent></Dialog>
  <Dialog open={!!promotion} onOpenChange={open=>{if(!open)setPromotion(null);}}><DialogContent><DialogTitle>Choose your promotion</DialogTitle><DialogDescription>Your pawn has reached the final rank.</DialogDescription><div className="promotion">{['q','r','b','n'].map((p,i)=><button key={p} disabled={busy} onClick={()=>promotion&&void move(promotion.from,promotion.to,p)}><span>{pieceSymbols[i]}</span>{['Queen','Rook','Bishop','Knight'][i]}</button>)}</div></DialogContent></Dialog>
  <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} sound={sound} volume={volume} onSoundChange={updateSound} onVolumeChange={updateVolume} flipped={flipped} onToggleFlip={()=>setFlipped(!flipped)} showHints={showHints} onShowHintsChange={updateHints} autoPromote={autoPromote} onAutoPromoteChange={updateAutoPromote}/>
  <ResultDialog open={resultOpen} onOpenChange={setResultOpen} title={resultTitle} description={`${reason}. ${drawn?'Both players share the result.':`${iWon?'You':opponent?.name||'Your opponent'} won the match.`}`} score={match?.result} drawn={drawn} primaryLabel="Back to lobby" onPrimary={()=>void leave()} rematchLabel={other?'Rematch':undefined} onRematch={other?()=>void rematch():undefined} onCopyPgn={()=>copyText(game.pgn(),'PGN')}/>
  <Dialog open={!!invite} onOpenChange={open=>{if(!open)setInvite(null);}}><DialogContent><DialogTitle>A seat is waiting for you</DialogTitle><DialogDescription>{invite?.from.publicId} invited you to table {invite?.code}.</DialogDescription><div className="dialog-actions"><button className="secondary" onClick={()=>{getRealtime()?.emit('invite:respond',{userId:invite.from.userId,matchId:invite.matchId,accepted:false});setInvite(null);}}>Decline</button><button className="primary" disabled={busy||match?.status==='active'} onClick={()=>{setConfirmJoin(invite.code);setInvite(null);}}>Join match</button></div>{match?.status==='active'&&<p>Finish your current match before joining another.</p>}</DialogContent></Dialog>
  <Dialog open={!!confirmJoin} onOpenChange={open=>{if(!open&&!busy)setConfirmJoin(null);}}><DialogContent><DialogTitle>Join this match?</DialogTitle><DialogDescription>You’re about to join table {confirmJoin}. Ready to play?</DialogDescription><div className="dialog-actions"><button className="secondary" disabled={busy} onClick={()=>setConfirmJoin(null)}>Cancel</button><button className="primary" disabled={busy} onClick={()=>confirmJoin&&void run(()=>join(confirmJoin))}>{busy?'Joining…':'Confirm join'}</button></div></DialogContent></Dialog>
  <Dialog open={confirmQuit} onOpenChange={open=>{if(!open&&!busy)setConfirmQuit(false);}}><DialogContent><DialogTitle>Quit this match?</DialogTitle><DialogDescription>{match?.status==='waiting'?'This will close your waiting room. If an opponent joins before you leave, they will win by resignation.':'Your opponent will win by resignation and the match will end.'}</DialogDescription><div className="dialog-actions"><button className="secondary" disabled={busy} onClick={()=>setConfirmQuit(false)}>Keep playing</button><button className="primary" disabled={busy} onClick={()=>void quit()}>{busy?'Leaving…':'Quit match'}</button></div></DialogContent></Dialog>
  <Dialog open={!!confirmRemove} onOpenChange={open=>{if(!open&&!busy)setConfirmRemove(null);}}><DialogContent><DialogTitle>Remove friend?</DialogTitle><DialogDescription>{confirmRemove?`Remove ${confirmRemove.name} (${confirmRemove.publicId}) from your friend list? You can send a friend request again later.`:''}</DialogDescription><div className="dialog-actions"><button className="secondary" disabled={busy} onClick={()=>setConfirmRemove(null)}>Cancel</button><button className="primary" disabled={busy} onClick={()=>confirmRemove&&void run(async()=>{const target=confirmRemove;await api(`/friends/${target.id}`,{method:'DELETE'});await refresh();setLookup(v=>v&&v.user.id===target.id?{...v,isFriend:false}:v);setConfirmRemove(null);setNotice(`${target.name} removed from friends`);})}>{busy?'Removing…':'Remove'}</button></div></DialogContent></Dialog>
  <Toast message={notice} onClose={()=>setNotice('')}/>
 </main>;
}
