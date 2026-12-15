const BLOCKS=[
{name:'Proxy and Gateway',sub:'The front door',layer:'gw',lt:'Gateway API',
what:'A proxy (Envoy, Istio, agentgateway, Envoy AI Gateway, NGINX Gateway Fabric or GKE) takes the client connection. In Gateway mode it is a <code>Gateway</code> object run by your gateway implementation. In standalone mode there is no Gateway: the router chart runs Envoy right next to the EPP.',
up:'Deploy a Gateway called <code>llm-d-inference-gateway</code> from <code>guides/recipes/gateway</code> (istio, agentgateway, nginx and others). Or skip it with the standalone chart.',
dn:'A shared Gateway already exists on the cluster (in the ODH overlay, <code>openshift-ai-inference</code> in <code>openshift-ingress</code>). <code>spec.router.gateway: {}</code> attaches your model to it.',
yt:'guides/recipes/gateway/istio/gateway.yaml',
yaml:`apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: llm-d-inference-gateway
  labels:
    istio.io/enable-inference-extproc: "true"
spec:
  gatewayClassName: "istio"
  infrastructure:
    parametersRef:
      name: llm-d-inference-gateway
      group: ""
      kind: ConfigMap`},
{name:'HTTPRoute',sub:'Which requests go to the pool',layer:'gw',lt:'Gateway API',
what:'Matches paths and headers on the Gateway and names the backend. The one change from a normal route: the backend is an <code>InferencePool</code>, not a Service.',
up:'The <code>llm-d-router-gateway</code> chart creates it when <code>httpRoute.create: true</code> (default false), or you write your own.',
dn:'Generated from <code>spec.router.route: {}</code>. Paths look like <code>/&lt;namespace&gt;/&lt;name&gt;/v1/chat/completions</code> and are rewritten to <code>/v1/chat/completions</code>. A catch-all rule sends other paths such as <code>/v1/models</code> straight to the workload Service.',
yt:'llm-d-router-gateway chart, templates/httproute.yaml (rendered)',
yaml:`apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: my-model
spec:
  parentRefs:
  - group: gateway.networking.k8s.io
    kind: Gateway
    name: llm-d-inference-gateway
  rules:
  - backendRefs:
    - group: inference.networking.k8s.io
      kind: InferencePool     # not a Service
      name: my-model
    matches:               # one entry per OpenAI path
    - path:
        type: PathPrefix
        value: /v1/chat/completions
    - path:
        type: PathPrefix
        value: /v1/responses
    timeouts:
      request: 300s`},
{name:'InferencePool',sub:'A Service that knows its picker',layer:'gw',lt:'Inference Extension',
what:'Selects the model server pods by label, like a Service, and names the Endpoint Picker that chooses among them. <code>inference.networking.k8s.io/v1</code>.',
up:'Created by the router Helm chart (<code>inferencePool.create</code>), with the selector from <code>router.modelServers.matchLabels</code>.',
dn:'Created as <code>&lt;name&gt;-inference-pool</code>, selecting <code>app.kubernetes.io/name=&lt;name&gt;</code> and <code>kserve.io/component: workload</code>, port 8000, picker <code>&lt;name&gt;-epp-service:9002</code>, <code>failureMode: FailOpen</code>.',
yt:'InferencePool',
yaml:`apiVersion: inference.networking.k8s.io/v1
kind: InferencePool
metadata:
  name: my-model
spec:
  selector:
    matchLabels:
      llm-d.ai/guide: optimized-baseline
  targetPorts:
  - number: 8000
  endpointPickerRef:
    name: my-model-epp
    port:
      number: 9002
    failureMode: FailOpen`},
{name:'Endpoint Picker (EPP)',sub:'The brain',layer:'pk',lt:'llm-d Router',
what:'A Deployment and Service that the proxy calls over Envoy ext-proc (gRPC, port 9002) for every request. It parses the request, applies flow control, runs the filters, scorers and picker, and answers with the chosen pod. It also sees the response stream, so it knows when a request ends. One EPP serves one pool (<code>--pool-name</code>).',
up:'Helm chart <code>llm-d-router-standalone</code> or <code>llm-d-router-gateway</code> from <code>oci://ghcr.io/llm-d/charts</code>. Image <code>ghcr.io/llm-d/llm-d-router-endpoint-picker</code>. Default 1 replica, 4 CPU and 8Gi requested.',
dn:'Generated from <code>spec.router.scheduler: {}</code> as <code>&lt;name&gt;-epp</code>, image <code>llm-d-router-endpoint-picker:v1.1.0</code>, ports 9002 (ext-proc), 9003 (health), 9090 (metrics).',
yt:'EPP container (ODH config-llm-scheduler, trimmed)',
yaml:`containers:
- name: main
  image: ghcr.io/llm-d/llm-d-router-endpoint-picker:v1.1.0
  args:
  - --pool-name
  - my-model-inference-pool
  - --grpc-port
  - "9002"
  - --grpc-health-port
  - "9003"
  - --config-text
  - <EndpointPickerConfig YAML>
  ports:
  - containerPort: 9002   # ext-proc from the proxy
  - containerPort: 9003   # gRPC health
  - containerPort: 9090   # Prometheus metrics`},
{name:'EndpointPickerConfig',sub:'The plugin list',layer:'pk',lt:'llm-d Router',
what:'The config file the EPP reads at startup. It lists plugins, groups them into scheduling profiles with weights, and turns on feature gates such as flow control. Not a Kubernetes object.',
up:'Helm values <code>router.epp.pluginsConfigFile</code> and <code>router.epp.pluginsCustomConfig</code>. Each guide ships its own under <code>guides/*/router/</code>.',
dn:'Presets <code>kserve-config-llm-scheduler-eppconfig-default</code>, <code>-default-pd</code> and <code>-modality</code>, picked by the controller. Override with <code>spec.router.scheduler.config.inline</code> or <code>.ref</code>.',
yt:'Chart default, default-plugins.yaml',
yaml:`apiVersion: llm-d.ai/v1
kind: EndpointPickerConfig
plugins:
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
{name:'InferenceObjective',sub:'Priority for a kind of traffic',layer:'pk',lt:'llm-d Router',
what:'Gives a name a priority. A client sends <code>x-llm-d-inference-objective: premium-traffic</code> and flow control serves it in the priority 100 band. Negative priority means sheddable: dropped first when the pool is full. <code>llm-d.ai/v1</code>.',
up:'You create them, one per class of traffic (see <code>guides/flow-control/objectives.yaml</code>).',
dn:'Not generated. You can still create them next to an LLMInferenceService, pointing at its pool.',
yt:'guides/flow-control/objectives.yaml',
yaml:`apiVersion: llm-d.ai/v1
kind: InferenceObjective
metadata:
  name: premium-traffic
spec:
  priority: 100
  poolRefs:
  - name: flow-control
---
apiVersion: llm-d.ai/v1
kind: InferenceObjective
metadata:
  name: best-effort-traffic
spec:
  priority: -10
  poolRefs:
  - name: flow-control`},
{name:'InferenceModelRewrite',sub:'Rename or split by model',layer:'pk',lt:'llm-d Router',
what:'Rewrites the <code>model</code> field before scheduling. Use it to send a public model name to an internal one, or to split traffic by weight for a canary or an A/B test. <code>llm-d.ai/v1alpha2</code>.',
up:'You create it, pointing at the pool with <code>poolRef</code>.',
dn:'Not generated by the controller. Same object works next to an LLMInferenceService pool.',
yt:'InferenceModelRewrite',
yaml:`apiVersion: llm-d.ai/v1alpha2
kind: InferenceModelRewrite
metadata:
  name: canary
spec:
  poolRef:
    name: my-model
  rules:
  - matches:
    - model:
        value: chat-model
    targets:
    - modelRewrite: qwen3-32b-v1
      weight: 90
    - modelRewrite: qwen3-32b-v2
      weight: 10`},
{name:'Model server pods',sub:'vLLM, plus a sidecar for P/D',layer:'ms',lt:'Model server',
what:'The vLLM (or SGLang) pods the pool selects. The EPP scrapes their metrics every 50 ms (queue depth, KV cache use) and, for precise routing, listens to their KV cache events. In prefill/decode split, decode pods also run the routing sidecar.',
up:'From the guide manifests (<code>guides/*/modelserver/</code>), labelled so the pool selector matches. P/D pods carry <code>llm-d.ai/role: prefill</code> or <code>decode</code>.',
dn:'Generated from <code>spec.template</code> (and <code>spec.prefill</code> for P/D). The decode template adds the routing sidecar.',
yt:'Pod labels the filters read',
yaml:`metadata:
  labels:
    llm-d.ai/guide: pd-disaggregation   # matched by the pool
    llm-d.ai/role: decode               # read by decode-filter
spec:
  containers:
  - name: vllm
    ports:
    - containerPort: 8200   # 8000 belongs to the sidecar`}
];

const JSTEPS=[
{t:'Client sends a request',at:'client',hl:['client'],line:null,
p:'The client calls the Gateway address with an OpenAI style request, for example <code>POST /v1/chat/completions</code> with <code>"model": "qwen3-32b"</code>. It can add <code>x-llm-d-inference-objective</code> to say which class of traffic it is.'},
{t:'Proxy matches the route',at:'proxy',hl:['proxy'],line:'c-p',
p:'The proxy matches the <code>HTTPRoute</code>. Its backend is an <code>InferencePool</code>, so the proxy does not pick a pod. It holds the request and opens an ext-proc gRPC stream to the EPP named in <code>endpointPickerRef</code> (port 9002), streaming headers and body to it.'},
{t:'EPP parses the request',at:'parse',hl:['parse'],line:'p-e',
p:'A parser reads the body: <code>openai-parser</code> for <code>/v1/chat/completions</code>, with Anthropic and vLLM HTTP parsers also on by default. The EPP reads the model and prompt, applies any <code>InferenceModelRewrite</code>, looks up the <code>InferenceObjective</code> for priority, and strips body fields only the router may set.'},
{t:'Flow control queues it',at:'fc',hl:['fc'],line:null,fc:true,
p:'With flow control on, the request joins a queue keyed by its priority and fairness id. It leaves the queue only when the saturation detector says the pool has room, highest band first. If it waits past its TTL (60 s by default) it gets a 429.',
off:'Flow control is off, so this step is skipped. Only requests with negative priority are checked: if the pool is saturated they get a 429 here.'},
{t:'Gather data about every pod',at:'prod',hl:['prod'],line:null,
p:'Data producers run for this request: estimate how much of the prompt each pod has in its KV cache, and how many tokens each pod is already working on. Queue depth and KV cache use come from metrics scraped every 50 ms.'},
{t:'Choose the profile',at:'prof',hl:['prof'],line:null,
p:'The profile handler decides which scheduling profiles run. Normally there is one, called <code>default</code>.',
pd:'With P/D split, <code>disagg-profile-handler</code> runs the <code>decode</code> profile, then asks a decider whether this request also needs a separate prefill pod. <code>always-disagg-pd-decider</code> says yes every time; <code>prefix-based-pd-decider</code> says yes only when enough of the prompt is not cached.'},
{t:'Filter out pods',at:'filt',hl:['filt'],line:null,
p:'Filters remove pods that should not get this request: <code>utilization-detector</code> drops overloaded or stale pods, and a guide may add <code>prefix-cache-affinity-filter</code> to keep only pods that hold the prompt.',
pd:'Role filters keep the right tier: <code>decode-filter</code> keeps decode pods for the decode profile, <code>prefill-filter</code> keeps prefill pods for the prefill profile.'},
{t:'Score and rank',at:'score',hl:['score'],line:null,
p:'Each scorer rates every remaining pod from 0 to 1. The EPP multiplies by weight and adds up. With the default chart: prefix cache x3, queue x2, KV cache x2. Try it in the ranker below.'},
{t:'Pick and answer the proxy',at:'pick',hl:['pick','podB'],line:'e-p',
p:'<code>max-score-picker</code> takes the top total (ties go round robin). The EPP answers the proxy with the address in <code>x-gateway-destination-endpoint</code>.',
pd:'The EPP returns the decode pod as the destination and adds the prefill pod in <code>x-llm-d-prefiller-host-port</code>.'},
{t:'Proxy sends it to the pod',at:'podB',hl:['podB'],line:'p-b',
p:'The proxy forwards the request to the chosen pod on port 8000, and vLLM generates the answer.',
pd:'The request lands on the decode pod\'s routing sidecar (port 8000). It sees the prefill header, sends the prompt to the prefill pod first, then sends the request to its own vLLM, which pulls the KV cache over NIXL and generates.'},
{t:'Response streams back',at:'client',hl:['client'],line:'b-c',
p:'Tokens stream back through the proxy to the client. The EPP watches the response too, so it can count tokens and release the pod\'s in-flight load the moment the request ends.'}
];
