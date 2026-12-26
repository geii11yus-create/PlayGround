(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const canvas = $('#scene-canvas'), ctx = canvas.getContext('2d');
  const canvasWrap = $('#canvas-wrap');
  const colors = ['#a88bff','#68d9bd','#ff9b75','#78b9ff','#f4d373','#f07bb4'];
  const starterScene = [
    {id:'base',name:'Başlangıç platformu',type:'Platform',x:0,y:0,z:0,sx:5,sy:.65,sz:5,color:'#6a718f',collision:true,glow:false},
    {id:'step-a',name:'Bulut basamağı',type:'Blok',x:3,y:1.1,z:0,sx:2,sy:.65,sz:2,color:'#a88bff',collision:true,glow:false},
    {id:'step-b',name:'Mint platform',type:'Platform',x:5,y:2.2,z:-1.2,sx:2.5,sy:.55,sz:2,color:'#68d9bd',collision:true,glow:false},
    {id:'crystal',name:'Kristal blok',type:'Kristal',x:6.8,y:3.25,z:-1.2,sx:.9,sy:1.15,sz:.9,color:'#f4d373',collision:true,glow:true},
    {id:'step-c',name:'Uzak ada',type:'Platform',x:2.7,y:1.4,z:3.7,sx:2.4,sy:.55,sz:2.3,color:'#78b9ff',collision:true,glow:false},
    {id:'block-a',name:'Dekoratif blok',type:'Blok',x:-2.2,y:.55,z:-1.5,sx:1.1,sy:1.1,sz:1.1,color:'#ff9b75',collision:true,glow:false},
    {id:'block-b',name:'Dekoratif blok 2',type:'Blok',x:-2,y:.55,z:1.6,sx:1.1,sy:1.1,sz:1.1,color:'#f07bb4',collision:true,glow:false},
    {id:'finish',name:'Bitiş adası',type:'Platform',x:8.8,y:4.1,z:1.6,sx:3,sy:.55,sz:2.8,color:'#9cdb8e',collision:true,glow:false}
  ];
  let scene = loadSavedScene() || structuredClone(starterScene);
  let selectedId = scene[0]?.id || null, activeView = 'discover', inspectorTab = 'properties';
  let playing = false, tool = 'select', zoom = 1, dpr = 1, animFrame = 0, lastTime = 0;
  const keys = new Set();
  const camera = {x:0,y:0};
  const player = {x:0,z:0,y:0,vy:0,grounded:true,face:0};
  let toastTimer = 0, lastTrigger = 0, scriptRule = null;
  const projectName = $('#project-name');

  function loadSavedScene() {
    try { const raw = localStorage.getItem('pg-scene-v1'); if (raw) { const parsed = JSON.parse(raw); if (Array.isArray(parsed) && parsed.every(validObject)) return parsed; } } catch (_) {}
    return null;
  }
  function validObject(o) { return o && typeof o.id === 'string' && typeof o.name === 'string' && ['Blok','Platform','Kristal'].includes(o.type) && ['x','y','z','sx','sy','sz'].every(k => Number.isFinite(o[k])); }
  const selected = () => scene.find(o => o.id === selectedId) || null;
  function saveScene(silent = false) {
    try {
      localStorage.setItem('pg-scene-v1', JSON.stringify(scene));
      localStorage.setItem('pg-project-name', projectName.value.trim() || 'İsimsiz dünya');
      $('#save-status').innerHTML = '<i></i> Tüm değişiklikler kaydedildi';
      if (!silent) showToast('Sahne bu cihazda kaydedildi ✓');
      return true;
    } catch (_) { $('#save-status').textContent = 'Depolama alanı dolu'; if (!silent) showToast('Kaydedilemedi, JSON olarak dışa aktar.'); return false; }
  }
  let saveDebounce;
  function scheduleSave() { $('#save-status').textContent = 'Kaydediliyor…'; clearTimeout(saveDebounce); saveDebounce = setTimeout(() => saveScene(true), 420); }
  function showToast(message) { const node = $('#toast'); node.textContent = message; node.classList.remove('hidden'); clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.add('hidden'), 2500); }
  function updateCounts() { $('#object-count').textContent = `${scene.length} nesne`; $('#hierarchy-count').textContent = scene.length; }

  function setView(view) {
    activeView = view;
    $('#discover-view').classList.toggle('hidden', view !== 'discover');
    $('#studio-view').classList.toggle('hidden', view !== 'studio');
    $('#library-view').classList.toggle('hidden', view !== 'library');
    $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    $('#top-context').textContent = view === 'discover' ? 'Senin için' : view === 'studio' ? 'Oyun stüdyosu' : 'Oyunlarım';
    if (view === 'studio') { resizeCanvas(); renderInspector(); }
    if (view === 'library') syncLibrary();
  }
  $$('.nav-item').forEach(button => button.addEventListener('click', () => setView(button.dataset.view)));
  ['#create-from-card','#hero-create','#strip-create','#library-create','#new-project'].forEach(sel => $(sel)?.addEventListener('click', () => { setView('studio'); if (sel === '#new-project' || sel === '#library-create') { scene = structuredClone(starterScene); projectName.value = 'Yeni dünyam'; selectedId = scene[0].id; saveScene(true); renderInspector(); } }));
  $$('.world-shortcut').forEach(b => b.addEventListener('click', () => openWorld(b.dataset.world)));
  $$('.game-card').forEach(card => card.querySelector('.game-art').addEventListener('click', () => openWorld(card.dataset.world)));
  $$('.card-play').forEach(b => b.addEventListener('click', () => openWorld(b.dataset.play)));
  $('#play-featured').addEventListener('click', () => openWorld('Bulutların Üstünde'));
  $('#see-all').addEventListener('click', () => { $('#search-input').focus(); $('#search-input').scrollIntoView({block:'nearest'}); });
  $$('.project-card:not(.new-project)').forEach(card => card.addEventListener('click', () => { setView('studio'); projectName.value = card.dataset.project; showToast(`${card.dataset.project} projesi açıldı`); }));
  $('#search-input').addEventListener('input', e => { const q = e.target.value.trim().toLocaleLowerCase('tr'); $$('.game-card').forEach(card => card.classList.toggle('hidden', !card.dataset.name.toLocaleLowerCase('tr').includes(q))); });
  window.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#search-input').focus(); } });
  function openWorld(name) { $('#modal-title').textContent = name; $('#modal-copy').textContent = name === 'Bulutların Üstünde' ? 'Arkadaşlarınla aynı sunucuya katıl, zirveye ulaş!' : `${name} dünyasına katıl, diğer oyuncularla keşfet!`; $('#modal').classList.remove('hidden'); }
  $('#modal-close').addEventListener('click', () => $('#modal').classList.add('hidden'));
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') $('#modal').classList.add('hidden'); });
  $('#modal-join').addEventListener('click', () => { $('#modal').classList.add('hidden'); setView('studio'); setTimeout(startPlay, 60); showToast('Dünyaya bağlandın · iyi eğlenceler!'); });

  function resizeCanvas() {
    if (!canvasWrap || activeView !== 'studio') return;
    const r = canvasWrap.getBoundingClientRect(); if (!r.width || !r.height) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2); canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr); canvas.style.width = `${r.width}px`; canvas.style.height = `${r.height}px`; ctx.setTransform(dpr,0,0,dpr,0,0); drawScene();
  }
  const metrics = () => { const r = canvasWrap.getBoundingClientRect(); return {w:r.width,h:r.height,unit:Math.min(r.width/22, r.height/14)*zoom}; };
  function project(x,y,z) { const {w,h,unit} = metrics(); return {x:w*.51+(x-z)*unit*.69-camera.x, y:h*.65+(x+z)*unit*.34-y*unit*.76-camera.y}; }
  function shade(hex, amount) { const n=parseInt(hex.slice(1),16), r=Math.max(0,Math.min(255,(n>>16)+amount)),g=Math.max(0,Math.min(255,((n>>8)&255)+amount)),b=Math.max(0,Math.min(255,(n&255)+amount)); return `rgb(${r},${g},${b})`; }
  function polygon(points, fill, stroke) { ctx.beginPath(); points.forEach((p,i) => i ? ctx.lineTo(p.x,p.y) : ctx.moveTo(p.x,p.y)); ctx.closePath(); ctx.fillStyle=fill; ctx.fill(); if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();} }
  function drawBlock(o, isSelected = false) {
    const top = o.y + o.sy/2, bottom = o.y-o.sy/2, hx=o.sx/2,hz=o.sz/2;
    const p=[project(o.x-hx,top,o.z-hz),project(o.x+hx,top,o.z-hz),project(o.x+hx,top,o.z+hz),project(o.x-hx,top,o.z+hz)];
    const pb=[project(o.x-hx,bottom,o.z-hz),project(o.x+hx,bottom,o.z-hz),project(o.x+hx,bottom,o.z+hz),project(o.x-hx,bottom,o.z+hz)];
    if (o.glow || o.type==='Kristal') { const c=project(o.x,o.y,o.z); ctx.save(); ctx.shadowColor=o.color;ctx.shadowBlur=17;ctx.fillStyle=o.color;ctx.globalAlpha=.2;ctx.beginPath();ctx.ellipse(c.x,c.y+8,o.sx*metrics().unit*.8,o.sz*metrics().unit*.4,0,0,Math.PI*2);ctx.fill();ctx.restore(); }
    polygon([p[1],p[2],pb[2],pb[1]],shade(o.color,-46)); polygon([p[2],p[3],pb[3],pb[2]],shade(o.color,-25));
    const grad=ctx.createLinearGradient(p[0].x,p[0].y,p[2].x,p[2].y);grad.addColorStop(0,shade(o.color,22));grad.addColorStop(1,o.color); polygon(p,grad);
    if(isSelected){ctx.save();ctx.setLineDash([4,3]);ctx.strokeStyle='#ead8ff';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(p[0].x,p[0].y);p.slice(1).forEach(v=>ctx.lineTo(v.x,v.y));ctx.closePath();ctx.stroke();ctx.setLineDash([]);ctx.restore();}
    return {x:(p[0].x+p[1].x+p[2].x+p[3].x)/4,y:(p[0].y+p[1].y+p[2].y+p[3].y)/4};
  }
  function drawGrid() {
    const {w,h,unit}=metrics(), base=project(0,-.12,0); ctx.save(); ctx.lineWidth=1;
    for(let i=-12;i<=12;i++) { const a=project(i,-.13,-12),b=project(i,-.13,12),c=project(-12,-.13,i),d=project(12,-.13,i); const alpha=Math.max(.025,.1-Math.abs(i)*.004);ctx.strokeStyle=`rgba(191,181,217,${alpha})`;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.moveTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.stroke(); }
    const grad=ctx.createRadialGradient(base.x,base.y,5,base.x,base.y,unit*10);grad.addColorStop(0,'rgba(172,144,228,.1)');grad.addColorStop(1,'rgba(172,144,228,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);ctx.restore();
  }
  function drawAvatar(x,y,z,scale=1) {
    const p=project(x,y,z), u=metrics().unit*.25*scale; ctx.save();ctx.translate(p.x,p.y);ctx.shadowColor='#a98bff';ctx.shadowBlur=11;
    ctx.fillStyle='#db9b79';ctx.beginPath();ctx.arc(0,-u*2.2,u*.65,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#9d83ed';ctx.fillRect(-u*.72,-u*1.7,u*1.44,u*1.7);ctx.fillStyle='#e0b995';ctx.fillRect(-u*.62,0,u*.48,u*.72);ctx.fillRect(u*.14,0,u*.48,u*.72);ctx.fillStyle='#302943';ctx.fillRect(-u*.75,u*.62,u*.55,u*.25);ctx.fillRect(u*.2,u*.62,u*.55,u*.25);ctx.restore();
  }
  function drawScene(time=0) {
    if (activeView !== 'studio' || !ctx) return;
    const {w,h}=metrics(); if(!w||!h)return;
    const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#222238');bg.addColorStop(.55,'#34334a');bg.addColorStop(1,'#343548');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
    ctx.save();ctx.globalAlpha=.35;for(let i=0;i<30;i++){const xx=(i*137+31)%w, yy=(i*79+17)%(h*.54);ctx.fillStyle=i%3?'#d9caff':'#e5d7ac';ctx.beginPath();ctx.arc(xx,yy,i%5===0?1.4:.7,0,Math.PI*2);ctx.fill();}ctx.restore();
    for(let i=0;i<4;i++){const x=w*(.08+i*.28)+(Math.sin(time/3500+i*2)*16), y=h*(.16+(i%2)*.12);ctx.fillStyle='#d0cce522';ctx.beginPath();ctx.ellipse(x,y,33+i*5,7+i%2*2,0,0,Math.PI*2);ctx.ellipse(x+20,y+2,22,6,0,0,Math.PI*2);ctx.fill();}
    // Soft distant cloud islands
    ctx.fillStyle='#9694b322';ctx.beginPath();ctx.ellipse(w*.15,h*.69,90,18,-.06,0,Math.PI*2);ctx.ellipse(w*.82,h*.75,115,22,-.04,0,Math.PI*2);ctx.fill();
    drawGrid();
    const ordered=[...scene].sort((a,b)=>(a.x+a.z+a.y*.15)-(b.x+b.z+b.y*.15));
    for(const o of ordered) drawBlock(o,o.id===selectedId&&!playing);
    if(playing){ drawAvatar(player.x,player.y,player.z,1); }
    else { const p=project(0,.38,0);drawAvatar(0,.38,0,.85); if(selectedId){ctx.fillStyle='#e6dcf6';ctx.font='9px DM Sans';ctx.textAlign='center';ctx.fillText('OYUNCU',p.x,p.y-25);} }
    const base=project(0,0,0);ctx.fillStyle='#d5c4ff';ctx.beginPath();ctx.arc(base.x,base.y+metrics().unit*.2,2,0,Math.PI*2);ctx.fill();
  }
  function loop(t) { if(activeView==='studio'){const dt=Math.min((t-lastTime)/1000||0,.04);if(playing)updatePlayer(dt);drawScene(t);}lastTime=t;animFrame=requestAnimationFrame(loop); }
  requestAnimationFrame(loop);
  window.addEventListener('resize',resizeCanvas);
  new ResizeObserver(() => resizeCanvas()).observe(canvasWrap);
  function hitTest(mx,my) { let best=null,dist=Infinity; for(const o of scene){const p=project(o.x,o.y,o.z),d=Math.hypot(mx-p.x,my-p.y);const radius=Math.max(25,Math.max(o.sx,o.sz)*metrics().unit*.65);if(d<radius && d<dist){best=o;dist=d;}}return best; }
  canvas.addEventListener('pointerdown',e=>{if(playing)return;const r=canvas.getBoundingClientRect(),o=hitTest(e.clientX-r.left,e.clientY-r.top);if(o){selectedId=o.id;renderInspector();}else if(tool==='select'){selectedId=null;renderInspector();}drawScene();});
  function renderInspector(){
    const o=selected();const empty=!o;$('#inspector-empty').classList.toggle('hidden',!empty);$('#property-form').classList.toggle('hidden',empty);
    if(o){$('#selected-name').textContent=o.name;$('#selected-type').textContent=`${o.type} · ${o.collision?'Statik':'Fizik'}`;$$('[data-axis]').forEach(i=>i.value=Number(o[i.dataset.axis]).toFixed(1));$$('[data-size]').forEach(i=>i.value=Number(o['s'+i.dataset.size]).toFixed(1));$('#collision-toggle').checked=!!o.collision;$('#glow-toggle').checked=!!o.glow;$$('.swatch').forEach(b=>b.classList.toggle('active',b.dataset.color.toLowerCase()===o.color.toLowerCase()));$('#custom-color').value=o.color;}
    renderHierarchy();updateCounts();drawScene();
  }
  $$('[data-axis]').forEach(input=>input.addEventListener('change',()=>{const o=selected();if(!o)return;o[input.dataset.axis]=Number(input.value)||0;renderInspector();scheduleSave();}));
  $$('[data-size]').forEach(input=>input.addEventListener('change',()=>{const o=selected();if(!o)return;o['s'+input.dataset.size]=Math.max(.5,Number(input.value)||.5);renderInspector();scheduleSave();}));
  $$('.swatch').forEach(b=>b.addEventListener('click',()=>setColor(b.dataset.color)));
  function setColor(color){const o=selected();if(!o)return;o.color=color;renderInspector();scheduleSave();}
  $('#custom-color').addEventListener('input',e=>setColor(e.target.value));
  $('#collision-toggle').addEventListener('change',e=>{const o=selected();if(o){o.collision=e.target.checked;$('#selected-type').textContent=`${o.type} · ${o.collision?'Statik':'Fizik'}`;scheduleSave();}});
  $('#glow-toggle').addEventListener('change',e=>{const o=selected();if(o){o.glow=e.target.checked;drawScene();scheduleSave();}});
  $('#delete-object').addEventListener('click',()=>{const o=selected();if(!o)return;scene=scene.filter(x=>x!==o);selectedId=scene[0]?.id||null;renderInspector();scheduleSave();});
  $$('.inspector-tab').forEach(b=>b.addEventListener('click',()=>{inspectorTab=b.dataset.inspector;$$('.inspector-tab').forEach(x=>x.classList.toggle('active',x===b));$('#property-form').classList.toggle('hidden',inspectorTab==='hierarchy');$('#inspector-empty').classList.add('hidden');$('#hierarchy-list').classList.toggle('hidden',inspectorTab!=='hierarchy');$('.inspector-hint').classList.toggle('hidden',inspectorTab==='hierarchy');}));
  function renderHierarchy(){const list=$('#hierarchy-list');list.innerHTML='';[...scene].reverse().forEach(o=>{const b=document.createElement('button');b.className='hierarchy-item'+(o.id===selectedId?' active':'');b.innerHTML=`<span>${o.type==='Kristal'?'◇':o.type==='Platform'?'▱':'◈'}</span><span></span><small>${o.type}</small>`;b.children[1].textContent=o.name;b.addEventListener('click',()=>{selectedId=o.id;inspectorTab='properties';$$('.inspector-tab').forEach(x=>x.classList.toggle('active',x.dataset.inspector==='properties'));$('#hierarchy-list').classList.add('hidden');$('#property-form').classList.remove('hidden');renderInspector();});list.appendChild(b);});}
  function addObject(type){const id=`obj-${Date.now()}`,color=type==='Kristal'?'#f4d373':type==='Platform'?'#68d9bd':'#a88bff';const o={id,name:type==='Kristal'?'Yeni kristal':type==='Platform'?'Yeni platform':'Yeni blok',type,x:scene.length%4*1.1-1.5,y:1,z:scene.length%3*1.1-1,sx:type==='Kristal'?1:2,sy:type==='Kristal'?1.4:.8,sz:type==='Kristal'?1:2,color,collision:true,glow:type==='Kristal'};scene.push(o);selectedId=id;renderInspector();scheduleSave();showToast(`${o.name} eklendi`);}
  $('#add-block').addEventListener('click',()=>addObject('Blok'));$('#add-platform').addEventListener('click',()=>addObject('Platform'));$('#add-gem').addEventListener('click',()=>addObject('Kristal'));
  $$('[data-tool]').forEach(b=>b.addEventListener('click',()=>{$$('.tool-button[data-tool]').forEach(x=>x.classList.toggle('selected',x===b));tool=b.dataset.tool;}));
  $('#save-button').addEventListener('click',()=>saveScene());
  $('#load-button').addEventListener('click',()=>{const loaded=loadSavedScene();if(loaded){scene=loaded;projectName.value=localStorage.getItem('pg-project-name')||'Bulutların Üstünde';selectedId=scene[0]?.id||null;renderInspector();showToast('Kaydedilmiş sahne yüklendi ✓');}else showToast('Bu cihazda kayıtlı sahne bulunamadı.');});
  $('#export-button').addEventListener('click',()=>{const blob=new Blob([JSON.stringify({version:1,name:projectName.value,objects:scene},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`${(projectName.value||'oyun').replace(/[^\p{L}\p{N}-]+/gu,'-').toLowerCase()}.json`;a.click();URL.revokeObjectURL(a.href);showToast('Sahne JSON dosyası indirildi');});
  $('#project-name').addEventListener('input',scheduleSave);
  $('#project-name').value=localStorage.getItem('pg-project-name')||'Bulutların Üstünde';
  $('#reset-camera').addEventListener('click',()=>{camera.x=0;camera.y=0;zoom=1;$('#zoom-label').textContent='100%';drawScene();});
  $('#zoom-in').addEventListener('click',()=>{zoom=Math.min(1.6,zoom+.1);$('#zoom-label').textContent=`${Math.round(zoom*100)}%`;drawScene();});$('#zoom-out').addEventListener('click',()=>{zoom=Math.max(.65,zoom-.1);$('#zoom-label').textContent=`${Math.round(zoom*100)}%`;drawScene();});
  $('#fullscreen-button').addEventListener('click',()=>{if(!document.fullscreenElement)canvasWrap.requestFullscreen?.();else document.exitFullscreen?.();});

  // Intentionally tiny allow-listed DSL. Never evaluate user-provided source as JavaScript or Lua.
  function compileSafeScript(source){
    if(source.length>1000)throw Error('Script 1000 karakterden kısa olmalı.');
    const cleaned=source.replace(/\/\*[\s\S]*?\*\//g,'').replace(/(^|\s)\/\/.*$/gm,'').trim();
    const match=cleaned.match(/^onTouch\(\s*(["'])([\p{L}\p{N}_ -]{1,40})\1\s*\)\s*\{\s*player\.jump\(\s*(\d+(?:\.\d+)?)\s*\)\s*;?\s*\}$/u);
    if(!match)throw Error('İzin verilen biçim: onTouch("Kristal blok") { player.jump(8) }');
    const power=Number(match[3]);if(power<1||power>14)throw Error('Zıplama gücü 1–14 arasında olmalı.');
    return {event:'touch',target:match[2],action:'jump',power};
  }
  function compileScript(){try{scriptRule=compileSafeScript($('#script-editor').value);$('#script-toggle').querySelector('.script-status').style.background='#6ddeae';showToast(`Güvenli script hazır · ${scriptRule.target} → zıpla`);return true;}catch(e){scriptRule=null;showToast(e.message);return false;}}
  $('#script-toggle').addEventListener('click',()=>{$('#script-panel').classList.toggle('hidden');});$('#close-script').addEventListener('click',()=>$('#script-panel').classList.add('hidden'));$('#run-script').addEventListener('click',compileScript);

  function startPlay(){playing=true;player.x=0;player.z=0;player.y=.1;player.vy=0;player.grounded=true;keys.clear();$('#play-overlay').classList.remove('hidden');$('#mobile-controls').classList.toggle('hidden',!('ontouchstart' in window));$('#canvas-tip').classList.add('hidden');$('#play-button').innerHTML='<span>■</span> Durdur';$('#play-button').classList.add('is-playing');if($('#script-panel').classList.contains('hidden'))compileScript();drawScene();}
  function stopPlay(){playing=false;keys.clear();$('#play-overlay').classList.add('hidden');$('#mobile-controls').classList.add('hidden');$('#canvas-tip').classList.remove('hidden');$('#play-button').innerHTML='<span>▶</span> Oyna';drawScene();}
  $('#play-button').addEventListener('click',()=>playing?stopPlay():startPlay());$('#stop-play').addEventListener('click',stopPlay);
  window.addEventListener('keydown',e=>{if(activeView!=='studio')return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)&&playing)e.preventDefault();if(['w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key.toLowerCase()))keys.add(e.key.toLowerCase());if(e.key==='Escape'&&playing)stopPlay();});window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>keys.clear());
  $('#jump-control').addEventListener('pointerdown',e=>{e.preventDefault();jump(8);});
  $$('.dpad [data-move]').forEach(b=>{const keymap={up:'w',down:'s',left:'a',right:'d'};b.addEventListener('pointerdown',e=>{e.preventDefault();keys.add(keymap[b.dataset.move]);b.setPointerCapture?.(e.pointerId);});['pointerup','pointercancel','lostpointercapture'].forEach(ev=>b.addEventListener(ev,()=>keys.delete(keymap[b.dataset.move])));});
  function jump(power=8){if(playing&&player.grounded){player.vy=power;player.grounded=false;}}
  function updatePlayer(dt){
    const speed=5.2;let dx=0,dz=0;if(keys.has('w')||keys.has('arrowup'))dz-=1;if(keys.has('s')||keys.has('arrowdown'))dz+=1;if(keys.has('a')||keys.has('arrowleft'))dx-=1;if(keys.has('d')||keys.has('arrowright'))dx+=1;
    if(dx||dz){const m=Math.hypot(dx,dz);player.x+=dx/m*speed*dt;player.z+=dz/m*speed*dt;player.face=Math.atan2(dz,dx);}if(keys.has(' ')||keys.has('space')){jump(8);keys.delete(' ');keys.delete('space');}
    const oldY=player.y;player.vy-=20*dt;player.y+=player.vy*dt;player.grounded=false;
    for(const o of scene){if(!o.collision)continue;const inside=Math.abs(player.x-o.x)<o.sx*.5+.25&&Math.abs(player.z-o.z)<o.sz*.5+.25, top=o.y+o.sy*.5;if(inside&&player.vy<=0&&oldY>=top-.05&&player.y<=top+.05){player.y=top;player.vy=0;player.grounded=true;}}
    if(player.y < -8){player.x=0;player.z=0;player.y=.1;player.vy=0;showToast('Düştün! Başlangıç noktasına döndün.');}
    if(scriptRule&&performance.now()-lastTrigger>700){const target=scene.find(o=>o.name===scriptRule.target),near=target&&Math.abs(player.x-target.x)<target.sx*.5+.45&&Math.abs(player.z-target.z)<target.sz*.5+.45&&Math.abs(player.y-target.y)<target.sy+1;if(near){jump(scriptRule.power);lastTrigger=performance.now();showToast(`✦ ${target.name} dokunuşu · zıplama!`);}}
    $('#coords').textContent=`X ${player.x.toFixed(1)}  Y ${player.y.toFixed(1)}  Z ${player.z.toFixed(1)}`;
  }
  function syncLibrary(){const count=Math.max(3,Number($('#game-count').textContent)||3);$('#stat-games').textContent=String(count).padStart(2,'0');}
  $('#sort-games').addEventListener('click',()=>showToast('En son düzenlenen projeler gösteriliyor'));
  $('#script-editor').addEventListener('input',()=>{scriptRule=null;$('#script-toggle').querySelector('.script-status').style.background='#b99aff';});
  updateCounts();renderInspector();
  if('ontouchstart' in window) $('#mobile-controls').classList.add('hidden');
  document.addEventListener('visibilitychange',()=>{if(document.hidden)keys.clear();});
})();
