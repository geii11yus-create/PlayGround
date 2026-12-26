'use strict';
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
let W,H,dpr,keys={},started=false,paused=false,last=0,t=0;
const world={w:2600,h:2600};
let player,cars,cops,peds,pickups,bullets,particles,mission,wanted,money,shake,camera;
function resize(){dpr=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;canvas.width=W*dpr;canvas.height=H*dpr;canvas.style.width=W+'px';canvas.style.height=H+'px';ctx.setTransform(dpr,0,0,dpr,0,0)}
addEventListener('resize',resize);resize();
const rnd=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function reset(){
 player={x:1300,y:1300,a:0,vx:0,vy:0,r:14,hp:100,inCar:false,car:null,shoot:0,inv:0};
 cars=[];cops=[];peds=[];pickups=[];bullets=[];particles=[];mission={count:0,total:5};wanted=0;money=0;shake=0;camera={x:player.x,y:player.y};
 for(let i=0;i<18;i++) cars.push(makeCar(rnd(150,2450),rnd(150,2450),i<4));
 for(let i=0;i<24;i++) cops.push({x:rnd(100,2500),y:rnd(100,2500),a:rnd(0,6.28),r:13,hp:40,shoot:0,hit:0});
 for(let i=0;i<28;i++) peds.push({x:rnd(100,2500),y:rnd(100,2500),a:rnd(0,6.28),r:8,speed:rnd(.35,.7),color:['#f5a65b','#42a5f5','#db6c75','#8c6bc0'][i%4],wander:rnd(0,5)});
 for(let i=0;i<5;i++)spawnPickup();
 updateHUD();
}
function makeCar(x,y,parked=false){return{x,y,a:rnd(0,6.28),vx:0,vy:0,r:25,hp:100,parked,color:['#e7a82b','#c94f45','#315b85','#ece9dd','#4e8d63'][Math.floor(rnd(0,5))],occupied:false,speed:0}}
function spawnPickup(){let x,y;do{x=rnd(180,2420);y=rnd(180,2420)}while(Math.hypot(x-player.x,y-player.y)<350);pickups.push({x,y,r:10,t:rnd(0,6.28)})}
function roadAt(x,y){const g=200;return (Math.abs(x%400-200)<55 || Math.abs(y%400-200)<55)}
function collision(x,y,r){return x-r<20||x+r>world.w-20||y-r<20||y+r>world.h-20}
function update(dt){
 t+=dt;if(!started||paused)return;
 const s=clamp(dt,.001,.033);let mx=(keys.ArrowRight||keys.d?1:0)-(keys.ArrowLeft||keys.a?1:0),my=(keys.ArrowDown||keys.s?1:0)-(keys.ArrowUp||keys.w?1:0);
 if(touchMove){mx=touchMove.x;my=touchMove.y}
 if(player.inCar){
  const car=player.car;const accel=(keys.ArrowUp||keys.w?1:0)-(keys.ArrowDown||keys.s?1:0);if(touchMove){};
  car.speed+=(accel*220*s);car.speed*=Math.pow(.985,dt*60);car.speed=clamp(car.speed,-110,240);const steer=((keys.ArrowRight||keys.d?1:0)-(keys.ArrowLeft||keys.a?1:0))*1.8*s*(clamp(Math.abs(car.speed)/60,.15,1));if(touchMove)steerTouch=touchMove.x*1.8*s*(clamp(Math.abs(car.speed)/60,.15,1));car.a+=(steer||steerTouch||0);car.vx=Math.sin(car.a)*car.speed;car.vy=-Math.cos(car.a)*car.speed;
  let nx=car.x+car.vx*s,ny=car.y+car.vy*s;if(!collision(nx,ny,24)){car.x=nx;car.y=ny}else{car.speed*=-.25;shake=8}
  player.x=car.x;player.y=car.y;player.a=car.a;
  if(keys.e){keys.e=false;player.inCar=false;player.x+=Math.cos(car.a)*38;player.y+=Math.sin(car.a)*38;car.occupied=false;player.inv=1}}
 else{
  const l=Math.hypot(mx,my)||1;mx/=l;my/=l;const sp=190;player.vx=mx*sp;player.vy=my*sp;let nx=player.x+player.vx*s,ny=player.y+player.vy*s;if(!collision(nx,ny,player.r)){player.x=nx;player.y=ny}player.a=Math.atan2(player.vy,player.vx)+Math.PI/2;
  if(keys.e){keys.e=false;for(const car of cars){if(Math.hypot(car.x-player.x,car.y-player.y)<48){player.inCar=true;player.car=car;car.occupied=true;break}}}
 }
 player.shoot-=s;if(shootHeld&&player.shoot<=0)shoot();
 for(let i=bullets.length-1;i>=0;i--){const b=bullets[i];b.x+=b.vx*s;b.y+=b.vy*s;b.life-=s;if(b.life<=0||collision(b.x,b.y,2))bullets.splice(i,1)}
 for(const c of cops){if(!roadAt(c.x,c.y)&&Math.random()<.01)c.a+=rnd(-1,1);c.x+=Math.sin(c.a)*15*s;c.y-=Math.cos(c.a)*15*s;if(collision(c.x,c.y,c.r)){c.a+=rnd(1,3)}if(Math.hypot(c.x-player.x,c.y-player.y)<520&&wanted>0){c.a=Math.atan2(player.x-c.x,c.x-c.y)-Math.PI/2;c.x+=(player.x-c.x)*.35*s;c.y+=(player.y-c.y)*.35*s;c.shoot-=s;if(c.shoot<=0&&Math.hypot(c.x-player.x,c.y-player.y)<320){c.shoot=rnd(.8,1.7);const a=Math.atan2(player.y-c.y,player.x-c.x);copsShoot(c,a)}}}
 for(const p of peds){p.wander-=s;if(p.wander<0){p.wander=rnd(1,4);p.a=rnd(0,6.28)}p.x+=Math.sin(p.a)*p.speed;p.y+=Math.cos(p.a)*p.speed;if(collision(p.x,p.y,p.r))p.a+=2;if(Math.hypot(p.x-player.x,p.y-player.y)<36&&wanted<2)wanted=Math.max(wanted,1)}
 for(let i=bullets.length-1;i>=0;i--){const b=bullets[i];for(const c of cops){if(Math.hypot(b.x-c.x,b.y-c.y)<c.r){c.hp-=34;c.hit=.1;bullets.splice(i,1);if(c.hp<=0){const id=cops.indexOf(c);cops[id]={x:rnd(100,2500),y:rnd(100,2500),a:0,r:13,hp:40,shoot:0,hit:0};wanted=Math.min(5,wanted+1);money+=100}break}}}
 for(const p of cops)p.hit=Math.max(0,p.hit-s);
 for(let i=pickups.length-1;i>=0;i--){const p=pickups[i];p.t+=s*3;if(Math.hypot(p.x-player.x,p.y-player.y)<30){pickups.splice(i,1);mission.count++;money+=250;wanted=Math.min(5,wanted+1);for(let n=0;n<15;n++)particles.push({x:p.x,y:p.y,vx:rnd(-120,120),vy:rnd(-120,120),life:rnd(.4,1),color:'#ffd800'});if(mission.count<mission.total)spawnPickup();else{mission.count=mission.total;mission.complete=true}}}
 for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.x+=p.vx*s;p.y+=p.vy*s;p.life-=s;if(p.life<=0)particles.splice(i,1)}
 if(player.inv>0)player.inv-=s;if(wanted>0)wanted=Math.max(0,wanted-s*.015);camera.x+=(player.x-camera.x)*.09;camera.y+=(player.y-camera.y)*.09;shake*=.85;updateHUD();if(player.hp<=0)gameOver();
}
let steerTouch=0,touchMove=null,shootHeld=false;
function shoot(){if(!started)return;player.shoot=.18;let a=player.a-Math.PI/2;if(player.inCar)a=player.a-Math.PI/2;bullets.push({x:player.x+Math.sin(a)*22,y:player.y-Math.cos(a)*22,vx:Math.cos(a)*620,vy:Math.sin(a)*620,life:1});wanted=Math.min(5,wanted+.45);money=Math.max(0,money-10);shake=3}
function copsShoot(c,a){bullets.push({x:c.x,y:c.y,vx:Math.cos(a)*380,vy:Math.sin(a)*380,life:1.4,enemy:true});}
function updateHUD(){document.getElementById('money').textContent='$'+String(Math.floor(money)).padStart(6,'0');document.getElementById('stars').textContent='★ '.repeat(Math.ceil(wanted))+'☆ '.repeat(5-Math.ceil(wanted));document.getElementById('healthBar').style.width=clamp(player.hp,0,100)+'%';document.getElementById('missionProgress').textContent=mission.count+' / '+mission.total+(mission.complete?' — MISSION PASSED':'')}
function gameOver(){paused=true;document.getElementById('finalText').textContent='Cash $'+Math.floor(money)+' · Packages '+mission.count+' / '+mission.total;document.getElementById('gameOver').classList.remove('hidden')}
function draw(){ctx.clearRect(0,0,W,H);ctx.fillStyle='#74a866';ctx.fillRect(0,0,W,H);const cx=camera.x-W/2,cy=camera.y-H/2,ox=rnd(-shake,shake),oy=rnd(-shake,shake);ctx.save();ctx.translate(-cx+ox,-cy+oy);
 ctx.fillStyle='#86bb72';ctx.fillRect(0,0,world.w,world.h);ctx.strokeStyle='#b0aa8f';ctx.lineWidth=110;ctx.beginPath();for(let x=200;x<world.w;x+=400){ctx.moveTo(x,0);ctx.lineTo(x,world.h)}for(let y=200;y<world.w;y+=400){ctx.moveTo(0,y);ctx.lineTo(world.w,y)}ctx.stroke();ctx.strokeStyle='#d9c56a';ctx.lineWidth=3;ctx.setLineDash([20,24]);ctx.beginPath();for(let x=200;x<world.w;x+=400){ctx.moveTo(x,0);ctx.lineTo(x,world.h)}for(let y=200;y<world.w;y+=400){ctx.moveTo(0,y);ctx.lineTo(world.w,y)}ctx.stroke();ctx.setLineDash([]);
 for(let i=0;i<22;i++){const x=(i*437%2300)+100,y=(i*719%2300)+100;ctx.fillStyle=i%3?'#c8b28a':'#b7a071';ctx.fillRect(x-52,y-52,104,104);ctx.fillStyle=i%3?'#e6d5aa':'#d1bd91';ctx.fillRect(x-38,y-38,76,76);ctx.fillStyle='#5d8aa4';for(let j=-22;j<=22;j+=22){ctx.fillRect(x+j-5,y-31,10,18)} }
 for(const p of pickups){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.t);ctx.fillStyle='rgba(255,216,0,.22)';ctx.beginPath();ctx.arc(0,0,22+Math.sin(p.t)*3,0,6.28);ctx.fill();ctx.fillStyle='#ffd800';ctx.fillRect(-8,-8,16,16);ctx.strokeStyle='#fff6b0';ctx.strokeRect(-5,-5,10,10);ctx.restore()}
 for(const car of cars)drawCar(car);for(const p of peds)drawPed(p);for(const c of cops)drawCop(c);for(const b of bullets){ctx.fillStyle=b.enemy?'#ff4747':'#fff39a';ctx.beginPath();ctx.arc(b.x,b.y,3,0,6.28);ctx.fill()}for(const p of particles){ctx.globalAlpha=clamp(p.life,0,1);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,5,5)}ctx.globalAlpha=1;if(!player.inCar)drawPlayer();ctx.restore();drawMinimap();}
