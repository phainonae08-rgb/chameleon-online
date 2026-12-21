'use strict';
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true, methods: ['GET','POST'] }, pingInterval: 20000, pingTimeout: 30000, maxHttpBufferSize: 12 * 1024 * 1024 });
const PORT = process.env.PORT || 3000;
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req,res) => res.json({ ok:true, service:'chameleon-online', rooms:rooms.size }));
const rooms = new Map();
const code = () => { const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s=''; for(let i=0;i<5;i++) s+=chars[Math.floor(Math.random()*chars.length)]; return s; };
const safeName = v => String(v||'Player').replace(/[<>\u0000-\u001f]/g,'').trim().slice(0,18) || 'Player';
function publicRoom(r) { return { code:r.code, hostId:r.hostId, phase:r.phase, players:[...r.players.values()].map(p=>({id:p.id,name:p.name,role:p.role,alive:p.alive,state:p.state})) }; }
function emitRoom(r) { io.to(r.code).emit('room:state', publicRoom(r)); }
function leave(socket) {
  const c=socket.data.roomCode; if(!c)return;
  const r=rooms.get(c); socket.data.roomCode=null;
  if(!r)return;
  r.players.delete(socket.id);
  if(!r.players.size){rooms.delete(c);return;}
  if(r.hostId===socket.id)r.hostId=r.players.keys().next().value;
  if(r.phase==='seek'&&![...r.players.values()].some(p=>p.role==='hider'&&p.alive)){r.phase='over';io.to(r.code).emit('game:over',{winner:'seeker'});}
  if(r.players.size>=2 && ![...r.players.values()].some(p=>p.role==='seeker')) assignRoles(r);
  emitRoom(r);
}
function assignRoles(r) {
  const ids=[...r.players.keys()]; const chosen=ids[Math.floor(Math.random()*ids.length)];
  for(const p of r.players.values()){p.role=p.id===chosen?'seeker':'hider';p.alive=true;p.ammo=6;p.nextShot=0;p.reloadUntil=0;}
  io.to(r.code).emit('roles:assigned',{seekerId:chosen,players:[...r.players.values()].map(p=>({id:p.id,role:p.role}))});
}
io.on('connection', socket => {
  socket.on('room:create', ({name}={}, reply=()=>{}) => {
    leave(socket); let c; do{c=code()}while(rooms.has(c));
    const r={code:c,hostId:socket.id,players:new Map(),phase:'lobby',createdAt:Date.now()};
    rooms.set(c,r); r.players.set(socket.id,{id:socket.id,name:safeName(name),role:'hider',alive:true,state:null,lastUpdate:0});
    socket.join(c);socket.data.roomCode=c;reply({ok:true,roomCode:c,playerId:socket.id,host:true});emitRoom(r);
  });
  socket.on('room:join', ({roomCode,name}={}, reply=()=>{}) => {
    leave(socket); const c=String(roomCode||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5),r=rooms.get(c);
    if(!r)return reply({ok:false,error:'Room not found. Check the code.'});
    if(r.phase==='seek'||r.phase==='over')return reply({ok:false,error:'This round has already started.'});
    if(r.players.size>=8)return reply({ok:false,error:'Room is full (maximum 8 players).'});
    r.players.set(socket.id,{id:socket.id,name:safeName(name),role:'hider',alive:true,state:null,lastUpdate:0});
    socket.join(c);socket.data.roomCode=c;reply({ok:true,roomCode:c,playerId:socket.id,host:false});
    if(r.players.size>=2)assignRoles(r);emitRoom(r);
  });
  socket.on('player:update', state => {
    const c=socket.data.roomCode,r=rooms.get(c),p=r?.players.get(socket.id);if(!p||!state)return;
    const now=Date.now();if(now-p.lastUpdate<45)return;p.lastUpdate=now;
    const n=v=>Number.isFinite(+v)?Math.max(-10000,Math.min(10000,+v)):0;
    p.state={x:n(state.x),y:n(state.y),z:n(state.z),yaw:n(state.yaw),crouched:!!state.crouched,pose:String(state.pose||'stand').slice(0,20),moving:!!state.moving};
    socket.to(c).emit('player:update',{id:socket.id,state:p.state});
  });
  socket.on('paint:update', ({data,rawLength,compressed}={}) => { const c=socket.data.roomCode,r=rooms.get(c),p=r?.players.get(socket.id);if(!p||!data)return;const bytes=data.byteLength||data.length||0;if(bytes<1||bytes>10*1024*1024||Number(rawLength)>10*1024*1024)return;const now=Date.now();if(now-(p.lastPaint||0)<350)return;p.lastPaint=now;socket.to(c).emit('paint:update',{id:socket.id,data,rawLength,compressed:!!compressed}); });
  socket.on('round:phase', ({phase}={}) => {
    const c=socket.data.roomCode,r=rooms.get(c);if(!r||r.hostId!==socket.id)return;
    if(!['hide','seek','over'].includes(phase))return;r.phase=phase;io.to(c).emit('round:phase',{phase});
  });
  socket.on('game:reload', () => { const c=socket.data.roomCode,r=rooms.get(c),a=r?.players.get(socket.id);if(!r||r.phase!=='seek'||!a||a.role!=='seeker'||a.ammo>=6||a.reloadUntil&&Date.now()<a.reloadUntil)return;a.reloadUntil=Date.now()+1800;io.to(c).emit('game:shot',{by:socket.id,hit:null,ammo:a.ammo,reloading:true}); });
  socket.on('game:shot', ({targetId}={}) => { const c=socket.data.roomCode,r=rooms.get(c),a=r?.players.get(socket.id);if(!r||r.phase!=='seek'||!a||a.role!=='seeker')return;const now=Date.now();if(a.reloadUntil&&now<a.reloadUntil)return;if(a.reloadUntil&&now>=a.reloadUntil){a.reloadUntil=0;a.ammo=6;}if(now<(a.nextShot||0)||a.ammo<=0)return;a.ammo--;a.nextShot=now+800;if(a.ammo===0)a.reloadUntil=now+1800;const target=targetId?r.players.get(String(targetId)):null;let hit=null;if(target&&target.role==='hider'&&target.alive){target.alive=false;hit=target.id;}io.to(c).emit('game:shot',{by:socket.id,hit,ammo:a.ammo,reloading:!!a.reloadUntil});if(hit){io.to(c).emit('game:eliminated',{id:hit,by:socket.id});if(![...r.players.values()].some(p=>p.role==='hider'&&p.alive)){r.phase='over';io.to(c).emit('game:over',{winner:'seeker'});}} });
  socket.on('disconnect',()=>leave(socket));
});
server.listen(PORT,'0.0.0.0',()=>console.log(`Chameleon multiplayer server listening on ${PORT}`));
