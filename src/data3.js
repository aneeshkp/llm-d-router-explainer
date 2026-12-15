const GW={
gw:{chain:['Client','Gateway<br><small>istio, agentgateway, nginx, GKE</small>','HTTPRoute','InferencePool','EPP<br><small>ext-proc :9002</small>','pods'],k:3,
p:'Use this when you already run a Gateway, want one address for many models, or need the gateway\'s own features (TLS, auth, rate limits). The gateway\'s proxy calls the EPP through Envoy\'s ext-proc protocol whenever a route\'s backend is an InferencePool. You install the Gateway first, then the router chart with a provider.',
t:'Gateway mode install (from guides/optimized-baseline)',
y:`# 1. a Gateway named llm-d-inference-gateway
kubectl apply -k guides/recipes/gateway/istio -n $NAMESPACE

# 2. EPP, InferencePool and HTTPRoute
helm install my-model \\
  oci://ghcr.io/llm-d/charts/llm-d-router-gateway \\
  -f guides/recipes/router/base.values.yaml \\
  -f guides/optimized-baseline/router/optimized-baseline.values.yaml \\
  --set provider.name=istio \\
  --set httpRoute.create=true \\
  --set httpRoute.inferenceGatewayName=llm-d-inference-gateway \\
  -n $NAMESPACE --version $ROUTER_CHART_VERSION`},
sa:{chain:['Client','Envoy<br><small>sidecar in EPP pod, :8081</small>','EPP<br><small>same pod, localhost</small>','pods'],k:1,
p:'No Gateway API objects at all. The chart runs Envoy as a second container in the EPP pod (<code>router.proxy.mode: sidecar</code>, the default), listening on 8081 and calling the EPP over localhost. The chart still creates an InferencePool for discovery. This is the default in every llm-d guide. For more proxy replicas use <code>mode: service</code>, which runs Envoy as its own Deployment; agentgateway can replace Envoy with <code>router.proxy.proxyType: agentgateway</code>.',
t:'Standalone mode install (from guides/optimized-baseline)',
y:`helm install my-model \\
  oci://ghcr.io/llm-d/charts/llm-d-router-standalone \\
  -f guides/recipes/router/base.values.yaml \\
  -f guides/optimized-baseline/router/optimized-baseline.values.yaml \\
  -n $NAMESPACE --version $ROUTER_CHART_VERSION

# values that matter
router:
  proxy:
    enabled: true
    proxyType: envoy     # or agentgateway
    mode: sidecar        # or service`},
odh:{chain:['Client','openshift-ai-inference<br><small>shared Gateway</small>','HTTPRoute<br><small>generated</small>','InferencePool<br><small>generated</small>','EPP<br><small>generated</small>','pods'],k:4,
p:'You write one <code>LLMInferenceService</code>. Three empty blocks under <code>spec.router</code> tell the KServe controller to make the rest: <code>gateway: {}</code> attaches to the cluster\'s shared Gateway, <code>route: {}</code> writes the HTTPRoute, and <code>scheduler: {}</code> creates the InferencePool and the EPP with the default plugin preset. Leave out <code>scheduler</code> and the route goes to a plain Service with no smart routing.',
t:'docs/samples/llmisvc/single-node-gpu (opendatahub-io/kserve)',
y:`apiVersion: serving.kserve.io/v1alpha2
kind: LLMInferenceService
metadata:
  name: qwen2-7b-instruct-single
spec:
  model:
    uri: hf://Qwen/Qwen2.5-7B-Instruct
    name: Qwen/Qwen2.5-7B-Instruct
  replicas: 3
  router:
    scheduler: { }   # InferencePool + EPP
    route: { }       # HTTPRoute
    gateway: { }     # attach to the shared Gateway
  template:
    containers:
    - name: main
      # resources, probes...`}
};

