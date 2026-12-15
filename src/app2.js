/* 4. sidecars */
(()=>{const svg=$('podsvg'),tl=$('sctl'),play=$('scplay'),note=$('scnote');let mode='pd',st=-1,timer=null;
 function draw(){const S=SC[mode];
  let h='<rect class="pod" x="10" y="40" width="500" height="120" rx="14"/><text x="24" y="62">'+S.title+'</text>';
  h+='<path d="M10 98 H30" stroke="var(--soft)" stroke-width="1.6"/><path d="M230 98 H290" stroke="var(--soft)" stroke-width="1.6"/>';
  h+='<text class="ts" x="24" y="26">'+S.links[0][0]+' ↓</text><text class="ts" x="236" y="90">'+(mode==='pd'?'local':'localhost')+'</text>';
  S.boxes.forEach(b=>{h+='<rect class="c'+(b.side?' side':'')+'" id="cb-'+b.id+'" x="'+b.x+'" y="'+b.y+'" width="'+b.w+'" height="'+b.h+'" rx="10"/><text x="'+(b.x+12)+'" y="'+(b.y+24)+'">'+b.t+'</text><text class="ts" x="'+(b.x+12)+'" y="'+(b.y+42)+'">'+b.s+'</text>';});
  if(mode==='pd')h+='<path d="M130 126 V250" stroke="var(--pink)" stroke-width="1.6" stroke-dasharray="5 4" fill="none"/><text class="ts" x="140" y="200">1. prompt to the prefill pod</text><rect class="c" x="30" y="250" width="200" height="56" rx="10"/><text x="42" y="274">prefill pod</text><text class="ts" x="42" y="292">from x-llm-d-prefiller-host-port</text><text class="ts" x="290" y="150">2. KV cache pulled over NIXL</text>';
  else h+='<path d="M130 126 V250" stroke="var(--pink)" stroke-width="1.6" stroke-dasharray="5 4" fill="none"/><text class="ts" x="140" y="200">forwards to the pod the EPP chose</text><rect class="c" x="30" y="250" width="200" height="56" rx="10"/><text x="42" y="274">model server pods</text><text class="ts" x="42" y="292">selected by the InferencePool</text>';
  svg.innerHTML=h;
  tl.innerHTML=S.steps.map(s=>'<li><b>'+s[0]+'</b><span>'+s[1]+'</span></li>').join('');
  $('scyaml').innerHTML='<div class="two">'+S.y.map(y=>'<div>'+code(y[0],y[1])+'</div>').join('')+'</div>';
  set(S.steps.length-1);}
 function set(i){st=i;const S=SC[mode];const vis=new Set();let runNow=[];
  S.steps.forEach((s,j)=>{if(j>i)return;const t=s[2];const ids=t==='both'?['init','main']:t?[t]:[];ids.forEach(x=>vis.add(x));if(j===i)runNow=ids;});
  ['init','main'].forEach(id=>{const r=$('cb-'+id);r.classList.toggle('hid',!vis.has(id));r.classList.toggle('run',runNow.includes(id)&&i<S.steps.length);});
  [...tl.children].forEach((li,j)=>li.classList.toggle('hot',j===i));
  note.textContent=i>=0?'Step '+(i+1)+' of '+S.steps.length:'';}
 function stop(){if(timer){clearInterval(timer);timer=null;}play.textContent='Start the pod';}
 play.addEventListener('click',()=>{if(timer){stop();return;}set(0);play.textContent='Pause';timer=setInterval(()=>{if(st>=SC[mode].steps.length-1){stop();return;}set(st+1);},reduce?3500:2200);});
 seg('scmode',m=>{stop();mode=m;draw();});})();

/* 5. config anatomy */
(()=>{const bt=$('anatbtn'),d=$('anatd'),pre=$('anatpre');const lines=ANATY.split('\n');
 ANAT.forEach((a,i)=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','tab');b.innerHTML=a.k+'<small>'+a.d+'</small>';b.addEventListener('click',()=>show(i));bt.appendChild(b);});
 function show(i){const a=ANAT[i];[...bt.children].forEach((b,j)=>b.setAttribute('aria-selected',j===i?'true':'false'));
  d.innerHTML='<h3><code>'+a.k+'</code></h3><p style="margin:0">'+a.p+'</p>';
  pre.innerHTML=lines.map((l,j)=>{const n=j+1;const inR=n>=a.lines[0]&&n<=a.lines[1];const head=n<=2;return '<span class="'+(inR?'hl':head?'':'dim')+'">'+esc(l)+'</span>';}).join('\n');}
 show(0);})();

/* 6. workloads */
(()=>{const g=$('wl'),d=$('wld');
 WL.forEach((w,i)=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','radio');b.innerHTML=w.n+'<small>'+w.s+'</small>';b.addEventListener('click',()=>show(i));g.appendChild(b);});
 function chips(arr){return arr.map(x=>Array.isArray(x)?'<span class="chip">'+esc(x[0])+(x[1]!==''?'<em>×'+x[1]+'</em>':'')+'</span>':'<span class="chip'+(/\(auto\)|\(none\)/.test(x)?' no':'')+'">'+esc(x)+'</span>').join('');}
 function show(i){const w=WL[i];[...g.children].forEach((b,j)=>b.setAttribute('aria-checked',j===i?'true':'false'));
  d.innerHTML='<h3>'+w.n+'</h3><p>'+w.use+'</p><div class="pipe2">'+['Producers','Filters','Scorers','Picker','Handler'].map(k=>'<div><b>'+(k==='Handler'?'Profiles and extras':k)+'</b>'+chips(w.cols[k])+'</div>').join('')+'</div>'+
  '<p class="note" style="margin-top:10px">Faded chips are added by the EPP when you leave them out. Source: '+esc(w.src)+'</p>'+code('EndpointPickerConfig for '+w.n.toLowerCase(),w.y);}
 show(0);})();