function drawCar(c){ctx.save();ctx.translate(c.x,c.y);ctx.rotate(c.a);ctx.fillStyle='rgba(0,0,0,.22)';ctx.fillRect(-22,-32,44,64);ctx.fillStyle=c.color;ctx.beginPath();ctx.roundRect(-21,-34,42,68,7);ctx.fill();ctx.fillStyle='#1d2b31';ctx.fillRect(-16,-17,32,22);ctx.fillStyle='#111';ctx.fillRect(-23,-23,5,15);ctx.fillRect(18,-23,5,15);ctx.fillRect(-23,15,5,15);ctx.fillRect(18,15,5,15);ctx.fillStyle='#fff1a8';ctx.fillRect(-14,-35,8,4);ctx.fillRect(6,-35,8,4);ctx.fillStyle='#9d2525';ctx.fillRect(-14,31,8,4);ctx.fillRect(6,31,8,4);ctx.restore()}
function drawPlayer(){ctx.save();ctx.translate(player.x,player.y);ctx.rotate(player.a-Math.PI/2);ctx.fillStyle='rgba(0,0,0,.25)';ctx.beginPath();ctx.ellipse(0,5,12,8,0,0,6.28);ctx.fill();ctx.fillStyle='#315b85';ctx.fillRect(-9,-12,18,24);ctx.fillStyle='#d7a06e';ctx.beginPath();ctx.arc(0,-13,7,0,6.28);ctx.fill();ctx.strokeStyle='#20252d';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(6,-3);ctx.lineTo(18,5);ctx.stroke();ctx.restore()}
function drawPed(p){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.a);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(0,0,8,0,6.28);ctx.fill();ctx.fillStyle='#5b4033';ctx.beginPath();ctx.arc(0,-6,4,0,6.28);ctx.fill();ctx.restore()}
function drawCop(c){ctx.save();ctx.translate(c.x,c.y);ctx.fillStyle=c.hit?'#fff':'#4b5f78';ctx.beginPath();ctx.arc(0,0,c.r,0,6.28);ctx.fill();ctx.fillStyle='#1b2633';ctx.beginPath();ctx.arc(0,-4,7,0,6.28);ctx.fill();ctx.fillStyle='#ffd800';ctx.fillRect(-3,-12,6,3);ctx.restore()}
function drawMinimap(){const mw=140,mh=140,scale=.055,x=W-mw-18,y=H-mh-18;ctx.save();ctx.fillStyle='rgba(12,18,25,.78)';ctx.fillRect(x,y,mw,mh);ctx.strokeStyle='#647a60';ctx.lineWidth=8;ctx.beginPath();for(let a=200;a<world.w;a+=400){ctx.moveTo(x+a*scale,y);ctx.lineTo(x+a*scale,y+mh)}for(let a=200;a<world.w;a+=400){ctx.moveTo(x,y+a*scale);ctx.lineTo(x+mw,y+a*scale)}ctx.stroke();ctx.fillStyle='#ffd800';for(const p of pickups)ctx.fillRect(x+p.x*scale-3,y+p.y*scale-3,6,6);ctx.fillStyle='#4ae3ff';ctx.beginPath();ctx.arc(x+player.x*scale,y+player.y*scale,5,0,6.28);ctx.fill();ctx.restore()}
function loop(now){const dt=(now-last)/1000||0;last=now;update(dt);draw();requestAnimationFrame(loop)}
reset();requestAnimationFrame(loop);
addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=true;if(e.code==='Space')shootHeld=true;if(e.key.toLowerCase()==='m')paused=!paused});
addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false;if(e.code==='Space')shootHeld=false});
canvas.addEventListener('mousedown',()=>{if(started)shootHeld=true});addEventListener('mouseup',()=>shootHeld=false);
let mouseX=0,mouseY=0;addEventListener('mousemove',e=>{mouseX=e.clientX-W/2;mouseY=e.clientY-H/2;if(started&&!player.inCar)player.a=Math.atan2(mouseY,mouseX)+Math.PI/2});
const joystick=document.getElementById('joystick'),stick=document.getElementById('stick');let joyId=null;
function joy(e){const r=joystick.getBoundingRect?joystick.getBoundingRect():joystick.getBoundingClientRect();const q=e.touches?e.touches[0]:e;let x=q.clientX-(r.left+r.width/2),y=q.clientY-(r.top+r.height/2);const d=Math.hypot(x,y),m=48;if(d>m){x=x/d*m;y=y/d*m}stick.style.transform=`translate(${x}px,${y}px)`;touchMove={x:x/m,y:y/m}}
joystick.addEventListener('touchstart',e=>{e.preventDefault();joy(e);joyId=e.touches[0].identifier},{passive:false});joystick.addEventListener('touchmove',e=>{e.preventDefault();joy(e)},{passive:false});joystick.addEventListener('touchend',()=>{stick.style.transform='';touchMove=null},{passive:false});
const shootBtn=document.getElementById('shootBtn');shootBtn.addEventListener('touchstart',e=>{e.preventDefault();shootHeld=true},{passive:false});shootBtn.addEventListener('touchend',e=>{e.preventDefault();shootHeld=false},{passive:false});
document.getElementById('startBtn').onclick=()=>{started=true;document.getElementById('startScreen').classList.add('hidden')};document.getElementById('restartBtn').onclick=()=>{paused=false;document.getElementById('gameOver').classList.add('hidden');reset()};
