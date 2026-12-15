const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const NS='http://www.w3.org/2000/svg';
const reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let codeN=0;
function code(title,y){const id='code'+(++codeN);return '<div class="codehead"><span>'+title+'</span><button class="copy" type="button" data-copy="'+id+'">Copy</button></div><pre id="'+id+'">'+esc(y)+'</pre>';}
document.addEventListener('click',e=>{const b=e.target.closest('button.copy[data-copy]');if(!b)return;const pre=$(b.dataset.copy);if(!pre)return;
 const t=pre.textContent;const done=()=>{b.textContent='Copied';setTimeout(()=>b.textContent='Copy',1400);};
 if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(done,()=>{});});
function seg(id,fn){const g=$(id);const bs=[...g.querySelectorAll('button')];
 bs.forEach(b=>b.addEventListener('click',()=>{bs.forEach(x=>x.setAttribute('aria-checked',x===b?'true':'false'));fn(b.dataset.m);}));
 const on=bs.find(b=>b.getAttribute('aria-checked')==='true')||bs[0];fn(on.dataset.m);}
/* theme */
(()=>{const b=$('theme'),r=document.documentElement;const set=t=>{r.dataset.theme=t;b.textContent=t==='dark'?'Light':'Dark';};
 b.addEventListener('click',()=>set(r.dataset.theme==='dark'?'light':'dark'));set(r.dataset.theme||'dark');})();

/* 1. building blocks */
(()=>{const box=$('blk'),d=$('blkd');const col={gw:'up',pk:'pk',ms:'dn'};
 BLOCKS.forEach((b,i)=>{const t=document.createElement('button');t.type='button';t.setAttribute('role','tab');t.id='blk'+i;
  t.innerHTML='<i>'+(i+1)+'</i>'+b.name+'<small>'+b.sub+'</small><em>'+b.lt+'</em>';
  t.addEventListener('click',()=>show(i));box.appendChild(t);});
 function show(i){const b=BLOCKS[i];[...box.children].forEach((x,j)=>x.setAttribute('aria-selected',j===i?'true':'false'));
  d.setAttribute('aria-labelledby','blk'+i);
  d.innerHTML='<span class="tag '+col[b.layer]+'">'+b.lt+'</span><span class="tag">block '+(i+1)+' of '+BLOCKS.length+'</span><h3 style="margin-top:8px">'+b.name+'</h3><p>'+b.what+'</p>'+
  '<div class="two"><div><h4>Upstream llm-d</h4><p>'+b.up+'</p><h4>Downstream Open Data Hub</h4><p>'+b.dn+'</p>'+
  (i<BLOCKS.length-1?'<button class="btn" type="button" id="blknext" style="margin-top:8px">Next block: '+BLOCKS[i+1].name+'</button>':'<a class="btn p" href="#journey" style="margin-top:8px">Now follow one request</a>')+
  '</div><div>'+code(b.yt,b.yaml)+'</div></div>';
  const n=$('blknext');if(n)n.addEventListener('click',()=>{show(i+1);box.children[i+1].focus();});}
 show(0);})();

