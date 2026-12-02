const http = require('http');
const WebSocket = require('ws');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const PORT = process.env.PORT || 3000;
const clientDir = path.join(__dirname, '..', 'client');

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true }));
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400);
    return res.end('Bad Request');
  }

  if (pathname === '/') pathname = '/index.html';

  const filePath = path.resolve(clientDir, '.' + pathname);

  if (!filePath.startsWith(clientDir + path.sep)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
  };

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not Found');
    }

    res.writeHead(200, {
      'Content-Type': types[path.extname(filePath)] || 'application/octet-stream'
    });
    res.end(data);
  });
});

const wss = new WebSocket.Server({ server });
const rooms = new Map();
const questions = [
 {category:'ЛОГИКА',q:'Что становится больше, если его перевернуть вверх ногами?',a:['Число 6','Число 8','Число 9','Число 1'],correct:2},
 {category:'НАУКА',q:'Сколько будет 7 × 8?',a:['54','56','64','58'],correct:1},
 {category:'ГЕОГРАФИЯ',q:'Какая страна похожа на сапог?',a:['Испания','Греция','Италия','Португалия'],correct:2},
 {category:'ЖИВОТНЫЕ',q:'Какое животное не умеет прыгать?',a:['Слон','Кенгуру','Кролик','Лягушка'],correct:0},
 {category:'КИНО',q:'Как зовут игрушечного ковбоя из «Истории игрушек»?',a:['Базз','Вуди','Рекс','Хэмм'],correct:1},
 {category:'ИСТОРИЯ',q:'Сколько дней в високосном году?',a:['364','365','366','367'],correct:2},
 {category:'ТЕХНОЛОГИИ',q:'Что означает WWW?',a:['World Wide Web','Wide World Wire','Web World Window','World Web Wave'],correct:0},
 {category:'ЕДА',q:'Из чего традиционно делают гуакамоле?',a:['Огурец','Авокадо','Кабачок','Брокколи'],correct:1},
 {category:'КОСМОС',q:'Какая планета известна своими кольцами?',a:['Марс','Венера','Сатурн','Меркурий'],correct:2},
 {category:'ЛОГИКА',q:'У двух отцов и двух сыновей было три яблока. Каждый получил по одному. Как?',a:['Одно яблоко разрезали','Их было трое: дед, отец и сын','Один отказался','Это невозможно'],correct:1}
];
function code(){return Math.random().toString(36).slice(2,8).toUpperCase()}
function send(ws,type,data={}){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type,...data}))}
function broadcast(room,type,data={}){for(const p of room.players)send(p.ws,type,data)}
function scores(room){return room.players.map(p=>({id:p.id,name:p.name,score:p.score}))}
function publicRoom(room){return {code:room.code,hostId:room.hostId,players:scores(room)}}
function gameState(room){const q=room.questions[room.index];return {round:1,index:room.index,total:room.questions.length,category:q.category,question:q.q,answers:q.a,scores:scores(room)}}
function error(ws,message){send(ws,'error',{message})}
function scheduleNext(room){clearTimeout(room.timer);room.timer=setTimeout(()=>{if(room.started)next(room)},20000)}
function start(room){if(room.players.length<2)return false;room.questions=[...questions].sort(()=>Math.random()-.5).slice(0,8);room.index=0;room.answered=new Set();room.started=true;broadcast(room,'gameStarted',{state:gameState(room)});scheduleNext(room);return true}
function next(room){clearTimeout(room.timer);room.index++;if(room.index>=room.questions.length){room.started=false;broadcast(room,'gameOver',{scores:scores(room)});return}room.answered=new Set();broadcast(room,'nextQuestion',{state:gameState(room)});scheduleNext(room)}
wss.on('connection',ws=>{
 ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return}
  if(m.type==='create'){
   const name=String(m.name||'Игрок').slice(0,18);let c;do{c=code()}while(rooms.has(c));
   const p={id:crypto.randomUUID(),name,score:0,ws};const r={code:c,hostId:p.id,players:[p],started:false,index:0};rooms.set(c,r);ws.player=p;ws.room=r;send(ws,'joined',{playerId:p.id,host:true,room:publicRoom(r)});
  } else if(m.type==='join'){
   const r=rooms.get(String(m.code||'').toUpperCase());if(!r)return error(ws,'Комната не найдена');
   if(r.started)return error(ws,'Игра уже началась');if(r.players.length>=8)return error(ws,'Комната заполнена');
   const p={id:crypto.randomUUID(),name:String(m.name||'Игрок').slice(0,18),score:0,ws};r.players.push(p);ws.player=p;ws.room=r;
   send(ws,'joined',{playerId:p.id,host:false,room:publicRoom(r)});broadcast(r,'room',{room:publicRoom(r),host:false});
  } else if(m.type==='start'){
   const r=ws.room;if(!r||r.hostId!==ws.player?.id)return error(ws,'Только ведущий может начать игру');
   if(!start(r))return error(ws,'Нужно минимум 2 игрока');
  } else if(m.type==='answer'){
   const r=ws.room;if(!r?.started||r.answered.has(ws.player.id))return;
   const q=r.questions[r.index],answerIndex=Number(m.index);if(!Number.isInteger(answerIndex)||answerIndex<0||answerIndex>=q.a.length)return error(ws,'Некорректный ответ');const correct=answerIndex===q.correct;
   if(correct)ws.player.score+=100;
   r.answered.add(ws.player.id);
   broadcast(r,'answerResult',{message:correct?`${ws.player.name}: правильно! +100`:`${ws.player.name}: мимо!`,scores:scores(r)});
   if(r.answered.size===r.players.length){clearTimeout(r.timer);setTimeout(()=>{if(r.started&&r.answered.size===r.players.length)next(r)},1800)}
  } else if(m.type==='leave'){remove(ws)}
 });
 ws.on('close',()=>remove(ws));
 function remove(sock){const r=sock.room;if(!r)return;r.players=r.players.filter(p=>p.ws!==sock);sock.room=null;if(!r.players.length){clearTimeout(r.timer);rooms.delete(r.code);return}if(r.hostId===sock.player?.id)r.hostId=r.players[0].id;broadcast(r,'playerLeft',{room:publicRoom(r),host:false});}
});
server.listen(PORT, '0.0.0.0', () => console.log('Game server listening on port ' + PORT));