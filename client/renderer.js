const $ = id => document.getElementById(id);
let ws=null, myId=null, room=null, isHost=false, state=null, timerHandle=null, seconds=20;
const defaultUrl = localStorage.getItem('serverUrl') || ((location.protocol === 'https:' ? 'wss://' : 'ws://') + (location.host || 'localhost:3000'));
$('serverUrl').value=defaultUrl;
function toast(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600)}
function screen(id){document.querySelectorAll('.screen').forEach(x=>x.classList.remove('active'));$(id).classList.add('active')}
function send(type,data={}){if(!ws||ws.readyState!==1){toast('Нет соединения с сервером');return}ws.send(JSON.stringify({type,...data}))}
function connect(done){const url=$('serverUrl').value.trim();if(!url){toast('Укажи адрес сервера');return}localStorage.setItem('serverUrl',url);$('connectionText').textContent='Подключаемся…';try{ws=new WebSocket(url)}catch(e){toast('Неверный адрес сервера');return}
ws.onopen=()=>{ $('connectionText').textContent='Соединение установлено';$('connectionText').style.color='var(--cyan)';done() };
ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{return}handle(m)};
ws.onerror=()=>toast('Не удалось подключиться к серверу');
ws.onclose=()=>{$('connectionText').textContent='Соединение закрыто';};
}
function handle(m){
 if(m.type==='error'){toast(m.message);return}
 if(m.type==='joined'){myId=m.playerId;room=m.room;isHost=m.host;renderRoom(m);screen('room')}
 if(m.type==='room'){room=m.room;renderRoom(m)}
 if(m.type==='gameStarted'){state=m.state;renderQuestion();screen('game')}
 if(m.type==='answerResult'){ $('answerFeedback').textContent=m.message;renderScores(m.scores)}
 if(m.type==='nextQuestion'){state=m.state;renderQuestion()}
 if(m.type==='gameOver'){clearInterval(timerHandle);renderFinal(m.scores);screen('results')}
 if(m.type==='playerLeft'){toast('Игрок покинул комнату');renderRoom(m)}
}
function renderRoom(m){const r=m.room||room;if(!r)return;room=r;isHost=!!m.host||r.hostId===myId;$('roomCodeView').textContent=r.code;$('playerCount').textContent=`${r.players.length}/8`;$('players').innerHTML=r.players.map((p,i)=>`<div class="player">${escapeHtml(p.name)}${p.id===r.hostId?' 👑':''}<small>${p.id===myId?'ЭТО ТЫ':'ГОТОВ К ИГРЕ'}</small></div>`).join('');$('startBtn').style.display=isHost?'':'none';}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
$('createBtn').onclick=()=>connect(()=>send('create',{name:$('nickname').value.trim()||'Игрок'}));
$('joinBtn').onclick=()=>{const code=$('roomCode').value.trim().toUpperCase();if(!code){toast('Введи код комнаты');return}connect(()=>send('join',{code,name:$('nickname').value.trim()||'Игрок'}))};
$('startBtn').onclick=()=>send('start');
$('leaveBtn').onclick=()=>{send('leave');if(ws)ws.close();screen('home')};
$('copyCode').onclick=()=>{navigator.clipboard?.writeText(room?.code||'');toast('Код комнаты скопирован')};
function renderQuestion(){if(!state)return;clearInterval(timerHandle);seconds=20;$('timer').textContent=seconds;$('roundLabel').textContent=`РАУНД ${state.round}`;$('questionNumber').textContent=`ВОПРОС ${state.index+1} / ${state.total}`;$('progressBar').style.width=`${(state.index/state.total)*100}%`;$('category').textContent=state.category;$('question').textContent=state.question;$('answerFeedback').textContent='';$('answers').innerHTML=state.answers.map((a,i)=>`<button class="answer" data-index="${i}">${String.fromCharCode(65+i)}. ${escapeHtml(a)}</button>`).join('');document.querySelectorAll('.answer').forEach(b=>b.onclick=()=>{document.querySelectorAll('.answer').forEach(x=>x.disabled=true);b.classList.add('selected');send('answer',{index:Number(b.dataset.index)})});renderScores(state.scores||[]);timerHandle=setInterval(()=>{seconds--; $('timer').textContent=seconds;if(seconds<=0)clearInterval(timerHandle)},1000)}
function renderScores(scores){$('scores').innerHTML=(scores||[]).slice().sort((a,b)=>b.score-a.score).map((p,i)=>`<div class="score-row"><span>${i+1}. ${escapeHtml(p.name)}</span><b>${p.score}</b></div>`).join('')}
function renderFinal(scores){const sorted=(scores||[]).slice().sort((a,b)=>b.score-a.score);$('winnerName').textContent=sorted[0]?.name||'НИЧЬЯ';$('finalScores').innerHTML=sorted.map((p,i)=>`<div class="score-row"><span>${i+1}. ${escapeHtml(p.name)}</span><b>${p.score}</b></div>`).join('')}
$('backHome').onclick=()=>{if(ws)ws.close();room=null;state=null;screen('home')};
