/* 8. flow control: placement diagram */
(()=>{const s=$('fcsvg');let h='';
 const bx=(x,y,w,hh,t,st,cls)=>{h+='<rect class="bx'+(cls?' '+cls:'')+'" x="'+x+'" y="'+y+'" width="'+w+'" height="'+hh+'" rx="10"/><text x="'+(x+12)+'" y="'+(y+24)+'">'+t+'</text>'+(st?'<text class="ts" x="'+(x+12)+'" y="'+(y+42)+'">'+st+'</text>':'');};
 h+='<rect class="grp" x="250" y="20" width="560" height="200" rx="16"/><text class="pk" x="266" y="42">inside the EPP</text>';
 bx(20,95,95,56,'Client','request');bx(140,95,90,56,'Proxy','ext-proc');
 bx(270,95,110,56,'Parse','model, priority');
 bx(400,60,200,126,'Flow control','',"hot");
 h+='<text class="ts" x="412" y="108" style="fill:#ffe0ec">1. priority band</text><text class="ts" x="412" y="126" style="fill:#ffe0ec">2. fairness between tenants</text><text class="ts" x="412" y="144" style="fill:#ffe0ec">3. ordering inside a queue</text><text class="ts" x="412" y="170" style="fill:#fff">gate: saturation detector</text>';
 bx(620,95,170,56,'Scheduler','filter · score · pick');
 bx(840,95,140,56,'Chosen pod','the proxy sends it');
 h+='<path d="M115 123 H140"/><path d="M230 123 H270"/><path d="M380 123 H400"/><path d="M600 123 H620"/><path d="M790 123 H840"/>';
 h+='<text class="ts" x="400" y="206">full pool: the request waits here, not in vLLM</text><text class="ts" x="620" y="80">runs only when a pod has room</text>';
 h+='<text class="ts" x="270" y="240">Flow control off: requests go from Parse straight to the Scheduler. Only negative priority is checked, and rejected if the pool is saturated.</text>';
 s.innerHTML=h;})();

