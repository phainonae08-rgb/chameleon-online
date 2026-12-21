/* Chameleon Online - room, movement, paint and round-state transport. */
(()=>{
'use strict';
let socket=null,roomCode=null,playerId=null,host=false,role='hider',sceneRef=null,shadowRef=null,remotes=new Map(),sendClock=0,latestRoom=null,paintCache=new Map(),paintClock=0,paintTimer=null,phase='lobby';
const $=id=>document.getElementById(id);
function ui(){
 const card=document.querySelector('#menu .card');if(!card||$('mp-panel'))return;
 const panel=document.createElement('section');panel.id='mp-panel';panel.innerHTML=`
 <div class="mp-head">ONLINE MULTIPLAYER <span id="mp-status">Not connected</span></div>
 <label class="mp-label">Player name</label><input id="mp-name" maxlength="18" value="Player" autocomplete="nickname">
 <label class="mp-label">Server address</label><input id="mp-server" value="${location.origin}" inputmode="url" autocomplete="url">
 <div class="mp-actions"><button id="mp-create" type="button">Create room</button></div>
 <div class="mp-join"><input id="mp-code" maxlength="5" placeholder="ROOM CODE" autocapitalize="characters"><button id="mp-join" type="button">Join</button></div>
 <div id="mp-room" hidden><strong>Room <span id="mp-roomcode"></span></strong><p id="mp-players">Waiting for another player…</p><p id="mp-role"></p><small>Choose the same map on every connected device.</small></div>
 <p class="mp-note">Both players must use the same server address. For an online deployment, paste your hosted server URL here.</p>`;
 const btns=$('btns');card.insertBefore(panel,btns);
 const status=t=>{$('mp-status').textContent=t};
 function connect(action){
  const url=$('mp-server').value.trim().replace(/\/$/,'');if(!/^https?:\/\//i.test(url)){status('Enter a valid server URL');return}
  const name=$('mp-name').value.trim()||'Player';if(socket){socket.disconnect();socket=null}
  status('Connecting…');$('mp-create').disabled=$('mp-join').disabled=true;
  socket=io(url,{transports:['websocket','polling'],timeout:20000,reconnection:true,reconnectionAttempts:12});
  socket.once('connect',()=>{
   socket.on('player:update',receiveState);
   socket.on('paint:update',receivePaint);
   socket.on('round:phase',r=>{phase=r.phase;document.dispatchEvent(new CustomEvent('onlinephase',{detail:r}));});
   socket.on('game:shot',r=>{document.dispatchEvent(new CustomEvent('onlineshot',{detail:r}));});
   socket.on('game:eliminated',r=>{document.dispatchEvent(new CustomEvent('onlineeliminated',{detail:r}));});
   socket.on('game:over',r=>{document.dispatchEvent(new CustomEvent('onlinegameover',{detail:r}));});
   const event=action==='create'?'room:create':'room:join',data=action==='create'?{name}:{name,roomCode:$('mp-code').value.trim().toUpperCase()};
   socket.emit(event,data,res=>{
    $('mp-create').disabled=$('mp-join').disabled=false;
    if(!res?.ok){status(res?.error||'Could not join room');socket.disconnect();socket=null;return}
    roomCode=res.roomCode;playerId=res.playerId;host=!!res.host;status('Connected');$('mp-room').hidden=false;$('mp-roomcode').textContent=roomCode;$('btns').hidden=true;$('st').textContent='Waiting for a second player to join…';
   });
  });
  socket.once('connect_error',err=>{status('Connection failed: '+(err.message||'check server URL'));$('mp-create').disabled=$('mp-join').disabled=false});
  socket.on('disconnect',()=>status('Disconnected — reconnecting…'));
  socket.on('room:state',r=>{
   if(r.code!==roomCode)return;latestRoom=r;host=r.hostId===playerId;$('btns').hidden=r.players.length<2;
   $('mp-players').textContent=r.players.map(p=>p.name+(p.id===playerId?' (you)':'')).join('  •  ')+'  ('+r.players.length+'/8)';
   const me=r.players.find(p=>p.id===playerId);if(me){role=me.role;phase=r.phase||phase;$('mp-role').textContent='Your role: '+role.toUpperCase()+(role==='seeker'?' — find the other players.':' — camouflage and hide.');}
   if(sceneRef){const ids=new Set(r.players.map(p=>p.id));for(const [id,remote] of remotes)if(!ids.has(id)){remote.ch.top.dispose(false,true);remote.root.dispose();remotes.delete(id);paintCache.delete(id)}for(const p of r.players)if(p.id!==playerId)addRemote(p.id,p.name)}
  });
  socket.on('roles:assigned',r=>{const me=r.players.find(p=>p.id===playerId);if(me){role=me.role;phase=r.phase||phase;$('mp-role').textContent='Your role: '+role.toUpperCase()+(role==='seeker'?' — find the other players.':' — camouflage and hide.');document.dispatchEvent(new CustomEvent('onlinerole',{detail:{role,players:r.players}}));}});
 }
 $('mp-create').onclick=()=>connect('create');$('mp-join').onclick=()=>connect('join');
}
function attach(scene,sg){sceneRef=scene;shadowRef=sg;for(const r of remotes.values()){r.ch.top.dispose(false,true);r.root.dispose()}remotes.clear();if(latestRoom)for(const p of latestRoom.players)if(p.id!==playerId)addRemote(p.id,p.name);}
async function addRemote(id,name){
 if(!sceneRef||remotes.has(id)||typeof loadChameleon!=='function')return;
 const root=new BABYLON.TransformNode('remote_'+id,sceneRef);
 try{const ch=await loadChameleon(sceneRef,shadowRef);ch.top.parent=root;ch.meshes.forEach(m=>{m.isPickable=true;m.checkCollisions=false});const paintTargets=PaintSys.mirror(ch,paintCache.get(id));remotes.set(id,{root,ch,paintTargets,target:{x:0,y:0,z:0,yaw:0,crouched:false,moving:false},state:{feet:new BABYLON.Vector3(),vx:0,vy:0,vz:0,grounded:true,crouched:false,ca:0,hm:1,hk:1},name});}
 catch(e){console.warn('Remote chameleon failed to load',e);root.dispose();}
}
function receiveState(p){let r=remotes.get(p.id);if(!r){addRemote(p.id,'Player').then(()=>receiveState(p));return}Object.assign(r.target,p.state||{});}
async function receivePaint(packet){if(!packet||!packet.id||!packet.data)return;try{let data=packet.data instanceof Uint8Array?packet.data:new Uint8Array(packet.data);if(packet.compressed&&typeof DecompressionStream!=='undefined'){const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'));data=new Uint8Array(await new Response(stream).arrayBuffer())}if(packet.rawLength&&data.length!==packet.rawLength)return;paintCache.set(packet.id,data.slice());const r=remotes.get(packet.id);if(r){let off=0;for(const t of r.paintTargets){const n=t.painter.data.length;if(off+n<=data.length){t.painter.data.set(data.subarray(off,off+n));t.tex.update(t.painter.data)}off+=n;}}}catch(e){console.warn('Could not apply remote paint snapshot',e)}}
function paintChanged(force){if(!socket?.connected)return;const now=performance.now();if(!force&&now-paintClock<500){clearTimeout(paintTimer);paintTimer=setTimeout(()=>paintChanged(true),Math.max(30,500-(now-paintClock)));return}paintClock=now;try{const parts=PaintSys.snapshot(),total=parts.reduce((n,a)=>n+a.byteLength,0);if(total>10*1024*1024){console.warn('Paint sync skipped: atlas snapshot too large');return}const raw=new Uint8Array(total);let off=0;for(const a of parts){raw.set(a,off);off+=a.length}const send=async()=>{let data=raw,compressed=false;try{if(typeof CompressionStream!=='undefined'){const stream=new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'));data=new Uint8Array(await new Response(stream).arrayBuffer());compressed=true}}catch(e){}if(socket?.connected)socket.emit('paint:update',{data,rawLength:raw.length,compressed})};send()}catch(e){console.warn('Paint sync failed',e)}}

function update(dt,pl,pose){
 if(!socket?.connected||!pl)return;sendClock+=dt;if(sendClock>=.066){sendClock=0;socket.emit('player:update',{x:pl.feet.x,y:pl.feet.y,z:pl.feet.z,yaw:pl.yaw,crouched:!!pl.crouched,pose:pose?.pose||'stand',moving:Math.hypot(pl.vx||0,pl.vz||0)>.35});}
 for(const r of remotes.values()){const t=r.target,s=r.state,k=1-Math.exp(-14*dt),nx=Number(t.x)||0,ny=Number(t.y)||0,nz=Number(t.z)||0,dx=nx-s.feet.x,dz=nz-s.feet.z;s.vx=dt>0?dx/dt:0;s.vz=dt>0?dz/dt:0;s.feet.x+=dx*k;s.feet.y+=(ny-s.feet.y)*k;s.feet.z+=dz*k;s.crouched=!!t.crouched;s.grounded=true;s.vy=0;r.root.position.copyFrom(s.feet);let d=(Number(t.yaw)||0)-r.root.rotation.y;d=Math.atan2(Math.sin(d),Math.cos(d));r.root.rotation.y+=d*k;r.ch.tick(s,dt);}
}
function init(){ui();}
window.MP={
 init,attach,update,paintChanged,
 get connected(){return !!socket?.connected},
 get role(){return role},
 get playerId(){return playerId},
 get roomCode(){return roomCode},
 get host(){return host},
 get currentPhase(){return phase},
 setPhase(p){
  if(socket?.connected&&host){
   socket.emit('round:phase',{phase:p});
  }
 },
 shoot(id){
  if(socket?.connected)socket.emit('game:shot',{targetId:id||null});
 },
 reload(){
  if(socket?.connected)socket.emit('game:reload');
 },
 get remotes(){return remotes}
};get connected(){return !!socket?.connected},get role(){return role},get playerId(){return playerId},get roomCode(){return roomCode},get host(){return host},get phase(){return phase},phase(p){if(socket?.connected&&host)socket.emit('round:phase',{phase:p})},shoot(id){if(socket?.connected)socket.emit('game:shot',{targetId:id||null})},reload(){if(socket?.connected)socket.emit('game:reload')},get remotes(){return remotes}};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