const SC={
pd:{
title:'Decode pod with the routing sidecar',
boxes:[{id:'init',x:30,y:70,w:200,h:56,t:'routing sidecar',s:'pd-sidecar :8000',side:true},{id:'main',x:290,y:70,w:200,h:56,t:'vLLM',s:'ODH :8001 · upstream :8200'}],
links:[['InferencePool targetPort 8000','init'],['localhost','main']],
steps:[
['Pod is created','The decode Deployment (ODH: when <code>spec.prefill</code> is set) gets a pod. Labels include <code>llm-d.ai/role: decode</code>.',null],
['Sidecar starts first','It is listed under <code>initContainers</code> with <code>restartPolicy: Always</code>. That makes it a Kubernetes native sidecar: the kubelet starts it before the main container and does not wait for it to exit.','init'],
['It takes port 8000','The InferencePool sends every request to port 8000, so all traffic now enters through the sidecar. Readiness checks <code>/health</code> on 8000.','init'],
['vLLM starts next','The main container starts after the sidecar is running and serves on another port, so the sidecar can sit in front of it.','main'],
['Requests arrive','If the EPP added <code>x-llm-d-prefiller-host-port</code>, the sidecar first sends the prompt to that prefill pod, then sends the request to local vLLM, which pulls the KV cache over NIXL (<code>--kv-connector=nixlv2</code>). No header means decode only, locally.','both'],
['Pod stops','Native sidecars stop after the main container, so the sidecar keeps proxying until vLLM is done.','both']],
y:[['ODH decode template (config-llm-decode-template.yaml, trimmed)',`initContainers:
- name: llm-d-routing-sidecar
  image: ghcr.io/llm-d/llm-d-router-disagg-sidecar:v1.1.0
  restartPolicy: Always        # native sidecar
  ports:
  - containerPort: 8000
  command:
  - "/app/pd-sidecar"
  - "--port=8000"
  - "--model-server-port=8001"
  - "--kv-connector=nixlv2"
  - "--enable-ssrf-protection=true"
  - "--pool-group=inference.networking.k8s.io"
  # --inference-pool=<name>-inference-pool, TLS flags
containers:
- name: main      # vLLM on 8001`],['Upstream guide (pd-disaggregation disaggregatedset.yaml, trimmed)',`initContainers:
- name: routing-proxy
  restartPolicy: Always
  args:
  - --port=8000
  - --kv-connector=nixlv2
  - --secure-serving=false
  - --enable-ssrf-protection=true
  - --inference-pool=$(POD_NAMESPACE)/pd-disaggregation
containers:
- name: vllm
  args:
  - "--port=8200"`]]},
envoy:{
title:'EPP pod in standalone mode',
boxes:[{id:'init',x:30,y:70,w:200,h:56,t:'Envoy proxy',s:'listener :8081',side:true},{id:'main',x:290,y:70,w:200,h:56,t:'EPP',s:'ext-proc :9002'}],
links:[['client traffic :8081','init'],['ext-proc over localhost','main']],
steps:[
['Chart renders one pod','With <code>router.proxy.mode: sidecar</code> (the default) the Helm chart puts Envoy and the EPP in the same pod template. It is an ordinary second container, not an init container.',null],
['Both containers start','Kubernetes starts the containers together. Envoy\'s ext-proc cluster points at the EPP on localhost, a static address, so no DNS is needed.','both'],
['Traffic enters Envoy','Clients call the EPP Service, which leads to Envoy\'s listener on 8081. Envoy holds each request and asks the EPP over ext-proc which pod to use.','init'],
['EPP answers','The EPP replies with the chosen pod, and Envoy forwards the request straight to it.','main'],
['Scale it out if needed','In sidecar mode Envoy does not fail open by default. With <code>mode: service</code>, Envoy runs as its own Deployment (2 replicas by default) and reaches the EPP through its Service, failing open by default.','both']],
y:[['Helm values (llm-d-router-standalone)',`router:
  proxy:
    enabled: true
    proxyType: envoy   # or agentgateway
    # sidecar: proxy runs as a container in the EPP pod (default)
    # service: proxy runs as its own Deployment and Service
    mode: sidecar
    replicas: 2        # only used when mode=service`],['Base recipe (guides/recipes/router/base.values.yaml, trimmed)',`router:
  epp:
    replicas: 1
    resources:
      requests:
        cpu: 4
        memory: 8Gi
  inferencePool:
    endpointPickerRef:
      failureMode: FailOpen`]]}
};

const FCCFG={
up:['Helm values (guides/flow-control/router/flow-control.values.yaml)',`router:
  epp:
    pluginsConfigFile: "custom-plugins.yaml"
    pluginsCustomConfig:
      custom-plugins.yaml: |
        apiVersion: llm-d.ai/v1
        kind: EndpointPickerConfig
        featureGates:
        - flowControl                   # 1. turn it on
        plugins:
        - type: round-robin-fairness-policy
        - type: fcfs-ordering-policy
        - type: concurrency-detector    # 2. when is the pool full?
          parameters:
            maxConcurrency: 132
            concurrencyMode: requests
            headroom: 0.0
        # + queue, kv-cache and prefix scorers
        flowControl:
          maxBytes: "10Gi"              # 3. pool wide limits
          maxRequests: "1k"
          defaultRequestTTL: "60s"
          saturationDetector:
            pluginRef: concurrency-detector
          priorityBands:                # 4. one entry per priority
          - priority: 100
            maxRequests: "500"
            fairnessPolicyRef: round-robin-fairness-policy
            orderingPolicyRef: fcfs-ordering-policy
          - priority: 0
            maxRequests: "200"
            fairnessPolicyRef: round-robin-fairness-policy
            orderingPolicyRef: fcfs-ordering-policy
          - priority: -10
            maxRequests: "50"
            fairnessPolicyRef: round-robin-fairness-policy
            orderingPolicyRef: fcfs-ordering-policy`],
obj:['Map traffic to bands (guides/flow-control/objectives.yaml) and call it',`apiVersion: llm-d.ai/v1
kind: InferenceObjective
metadata:
  name: premium-traffic
spec:
  priority: 100
  poolRefs:
  - name: flow-control
---
# standard-traffic: priority 0
# best-effort-traffic: priority -10

# a client picks its band and its tenant with headers
curl $GATEWAY/v1/chat/completions \\
  -H 'x-llm-d-inference-objective: premium-traffic' \\
  -H 'x-llm-d-inference-fairness-id: team-a' \\
  -H 'Content-Type: application/json' \\
  -d '{"model":"Qwen/Qwen3-32B","messages":[...]}'`],
odh:['LLMInferenceService with flow control (opendatahub-io/kserve)',`apiVersion: serving.kserve.io/v1alpha2
kind: LLMInferenceService
metadata:
  name: my-model
spec:
  router:
    gateway: { }
    route: { }
    scheduler:
      config:
        inline:                  # replaces the preset
          apiVersion: llm-d.ai/v1
          kind: EndpointPickerConfig
          featureGates:
          - flowControl
          plugins:
          - type: concurrency-detector
          # + fairness, ordering and scorer plugins
          flowControl:
            saturationDetector:
              pluginRef: concurrency-detector
            priorityBands:
            - priority: 100
            - priority: 0
# the controller reports what it saw:
status:
  router:
    scheduler:
      features:
        flowControl: Enabled     # Enabled, Disabled or Unknown`]
};