/* 9. flow control: simulation */
(()=>{const svg=$('qsvg');const BANDS=[{n:'premium',pr:100,share:.25,col:'var(--pink)',max:24},{n:'standard',pr:0,share:.45,col:'#7fb6c8',max:24},{n:'best effort',pr:-10,share:.30,col:'#f5a623',max:12}];
 const arr=$('fcarr'),cap=$('fccap'),ttl=$('fcttl'),on=$('fcon'),play=$('fcplay');
 let t=0,acc=0,q=[[],[],[]],busy=[],vq=[],stat,timer=null,seed=7;
 const rnd=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};
 function reset(){t=0;acc=0;q=[[],[],[]];busy=[];vq=[];stat={served:[0,0,0],wait:[0,0,0],rej:0,ttl:0,shed:0};}
 reset();
 const DT=0.2;
 function step(){const lam=+arr.value,C=+cap.value,T=+ttl.value,fc=on.checked;t+=DT;
  // finish
  busy=busy.filter(r=>r.end>t);
  // arrivals
  acc+=lam*DT;while(acc>=1){acc-=1;const x=rnd();const b=x<BANDS[0].share?0:x<BANDS[0].share+BANDS[1].share?1:2;const r={b,at:t,dur:1.6+rnd()*1.6};
   if(fc){if(q[b].length>=BANDS[b].max){stat.rej++;}else q[b].push(r);}
   else{const sat=busy.length+vq.length>=C;if(sat&&BANDS[b].pr<0){stat.shed++;}else vq.push(r);}}
  if(fc){ // ttl
   q.forEach((qq,b)=>{const keep=qq.filter(r=>t-r.at<=T);stat.ttl+=qq.length-keep.length;q[b]=keep;});
   while(busy.length<C){const b=q.findIndex(x=>x.length);if(b<0)break;const r=q[b].shift();r.end=t+r.dur;busy.push(r);stat.served[b]++;stat.wait[b]+=t-r.at;}
   // anything that was waiting in vLLM from an off period drains first
   while(vq.length&&busy.length<C){const r=vq.shift();r.end=t+r.dur;busy.push(r);stat.served[r.b]++;stat.wait[r.b]+=t-r.at;}
  }else{ // no flow control: pods accept everything, vLLM queues it first come first served
   q.forEach((qq,b)=>{while(qq.length)vq.push(qq.shift());});
   while(vq.length&&busy.length<C){const r=vq.shift();r.end=t+r.dur;busy.push(r);stat.served[r.b]++;stat.wait[r.b]+=t-r.at;}}
  draw();}
 function draw(){const C=+cap.value,fc=on.checked;const sat=Math.min(1,(busy.length+vq.length)/C);
  let h='';
  BANDS.forEach((b,i)=>{const y=30+i*80;h+='<rect class="lane" x="10" y="'+y+'" width="470" height="62" rx="10"/><text x="22" y="'+(y+22)+'">'+b.n+'</text><text class="ts" x="22" y="'+(y+40)+'">priority '+b.pr+(fc?' · '+q[i].length+' waiting':'')+'</text>';
   q[i].slice(0,20).forEach((r,k)=>{h+='<circle class="rq" cx="'+(466-k*14)+'" cy="'+(y+31)+'" r="6" fill="'+b.col+'"/>';});
   if(q[i].length>20)h+='<text class="ts" x="140" y="'+(y+56)+'">+'+(q[i].length-20)+' more</text>';});
  const open=fc&&busy.length<C;
  h+='<rect class="gate'+(open||!fc?' open':'')+'" x="492" y="30" width="10" height="222" rx="4"/><text class="ts" x="478" y="278">'+(fc?(open?'gate open':'gate closed: pool full'):'no gate')+'</text>';
  h+='<rect class="lane" x="520" y="30" width="370" height="140" rx="10"/><text x="532" y="52">pool: '+busy.length+' of '+C+' slots busy</text>';
  for(let k=0;k<C;k++){const r=busy[k];const x=532+(k%12)*29,y=64+Math.floor(k/12)*40;h+='<rect class="slot'+(r?' busy':'')+'" x="'+x+'" y="'+y+'" width="24" height="32" rx="5"'+(r?' style="fill:'+BANDS[r.b].col+'"':'')+'/>';}
  h+='<rect class="lane" x="520" y="182" width="370" height="70" rx="10"/><text x="532" y="204">waiting inside vLLM: '+vq.length+'</text><text class="ts" x="532" y="222">first come, first served, priority ignored</text>';
  vq.slice(0,24).forEach((r,k)=>{h+='<circle cx="'+(538+k*14)+'" cy="'+238+'" r="5" fill="'+BANDS[r.b].col+'"/>';});
  h+='<text class="ts" x="700" y="20">saturation '+Math.round(sat*100)+'%</text><rect class="gauge" x="790" y="11" width="100" height="10" rx="5"/><rect class="gfill" x="790" y="11" width="'+(100*sat)+'" height="10" rx="5"/>';
  svg.innerHTML=h;
  const aw=i=>stat.served[i]?(stat.wait[i]/stat.served[i]).toFixed(1)+' s':'-';
  $('fccnt').innerHTML='<div><b>'+aw(0)+'</b><span>premium average wait</span></div><div><b>'+aw(1)+'</b><span>standard average wait</span></div><div><b>'+(stat.rej+stat.ttl+stat.shed)+'</b><span>429s ('+stat.rej+' queue full, '+stat.ttl+' TTL, '+stat.shed+' shed)</span></div><div><b>'+vq.length+'</b><span>piled up inside vLLM</span></div>';
  $('fcexp').textContent=fc?(open?'The pool has room, so the gate is open and requests pass straight through, highest band first.':'The pool is full. New requests wait in the EPP. When a slot frees up, premium goes first; best effort waits and is dropped after its TTL.')
   :'No flow control: every request goes to a pod right away and waits in vLLM\'s own queue in arrival order, so premium waits behind best effort. Only negative priority is shed when saturated.';}
 [arr,cap,ttl].forEach(x=>x.addEventListener('input',()=>{$(x.id+'o').textContent=x.value+(x===ttl?' s':'');draw();}));
 on.addEventListener('change',()=>{reset();draw();});
 function run(){if(timer)return;timer=setInterval(step,100);play.textContent='Pause';}
 function stop(){clearInterval(timer);timer=null;play.textContent='Play';}
 play.addEventListener('click',()=>timer?stop():run());
 // run only while visible
 draw();
 if('IntersectionObserver' in window){new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){if(play.textContent==='Pause'||!play.dataset.user)run();}else if(timer){clearInterval(timer);timer=null;}}),{threshold:.1}).observe(svg);}
 else run();
 play.addEventListener('click',()=>play.dataset.user='1');
 window.__fc={step,get stat(){return stat;},get q(){return q;},reset};})();

seg('fcsrc',m=>{$('fccfg').innerHTML=code(FCCFG[m][0],FCCFG[m][1]);});

/* 10. upstream vs downstream */
$('udt').innerHTML=UD.map(r=>'<tr><td data-l="Piece"><b>'+r[0]+'</b></td><td data-l="Upstream">'+esc(r[1])+'</td><td data-l="ODH">'+esc(r[2])+'</td></tr>').join('');
seg('inst',m=>{$('instb').innerHTML=code(INST[m][0],INST[m][1]);});
