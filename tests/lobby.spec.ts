import {test,expect} from '@playwright/test';
import {Chess} from 'chess.js';

test('practice opens without login and both board views are available',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('board-mode','2d'));
 await page.goto('/');
 await expect(page.getByRole('heading',{name:'Your next move.'})).toBeVisible();
 const desktopBoard=await page.locator('.board-2d').boundingBox();
 const desktopCtrl=await page.locator('.board-controls').boundingBox();
 expect(desktopCtrl!.y).toBeGreaterThanOrEqual(desktopBoard!.y+desktopBoard!.height);
 await expect(page.getByRole('button',{name:'e2 White pawn',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'e2 White pawn',exact:true}).click();
 await page.getByRole('button',{name:'e4 empty, legal move',exact:true}).click();
 await expect(page.getByRole('button',{name:'e4 White pawn',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'3D',exact:true}).click();
 await expect(page.locator('canvas[aria-label="Interactive 3D chess board"]')).toBeVisible();
 await page.getByRole('link',{name:'Online lobby'}).click();
 await expect(page.getByRole('heading',{name:'Welcome back.'})).toBeVisible();
 await page.getByRole('link',{name:'Practice',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Your next move.'})).toBeVisible();
});

async function mockLobby(page:any,moves:string[]=[],status='active',myColor:'w'|'b'='w'){
 const chess=new Chess();moves.forEach(m=>chess.move(m));
 const match={id:'match1',code:'ABC123',white:myColor==='w'?'me':'other',black:myColor==='w'?'other':'me',fen:chess.fen(),moves,status,result:status==='finished'?'0-1':null};
 const token='test.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString('base64')+'.test';
 await page.addInitScript(({token,moves}:{token:string;moves:string[]})=>{
  const session={accessToken:token,user:{id:'me',name:'Deepak',email:'player@example.test',publicId:'NC-A1B2C3'}};
  localStorage.setItem('nocturne_session',JSON.stringify(session));
  localStorage.setItem('nocturne_token',token);localStorage.setItem('board-mode','2d');
  if(moves.length)localStorage.setItem('match:me','match1');
 },{token,moves});
 await page.route((url:URL)=>url.pathname.startsWith('/api/'),async(route:any)=>{
  const path=new URL(route.request().url()).pathname;
  const data=path.endsWith('/friends/requests')?[]:path.endsWith('/friends')?[{id:'other',name:'Aarav',publicId:'NC-112233'}]:path.includes('/users/')?{id:'other',name:'Aarav',publicId:'NC-112233'}:match;
  await route.fulfill({json:{code:200,message:'OK',data}});
 });
 await page.route('**/socket.io/**',route=>route.abort());
 await page.goto('/#online');
}
test('lobby and friends dialog fit a phone',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await mockLobby(page);
 await expect(page.getByRole('heading',{name:'A worthy opponent awaits.'})).toBeVisible();
 await page.getByRole('button',{name:'Friends',exact:true}).click();
 await expect(page.getByRole('dialog')).toBeVisible();
 await expect(page.getByRole('textbox',{name:'Friend user ID'})).toBeVisible();
 await expect(page.getByText('Aarav',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Close',exact:true}).click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await page.screenshot({path:'test-results/lobby-phone.png',fullPage:true});
});
test('online promotion uses a dialog and fullscreen fills phone viewport',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await mockLobby(page,['a4','h5','a5','h4','a6','h3','axb7','hxg2']);
 await page.getByRole('button',{name:'b7 White pawn',exact:true}).click();
 await page.getByRole('button',{name:'a8 Black rook, legal move',exact:true}).click();
 await expect(page.getByRole('dialog')).toBeVisible();
 await expect(page.getByRole('button',{name:'Queen'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Knight'})).toBeVisible();
 await page.getByRole('button',{name:'Close',exact:true}).click();
 await page.getByRole('button',{name:'Fullscreen',exact:true}).click();
 const bounds=await page.locator('.match-stage').boundingBox();
 expect(bounds?.height).toBeGreaterThan(830);
 await expect(page.getByRole('heading',{name:'Move history'})).toBeVisible();
 await page.screenshot({path:'test-results/match-phone.png'});
 await page.getByRole('button',{name:'Exit fullscreen',exact:true}).click();
 await page.setViewportSize({width:844,height:390});
 await page.getByRole('button',{name:'Fullscreen',exact:true}).click();
 expect((await page.locator('.board-2d').boundingBox())!.height).toBeGreaterThan(200);
 await page.getByRole('button',{name:'Hide sidebar',exact:true}).click();
 await expect(page.locator('.match-sidebar')).toBeHidden();
 await page.getByRole('button',{name:'Show sidebar',exact:true}).click();
 await expect(page.locator('.match-sidebar')).toBeVisible();
 await page.screenshot({path:'test-results/match-landscape.png'});
});
test('finished game announces winner and checkmate',async({page})=>{
 await mockLobby(page,['f3','e5','g4','Qh4#'],'finished');
 const dialog=page.getByRole('dialog');
 await expect(dialog.getByRole('heading',{name:'Black wins!'})).toBeVisible();
 await expect(dialog.getByText(/Checkmate/)).toBeVisible();
 await dialog.getByRole('button',{name:'Back to lobby'}).click();
 await expect(page.getByRole('button',{name:'Create match',exact:true})).toBeVisible();
});
test('join confirmation can be cancelled and successful joins show a toast',async({page})=>{
 await mockLobby(page);
 let joins=0;page.on('request',request=>{if(new URL(request.url()).pathname.endsWith('/matches/join'))joins++;});
 await page.getByLabel('Match code',{exact:true}).fill('ABC123');
 await page.getByRole('button',{name:'Join match',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Join this match?'})).toBeVisible();
 expect(joins).toBe(0);
 await page.getByRole('button',{name:'Cancel',exact:true}).click();
 expect(joins).toBe(0);
 await page.getByRole('button',{name:'Join match',exact:true}).click();
 await page.getByRole('button',{name:'Confirm join',exact:true}).click();
 await expect(page.getByRole('status')).toContainText('You joined the match');
 expect(joins).toBe(1);
});
test('quitting and signing out require confirmation',async({page})=>{
 await mockLobby(page,['e4']);
 let quits=0;page.on('request',request=>{if(new URL(request.url()).pathname.endsWith('/quit'))quits++;});
 await page.getByRole('button',{name:'Back to lobby',exact:true}).click();
 await expect(page.getByRole('dialog')).toContainText('Your opponent will win by resignation');
 await page.getByRole('button',{name:'Keep playing',exact:true}).click();
 expect(quits).toBe(0);
 await page.getByRole('button',{name:'Sign out',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Sign out?'})).toBeVisible();
 await page.getByRole('button',{name:'Cancel',exact:true}).click();
 expect(await page.evaluate(()=>!!localStorage.getItem('nocturne_session'))).toBe(true);
 await page.getByRole('button',{name:'Back to lobby',exact:true}).click();
 await page.getByRole('button',{name:'Quit match',exact:true}).click();
 await expect(page.getByRole('button',{name:'Create match',exact:true})).toBeVisible();
 expect(quits).toBe(1);
 await page.getByRole('button',{name:'Sign out',exact:true}).click();
 await page.getByRole('button',{name:'Confirm sign out',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Your next move.'})).toBeVisible();
 expect(await page.evaluate(()=>localStorage.getItem('nocturne_session'))).toBe(null);
});
test('confirmed logout ends an active match before clearing the session',async({page})=>{
 await mockLobby(page,['e4']);
 await expect(page.getByRole('button',{name:'Back to lobby',exact:true})).toBeVisible();
 let quits=0;
 await page.route('**/matches/match1/quit',async route=>{
  quits++;
  await route.fulfill({status:503,json:{message:'Unable to save result. Try again.'}});
 });
 await page.getByRole('button',{name:'Sign out',exact:true}).click();
 await page.getByRole('button',{name:'Confirm sign out',exact:true}).click();
 await expect(page.getByRole('alert')).toContainText('Unable to save result');
 expect(await page.evaluate(()=>!!localStorage.getItem('nocturne_session'))).toBe(true);
 await page.route('**/matches/match1/quit',route=>route.fulfill({json:{code:200,message:'Match ended',data:{status:'finished',result:'0-1'}}}));
 await page.getByRole('button',{name:'Confirm sign out',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Your next move.'})).toBeVisible();
 expect(quits).toBe(1);
 expect(await page.evaluate(()=>localStorage.getItem('nocturne_session'))).toBe(null);
});
test('practice navigation warns before leaving an active match',async({page})=>{
 await mockLobby(page,['e4']);
 await expect(page.getByRole('button',{name:'Back to lobby',exact:true})).toBeVisible();
 await page.getByRole('link',{name:'Practice',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Quit this match?'})).toBeVisible();
 await page.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(page.getByRole('button',{name:'Back to lobby',exact:true})).toBeVisible();
});
test('online lobby seats display captured pieces for both players',async({page})=>{
 await mockLobby(page,['e4']);
 const seats=page.locator('.seat');
 await expect(seats.nth(0).locator('.captures')).toHaveText('All pieces on the board');
 await expect(seats.nth(1).locator('.captures')).toHaveText('All pieces on the board');

 await mockLobby(page,['e4','d5','exd5','Qxd5','Qg4','Bxg4'],'active','w');
 await expect(seats.nth(0)).toContainText('Aarav · Black');
 await expect(seats.nth(0).locator('.captures')).toHaveText('♟ ♛');
 await expect(seats.nth(1)).toContainText('You · White');
 await expect(seats.nth(1).locator('.captures')).toHaveText('♟');

 await mockLobby(page,['e4','d5','exd5','Qxd5','Qg4','Bxg4'],'active','b');
 await expect(seats.nth(0)).toContainText('Aarav · White');
 await expect(seats.nth(0).locator('.captures')).toHaveText('♟');
 await expect(seats.nth(1)).toContainText('You · Black');
 await expect(seats.nth(1).locator('.captures')).toHaveText('♟ ♛');
});
test('online match shows Add to friend list button for non-friend opponent',async({page})=>{
 const chess=new Chess();chess.move('e4');
 const match={id:'match1',code:'ABC123',white:'me',black:'stranger',fen:chess.fen(),moves:['e4'],status:'active',result:null};
 const token='test.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString('base64')+'.test';
 await page.addInitScript(({token}:{token:string})=>{
  const session={accessToken:token,user:{id:'me',name:'Deepak',email:'player@example.test',publicId:'NC-A1B2C3'}};
  localStorage.setItem('nocturne_session',JSON.stringify(session));
  localStorage.setItem('nocturne_token',token);localStorage.setItem('board-mode','2d');
  localStorage.setItem('match:me','match1');
 },{token});
 await page.route((url:URL)=>url.pathname.startsWith('/api/'),async(route:any)=>{
  const path=new URL(route.request().url()).pathname;
  const data=path.endsWith('/friends/requests')?(route.request().method()==='POST'?{ok:true}:[]):path.endsWith('/friends')?[]:path.includes('/users/')?{id:'stranger',name:'Rohan',publicId:'NC-998877'}:match;
  await route.fulfill({json:{code:200,message:'OK',data}});
 });
 await page.route('**/socket.io/**',route=>route.abort());
 await page.goto('/#online');
 const addBtn=page.getByRole('button',{name:'Add to friend list',exact:true});
 await expect(addBtn).toBeVisible();
 await addBtn.click();
 await expect(page.getByRole('status')).toContainText('Friend request sent');
});
test('offline checkmate shows winning modal that closes on cross and outside click, and triggers chess sounds',async({page})=>{
 await page.addInitScript(()=>{
  localStorage.setItem('board-mode','2d');
  (window as any).__oscCount=0;(window as any).__noiseCount=0;
  const NativeCtx=window.AudioContext;
  window.AudioContext=class extends NativeCtx{
   createOscillator(){(window as any).__oscCount++;return super.createOscillator();}
   createBufferSource(){(window as any).__noiseCount++;return super.createBufferSource();}
  } as typeof AudioContext;
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Change mode',exact:true}).click();
 await page.getByText('Two players',{exact:true}).click();
 await page.getByRole('button',{name:'Start game',exact:true}).click();

 // Normal move (1 oscillator + 1 noise burst)
 await page.getByRole('button',{name:'f2 White pawn',exact:true}).click();
 await page.getByRole('button',{name:'f3 empty, legal move',exact:true}).click();
 const afterMove=await page.evaluate(()=>({osc:(window as any).__oscCount,noise:(window as any).__noiseCount}));
 expect(afterMove.osc).toBe(1);
 expect(afterMove.noise).toBe(1);

 // Capture (2 oscillators + 2 noise bursts, distinct from normal move)
 await page.getByRole('button',{name:'e7 Black pawn',exact:true}).click();
 await page.getByRole('button',{name:'e5 empty, legal move',exact:true}).click();
 await page.getByRole('button',{name:'g2 White pawn',exact:true}).click();
 await page.getByRole('button',{name:'g4 empty, legal move',exact:true}).click();
 await page.getByRole('button',{name:'d8 Black queen',exact:true}).click();
 await page.getByRole('button',{name:'h4 empty, legal move',exact:true}).click();

 const dialog=page.getByRole('dialog');
 await expect(dialog).toBeVisible();
 await expect(dialog.getByRole('heading',{name:'Black wins!'})).toBeVisible();
 await expect(dialog.getByText(/Checkmate/)).toBeVisible();
 const afterMate=await page.evaluate(()=>(window as any).__oscCount);
 expect(afterMate).toBeGreaterThan(afterMove.osc+5);

 // Close via cross button
 await dialog.getByRole('button',{name:'Close',exact:true}).click();
 await expect(dialog).toBeHidden();

 // Undo and replay checkmate, then close by clicking outside the modal
 await page.getByRole('button',{name:'Undo move',exact:true}).click();
 await page.getByRole('button',{name:'d8 Black queen',exact:true}).click();
 await page.getByRole('button',{name:'h4 empty, legal move',exact:true}).click();
 await expect(dialog).toBeVisible();
 await page.locator('[data-slot="dialog-overlay"]').click({position:{x:10,y:10}});
 await expect(dialog).toBeHidden();

 // Verify capture sound triggers multi-hit impact distinct from normal move
 await page.getByRole('button',{name:'New game',exact:true}).click();
 await page.getByRole('button',{name:'Start game',exact:true}).click();
 await page.getByRole('button',{name:'e2 White pawn',exact:true}).click();
 await page.getByRole('button',{name:'e4 empty, legal move',exact:true}).click();
 await page.getByRole('button',{name:'d7 Black pawn',exact:true}).click();
 await page.getByRole('button',{name:'d5 empty, legal move',exact:true}).click();
 const beforeCapture=await page.evaluate(()=>({osc:(window as any).__oscCount,noise:(window as any).__noiseCount}));
 await page.getByRole('button',{name:'e4 White pawn',exact:true}).click();
 await page.getByRole('button',{name:'d5 Black pawn, legal move',exact:true}).click();
 const afterCapture=await page.evaluate(()=>({osc:(window as any).__oscCount,noise:(window as any).__noiseCount}));
 expect(afterCapture.osc-beforeCapture.osc).toBe(2);
 expect(afterCapture.noise-beforeCapture.noise).toBe(2);

 // Practice header mute stops all move/capture sounds
 await page.getByRole('button',{name:'Mute sound',exact:true}).click();
 const beforeMuted=await page.evaluate(()=>({osc:(window as any).__oscCount,noise:(window as any).__noiseCount}));
 await page.getByRole('button',{name:'e7 Black pawn',exact:true}).click();
 await page.getByRole('button',{name:'e6 empty, legal move',exact:true}).click();
 const afterMuted=await page.evaluate(()=>({osc:(window as any).__oscCount,noise:(window as any).__noiseCount}));
 expect(afterMuted).toEqual(beforeMuted);

 // Verify draw sound and draw modal via threefold repetition
 await page.getByRole('button',{name:'New game',exact:true}).click();
 await page.getByRole('button',{name:'Start game',exact:true}).click();
 const repMoves=[
  ['g1 White knight','f3 empty, legal move'],
  ['g8 Black knight','f6 empty, legal move'],
  ['f3 White knight','g1 empty, legal move'],
  ['f6 Black knight','g8 empty, legal move'],
  ['g1 White knight','f3 empty, legal move'],
  ['g8 Black knight','f6 empty, legal move'],
  ['f3 White knight','g1 empty, legal move'],
  ['f6 Black knight','g8 empty, legal move'],
 ];
 for(const [from,to] of repMoves){
  await page.getByRole('button',{name:from,exact:true}).click();
  await page.getByRole('button',{name:to,exact:true}).click();
 }
 await expect(dialog.getByRole('heading',{name:'A well-played draw.'})).toBeVisible();
 await page.locator('[data-slot="dialog-overlay"]').click({position:{x:10,y:10}});
 await expect(dialog).toBeHidden();
});
test('online winning modal closes on cross and outside click',async({page,context})=>{
 await mockLobby(page,['f3','e5','g4','Qh4#'],'finished');
 const dialog=page.getByRole('dialog');
 await expect(dialog).toBeVisible({timeout:10000});
 await dialog.getByRole('button',{name:'Close',exact:true}).click();
 await expect(dialog).toBeHidden();

 const page2=await context.newPage();
 await page2.bringToFront();
 await mockLobby(page2,['f3','e5','g4','Qh4#'],'finished');
 const dialog2=page2.getByRole('dialog');
 await expect(dialog2).toBeVisible({timeout:10000});
 await page2.locator('[data-slot="dialog-overlay"]').click({position:{x:10,y:10}});
 await expect(dialog2).toBeHidden();
});
test('settings icon and volume slider work in both practice and online lobby',async({page,context})=>{
 await page.addInitScript(()=>localStorage.setItem('board-mode','2d'));
 await page.goto('/');

 // Practice New game dialog has sound volume adjustment
 await page.getByRole('button',{name:'New game',exact:true}).click();
 const setupDialog=page.getByRole('dialog');
 await expect(setupDialog.getByText('Sound volume')).toBeVisible();
 await setupDialog.getByRole('button',{name:'Low',exact:true}).click();
 await expect(setupDialog.locator('.volume-value')).toHaveText('Low · 25%');
 await setupDialog.getByRole('button',{name:'Cancel',exact:true}).click();

 // Practice header Settings icon opens Table settings with multiple adjustment options
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 const settingsDialog=page.getByRole('dialog');
 await expect(settingsDialog.getByRole('heading',{name:'Table settings'})).toBeVisible();
 await expect(settingsDialog.locator('.volume-value')).toHaveText('Low · 25%');
 await settingsDialog.getByRole('button',{name:'High',exact:true}).click();
 await expect(settingsDialog.locator('.volume-control')).toHaveClass(/is-adjusting/);
 await expect(settingsDialog.locator('.volume-value')).toHaveText('High · 100%');
 await settingsDialog.getByRole('button',{name:'Done',exact:true}).click();

 // Online lobby has Settings icon sharing volume and adjustment options
 const page2=await context.newPage();
 await page2.setViewportSize({width:390,height:844});
 await mockLobby(page2,['e4']);
 await expect(page2.getByRole('button',{name:'Friends',exact:true})).toHaveCount(0);
 await expect(page2.getByRole('button',{name:'Open friends',exact:true})).toHaveCount(0);
 await page2.getByRole('button',{name:'Fullscreen',exact:true}).click();
 await expect(page2.getByRole('button',{name:'Settings',exact:true})).toBeVisible();
 await page2.getByRole('button',{name:'Settings',exact:true}).click();
 const settingsDialog2=page2.getByRole('dialog');
 await expect(settingsDialog2.getByRole('heading',{name:'Table settings'})).toBeVisible();
 await expect(settingsDialog2.locator('.volume-value')).toHaveText('High · 100%');
 await settingsDialog2.getByRole('button',{name:'Low',exact:true}).click();
 await expect(settingsDialog2.locator('.volume-value')).toHaveText('Low · 25%');
 await settingsDialog2.getByRole('button',{name:'Done',exact:true}).click();
 expect(await page2.evaluate(()=>localStorage.getItem('nocturne_volume'))).toBe('25');
 expect(await page2.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();

 // Practice phone fullscreen also exposes Settings button
 const page3=await context.newPage();
 await page3.setViewportSize({width:390,height:844});
 await page3.addInitScript(()=>localStorage.setItem('board-mode','2d'));
 await page3.goto('/');
 await page3.getByRole('button',{name:'View board fullscreen',exact:true}).click();
 await expect(page3.getByRole('button',{name:'Settings',exact:true})).toBeVisible();
 await page3.getByRole('button',{name:'Settings',exact:true}).click();
 await expect(page3.getByRole('dialog').getByRole('heading',{name:'Table settings'})).toBeVisible();
});
test('resignation banner distinguishes who resigned and friends dialog supports decline and remove',async({page,context})=>{
 const chess=new Chess();chess.move('e4');
 const resignedMatch={id:'match1',code:'ABC123',white:'me',black:'other',fen:chess.fen(),moves:['e4'],status:'finished',result:'0-1',endReason:'resignation'};
 const token='test.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString('base64')+'.test';
 await page.addInitScript(({token}:{token:string})=>{
  const session={accessToken:token,user:{id:'me',name:'Deepak',email:'player@example.test',publicId:'NC-A1B2C3'}};
  localStorage.setItem('nocturne_session',JSON.stringify(session));
  localStorage.setItem('nocturne_token',token);localStorage.setItem('board-mode','2d');
  localStorage.setItem('match:me','match1');
 },{token});
 await page.route((url:URL)=>url.pathname.startsWith('/api/'),async(route:any)=>{
  const path=new URL(route.request().url()).pathname;
  const data=path.endsWith('/friends/requests')?[]:path.endsWith('/friends')?[]:path.includes('/users/')?{id:'other',name:'Aarav',publicId:'NC-112233'}:resignedMatch;
  await route.fulfill({json:{code:200,message:'OK',data}});
 });
 await page.route('**/socket.io/**',route=>route.abort());
 await page.goto('/#online');
 await expect(page.getByRole('dialog')).toContainText('You resigned.');

 // Verify decline request & remove friend actions
 const page2=await context.newPage();
 let declined=0,removed=0;
 await page2.addInitScript(({token}:{token:string})=>{
  const session={accessToken:token,user:{id:'me',name:'Deepak',email:'player@example.test',publicId:'NC-A1B2C3'}};
  localStorage.setItem('nocturne_session',JSON.stringify(session));
  localStorage.setItem('nocturne_token',token);localStorage.setItem('board-mode','2d');
 },{token});
 await page2.route((url:URL)=>url.pathname.startsWith('/api/'),async(route:any)=>{
  const path=new URL(route.request().url()).pathname;
  if(path.endsWith('/decline')){declined++;await route.fulfill({json:{code:200,message:'Declined',data:{status:'declined'}}});return;}
  if(route.request().method()==='DELETE'&&path.includes('/friends/')){removed++;await route.fulfill({json:{code:200,message:'Removed',data:{removed:true}}});return;}
  const data=path.endsWith('/friends/requests')?[{_id:'req1',sender:{name:'Kiran',publicId:'NC-556677'}}]:path.endsWith('/friends')?[{id:'507f1f77bcf86cd799439022',name:'Aarav',publicId:'NC-112233'}]:[];
  await route.fulfill({json:{code:200,message:'OK',data}});
 });
 await page2.route('**/socket.io/**',route=>route.abort());
 await page2.goto('/#online');
 await page2.getByRole('button',{name:'Friends',exact:true}).click();
 await page2.getByRole('button',{name:'Decline request from Kiran',exact:true}).click();
 await page2.getByRole('button',{name:'Remove Aarav',exact:true}).click();
 const removeDialog=page2.getByRole('dialog',{name:'Remove friend?'});
 await expect(removeDialog).toBeVisible();
 expect(removed).toBe(0);
 await removeDialog.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(removeDialog).toBeHidden();
 expect(removed).toBe(0);
 await page2.getByRole('button',{name:'Remove Aarav',exact:true}).click();
 await page2.getByRole('dialog',{name:'Remove friend?'}).getByRole('button',{name:'Remove',exact:true}).click();
 expect(declined).toBe(1);
 expect(removed).toBe(1);
});
test('player lookup shows online stats comparison before sending friend request',async({page})=>{
 const token='test.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString('base64')+'.test';
 let sentRequests=0;
 await page.addInitScript(({token}:{token:string})=>{
  const session={accessToken:token,user:{id:'me',name:'Deepak',email:'player@example.test',publicId:'NC-A1B2C3'}};
  localStorage.setItem('nocturne_session',JSON.stringify(session));
  localStorage.setItem('nocturne_token',token);localStorage.setItem('board-mode','2d');
 },{token});
 await page.route((url:URL)=>url.pathname.startsWith('/api/'),async(route:any)=>{
  const req=route.request();
  const path=new URL(req.url()).pathname;
  if(path.endsWith('/users/lookup/NC-998877')){
   await route.fulfill({json:{code:200,message:'OK',data:{
    user:{id:'stranger',name:'Rohan',publicId:'NC-998877'},
    isSelf:false,
    isFriend:false,
    stats:{played:10,wins:7,draws:1,losses:2,winRate:70},
    myStats:{played:8,wins:4,draws:2,losses:2,winRate:50},
    headToHead:{played:3,viewerWins:1,targetWins:2,draws:0},
   }}});
   return;
  }
  if(path.endsWith('/friends/requests')&&req.method()==='POST'){
   sentRequests++;
   await route.fulfill({json:{code:201,message:'OK',data:{ok:true}}});
   return;
  }
  const data=path.endsWith('/friends/requests')?[]:path.endsWith('/friends')?[]:path.endsWith('/matches')?{active:null,recent:[],stats:{wins:4,draws:2,losses:2}}:[];
  await route.fulfill({json:{code:200,message:'OK',data}});
 });
 await page.route('**/socket.io/**',route=>route.abort());
 await page.setViewportSize({width:390,height:844});
 await page.goto('/#online');
 await page.getByRole('button',{name:'Friends',exact:true}).click();
 await page.getByRole('textbox',{name:'Friend user ID'}).fill('NC-998877');
 await page.getByRole('button',{name:'Find player',exact:true}).click();

 // Preview card shows opponent online stats & head-to-head without immediately sending a friend request
 expect(sentRequests).toBe(0);
 const card=page.getByRole('region',{name:'Player stats comparison'});
 await expect(card).toContainText('Rohan');
 await expect(card).toContainText('70%');
 await expect(card).toContainText('50%');
 await expect(card).toContainText('Head-to-head: You 1 – 0 – 2 Rohan (3 games)');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();

 // Clicking Send friend request triggers the POST request
 await card.getByRole('button',{name:'Send friend request',exact:true}).click();
 await expect(page.getByRole('status')).toContainText('Friend request sent');
 expect(sentRequests).toBe(1);
});
test('practice supports clocks, material advantage, move replay, tap-to-move, and resign',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('board-mode','2d'));
 await page.goto('/');

 // Configure Two players + 5 min clock
 await page.getByRole('button',{name:'Change mode',exact:true}).click();
 await page.getByText('Two players',{exact:true}).click();
 await page.getByText('5 min',{exact:true}).click();
 await page.getByRole('button',{name:'Start game',exact:true}).click();
 await expect(page.locator('.player-clock').first()).toHaveText('5:00');

 // 2D board tiles allow touch scrolling instead of locking touch-action: none
 const tileTouch=await page.locator('.board-2d .tile').first().evaluate(el=>getComputedStyle(el).touchAction);
 expect(tileTouch).not.toBe('none');

 // Tap-to-move e2 -> e4
 await page.getByRole('button',{name:'e2 White pawn',exact:true}).click();
 await page.getByRole('button',{name:'e4 empty, legal move',exact:true}).click();
 await expect(page.getByRole('button',{name:'e4 White pawn',exact:true})).toBeVisible();

 // Black moves d5, White captures exd5 -> +1 material advantage
 await page.getByRole('button',{name:'d7 Black pawn',exact:true}).click();
 await page.getByRole('button',{name:'d5 empty, legal move',exact:true}).click();
 await page.getByRole('button',{name:'e4 White pawn',exact:true}).click();
 await page.getByRole('button',{name:'d5 Black pawn, legal move',exact:true}).click();
 await expect(page.locator('.player:not(.top) .adv')).toHaveText('+1');

 // Replay moves via Previous / Live navigation
 await page.getByRole('button',{name:'Previous move',exact:true}).click();
 await expect(page.getByText('Viewing move 2 / 3')).toBeVisible();
 await expect(page.getByRole('button',{name:'d5 Black pawn',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Live',exact:true}).click();
 await expect(page.getByRole('button',{name:'d5 White pawn',exact:true})).toBeVisible();

 // Resign opens winning dialog for opponent
 await page.getByRole('button',{name:'Resign',exact:true}).click();
 await expect(page.getByRole('dialog')).toContainText('Resignation');
});
test('online supports draw offers, clocks, premoves, and match history record',async({page,context})=>{
 const chess=new Chess();chess.move('e4');
 const activeTimedMatch={id:'match1',code:'ABC123',white:'me',black:'other',fen:chess.fen(),moves:['e4'],status:'active',result:null,timeControl:{initialMs:300000,incrementMs:0},whiteTimeMs:298000,blackTimeMs:300000,turnStartedAt:new Date().toISOString(),drawOfferBy:'other'};
 const token='test.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString('base64')+'.test';
 let acceptedDraw=0;
 await page.addInitScript(({token}:{token:string})=>{
  const session={accessToken:token,user:{id:'me',name:'Deepak',email:'player@example.test',publicId:'NC-A1B2C3'}};
  localStorage.setItem('nocturne_session',JSON.stringify(session));
  localStorage.setItem('nocturne_token',token);localStorage.setItem('board-mode','2d');
  localStorage.setItem('match:me','match1');
 },{token});
 await page.route((url:URL)=>url.pathname.startsWith('/api/'),async(route:any)=>{
  const path=new URL(route.request().url()).pathname;
  if(path.endsWith('/draw')){acceptedDraw++;await route.fulfill({json:{code:200,message:'OK',data:{...activeTimedMatch,status:'finished',result:'1/2-1/2',endReason:'agreement',drawOfferBy:null}}});return;}
  const data=path.endsWith('/friends/requests')?[]:path.endsWith('/friends')?[]:path.includes('/users/')?{id:'other',name:'Aarav',publicId:'NC-112233'}:path.endsWith('/matches')?{active:activeTimedMatch,recent:[],stats:{wins:0,draws:0,losses:0}}:activeTimedMatch;
  await route.fulfill({json:{code:200,message:'OK',data}});
 });
 await page.route('**/socket.io/**',route=>route.abort());
 await page.goto('/#online');

 // Clocks visible and premove can be queued while opponent's turn
 await expect(page.locator('.seat-clock')).toHaveCount(2);
 await page.getByRole('button',{name:'d2 White pawn',exact:true}).click();
 await page.getByRole('button',{name:'d4 empty',exact:true}).click();
 await expect(page.locator('.seat-status').nth(1)).toHaveText('PREMOVE SET');

 // Draw offer banner can be accepted
 await expect(page.getByText('Aarav offers a draw.')).toBeVisible();
 await page.getByRole('button',{name:'Accept',exact:true}).click();
 expect(acceptedDraw).toBe(1);
 await expect(page.getByRole('dialog')).toContainText('Draw by agreement');

 // Lobby shows player record & recent games when not in a match
 const page2=await context.newPage();
 const finishedGame={id:'old1',code:'XYZ999',white:'me',black:'other',fen:chess.fen(),moves:['e4'],status:'finished',result:'1-0',endReason:'checkmate'};
 await page2.addInitScript(({token}:{token:string})=>{
  const session={accessToken:token,user:{id:'me',name:'Deepak',email:'player@example.test',publicId:'NC-A1B2C3'}};
  localStorage.setItem('nocturne_session',JSON.stringify(session));
  localStorage.setItem('nocturne_token',token);localStorage.setItem('board-mode','2d');
 },{token});
 await page2.route((url:URL)=>url.pathname.startsWith('/api/'),async(route:any)=>{
  const path=new URL(route.request().url()).pathname;
  const data=path.endsWith('/friends/requests')?[]:path.endsWith('/friends')?[]:path.endsWith('/matches')?{active:null,recent:[finishedGame],stats:{wins:1,draws:0,losses:0}}:[];
  await route.fulfill({json:{code:200,message:'OK',data}});
 });
 await page2.route('**/socket.io/**',route=>route.abort());
 await page2.goto('/#online');
 await expect(page2.getByRole('heading',{name:'Recent games'})).toBeVisible();
 await expect(page2.getByText('1 Wins')).toBeVisible();
 await expect(page2.getByText('Won · 1-0')).toBeVisible();
});
test('full site fits small phone viewport without horizontal overflow',async({page,context})=>{
 await page.setViewportSize({width:360,height:780});
 await page.addInitScript(()=>localStorage.setItem('board-mode','2d'));
 await page.goto('/');
 await expect(page.getByRole('heading',{name:'Your next move.'})).toBeVisible();
 expect(await page.evaluate(()=>window.scrollY)).toBe(0);
 const phoneBoard=await page.locator('.board-2d').boundingBox();
 const phoneCtrl=await page.locator('.board-controls').boundingBox();
 expect(phoneCtrl!.y).toBeGreaterThanOrEqual(phoneBoard!.y+phoneBoard!.height);
 await page.getByRole('button',{name:'e2 White pawn',exact:true}).click();
 await page.getByRole('button',{name:'e4 empty, legal move',exact:true}).click();
 await expect(page.getByRole('button',{name:'e4 White pawn',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>window.scrollY)).toBe(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();

 // Practice New game & Settings dialogs fit 360px phone
 await page.getByRole('button',{name:'New game',exact:true}).click();
 await expect(page.getByRole('dialog')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await page.getByRole('button',{name:'Cancel',exact:true}).click();

 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await expect(page.getByRole('dialog')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await page.getByRole('button',{name:'Done',exact:true}).click();

 // Auth screen fits 360px phone
 await page.getByRole('link',{name:'Online lobby'}).click();
 await expect(page.getByRole('heading',{name:'Welcome back.'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();

 // Online match + fullscreen fit 360px phone
 const page2=await context.newPage();
 await page2.setViewportSize({width:360,height:780});
 await mockLobby(page2,['e4','e5']);
 await expect(page2.getByRole('button',{name:'Resign',exact:true})).toBeVisible();
 expect(await page2.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await page2.getByRole('button',{name:'Fullscreen',exact:true}).click();
 expect(await page2.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
test('exposes valid PWA manifest, service worker, icons, and phone install button',async({page,request})=>{
 const manifestRes=await request.get('/manifest.webmanifest');
 expect(manifestRes.status()).toBe(200);
 const manifest=await manifestRes.json();
 expect(manifest.name).toBe('Nocturne Chess');
 expect(manifest.display).toBe('standalone');
 expect(manifest.orientation).toBeUndefined();
 for(const path of ['/sw.js','/icons/icon-192.png','/icons/icon-512.png','/icons/icon-maskable-512.png','/icons/apple-touch-icon.png']){
  const res=await request.get(path);
  expect(res.status()).toBe(200);
 }

 await page.setViewportSize({width:360,height:780});
 await page.addInitScript(()=>localStorage.setItem('board-mode','2d'));
 await page.goto('/');
 await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href','/manifest.webmanifest');

 await page.evaluate(()=>{
  (window as any).__pwaPrompted=0;
  const ev=new Event('beforeinstallprompt',{cancelable:true}) as any;
  ev.prompt=async()=>{ (window as any).__pwaPrompted+=1; };
  ev.userChoice=Promise.resolve({outcome:'accepted',platform:'web'});
  window.dispatchEvent(ev);
 });

 const installBtn=page.getByRole('button',{name:'Install app'});
 await expect(installBtn).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await installBtn.click();
 await expect(installBtn).toBeHidden();
 expect(await page.evaluate(()=>(window as any).__pwaPrompted)).toBe(1);

 // Update prompt opens when a newer build is ready and closes cleanly via Close button
 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('nocturne:update-ready')));
 const updateDialog=page.getByRole('dialog',{name:'Update available'});
 await expect(updateDialog).toBeVisible();
 await expect(updateDialog.getByRole('button',{name:'Update now',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await updateDialog.getByRole('button',{name:'Close',exact:true}).click();
 await expect(updateDialog).toBeHidden();

 // Active match in progress suppresses update prompt mid-game
 await page.getByRole('button',{name:'e2 White pawn',exact:true}).click();
 await page.getByRole('button',{name:'e4 empty, legal move',exact:true}).click();
 await expect(page.getByRole('button',{name:'e4 White pawn',exact:true})).toBeVisible();
 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('nocturne:update-ready')));
 await expect(updateDialog).toBeHidden();
});


