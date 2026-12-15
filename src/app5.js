/* 9. prefill/decode split */
(()=>{let mode='always';const L=$('pdlen'),H=$('pdhit'),N=$('pdnc');const PT=1024;
 const fmt=n=>n.toLocaleString('en-US');
 const DN={always:'always-disagg-pd-decider',prefix:'prefix-based-pd-decider',none:'no decider'};
 function decide(){const len=+L.value,hit=+H.value,nc=+N.value,unc=Math.round(len*(100-hit)/100);
  if(mode==='always')return [true,'always-disagg-pd-decider says yes to every request.'];
  if(mode==='none')return [false,'No prefill decider is set, so the handler never runs the prefill profile.'];
  if(nc===0)return [false,'nonCachedTokens is 0, which turns the decider off.'];
  if(len<PT)return [false,'The prompt is '+fmt(len)+' tokens, shorter than promptTokens ('+fmt(PT)+'), so it stays on the decode pod.'];
  if(unc>=nc)return [true,fmt(unc)+' tokens are not cached on the decode pod, which is at least nonCachedTokens ('+fmt(nc)+').'];
  return [false,'Only '+fmt(unc)+' tokens are not cached on the decode pod, below nonCachedTokens ('+fmt(nc)+'), so the extra hop is not worth it.'];}
 function draw(split){let h='';
  const bx=(x,y,w,hh,t,st,cls)=>{h+='<rect class="bx'+(cls?' '+cls:'')+'" x="'+x+'" y="'+y+'" width="'+w+'" height="'+hh+'" rx="10"/><text x="'+(x+12)+'" y="'+(y+24)+'">'+t+'</text>'+(st?'<text class="ts" x="'+(x+12)+'" y="'+(y+42)+'">'+st+'</text>':'');};
  const ln=(d,on)=>{h+='<path class="ln'+(on?' hot':'')+'" d="'+d+'"/>';};
  h+='<rect class="grp" x="20" y="16" width="430" height="298" rx="16"/><text class="pk" x="36" y="38">inside the EPP: disagg-profile-handler</text>';
  h+='<rect class="grp" x="600" y="16" width="380" height="116" rx="16"/><text class="pk" x="616" y="38">decode pod</text>';
  bx(40,52,200,56,'1. decode profile','decode-filter, active-request','hot');
  bx(40,140,200,56,'2. decider',DN[mode],'hot');
  bx(40,228,200,56,'3. prefill profile',split?'prefill-filter, affinity, token-load':'skipped',split?'hot':'off');
  bx(270,140,160,56,'Answer the proxy',split?'decode pod + prefill header':'decode pod only','hot');
  bx(470,140,100,56,'Proxy','Gateway or Envoy');
  bx(616,56,160,56,'routing sidecar',':8000','hot');
  bx(800,56,160,56,'vLLM',split?'decode only':'prefill and decode','hot');
  bx(800,236,160,56,'prefill pod',split?'vLLM, prompt only':'not used',split?'hot':'off');
  ln('M140 108 V140',1);ln('M140 196 V228',split);ln('M240 168 H270',1);ln('M430 168 H470',1);
  ln('M570 168 H590 V84 H616',1);ln('M776 84 H800',1);
  ln('M696 112 V264 H800',split);ln('M880 236 V112',split);
  h+='<text class="ts lb" x="600" y="186">'+(split?'1. prompt, max_tokens=1':'')+'</text>';
  h+='<text class="ts lb" x="890" y="176">'+(split?'2. KV cache':'')+'</text><text class="ts lb" x="890" y="192">'+(split?'over NIXL':'')+'</text>';
  $('pdsvg').innerHTML=h;}
 function run(){const len=+L.value,hit=+H.value;
  $('pdleno').textContent=fmt(len)+' tokens';$('pdhito').textContent=hit+'%';$('pdnco').textContent=fmt(+N.value);
  $('pdthr').style.visibility=mode==='prefix'?'visible':'hidden';
  const [split,why]=decide();draw(split);
  $('pdverd').innerHTML=(split?'<b>Split.</b> ':'<b>No split.</b> ')+why;
  const st=[
   ['Decode profile runs','Always first. decode-filter keeps decode pods and active-request-scorer picks the one with the fewest requests in flight.',1],
   ['Decider answers',why,1],
   ['Prefill profile runs',split?'prefill-filter keeps prefill pods, prefix-cache-affinity-filter keeps warm ones, token-load-scorer picks the least busy.':'Skipped for this request.',split],
   ['EPP answers the proxy',split?'Destination is the decode pod. The prefill pod goes in x-llm-d-prefiller-host-port.':'Destination is the decode pod, with no prefill header.',1],
   ['Sidecar on the decode pod',split?'Sends the prompt to the prefill pod with max_tokens=1. The prefill pod builds the KV cache and returns where to fetch it.':'No header, so it passes the request straight to its own vLLM.',1],
   ['vLLM on the decode pod',split?'Pulls the KV cache from the prefill pod over NIXL, then writes the answer token by token.':'Runs prefill and decode itself, like an ordinary pod.',1]];
  $('pdtl').innerHTML=st.map(s=>'<li class="'+(s[2]?'hot':'')+'"'+(s[2]?'':' style="opacity:.45"')+'><b>'+s[0]+'</b><span>'+s[1]+'</span></li>').join('');}
 [L,H,N].forEach(e=>e.addEventListener('input',run));
 seg('pdmode',m=>{mode=m;run();});
 $('pdcfg').innerHTML='<div>'+code('Upstream: split only long, uncached prompts',`# guides/pd-disaggregation uses always-disagg-pd-decider.
# Swap in the prefix-based decider like this:
apiVersion: llm-d.ai/v1
kind: EndpointPickerConfig
plugins:
- type: prefix-based-pd-decider
  parameters:
    nonCachedTokens: 512
    promptTokens: 1024
- type: disagg-profile-handler
  parameters:
    deciders:
      prefill: prefix-based-pd-decider
- type: prefill-filter
- type: decode-filter
- type: approx-prefix-cache-producer
- type: inflight-load-producer
- type: prefix-cache-affinity-filter
- type: token-load-scorer
- type: active-request-scorer
- type: max-score-picker
schedulingProfiles:
- name: prefill
  plugins:
  - pluginRef: prefill-filter
  - pluginRef: prefix-cache-affinity-filter
  - pluginRef: token-load-scorer
  - pluginRef: max-score-picker
- name: decode
  plugins:
  - pluginRef: decode-filter
  - pluginRef: active-request-scorer
  - pluginRef: max-score-picker`)+'<p class="note">Pass it through <code>router.epp.pluginsCustomConfig</code>. Label prefill pods <code>llm-d.ai/role: prefill</code> and decode pods <code>llm-d.ai/role: decode</code>, and give decode pods the routing sidecar (see Sidecars).</p></div><div>'+
  code('Open Data Hub: set spec.prefill (trimmed sample)',`apiVersion: serving.kserve.io/v1alpha2
kind: LLMInferenceService
metadata:
  name: qwen2-7b-instruct-pd
spec:
  replicas: 1              # decode pods
  model:
    uri: hf://Qwen/Qwen2.5-7B-Instruct
  router:
    route: {}
    gateway: {}
    scheduler: {}          # no config: default-pd preset
  template:                # decode pods get the sidecar
    containers:
    - name: main
      env:
      - name: VLLM_ADDITIONAL_ARGS
        value: "--kv_transfer_config '{\\"kv_connector\\":\\"NixlConnector\\",\\"kv_role\\":\\"kv_consumer\\"}'"
  prefill:                 # this turns P/D on
    replicas: 2
    template:
      containers:
      - name: main
        env:
        - name: VLLM_ADDITIONAL_ARGS
          value: "--kv_transfer_config '{\\"kv_connector\\":\\"NixlConnector\\",\\"kv_role\\":\\"kv_producer\\"}'"`)+
  '<p class="note">When <code>spec.prefill</code> is set, the controller makes the prefill pods, adds the routing sidecar to decode pods and uses the preset <code>kserve-config-llm-scheduler-eppconfig-default-pd</code> (always split). Your own config in <code>spec.router.scheduler.config</code> replaces the preset. The full sample also asks for RDMA (<code>rdma/roce_gdr</code>). Source: <code>docs/samples/llmisvc/single-node-gpu</code> in opendatahub-io/kserve.</p></div>';
 document.addEventListener('click',e=>{const a=e.target.closest('a[data-rk]');if(!a)return;const b=document.querySelector('#rkmode button[data-m="'+a.dataset.rk+'"]');if(b)b.click();});
})();