/* 2. journey */
(()=>{const svg=$('scene2');
 const B={client:[20,150,110,60,'Client','POST /v1/chat/...'],proxy:[175,150,120,60,'Proxy','Gateway or Envoy'],
  parse:[350,72,128,56,'Parse','model, prompt, priority'],fc:[490,72,128,56,'Flow control','queue until room'],prod:[630,72,128,56,'Producers','prefix match, load'],
  prof:[350,202,98,56,'Profiles','which to run'],filt:[456,202,98,56,'Filter','drop pods'],score:[562,202,98,56,'Score','weighted sum'],pick:[668,202,98,56,'Pick','top total'],
  podA:[830,40,136,48,'pod A','vLLM'],podB:[830,110,136,48,'pod B','vLLM'],podC:[830,180,136,48,'pod C','vLLM'],pre:[830,276,136,48,'prefill pod','role: prefill']};
 const c=k=>[B[k][0]+B[k][2]/2,B[k][1]+B[k][3]/2];
 let h='<rect class="pan" x="335" y="30" width="445" height="300" rx="14"/><text class="lbl" x="350" y="54">ENDPOINT PICKER (EPP)</text><text class="lbl" x="350" y="284">SCHEDULER: RUNS ONCE PER PROFILE</text>'+
  '<text class="lbl" x="830" y="28">MODEL SERVERS</text>';
 const L={'c-p':'M130 180 H175','p-e':'M235 150 V101 H350','e-p':'M350 230 H235 V210','p-b':'M295 165 C500 140 650 140 830 134','b-c':'M830 146 C650 192 500 192 295 195','pd':'M898 158 V276'};
 Object.entries(L).forEach(([k,d])=>h+='<path class="ln" id="ln-'+k+'" d="'+d+'"/>');
 h+='<path class="ln" d="M478 100 H490 M618 100 H630 M694 128 V168 H399 V202 M448 230 H456 M554 230 H562 M660 230 H668"/>';
 Object.entries(B).forEach(([k,b])=>{h+='<g id="g-'+k+'"><rect class="bx" id="b-'+k+'" x="'+b[0]+'" y="'+b[1]+'" width="'+b[2]+'" height="'+b[3]+'" rx="10"/><text class="th" x="'+(b[0]+12)+'" y="'+(b[1]+22)+'">'+b[4]+'</text><text class="ts" x="'+(b[0]+12)+'" y="'+(b[1]+40)+'" id="s-'+k+'">'+b[5]+'</text></g>';});
 h+='<text class="ts" x="242" y="128">ext-proc :9002</text><circle class="tok" id="tok" r="11" cx="0" cy="0"/>';
 svg.innerHTML=h;
 const steps=$('jsteps'),narr=$('jnarr'),fcb=$('jfc'),pdb=$('jpd'),play=$('jplay');let cur=0,timer=null;
 JSTEPS.forEach((s,i)=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','tab');b.textContent=(i+1)+'. '+s.t;b.addEventListener('click',()=>{stop();go(i);});steps.appendChild(b);});
 function go(i){cur=i;const s=JSTEPS[i],fc=fcb.checked,pd=pdb.checked;
  [...steps.children].forEach((b,j)=>b.setAttribute('aria-selected',j===i?'true':'false'));
  Object.keys(B).forEach(k=>{const r=$('b-'+k);r.classList.toggle('on',s.hl.includes(k)||(pd&&s.at==='podB'&&k==='pre')||(pd&&s.at==='pick'&&k==='pre'));r.classList.toggle('off',k==='fc'&&!fc);});
  $('g-pre').style.display=pd?'':'none';$('ln-pd').style.display=pd?'':'none';
  ['podA','podB','podC'].forEach(k=>$('s-'+k).textContent=pd?'decode + sidecar':'vLLM');
  Object.keys(L).forEach(k=>$('ln-'+k).classList.toggle('hot',s.line===k||(k==='pd'&&pd&&s.at==='podB')));
  const p=c(s.at==='fc'&&!fc?'parse':s.at);$('tok').style.transform='translate('+p[0]+'px,'+p[1]+'px)';
  let txt=s.p;if(s.fc&&!fc)txt=s.off;if(pd&&s.pd)txt=s.pd;
  narr.innerHTML='<h3>'+(i+1)+'. '+s.t+(s.fc&&!fc?' (skipped)':'')+'</h3><p>'+txt+'</p>';}
 function stop(){if(timer){clearInterval(timer);timer=null;}play.textContent='Play';}
 function start(){if(cur>=JSTEPS.length-1)go(0);play.textContent='Pause';timer=setInterval(()=>{if(cur>=JSTEPS.length-1){stop();return;}go(cur+1);},reduce?4000:2600);}
 play.addEventListener('click',()=>timer?stop():start());
 $('jnext').addEventListener('click',()=>{stop();go(Math.min(JSTEPS.length-1,cur+1));});
 $('jprev').addEventListener('click',()=>{stop();go(Math.max(0,cur-1));});
 fcb.addEventListener('change',()=>go(cur));pdb.addEventListener('change',()=>go(cur));
 go(0);
 if(location.hash==='#journey')setTimeout(start,600);
 window.__journey={go,start,stop,get cur(){return cur;}};})();

/* 3. gateway modes */
seg('gwmode',m=>{const g=GW[m];
 $('gwbody').innerHTML='<div class="objs">'+g.chain.map((x,i)=>'<span'+(i===g.k?' class="k"':'')+'>'+x+'</span>').join('<span class="arr">→</span>')+'</div><p>'+g.p+'</p>'+code(g.t,g.y);});
