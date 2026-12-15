# llm-d Router explainer

A one-page explainer for the [llm-d Router](https://github.com/llm-d/llm-d-router) (the proxy plus Endpoint Picker, formerly the llm-d inference scheduler), upstream in [llm-d](https://github.com/llm-d/llm-d) and downstream in Open Data Hub through KServe's `LLMInferenceService` ([opendatahub-io/kserve](https://github.com/opendatahub-io/kserve)).

Live page: https://aneeshkp.github.io/llm-d-router-explainer/

It includes:
- the eight building blocks (Gateway, HTTPRoute, InferencePool, EPP, EndpointPickerConfig, InferenceObjective, InferenceModelRewrite, model server pods), each with upstream and downstream YAML
- an animated walk-through of one request, with flow control and prefill/decode split on or off (link: `#journey`)
- Gateway mode, standalone mode and Open Data Hub, side by side
- the two sidecars: the Envoy proxy in the EPP pod and the P/D routing sidecar on decode pods, and how each starts
- the `EndpointPickerConfig` anatomy and the defaults the EPP fills in
- the plugin set for each workload, copied from the llm-d guides and ODH presets
- an interactive plugin ranker that scores four pods with the real scorer formulas
- flow control: where it sits, a queue simulation, its configuration, defaults and drop reasons

Researched against llm-d/llm-d-router v1.1.0, llm-d/llm-d guides and opendatahub-io/kserve (December 2026). The page is a single `index.html` served by GitHub Pages. Animations and the queue simulation are illustrations; behaviour and YAML follow the projects' docs.

## Editing

Edit the files in `src/` and run `python3 src/build.py` to rebuild `index.html`. `python3 src/og.py` redraws `og-image.png`.
