/* 7. plugin ranker */
(()=>{const NAMES=['A','B','C','D'];
 const SCN=[
 {n:'Repeat chat',s:'long system prompt, sent again',p:[{q:3,kv:55,pre:92,tok:600,act:6},{q:1,kv:30,pre:10,tok:150,act:2},{q:0,kv:20,pre:0,tok:80,act:1},{q:2,kv:45,pre:85,tok:900,act:5}]},
 {n:'Cold prompt',s:'no pod has seen it',p:[{q:4,kv:70,pre:0,tok:1400,act:9},{q:0,kv:25,pre:0,tok:200,act:2},{q:2,kv:50,pre:0,tok:700,act:5},{q:1,kv:35,pre:0,tok:400,act:3}]},
 {n:'One pod overloaded',s:'it holds the prompt, but its queue is 8',p:[{q:8,kv:86,pre:95,tok:3000,act:14},{q:2,kv:40,pre:20,tok:500,act:4},{q:1,kv:35,pre:15,tok:350,act:3},{q:3,kv:55,pre:0,tok:800,act:6}]},
 {n:'All idle',s:'every pod the same',p:[{q:0,kv:10,pre:0,tok:0,act:0},{q:0,kv:10,pre:0,tok:0,act:0},{q:0,kv:10,pre:0,tok:0,act:0},{q:0,kv:10,pre:0,tok:0,act:0}]}];
 const MODES={
  def:{t:'Default chart profile',sc:[['prefix-cache-scorer',3,'pre'],['queue-scorer',2,'q'],['kv-cache-utilization-scorer',2,'kv']],sl:['q','kv','pre'],adj:true,
   note:'Filters: utilization-detector only. Weights from default-plugins.yaml; change them to see the ranking move.'},
  aff:{t:'Optimized baseline (ODH default)',sc:[['token-load-scorer',1,'tok']],sl:['q','kv','pre','tok'],aff:true,
   note:'Filters: utilization-detector, then prefix-cache-affinity-filter keeps pods holding 80% or more of the prompt (all pods if none do). The real filter also lets go of a sticky pod when its estimated time to first token is too long.'},
  pre:{t:'P/D prefill profile',sc:[['token-load-scorer',1,'tok']],sl:['q','kv','pre','tok'],aff:true,
   note:'Filters: utilization-detector, prefill-filter (all four pods here are prefill pods), then prefix-cache-affinity-filter keeps pods holding 80% or more of the prompt (all pods if none do). Runs only when the decider says split. From guides/pd-disaggregation and the ODH default-pd preset.'},
  dec:{t:'P/D decode profile',sc:[['active-request-scorer',1,'act']],sl:['q','kv','act'],
   note:'Filters: utilization-detector and decode-filter (all four pods here are decode pods). From guides/pd-disaggregation and the ODH default-pd preset.'}};
 const SL={q:['Waiting queue',0,12,1,''],kv:['KV cache used',0,100,1,'%'],pre:['Prompt cached',0,100,1,'%'],tok:['In-flight tokens',0,4200,50,'k'],act:['Active requests',0,20,1,'']};
 const COLS=['c2','c0','c1'];
 let pods=SCN[0].p.map(o=>({...o})),mode='def',scn=0,W={};const wBox=$('rkw');
 const pre=$('rkpre');SCN.forEach((s,i)=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','radio');b.innerHTML=s.n+'<small>'+s.s+'</small>';b.addEventListener('click',()=>{scn=i;pods=s.p.map(o=>({...o}));mark();cards();calc();});pre.appendChild(b);});
 function mark(){[...pre.children].forEach((b,j)=>b.setAttribute('aria-checked',j===scn?'true':'false'));}
 function cards(){const M=MODES[mode];$('rkpods').innerHTML=pods.map((p,i)=>'<div class="podc" id="pc'+i+'"><h3>pod '+NAMES[i]+'<span id="pt'+i+'">-</span></h3>'+
   M.sl.map(k=>{const s=SL[k];return '<label for="r'+k+i+'">'+s[0]+' <output id="o'+k+i+'">'+p[k]+s[4]+'</output></label><input type="range" id="r'+k+i+'" min="'+s[1]+'" max="'+s[2]+'" step="'+s[3]+'" value="'+p[k]+'" data-p="'+i+'" data-k="'+k+'">';}).join('')+'</div>').join('');
  $('rkpods').querySelectorAll('input').forEach(inp=>inp.addEventListener('input',()=>{const i=+inp.dataset.p,k=inp.dataset.k;pods[i][k]=+inp.value;$('o'+k+i).textContent=inp.value+SL[k][4];calc();}));}
 function weights(){const M=MODES[mode];W={};M.sc.forEach(s=>W[s[0]]=s[1]);
  wBox.style.display=M.adj?'':'none';
  wBox.innerHTML=M.adj?M.sc.map(s=>'<div><label for="w-'+s[2]+'">'+s[0].replace('-scorer','').replace('kv-cache-utilization','kv-cache')+' <output id="wo-'+s[2]+'">×'+s[1]+'</output></label><input type="range" id="w-'+s[2]+'" min="0" max="5" step="1" value="'+s[1]+'" data-n="'+s[0]+'" data-k="'+s[2]+'"></div>').join(''):'';
  wBox.querySelectorAll('input').forEach(inp=>inp.addEventListener('input',()=>{W[inp.dataset.n]=+inp.value;$('wo-'+inp.dataset.k).textContent='×'+inp.value;calc();}));
  $('rkleg').innerHTML=M.sc.map((s,i)=>'<span><i class="'+COLS[i]+'"></i>'+s[0]+'</span>').join('');}
 const f2=x=>(Math.round(x*100)/100).toFixed(2);
 function calc(){const M=MODES[mode];
  // filters
  let cand=pods.map((p,i)=>i);const why={};
  const util=cand.filter(i=>pods[i].q<5&&pods[i].kv<80);
  if(util.length){cand.forEach(i=>{if(!util.includes(i))why[i]=pods[i].q>=5?'queue 5 or more':'KV cache 80% or more';});cand=util;}
  let affNote='';
  if(M.aff){const keep=cand.filter(i=>pods[i].pre>=80);if(keep.length){cand.forEach(i=>{if(!keep.includes(i))why[i]='holds under 80% of the prompt';});cand=keep;}else affNote=' No pod holds 80% of the prompt, so the affinity filter keeps them all.';}
  if(!util.length)affNote=' Every pod is over the limits, so utilization-detector keeps them all.'+affNote;
  // scores
  const qs=cand.map(i=>pods[i].q),qmax=Math.max(...qs),qmin=Math.min(...qs);const amax=Math.max(...cand.map(i=>pods[i].act));
  const S=i=>{const p=pods[i];return {'prefix-cache-scorer':p.pre/100,'queue-scorer':qmax===qmin?1:(qmax-p.q)/(qmax-qmin),'kv-cache-utilization-scorer':1-p.kv/100,
   'token-load-scorer':1-Math.min(1,p.tok*1000/4194304),'active-request-scorer':p.act<=0?1:(amax-p.act)/amax};};
  const wsum=M.sc.reduce((a,s)=>a+W[s[0]],0)||1;
  const rows=pods.map((p,i)=>{const sc=S(i);const parts=M.sc.map(s=>W[s[0]]*sc[s[0]]);return {i,in:cand.includes(i),sc,parts,tot:parts.reduce((a,b)=>a+b,0)};});
  const live=rows.filter(r=>r.in).sort((a,b)=>b.tot-a.tot||a.i-b.i),out=rows.filter(r=>!r.in);
  const top=live[0].tot,ties=live.filter(r=>Math.abs(r.tot-top)<1e-9);
  $('rkbars').innerHTML=live.concat(out).map((r,k)=>'<div class="bar'+(r.in?'':' out')+'"><span>'+(r.in?'#'+(k+1)+' ':'')+'pod '+NAMES[r.i]+'</span><div class="tr" title="'+M.sc.map((s,j)=>s[0]+': '+f2(r.sc[s[0]])).join(', ')+'">'+(r.in?r.parts.map((v,j)=>'<i class="'+COLS[j]+'" style="width:'+(100*v/wsum)+'%"></i>').join(''):'')+'</div><b>'+(r.in?f2(r.tot):'out')+'</b></div>').join('');
  pods.forEach((p,i)=>{const r=rows[i];const c=$('pc'+i);c.classList.toggle('win',ties.length===1&&r===ties[0]);c.classList.toggle('out',!r.in);
   $('pt'+i).textContent=!r.in?'filtered':(ties.includes(r)?(ties.length>1?'tie':'picked'):'#'+(live.indexOf(r)+1));});
  const w=ties[0];let v;
  if(ties.length>1)v='<b>Tie</b> between pods '+ties.map(r=>NAMES[r.i]).join(', ')+' at '+f2(top)+'. max-score-picker breaks ties in turn, so these pods take turns.';
  else v='<b>Pod '+NAMES[w.i]+' wins</b> with '+f2(top)+(live[1]?', ahead of pod '+NAMES[live[1].i]+' at '+f2(live[1].tot):'')+'.';
  const outs=out.map(r=>'pod '+NAMES[r.i]+' ('+why[r.i]+')');
  if(outs.length)v+=' Filtered out first: '+outs.join(', ')+'.';
  $('rkv').innerHTML=v+affNote;
  $('rkm').textContent='pod '+NAMES[w.i]+' = '+M.sc.map(s=>W[s[0]]+' × '+f2(w.sc[s[0]])).join(' + ')+' = '+f2(w.tot)+'\n'+M.note;}
 seg('rkmode',m=>{mode=m;$('rkt').textContent='Ranking: '+MODES[m].t;weights();cards();calc();});
 mark();
 window.__rank={get pods(){return pods;},calc};})();
