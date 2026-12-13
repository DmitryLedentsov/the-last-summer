import {MAPS} from './map_registry.js';
import {getClient,username,token,setAuth,clearAuth} from './network_client.js?v=100';
const $=s=>document.querySelector(s),status=$('#status'),auth=$('#auth'),lobby=$('#lobby'),form=$('#authForm'),dialog=$('#createDialog'),create=$('#createForm');
const modeTitle=m=>m==='siege'?'Последний рейс':m==='elimination'?'Elimination':m;
let registering=false,refreshing=false,interval=null;
function setLogged(){const logged=!!token();auth.hidden=logged;lobby.hidden=!logged;document.body.classList.toggle('logged-in',logged);$('#identity').textContent=logged?username():'СВЯЗЬ С ЦЕНТРОМ';if(interval)clearInterval(interval);if(logged){void refresh();interval=setInterval(refresh,4000);}}
$('#switchAuth').onclick=()=>{registering=!registering;$('#authTitle').textContent=registering?'Новый позывной':'Войти в игру';$('#authSubmit').textContent=registering?'Регистрация':'Войти';$('#switchAuth').textContent=registering?'Уже есть аккаунт':'Создать аккаунт';form.elements.namedItem('password').autocomplete=registering?'new-password':'current-password';};
form.onsubmit=async e=>{e.preventDefault();const button=$('#authSubmit');button.disabled=true;status.textContent='Устанавливаем связь…';try{const api=await getClient(),data=Object.fromEntries(new FormData(form)),a=await (registering?api.register(data):api.login(data));setAuth(a);form.reset();status.textContent='';setLogged();}catch(err){status.textContent=err.message;}finally{button.disabled=false;}};
function join(room){location.assign('./survival.html?session='+encodeURIComponent(room.sessionId)+'&map='+encodeURIComponent(room.config?.mapId||'lastbus')+'&v=100');}
async function refresh(){
 if(!token()||refreshing)return;refreshing=true;
 try{const api=await getClient(),[rooms,game]=await Promise.all([api.getSessions(),api.getGame()]);const root=$('#rooms');root.replaceChildren();const list=Array.isArray(rooms)?rooms:[];
 $('#count').textContent=String(list.length);$('#capacity').textContent=game?.game?.title||'THE LAST SUMMER';status.textContent='';
 for(const room of list){const row=document.createElement('article');row.className='room';const title=document.createElement('div'),name=document.createElement('b'),map=document.createElement('small');name.textContent=room.title||modeTitle(room.mode);map.textContent=MAPS[room.config?.mapId]?.title||room.config?.mapId||'';title.append(name,map);
 const mode=document.createElement('span');mode.textContent=modeTitle(room.mode);const count=document.createElement('span');count.textContent=room.playerCount+' / '+room.maxPlayers;const button=document.createElement('button');button.textContent='Войти';button.disabled=room.joinPolicy==='CLOSED';button.onclick=()=>join(room);row.append(title,mode,count,button);root.append(row);}
 if(!list.length){const e=document.createElement('p');e.className='empty';e.textContent='В эфире тихо. Создай первую комнату.';root.append(e);}
 }catch(e){status.textContent=e.message;}finally{refreshing=false;}
}
$('#refresh').onclick=refresh;$('#logout').onclick=()=>{clearAuth();status.textContent='';setLogged();};
function options(select,values){select.replaceChildren(...values.map(([v,t])=>new Option(t,v)));}
function updateBots(){const max=Number(create.elements.namedItem('maxPlayers').value),previous=Number(create.elements.namedItem('botCount').value);options(create.elements.namedItem('botCount'),Array.from({length:max},(_,i)=>[i,String(i)]));create.elements.namedItem('botCount').value=String(Math.min(max-1,previous));}
function showCreate(mode){
 create.elements.namedItem('mode').value=mode;$('#createTitle').textContent=modeTitle(mode);create.elements.namedItem('title').value=modeTitle(mode);
 options(create.elements.namedItem('mapId'),Object.entries(MAPS).filter(([id])=>mode!=='siege'||id==='lastbus').map(([id,m])=>[id,m.title]));
 options(create.elements.namedItem('maxPlayers'),Array.from({length:7},(_,i)=>[i+2,String(i+2)]));create.elements.namedItem('maxPlayers').value='8';updateBots();create.elements.namedItem('botCount').value=mode==='siege'?'7':'3';$('#createStatus').textContent='';dialog.showModal();
}
create.elements.namedItem('maxPlayers').onchange=updateBots;$('#quickSiege').onclick=()=>showCreate('siege');$('#quickElimination').onclick=()=>showCreate('elimination');$('#closeDialog').onclick=()=>dialog.close();
create.onsubmit=async e=>{e.preventDefault();const button=create.querySelector('[type=submit]');button.disabled=true;try{const api=await getClient(),data=Object.fromEntries(new FormData(create)),room=await api.createSession({title:data.title,maxPlayers:Number(data.maxPlayers),mode:data.mode,config:{mapId:data.mapId,botCount:Number(data.botCount)}});dialog.close();join(room);}catch(e){$('#createStatus').textContent=e.message;}finally{button.disabled=false;}};
setLogged();window.addEventListener('pagehide',()=>{if(interval)clearInterval(interval);});
