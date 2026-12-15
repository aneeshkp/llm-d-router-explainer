const WL=[
{id:'def',n:'General chat',s:'Chart default, no guide',
use:'A safe start for mixed chat traffic before you have measured anything. Three cheap signals, added up.',
cols:{Producers:['approx-prefix-cache-producer (auto)'],Filters:['utilization-detector (auto)'],Scorers:[['prefix-cache-scorer',3],['queue-scorer',2],['kv-cache-utilization-scorer',2]],Picker:['max-score-picker (auto)'],Handler:['single-profile-handler (auto)']},
src:'llm-d-router: config/charts/routerlib/templates/_config.yaml (default-plugins.yaml)',
y:`plugins:
- type: queue-scorer
- type: kv-cache-utilization-scorer
- type: prefix-cache-scorer
schedulingProfiles:
- name: default
  plugins:
  - pluginRef: queue-scorer
    weight: 2
  - pluginRef: kv-cache-utilization-scorer
    weight: 2
  - pluginRef: prefix-cache-scorer
    weight: 3`},
{id:'base',n:'Shared prompts',s:'Optimized baseline, also the ODH default',
use:'Many requests repeat long system prompts or chat history: multi-turn chat, agents, RAG. The filter keeps only pods that already hold most of the prompt (score 0.80 or more), then the least loaded of those wins. It breaks away from a sticky pod when that pod\'s estimated time to first token would be too long. Tune <code>peakPrefillThroughput</code> (default 15928 tokens per second, measured for Qwen3-32B on two H100s) to your hardware.',
cols:{Producers:['approx-prefix-cache-producer','inflight-load-producer'],Filters:['prefix-cache-affinity-filter','utilization-detector (auto)'],Scorers:[['token-load-scorer',1]],Picker:['max-score-picker (auto)'],Handler:['single-profile-handler (auto)']},
src:'llm-d: guides/optimized-baseline/router/optimized-baseline.values.yaml. ODH: kserve-config-llm-scheduler-eppconfig-default',
y:`plugins:
- type: approx-prefix-cache-producer
- type: inflight-load-producer
- type: prefix-cache-affinity-filter
- type: token-load-scorer
schedulingProfiles:
- name: default
  plugins:
  - pluginRef: prefix-cache-affinity-filter
  - pluginRef: token-load-scorer`},
{id:'precise',n:'Precise prefix cache',s:'Exact KV cache view',
use:'When guessing is not good enough. The EPP tokenizes each prompt (through a tokenizer service) and subscribes to vLLM KV cache events over ZMQ (port 5556), so it knows which 64 token blocks each pod really holds. Worth it for long shared prefixes on busy pools.',
cols:{Producers:['token-producer','precise-prefix-cache-producer','inflight-load-producer'],Filters:['prefix-cache-affinity-filter','utilization-detector (auto)'],Scorers:[['token-load-scorer',1]],Picker:['max-score-picker (auto)'],Handler:['data source: endpoint-notification-source']},
src:'llm-d: guides/precise-prefix-cache-routing/router/',
y:`plugins:
- type: token-producer
  parameters:
    modelName: Qwen/Qwen3-32B
    vllm:
      url: "http://precise-prefix-cache-routing-tokenizer:8000"
- type: endpoint-notification-source
- type: precise-prefix-cache-producer
  parameters:
    tokenProcessorConfig:
      blockSizeTokens: 64
      hashAlgorithm: xxh64
    speculativeIndexing: true
    kvEventsConfig:
      engineType: "vllm"
      topicFilter: "kv@"
      discoverPods: true
      podDiscoveryConfig:
        socketPort: 5556
- type: inflight-load-producer
  parameters:
    prefixMatchInfoProducerName: precise-prefix-cache-producer
- type: prefix-cache-affinity-filter
- type: token-load-scorer
# trimmed: schedulingProfiles and dataLayer`},
{id:'pd',n:'Prefill/decode split',s:'Two pod tiers',
use:'Large models with long prompts and long answers, where prefill (compute heavy) and decode (memory heavy) run better on separate pods. Two profiles run per request. Decode pods need the routing sidecar, which fetches the prefill and pulls the KV cache over NIXL.',
cols:{Producers:['approx-prefix-cache-producer','inflight-load-producer'],Filters:['prefill profile: prefill-filter, prefix-cache-affinity-filter','decode profile: decode-filter'],Scorers:[['prefill: token-load-scorer',1],['decode: active-request-scorer',1]],Picker:['max-score-picker'],Handler:['disagg-profile-handler','always-disagg-pd-decider']},
src:'llm-d: guides/pd-disaggregation/router/pd-disaggregation.values.yaml. ODH: kserve-config-llm-scheduler-eppconfig-default-pd (same plugins)',
y:`plugins:
- type: always-disagg-pd-decider
- type: disagg-profile-handler
  parameters:
    deciders:
      prefill: always-disagg-pd-decider
- type: prefill-filter
- type: decode-filter
- type: approx-prefix-cache-producer
  parameters:
    maxPrefixTokensToMatch: 131072
- type: inflight-load-producer
- type: prefix-cache-affinity-filter
  parameters:
    peakPrefillThroughput: 33821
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
  - pluginRef: max-score-picker`},
{id:'wide',n:'Wide expert parallel',s:'Big MoE models',
use:'Very large mixture-of-experts models served across many GPUs, with 8 data parallel ranks per pod (ports 8000 to 8007). P/D split plus a screener that keeps a rollout from sending traffic to a half-ready prefill or decode set. Needs <code>--allow-experimental-plugins</code>.',
cols:{Producers:['(auto)'],Filters:['screener: disaggregatedset-rollout-screener','prefill-filter / decode-filter'],Scorers:[['prefill: prefix-cache-scorer',3],['prefill: queue-scorer',2],['prefill: active-request-scorer',2],['decode: active-request-scorer',1]],Picker:['max-score-picker (auto)'],Handler:['disagg-profile-handler','always-disagg-pd-decider']},
src:'llm-d: guides/wide-ep/router/wide-ep.values.yaml',
y:`plugins:
- type: disaggregatedset-rollout-screener
- type: always-disagg-pd-decider
- type: disagg-profile-handler
- type: prefill-filter
- type: decode-filter
- type: prefix-cache-scorer
- type: queue-scorer
- type: active-request-scorer
schedulingProfiles:
- name: prefill
  plugins:
  - pluginRef: prefill-filter
  - pluginRef: prefix-cache-scorer
    weight: 3
  - pluginRef: queue-scorer
    weight: 2
  - pluginRef: active-request-scorer
    weight: 2
- name: decode
  plugins:
  - pluginRef: decode-filter
  - pluginRef: active-request-scorer
# trimmed: plugin parameters`},
{id:'lat',n:'Latency targets',s:'Predicted latency',
use:'You have time to first token or per-token targets. A model trained online predicts each pod\'s latency for this request; the picker draws at random weighted by score so load spreads instead of piling on one pod. Helm <code>router.latencyPredictor.enabled: true</code> adds the predictor sidecars to the EPP pod.',
cols:{Producers:['approx-prefix-cache-producer','predicted-latency-producer'],Filters:['loose-affinity-filter (prefix-cache-affinity-filter, 0.8)'],Scorers:[['latency-scorer',1]],Picker:['weighted-random-picker'],Handler:['single-profile-handler (auto)']},
src:'llm-d: guides/predicted-latency-routing/router/predicted-latency.values.yaml',
y:`plugins:
- type: approx-prefix-cache-producer
  parameters:
    maxPrefixTokensToMatch: 262144
- type: predicted-latency-producer
- type: prefix-cache-affinity-filter
  name: loose-affinity-filter
  parameters:
    affinityThreshold: 0.8
    ttftSource: latencyPredictor
    maxTTFTPenaltyMs: 5000
- type: latency-scorer
- type: weighted-random-picker
schedulingProfiles:
- name: default
  plugins:
  - pluginRef: loose-affinity-filter
  - pluginRef: latency-scorer
  - pluginRef: weighted-random-picker`},
{id:'fc',n:'Tenants and priorities',s:'Flow control',
use:'Several teams or traffic classes share one pool. Premium requests go first, each tenant gets a fair turn inside its band, and best effort waits or is dropped when the GPUs are full. See the flow control section below.',
cols:{Producers:['(auto)'],Filters:['utilization-detector (auto)'],Scorers:[['prefix-cache-scorer',3],['queue-scorer',2],['kv-cache-utilization-scorer',2]],Picker:['max-score-picker (auto)'],Handler:['flow control: round-robin-fairness-policy, fcfs-ordering-policy, concurrency-detector']},
src:'llm-d: guides/flow-control/router/flow-control.values.yaml',
y:`featureGates:
- flowControl
plugins:
- type: queue-scorer
- type: kv-cache-utilization-scorer
- type: prefix-cache-scorer
- type: round-robin-fairness-policy
- type: fcfs-ordering-policy
- type: concurrency-detector
  parameters:
    maxConcurrency: 132
    concurrencyMode: requests
# trimmed: profile as in General chat, flowControl block below`},
{id:'agent',n:'Agent sessions',s:'Turn priority, experimental',
use:'Agent programs that call the model many turns in a row. In the batch band, sessions that are already deep go first, because their prefix is still in the KV cache and finishing them frees the slot sooner. Beta; read the guide\'s tuning notes first.',
cols:{Producers:['(auto)'],Filters:['utilization-detector (auto)'],Scorers:[['prefix-cache-scorer',3],['queue-scorer',2],['kv-cache-utilization-scorer',2]],Picker:['max-score-picker (auto)'],Handler:['flow control: program-aware-fairness (turn-priority), agent-identity, concurrency-detector 32, eviction on']},
src:'llm-d: guides/turn-priority-fairness/router/turn-priority-fairness.values.yaml',
y:`featureGates:
- flowControl
plugins:
- type: program-aware-fairness
  parameters:
    strategy: turn-priority
- type: agent-identity
- type: concurrency-detector
  parameters:
    maxConcurrency: 32
# + the three scorers, weights 2, 2, 3
flowControl:
  enableEviction: true
  saturationDetector:
    pluginRef: concurrency-detector
  priorityBands:
  - priority: -1
    defaultRequestTTL: "9000s"
    fairnessPolicyRef: program-aware-fairness
  - priority: 0`},
{id:'agn',n:'Unknown payloads',s:'Payload agnostic',
use:'The body is not an API the EPP can read, so prompt-based plugins cannot work. Spread by active requests and keep a session on the same pod. Select with <code>router.epp.pluginsConfigFile: payload-agnostic.yaml</code>.',
cols:{Producers:['(none)'],Filters:['utilization-detector (auto)'],Scorers:[['active-request-scorer',1],['session-affinity-scorer',1]],Picker:['max-score-picker (auto)'],Handler:['parser: passthrough-parser']},
src:'llm-d-router: config/charts/routerlib/templates/_config.yaml (payload-agnostic.yaml)',
y:`plugins:
- type: passthrough-parser
- type: active-request-scorer
- type: session-affinity-scorer
requestHandler:
  parsers:
  - pluginRef: passthrough-parser
schedulingProfiles:
- name: default
  plugins:
  - pluginRef: active-request-scorer
    weight: 1
  - pluginRef: session-affinity-scorer
    weight: 1`},
{id:'mod',n:'Audio, images, omni',s:'ODH modality preset',
use:'Open Data Hub uses this preset for its omni runtime (text to speech, images). Prompt caching does not help there, so it simply sends work to the pod with the fewest active requests.',
cols:{Producers:['(none)'],Filters:['utilization-detector (auto)'],Scorers:[['active-request-scorer',1]],Picker:['max-score-picker'],Handler:['single-profile-handler (auto)']},
src:'opendatahub-io/kserve: config/llmisvcconfig/config-llm-scheduler-eppconfig-modality.yaml',
y:`plugins:
- type: active-request-scorer
- type: max-score-picker
schedulingProfiles:
- name: default
  plugins:
  - pluginRef: active-request-scorer
  - pluginRef: max-score-picker`},
{id:'lora',n:'LoRA adapters',s:'ODH adds a scorer',
use:'When <code>spec.model.lora.adapters</code> is set on an LLMInferenceService, the ODH controller adds <code>lora-affinity-scorer</code> with weight 4 to every profile, so a request for an adapter goes to a pod that already has it loaded.',
cols:{Producers:['as in the base preset'],Filters:['as in the base preset'],Scorers:[['lora-affinity-scorer (added)',4],['+ base preset scorers','']],Picker:['as in the base preset'],Handler:['added by the ODH controller']},
src:'opendatahub-io/kserve: pkg/controller/v1alpha2/llmisvc (scheduler config merge)',
y:`# added by the ODH controller to each profile
plugins:
- type: lora-affinity-scorer
schedulingProfiles:
- name: default
  plugins:
  - pluginRef: lora-affinity-scorer
    weight: 4
  # ...the preset's own plugins stay`}
];