const UD=[
['Where the code lives','llm-d/llm-d-router (EPP, sidecar, charts); InferencePool in kubernetes-sigs/gateway-api-inference-extension','opendatahub-io/kserve, LLMInferenceService controller, same llm-d images (v1.1.0)'],
['What you write','Helm values per guide, Gateway recipe, model server manifests','One LLMInferenceService (serving.kserve.io/v1alpha2)'],
['Proxy','Gateway mode (your Gateway) or standalone Envoy sidecar, which is the default in guides','The cluster\'s shared Gateway (openshift-ai-inference in openshift-ingress)'],
['HTTPRoute','Chart, with httpRoute.create: true','Generated from spec.router.route; path /namespace/name/v1/... rewritten to /v1/...'],
['InferencePool and EPP','Chart; one release per pool','Generated from spec.router.scheduler: name-inference-pool, name-epp, FailOpen'],
['Default plugins','queue 2, KV cache 2, prefix 3 (chart); guides use the affinity filter and token load','Affinity filter and token load (same as optimized baseline); P/D and modality presets picked for you'],
['Custom plugins','router.epp.pluginsCustomConfig','spec.router.scheduler.config.inline or config.ref to a ConfigMap'],
['P/D sidecar','In the guide\'s decode manifest, vLLM on 8200','Added by the decode template when spec.prefill is set, vLLM on 8001'],
['Flow control','featureGates: [flowControl] in the config','Same, through config.inline; status.router.scheduler.features.flowControl shows it'],
['LoRA','You add lora-affinity-scorer','Added with weight 4 when spec.model.lora.adapters is set']
];

const INST={
up:['Upstream, standalone mode (steps from guides/optimized-baseline)',`# from a clone of github.com/llm-d/llm-d
source guides/env.sh          # chart URLs, ROUTER_CHART_VERSION
export NAMESPACE=llm-d MODEL=Qwen/Qwen3-32B

# 1. router: Envoy sidecar + EPP + InferencePool
helm install optimized-baseline \\
  oci://ghcr.io/llm-d/charts/llm-d-router-standalone \\
  -f guides/recipes/router/base.values.yaml \\
  -f guides/optimized-baseline/router/optimized-baseline.values.yaml \\
  -n $NAMESPACE --version $ROUTER_CHART_VERSION

# 2. model servers, labelled so the pool selects them
kubectl apply -n $NAMESPACE \\
  -k guides/optimized-baseline/modelserver/gpu/vllm/base/

# 3. send a request to the EPP Service (Envoy listens behind it)
IP=$(kubectl get svc optimized-baseline-epp -n $NAMESPACE \\
  -o jsonpath='{.spec.clusterIP}')
curl -X POST "http://$IP/v1/completions" -H 'Content-Type: application/json' \\
  -d '{"model": "Qwen/Qwen3-32B", "prompt": "How are you today?"}'`],
odh:['Open Data Hub or OpenShift AI',`# 1. one object; the controller creates route, pool, EPP, pods
oc apply -n my-project -f - <<'YAML'
apiVersion: serving.kserve.io/v1alpha2
kind: LLMInferenceService
metadata:
  name: qwen
spec:
  model:
    uri: hf://Qwen/Qwen2.5-7B-Instruct
    name: Qwen/Qwen2.5-7B-Instruct
  replicas: 3
  router:
    scheduler: { }
    route: { }
    gateway: { }
  template:
    containers:
    - name: main
      resources:
        limits:
          nvidia.com/gpu: "1"
YAML

# 2. see what it made
oc get httproute,inferencepool,deploy -n my-project

# 3. call it through the shared Gateway
curl https://$GATEWAY_HOST/my-project/qwen/v1/chat/completions ...`]
};