const ANAT=[
{k:'plugins',d:'Every plugin instance',lines:[3,11],
p:'A flat list. Each entry has a <code>type</code> (which plugin), an optional <code>name</code> (so you can use one type twice with different settings) and optional <code>parameters</code>. Declaring a plugin does nothing by itself; a profile or another section has to refer to it.'},
{k:'featureGates',d:'Turn optional parts on',lines:[12,13],
p:'Switches for parts that are off by default. <code>flowControl</code> is the one you will use most. The same switch exists as the flag <code>--feature-gates=flowControl=true</code>.'},
{k:'requestHandler',d:'How bodies are parsed',lines:[14,17],
p:'Which parsers read the request body. Left out, the EPP uses <code>openai-parser</code>, <code>anthropic-parser</code> and <code>vllmhttp-parser</code>, and the first one that claims the request path handles it. Setting <code>parsers</code> replaces that list. Also <code>bodyFieldsSanitizationPolicy</code>: <code>strip</code>, <code>reject</code> or <code>trustCaller</code> for body fields only the router may set.'},
{k:'flowControl',d:'Queues before scheduling',lines:[18,24],
p:'Only read when the <code>flowControl</code> gate is on. Pool limits, the default TTL, the saturation detector and the priority bands with their fairness and ordering policies.'},
{k:'schedulingProfiles',d:'Filter, score, pick',lines:[25,35],
p:'Each profile is an ordered list of plugin references: filters run first, then scorers with their <code>weight</code> (default 1), then the picker. Only the profiles are hot reloaded by <code>--watch-config-file</code>.'},
{k:'dataLayer',d:'Where pod data comes from',lines:[36,40],
p:'Data sources and their extractors. The default is <code>metrics-data-source</code> with <code>core-metrics-extractor</code>, which scrapes each pod\'s Prometheus metrics every 50 ms. Precise prefix routing adds <code>endpoint-notification-source</code> for KV cache events.'}
];
const ANATY=`apiVersion: llm-d.ai/v1
kind: EndpointPickerConfig
plugins:
- type: queue-scorer
- type: kv-cache-utilization-scorer
- type: prefix-cache-scorer
- type: concurrency-detector
  parameters:
    maxConcurrency: 132
- type: round-robin-fairness-policy
- type: fcfs-ordering-policy
featureGates:
- flowControl
requestHandler:
  bodyFieldsSanitizationPolicy: strip
  # parsers: leave out to keep the
  # default OpenAI, Anthropic, vLLM list
flowControl:
  defaultRequestTTL: "60s"
  saturationDetector:
    pluginRef: concurrency-detector
  priorityBands:
  - priority: 100
  - priority: 0
schedulingProfiles:
- name: default
  plugins:
  - pluginRef: queue-scorer
    weight: 2
  - pluginRef: kv-cache-utilization-scorer
    weight: 2
  - pluginRef: prefix-cache-scorer
    weight: 3
# filters and picker are added
# automatically when left out
dataLayer:
  sources:
  - pluginRef: metrics-data-source
    extractors:
    - pluginRef: core-metrics-extractor`;
