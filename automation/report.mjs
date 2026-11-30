// Builds report/lab7-report.html and output/lab7-report.pdf from the captured screenshots.
// Usage: bun automation/report.mjs
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "output");
const steps = JSON.parse(fs.readFileSync(path.join(OUT, "steps.json"), "utf8")).steps;
const byId = Object.fromEntries(steps.map((s) => [s.id, s]));

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function code(file, from, to) {
  const lines = fs.readFileSync(path.join(ROOT, file), "utf8").split("\n").slice(from - 1, to);
  return `<pre class="code"><span class="path">${file}${from > 1 ? `:${from}` : ""}</span>\n${esc(lines.join("\n"))}</pre>`;
}

let figN = 0;
const used = [];
function fig(id, caption) {
  const step = byId[id];
  if (!step) throw new Error(`missing screenshot for step "${id}"`);
  figN++;
  used.push(id);
  return `<figure>
    <img src="../screenshots/${step.screenshot}" alt="${esc(step.title)}" />
    <figcaption><b>Figure ${figN}</b> - ${caption}</figcaption>
  </figure>`;
}

const projectTree = `lab7-ci-with-jenkins-pods
├── Jenkinsfile                 # the pipeline, including its agent pod
├── Dockerfile                  # the app image the pipeline builds
├── src
│   ├── server.ts               # Bun.serve: /, /healthz, /readyz, /api/info, /metrics
│   ├── info.ts                 # build identity from environment variables
│   └── ui.ts                   # the single page the app renders
├── test/app.test.ts            # unit tests, reported as JUnit XML
├── jenkins
│   ├── Dockerfile              # controller image
│   ├── plugins.txt             # pinned plugin set
│   └── casc/jenkins.yaml       # admin user, Kubernetes cloud, the job
├── agent/Dockerfile            # build agent: bun, git, kubectl, envsubst
├── k8s
│   ├── 01-namespaces.yaml      # cicd + lab7
│   ├── 02-jenkins-rbac.yaml    # controller identity
│   ├── 03-agent-rbac.yaml      # agent identity, scoped to lab7 only
│   ├── 04-jenkins.yaml         # controller Deployment, PVC, Service
│   └── app                     # deployment.yaml (envsubst) + service.yaml
├── kind/cluster.yaml           # NodePorts and the plain-HTTP registry mirror
├── scripts/smoke.sh            # shared by Jenkins and GitHub Actions
├── .github/workflows/ci.yml    # the second CI system
└── automation                  # capture.mjs, report.mjs, terminal.html`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Lab 7 - CI/CD with Jenkins, Kubernetes agents and GitHub Actions</title>
<style>
  @page { size: A4 landscape; margin: 14mm 13mm 15mm; }
  * { box-sizing: border-box; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body {
    margin: 0; color: #111827; background: #fff;
    font: 10.4pt/1.6 "Helvetica Neue", -apple-system, "Segoe UI", Inter, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  h1, h2, h3 { letter-spacing: -0.015em; }
  h2 { font-size: 16pt; margin: 0 0 3mm; padding-bottom: 2mm; border-bottom: 1.2pt solid #111827; break-after: avoid; }
  h3 { font-size: 9.2pt; text-transform: uppercase; letter-spacing: .1em; color: #0f766e; margin: 5mm 0 1.5mm; break-after: avoid; }
  p { margin: 0 0 2.6mm; max-width: 232mm; }
  ul, ol { margin: 0 0 2.6mm; padding-left: 5mm; max-width: 232mm; }
  li { margin-bottom: 1mm; }
  code { font: 9pt Menlo, "SF Mono", monospace; background: #f1f5f9; padding: .4mm 1.2mm; border-radius: 1mm; }
  .code {
    background: #0d1117; color: #d6deeb; border-radius: 2mm; padding: 3mm 3.6mm;
    font: 7.2pt/1.42 Menlo, "SF Mono", monospace; white-space: pre; overflow: hidden;
    margin: 2mm 0 3mm; break-inside: avoid;
  }
  .code .path { color: #6e7681; }
  figure { margin: 3mm 0 5mm; break-inside: avoid; }
  figure img { display: block; margin: 0 auto; width: auto; height: auto; max-width: 100%; max-height: 162mm; border: 1px solid #dbe2ea; border-radius: 2mm; }
  figcaption { font-size: 8.4pt; color: #5b6577; margin-top: 1.6mm; }
  figcaption b { color: #111827; }
  .section { margin-top: 9mm; }
  .section.start-page { break-before: page; }
  .lede { font-size: 11.2pt; color: #374151; }
  .kicker { font: 8.5pt Menlo, monospace; text-transform: uppercase; letter-spacing: .16em; color: #0f766e; margin-bottom: 2mm; break-after: avoid; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; }
  table { width: 100%; border-collapse: collapse; font-size: 8.9pt; margin: 2mm 0 4mm; break-inside: avoid; }
  th { text-align: left; background: #f8fafc; border-bottom: 1.1pt solid #cbd5e1; padding: 2mm 2.4mm; font-weight: 600; }
  td { border-bottom: .6pt solid #eef2f7; padding: 1.9mm 2.4mm; vertical-align: top; }
  td code { background: none; padding: 0; font-size: 8.4pt; color: #0f766e; }
  .card { border: 1px solid #e5e7eb; border-radius: 2.5mm; padding: 4mm 4.5mm; background: #fcfdff; }
  .note { border-left: 2.5pt solid #0f766e; background: #f2fbf9; padding: 2.6mm 4mm; margin: 2mm 0 4mm; font-size: 9.6pt; }
  .warn { border-left: 2.5pt solid #d97706; background: #fffbeb; padding: 2.6mm 4mm; margin: 2mm 0 4mm; font-size: 9.6pt; }
  .do { border-left: 2.5pt solid #15803d; background: #f4fbf5; padding: 2.6mm 4mm; margin: 2mm 0 4mm; font-size: 9.6pt; }
  .dont { border-left: 2.5pt solid #b91c1c; background: #fef5f5; padding: 2.6mm 4mm; margin: 2mm 0 4mm; font-size: 9.6pt; }
  .opening { break-after: page; }
  .opening h1 { font-size: 23pt; margin: 0 0 8mm; }
  .opening ul { font-size: 12pt; line-height: 1.8; }
  .diagram { width: 100%; margin: 2mm 0 4mm; }
  .kv { font: 8.6pt Menlo, monospace; color: #374151; }
</style>
</head>
<body>

<div class="opening">
  <h1>CI/CD with Jenkins, Kubernetes agent pods and GitHub Actions</h1>
  <ul>
    <li>buildbeacon: an app that reports which CI build deployed it</li>
    <li>A Jenkins controller inside the cluster, configured as code</li>
    <li>One throwaway Kubernetes pod per build, two containers, no Docker daemon</li>
    <li>Images built with rootless BuildKit and pushed to a registry inside the cluster</li>
    <li>Deploy by digest, verified by a smoke test, rolled back automatically on failure</li>
    <li>The same application on GitHub Actions, with the same smoke test</li>
  </ul>
</div>

<div class="section">
  <div class="kicker">Section 1</div>
  <h2>What this lab builds</h2>
  <p class="lede">A pipeline is only credible if you can prove which bytes it shipped. So the application here exists to answer that question: it renders its own commit, build number and pipeline, taken from environment variables that only the deploy stage sets. If the smoke test reads a build number the pipeline did not just produce, the deploy did not land, and the pipeline says so.</p>

  <div class="two">
    <div>
      <h3>The four moving parts</h3>
      <ul>
        <li><b>Jenkins</b> runs as a Deployment in <code>cicd</code>, zero executors, its entire configuration baked into the image.</li>
        <li><b>Build pods</b> are created by the Jenkins Kubernetes plugin for one build, then deleted. The pod spec lives in the <code>Jenkinsfile</code>.</li>
        <li><b>BuildKit</b> runs rootless in a sidecar container and pushes to a registry beside the nodes. No Docker socket is mounted anywhere.</li>
        <li><b>buildbeacon</b> runs in <code>lab7</code>, pinned to the digest the pipeline pushed.</li>
      </ul>
    </div>
    <div>
      <h3>Why this instead of the obvious setup</h3>
      <p>The obvious setup is Jenkins installed on the host, a Docker socket inside the pod, and <code>docker build</code>. That combination needs a privileged container, gives every build root on the node, and quietly makes the build unreproducible because the host's Docker state becomes an input.</p>
      <p>Everything below is the consequence of refusing those three shortcuts.</p>
    </div>
  </div>

  <h3>Architecture</h3>
  <svg class="diagram" viewBox="0 0 1000 330" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b" />
      </marker>
      <style>
        .b { fill: #fff; stroke: #cbd5e1; stroke-width: 1.2; }
        .t { font: 11px Menlo, monospace; fill: #0f172a; }
        .s { font: 9.5px Menlo, monospace; fill: #64748b; }
        .h { font: 10px Menlo, monospace; fill: #0f766e; letter-spacing: .1em; }
        .l { stroke: #64748b; stroke-width: 1.2; fill: none; marker-end: url(#a); }
        .lab { font: 9px Menlo, monospace; fill: #475569; }
      </style>
    </defs>

    <text class="h" x="16" y="34">WORKSTATION</text>
    <rect x="16" y="48" width="176" height="116" rx="10" fill="#f8fafc" stroke="#94a3b8" />
    <text class="t" x="32" y="74">kind / docker</text>
    <text class="s" x="32" y="96">lab7 cluster</text>
    <text class="s" x="32" y="116">kind-registry:5000</text>
    <text class="s" x="32" y="136">kubectl, git push</text>

    <rect x="220" y="16" width="764" height="300" rx="14" fill="#fbfdff" stroke="#94a3b8" stroke-dasharray="6 5" />
    <text class="h" x="238" y="38">CLUSTER kind-lab7</text>

    <rect class="b" x="238" y="56" width="150" height="64" rx="8" />
    <text class="t" x="252" y="78">cicd/jenkins</text>
    <text class="s" x="252" y="94">Deployment, 0 executors</text>
    <text class="s" x="252" y="110">casc from the image</text>

    <rect class="b" x="238" y="152" width="150" height="104" rx="8" fill="#f4fbf9" stroke="#0f766e" />
    <text class="t" x="252" y="174">build pod</text>
    <text class="s" x="252" y="192">bun (agent image)</text>
    <text class="s" x="252" y="208">buildkit rootless</text>
    <text class="s" x="252" y="224">jnlp</text>
    <text class="s" x="252" y="242">uid 1000, no daemon</text>

    <rect class="b" x="452" y="152" width="150" height="60" rx="8" />
    <text class="t" x="466" y="174">kind-registry</text>
    <text class="s" x="466" y="192">container on the kind net</text>

    <rect class="b" x="666" y="64" width="140" height="60" rx="8" />
    <text class="t" x="680" y="86">lab7/buildbeacon</text>
    <text class="s" x="680" y="104">2 pods, by digest</text>

    <rect class="b" x="666" y="180" width="140" height="60" rx="8" />
    <text class="t" x="680" y="202">gh-actions runner</text>
    <text class="s" x="680" y="220">throwaway cluster</text>

    <rect class="b" x="856" y="64" width="112" height="60" rx="8" />
    <text class="t" x="870" y="86">:30081</text>
    <text class="s" x="870" y="104">the app</text>

    <rect class="b" x="856" y="180" width="112" height="60" rx="8" />
    <text class="t" x="870" y="202">:30080</text>
    <text class="s" x="870" y="220">Jenkins UI</text>

    <path class="l" d="M 192 106 L 218 106" />
    <path class="l" d="M 388 96 L 388 148" />
    <path class="l" d="M 388 204 L 450 190" />
    <path class="l" d="M 602 182 L 664 108" />
    <path class="l" d="M 806 94 L 854 94" />
    <path class="l" d="M 806 210 L 854 214" />
    <path class="l" d="M 192 132 L 210 132 L 210 210 L 236 210" />

    <rect x="404" y="228" width="230" height="52" fill="#fbfdff" stroke="#e2e8f0" />
    <text class="s" x="412" y="246">pull path: containerd mirror</text>
    <text class="s" x="412" y="262">kind-registry:5000 -> http, no TLS</text>
  </svg>
</div>

<div class="section">
  <div class="kicker">Section 2</div>
  <h2>The application, and why it looks like this</h2>
  <p class="lede">buildbeacon is a single Bun file with no dependencies. It serves one page, two probes, a JSON endpoint and Prometheus counters. The interesting part is that every value it reports about itself arrives through environment variables, which means the Deployment manifest is the source of truth for "what is running".</p>

  <div class="two">
    <div>
      <h3>Build identity is data, not a guess</h3>
      ${code("src/info.ts", 29, 52)}
    </div>
    <div>
      <h3>The page has one job</h3>
      <p>It renders the commit, the build number, the pipeline that produced it and a link to that build. Nothing on the page is derived from the image itself, so a stale pod is visible immediately: it reports the old build number.</p>
      ${fig("app-ui", "The deployed app. Every field shown was injected by the deploy stage of the pipeline that shipped this pod.")}
    </div>
  </div>

  ${fig("app-api", "The same identity as JSON, plus the probes and the Prometheus counters. This is what the smoke test reads, and it is the only assertion that matters at the end of a deploy.")}
</div>

<div class="section">
  <div class="kicker">Section 3</div>
  <h2>The cluster and the registry that make pulling work</h2>
  <p class="lede">A registry inside a kind cluster is a chicken-and-egg problem. The node's containerd cannot resolve a Kubernetes Service name, because it is not running inside the cluster's DNS. The fix is to declare the registry as a plain-HTTP mirror in containerd's configuration, at cluster creation, before the node starts.</p>

  ${fig("environment", "Toolchain. Colima for the Docker runtime, kind 0.30 for the cluster, kubectl v1.37.0, Bun 1.4.4.")}
  ${fig("project-layout", "One repository: the app, the two platform images, the manifests, the pipeline, and the tooling that produced this document.")}
  ${fig("cluster-create", "The cluster is created with the mirror already configured. This matters because containerd reads the registry config exactly once, at startup.")}
  ${fig("containerd-mirror", "The generated containerd config, and a request from inside the node to the registry by container name over plain HTTP. That single line is what lets the kubelet pull from an unencrypted private registry without arguments on every pod.")}

  <h3>Why a registry at all</h3>
  <p><code>kind load docker-image</code> is fine for the two platform images, which are built on the workstation. It is not fine for the application image, because the image is built inside the cluster by a build pod, which has no access to the workstation's Docker daemon. A registry is the only shared medium that both the builder and the kubelet can reach.</p>

  ${fig("registry", "One registry container, joined to the kind Docker network. The node reaches it as kind-registry:5000; the workstation reaches the same registry as localhost:5001.")}
</div>

<div class="section">
  <div class="kicker">Section 4</div>
  <h2>The two images the pipeline runs on</h2>
  <p class="lede">The controller and the agent are separated on purpose. The controller image changes when a plugin is added. The agent image changes when a build tool is needed. Coupling them means a plugin bump can break a build, and a tool bump can restart the controller.</p>

  <div class="two">
    <div>
      <h3>Controller: pinned plugins, config in the image</h3>
      ${code("jenkins/Dockerfile", 1, 14)}
    </div>
    <div>
      <h3>Agent: build tools, and nothing else</h3>
      ${code("agent/Dockerfile", 6, 23)}
    </div>
  </div>

  ${fig("jenkins-image", "The pinned plugin set. A plugin list in version control is the difference between a controller you can rebuild and a controller you are afraid to restart.")}
  ${fig("agent-image", "The agent image, checked by running it and asking where each binary is. There is no docker binary, and that is deliberate: the image build happens in the sibling container.")}
  ${fig("kind-load", "The platform images are loaded into the node once. The application image is not loaded here, because the pipeline pushes it to the registry instead.")}
</div>

<div class="section">
  <div class="kicker">Section 5</div>
  <h2>The controller, configured as code</h2>
  <p class="lede">Nothing in this Jenkins was clicked. The admin user, the Kubernetes cloud and the pipeline job all come from a YAML file baked into the image and pointed at by <code>CASC_JENKINS_CONFIG</code>. The file lives outside <code>JENKINS_HOME</code>, because the PersistentVolume mounts over that directory and would hide it.</p>

  <div class="two">
    <div>
      <h3>The cloud uses the pod's own identity</h3>
      ${code("jenkins/casc/jenkins.yaml", 25, 38)}
      <p style="font-size:9pt;color:#4b5563">There is no <code>credentialsId</code>. The plugin authenticates to the API server with the controller pod's ServiceAccount, which is why the controller's Role never needs to read Secrets.</p>
    </div>
    <div>
      <h3>The job is part of the configuration</h3>
      ${code("jenkins/casc/jenkins.yaml", 44, 65)}
    </div>
  </div>

  <h3>The controller Deployment</h3>
  ${code("k8s/04-jenkins.yaml", 21, 50)}
  <div class="note"><b>Two details that bite everyone.</b> <code>strategy: Recreate</code> is mandatory, because Jenkins takes an exclusive lock on its home directory and two pods would corrupt it. And the init container exists because the local-path provisioner hands out a root-owned directory while the image runs as uid 1000; <code>fsGroup</code> is not applied to hostPath volumes.</div>

  ${fig("namespaces", "Two namespaces: cicd for the CI system, lab7 for the application. The Role shown is the agent's, and it lives in lab7, not in cicd.")}
  ${fig("jenkins-deploy", "The controller rollout. One replica, one PVC, one NodePort, no executors.")}
  ${fig("jenkins-ready", "Configuration as code ran without a setup wizard. The job exists because the YAML declared it, and anonymous read is disabled, so the API returns 403 without credentials.")}
  ${fig("jenkins-ui", "The controller in a browser, still with zero builds. Nothing on this page was configured by hand.")}
</div>

<div class="section start-page">
  <div class="kicker">Section 6</div>
  <h2>The build pod: how to build an image without Docker</h2>
  <p class="lede">This is the question every Jenkins-on-Kubernetes migration runs into. <code>docker build</code> needs a daemon, a daemon needs a socket or a privileged container, and both break the Pod Security Standards baseline that any shared cluster enforces. The three answers in circulation are DinD, Kaniko and rootless BuildKit.</p>

  <table>
    <tr><th style="width:38mm">Approach</th><th>How it works</th><th style="width:52mm">Why it is not the default here</th></tr>
    <tr><td>Docker-in-Docker</td><td>A second Docker daemon inside the build pod, usually privileged.</td><td>Privileged is refused by the baseline policy. The daemon's cache is thrown away with the pod, and the daemon itself is the largest attack surface in the pod.</td></tr>
    <tr><td>Kaniko</td><td>Builds a Dockerfile in userspace, no daemon, pushes directly.</td><td>Archived on 3 June 2025. No new releases, no security patches. Fine to inherit, wrong to adopt.</td></tr>
    <tr><td>BuildKit rootless</td><td><code>buildkitd</code> as an unprivileged user in a sidecar; the client is a sibling container or a script.</td><td>Needs <code>seccomp: Unconfined</code> and <code>--oci-worker-no-process-sandbox</code>. That is the trade, and it is a much smaller one than privileged.</td></tr>
  </table>

  <p>The alternative that avoids the problem entirely is building outside the cluster: the pipeline asks an external builder (a hosted registry, a separate build farm) to produce the image and only deploys the result. That is what many teams do, and it is the correct answer when the cluster is not meant to hold build workloads. This lab deliberately keeps the build inside the cluster, because that is the transferable skill.</p>

  <div class="two">
    <div>
      <h3>The pod, declared in the Jenkinsfile</h3>
      ${code("Jenkinsfile", 15, 40)}
      <p style="font-size:9pt;color:#4b5563">The pod template is in the pipeline, not in the Jenkins UI and not in the configuration YAML. It is versioned with the code it builds, and a change to the build environment shows up in review like any other change.</p>
    </div>
    <div>
      <h3>The rest of the pod</h3>
      ${code("Jenkinsfile", 41, 71)}
      <div class="note"><b>Why <code>seccompProfile: Unconfined</code>.</b> Rootless BuildKit disables its own process sandbox, so the kernel-level filter has to be off for the worker to create the namespaces it needs. Everything else in the pod stays at the default profile, and no container is privileged.</div>
    </div>
  </div>

  ${fig("pod-template", "The agent declaration as it appears in the repository, which is also what the review sees.")}
  ${fig("build-trigger", "A build triggered over the RPC API with a crumb and a session cookie, and the pod that appeared a few seconds later. Three containers: the two declared here plus the plugin's jnlp.")}
  ${fig("agent-pod", "The two containers and the agent's actual authority, asked of the API server rather than assumed. It cannot read Secrets in its own namespace and cannot list pods there, which is what stops a build from stealing the controller's agent secret.")}
</div>

<div class="section">
  <div class="kicker">Section 7</div>
  <h2>The pipeline, stage by stage</h2>
  <p class="lede">Six stages, one rule: nothing downstream runs on an artifact that has not been verified, and nothing is called deployed until the service itself confirms it.</p>

  <table>
    <tr><th style="width:32mm">Stage</th><th>What runs</th><th style="width:72mm">Why it is there</th></tr>
    <tr><td>Checkout</td><td><code>checkout scm</code>, then the commit and branch into files</td><td>One immutable identity for the whole run, so later stages never re-resolve "what am I building".</td></tr>
    <tr><td>Install</td><td><code>bun install --frozen-lockfile</code></td><td>The lockfile is authoritative. A missing or drifted lockfile fails here, not during a deploy.</td></tr>
    <tr><td>Verify</td><td><code>tsc --noEmit</code> and <code>bun test</code>, in parallel</td><td>Cheapest place to fail. The test run writes JUnit XML so the controller can chart it over time.</td></tr>
    <tr><td>Build image</td><td><code>buildctl build ... push=true</code></td><td>Produces the artifact, pushes it, and records the digest in a metadata file.</td></tr>
    <tr><td>Deploy</td><td><code>envsubst</code> and <code>kubectl apply</code>, then <code>rollout status</code></td><td>Applies the digest that was just pushed, not a tag that could move.</td></tr>
    <tr><td>Smoke test</td><td><code>scripts/smoke.sh</code> through a port-forward</td><td>Asserts the serving pod reports this build number. This is the only check that proves the deploy landed.</td></tr>
  </table>

  <div class="two">
    <div>
      <h3>Build and push, with registry cache</h3>
      ${code("Jenkinsfile", 158, 183)}
    </div>
    <div>
      <h3>Deploy by digest</h3>
      ${code("Jenkinsfile", 188, 213)}
    </div>
  </div>

  <div class="note"><b>Why deploy by digest.</b> A tag is a pointer that anyone with push access can move. A digest is the content. Writing <code>image: registry/buildbeacon@sha256:...</code> into the Deployment means the pod that runs is the pod that was tested, and <code>rollout undo</code> returns to an exact byte-identical image rather than to "whatever tag 1-f8055b6 points at today".</div>

  ${fig("build-green", "A green run. The stages, the digest, the rollout and the smoke verdict in one screen.")}
  ${fig("jenkins-build-ui", "The same build in the controller's UI, with the stage view across the top. The JUnit results come from the test stage.")}
  ${fig("registry-pushed", "What BuildKit actually pushed: one tag per build, plus a manifest list whose digest is what the Deployment references.")}
  ${fig("deploy-digest", "The Deployment's image field, the revision history, and the two pods running the new digest.")}
</div>

<div class="section">
  <div class="kicker">Section 8</div>
  <h2>When the deploy is bad: the smoke gate and the rollback</h2>
  <p class="lede">A pipeline that only knows how to succeed is a deployment script. The failure path is the interesting half, so it is triggered on purpose: the <code>FORCE_SMOKE_FAILURE</code> parameter makes the smoke test expect a build number that cannot be running, which is exactly the shape of a rollout that reported success but did not actually replace the pods.</p>

  ${code("Jenkinsfile", 244, 258)}

  <div class="warn"><b>The failure this catches is not hypothetical.</b> The most common real version is a Deployment that rolls out a new ReplicaSet whose pods never become ready because of a bad image tag, a missing ConfigMap or a failing probe. <code>rollout status</code> catches that case. The other version is subtler: pods become ready but serve the old behavior, which only a request to the service can detect. The smoke test is the check that asks.</div>

  ${fig("build-failure", "The build fails where it should: after the rollout, at the assertion. The rollback runs in the post section, so it happens even though the build already failed.")}
  ${fig("rollback", "The Deployment history keeps both revisions, the ReplicaSets show which image each one carries, and the API confirms the old build is serving traffic again.")}
  ${fig("failed-build-ui", "The same failure in the UI, which is what the person on call actually looks at.")}
</div>

<div class="section">
  <div class="kicker">Section 9</div>
  <h2>The security posture, stated plainly</h2>
  <p class="lede">A CI system is a machine that runs arbitrary code from a repository and holds cluster credentials. The design question is not whether to trust it, but how much damage a compromised build can do.</p>

  <div class="two">
    <div>
      <h3>What the agent can do</h3>
      ${code("k8s/03-agent-rbac.yaml", 7, 24)}
      <ul>
        <li>Read and patch Deployments in <code>lab7</code>, and read the ReplicaSets that rollback needs.</li>
        <li>Read pods, logs, Services and events in <code>lab7</code>, for diagnostics.</li>
        <li>Create a port-forward, which is a pod subresource, for the smoke test.</li>
        <li>Nothing else. No create, no delete, no Secrets, no access to <code>cicd</code>.</li>
      </ul>
    </div>
    <div>
      <h3>What that buys</h3>
      <p>The obvious escalation path in a Jenkins-on-Kubernetes install is an agent that can read its own namespace: it lists pods, reads the jnlp secret from a running pod's environment, connects to the controller as a trusted agent, and then runs Groovy with the controller's identity, which usually has cluster-wide access.</p>
      <p>Scoping the agent's Role to a different namespace removes that path. The agent's ServiceAccount exists in <code>cicd</code> but has no permissions there at all.</p>
      <p>Two other decisions in the same spirit: the controller's Role omits Secrets entirely, because the plugin authenticates with the pod's ServiceAccount and never needs a token; and the application runs as a non-root user with a read-only root filesystem and all capabilities dropped.</p>
    </div>
  </div>

  <div class="dont"><b>Do not</b> mount the host's Docker socket into a build pod, even "just for the image step". The socket is root on the node. It is also the reason many Jenkins installations cannot be moved to a managed cluster later.</div>
  <div class="do"><b>Do</b> keep build credentials short-lived and scoped to a namespace. A registry password in a Jenkins credential is acceptable for a lab; workload identity, OIDC or a per-namespace robot account is what a real install should use.</div>
</div>

<div class="section">
  <div class="kicker">Section 10</div>
  <h2>The second CI system: GitHub Actions</h2>
  <p class="lede">Two CI systems in one lab invites the question of which one is real. Both are: Jenkins owns the long-lived cluster and the deployment history that comes with it, and GitHub Actions owns the pull-request gate, where a throwaway cluster is cheaper and safer than deploying a branch to the shared one.</p>

  <div class="two">
    <div>
      <h3>Two jobs, one shared script</h3>
      ${code(".github/workflows/ci.yml", 23, 45)}
      <p style="font-size:9pt;color:#4b5563">The deploy job creates its own kind cluster on the runner, builds with the runner's Docker, loads the image, applies the same manifests, and calls the same <code>scripts/smoke.sh</code>. The script is the contract between the two systems.</p>
    </div>
    <div>
      <h3>What differs, and why</h3>
      <table style="margin-top:0">
        <tr><th style="width:30mm">Concern</th><th>Jenkins</th><th>Actions</th></tr>
        <tr><td>Cluster</td><td>Long-lived, in-cluster agents</td><td>Created and destroyed per run</td></tr>
        <tr><td>Image build</td><td>Rootless BuildKit, in a pod</td><td>Runner's Docker daemon</td></tr>
        <tr><td>Distribution</td><td>Registry, deployed by digest</td><td><code>kind load</code>, by tag</td></tr>
        <tr><td>Failure handling</td><td>Rollback of the Deployment</td><td>Nothing to roll back</td></tr>
        <tr><td>Cost</td><td>A running controller and a PVC</td><td>Minutes per pull request</td></tr>
      </table>
    </div>
  </div>

  ${fig("actions", "The Actions run: verification, then a deploy job that stands up and tears down its own cluster.")}
  ${fig("actions-ui", "The same run on GitHub, which is where a reviewer looks for the pull-request gate.")}

  <div class="note"><b>The honest comparison.</b> Actions needs no infrastructure and gives a per-pull-request environment for free. Jenkins needs a controller, a PVC and a registry, and in exchange it can deploy to a cluster that persists, keep a real rollout history, and run inside the network of the thing it deploys to. Neither is universally better; the combination is what most organisations actually run.</div>
</div>

<div class="section">
  <div class="kicker">Section 11</div>
  <h2>Things to do, and things not to do</h2>
  <p class="lede">These are the practices that separate a pipeline like this from one that survives contact with a team. Each one is a decision made above, not a general maxim.</p>

  <div class="two">
    <div>
      <h3>Do</h3>
      <div class="do"><b>Pin the build environment in the repository.</b> The pod template in the <code>Jenkinsfile</code>, the plugin list in <code>plugins.txt</code>, the tool versions in the image. A build that depends on what someone installed on an agent is not reproducible.</div>
      <div class="do"><b>Deploy immutable references.</b> Digest, not tag. Record it as an artifact of the run, so "what is in production" is a lookup, not an investigation.</div>
      <div class="do"><b>Make the service prove the deploy.</b> A rollout status is a Kubernetes opinion about ReplicaSets. A request that asserts the new build number is evidence about the application.</div>
      <div class="do"><b>Give the pipeline a rollback it has tested.</b> Run the failure path deliberately, in the lab, before you need it at 3am.</div>
      <div class="do"><b>Scope agent permissions to the target namespace only.</b> The agent should not be able to read its own namespace, ever.</div>
      <div class="do"><b>Keep one script for the post-deploy check</b> and call it from every CI system. Two implementations of "is it up" means one of them is wrong.</div>
    </div>
    <div>
      <h3>Do not</h3>
      <div class="dont"><b>Do not run the controller's builds on the controller.</b> <code>numExecutors: 0</code>. A build that fills the heap takes the UI and every agent down with it.</div>
      <div class="dont"><b>Do not mount the Docker socket</b> into a build pod. Privileged, and effectively root on the node.</div>
      <div class="dont"><b>Do not adopt Kaniko</b> for a new pipeline. Archived in June 2025, no patches.</div>
      <div class="dont"><b>Do not deploy <code>:latest</code></b>, or any tag you also push to from another pipeline. Rollback becomes a coin flip.</div>
      <div class="dont"><b>Do not store the whole CI configuration in the UI.</b> It cannot be reviewed, diffed or restored, and it is the one thing you cannot rebuild from git.</div>
      <div class="dont"><b>Do not let the smoke test be optional on the main branch.</b> A gate with a bypass is a gate that will be bypassed.</div>
      <div class="dont"><b>Do not put a registry password in a manifest.</b> If the pipeline can read it, so can anyone who can read the pipeline.</div>
    </div>
  </div>

  <div class="warn"><b>The one thing that is genuinely hard to get right</b> is the boundary between "the build produced an artifact" and "the deploy succeeded". They are two different facts, produced by two different systems, and the only bridge is a request to the running service. Everything else in this lab is plumbing around that bridge.</div>
</div>

<div class="section">
  <div class="kicker">Section 12</div>
  <h2>Troubleshooting: the failures this lab actually produced</h2>
  <p class="lede">Every row below happened during the build of this lab, in this order, and was fixed. They are the failures that cost time.</p>

  <table>
    <tr><th style="width:58mm">Symptom</th><th>Cause</th><th>Fix</th></tr>
    <tr><td>Build pod stuck in <code>ContainerCreating</code>, <code>seccomp</code> errors in the buildkit container</td><td>Rootless BuildKit needs the process sandbox off and the pod's seccomp profile unconfined.</td><td><code>--oci-worker-no-process-sandbox</code>, pod <code>seccompProfile: Unconfined</code>, uid 1000 for every container.</td></tr>
    <tr><td><code>buildctl: failed to dial</code> from the agent container</td><td>The client looked for a unix socket, the daemon listened on TCP.</td><td>Pass <code>--addr tcp://127.0.0.1:1234</code> and export the same value as <code>BUILDKIT_HOST</code>.</td></tr>
    <tr><td><code>kubelet: no such host kind-registry</code> on pull</td><td>containerd resolves from the host, not from cluster DNS, and only reads the mirror config at startup.</td><td>Declare the mirror in <code>containerdConfigPatches</code> and recreate the cluster.</td></tr>
    <tr><td>Agent pod ready, build never starts, <code>is offline</code></td><td>The jnlp container could not reach the controller, or its readiness gate held the pod.</td><td>Use the Service URLs for <code>jenkinsUrl</code> and <code>jenkinsTunnel</code>, not the NodePort.</td></tr>
    <tr><td><code>POST /build</code> returns 403, then 400 "Nothing is submitted"</td><td>CSRF protection needs a crumb and the matching session cookie. A parameterised job also needs <code>buildWithParameters</code>.</td><td>One cookie jar for both calls: <code>curl -c jar</code> then <code>curl -b jar -H "Jenkins-Crumb: ..."</code>.</td></tr>
    <tr><td>Rollback fails: <code>cannot list resource "replicasets"</code></td><td>The agent's Role allowed Deployments but not the ReplicaSets that <code>rollout undo</code> reads.</td><td>Grant <code>replicasets</code> read access, and <code>pods/portforward</code> for the smoke test.</td></tr>
    <tr><td>Jenkins crashes on start with a lock error</td><td>Rolling update started a second controller against the same PVC.</td><td><code>strategy: Recreate</code>, always.</td></tr>
    <tr><td>Controller <code>CrashLoopBackOff</code>, permission denied on <code>/var/jenkins_home</code></td><td>local-path volumes are root-owned, <code>fsGroup</code> does not apply to hostPath.</td><td>An init container that chowns the volume to uid 1000.</td></tr>
    <tr><td>Smoke test passes locally, fails in the pod</td><td>The port-forward bound to a name that resolves to IPv6 first inside the container.</td><td>Bind and curl <code>127.0.0.1</code> explicitly.</td></tr>
    <tr><td>Actions fails at <code>kind load</code> with "no nodes found for cluster kind"</td><td>The cluster is named in <code>kind/cluster.yaml</code>; <code>kind load</code> defaults to a cluster called <code>kind</code>.</td><td><code>kind load docker-image --name lab7 ...</code></td></tr>
  </table>
</div>

<div class="section start-page">
  <div class="kicker">Section 13</div>
  <h2>Takeaways</h2>
  <div class="two">
    <div>
      <h3>Five things worth remembering</h3>
      <ol>
        <li><b>The build environment belongs in git.</b> A pod template in the <code>Jenkinsfile</code> is reviewable; a cloud configured in the UI is folklore.</li>
        <li><b>Daemonless is not a detail.</b> Refusing the Docker socket is what makes the pipeline portable to a cluster with a security policy, and rootless BuildKit is the option that is still maintained.</li>
        <li><b>A tag is a pointer, a digest is an artifact.</b> Deploy the digest and rollback becomes deterministic.</li>
        <li><b>Ask the service, not the orchestrator.</b> The only proof that a deploy landed is the application reporting the build the pipeline just produced.</li>
        <li><b>Scope the agent to another namespace.</b> It is one line of RBAC and it closes the standard escalation path in this architecture.</li>
      </ol>
    </div>
    <div>
      <h3>Commands used in this lab</h3>
      <pre class="code"># cluster and registry
docker run -d -p 127.0.0.1:5001:5000 --name kind-registry registry:2
kind create cluster --config kind/cluster.yaml
docker network connect kind kind-registry

# platform images
docker build -t lab7/agent:1.0.0 agent/
docker build -t lab7/jenkins:1.0.0 jenkins/
kind load docker-image --name lab7 lab7/agent:1.0.0 lab7/jenkins:1.0.0

# controller
kubectl apply -f k8s/01-namespaces.yaml \\
  -f k8s/02-jenkins-rbac.yaml \\
  -f k8s/03-agent-rbac.yaml \\
  -f k8s/04-jenkins.yaml
kubectl -n cicd rollout status deploy/jenkins

# trigger a build (crumb + session cookie)
curl -s -c jar -u admin:admin \\
  localhost:30080/crumbIssuer/api/json | jq -r .crumb
curl -s -b jar -u admin:admin -H "Jenkins-Crumb: $CRUMB" \\
  -X POST localhost:30080/job/lab7-pipeline/buildWithParameters \\
  -d FORCE_SMOKE_FAILURE=false

# evidence
curl -s localhost:5001/v2/_catalog | jq
kubectl -n lab7 get deploy -o jsonpath='{.spec.template.spec.containers[0].image}'
curl -s localhost:30081/api/info | jq
kubectl -n lab7 rollout history deploy/buildbeacon

# the failure path
curl ... -d FORCE_SMOKE_FAILURE=true
kubectl -n lab7 rollout undo deploy/buildbeacon</pre>
    </div>
  </div>
</div>

<div class="section">
  <div class="kicker">Section 14</div>
  <h2>Reproducing the lab</h2>
  <p class="lede">The repository is self-contained: the application, both platform images, the manifests, the pipeline, the second CI system, and the tooling that produced this document.</p>

  <div class="two">
    <div>
      <h3>Repository</h3>
      <pre class="code">${esc(projectTree)}</pre>
    </div>
    <div>
      <h3>From zero to the PDF</h3>
      <pre class="code"># 1. cluster + registry
docker run -d --restart=always -p 127.0.0.1:5001:5000 \\
  --name kind-registry registry:2
kind create cluster --config kind/cluster.yaml
docker network connect kind kind-registry

# 2. platform images
docker build -t lab7/agent:1.0.0 agent/
docker build -t lab7/jenkins:1.0.0 jenkins/
kind load docker-image --name lab7 \\
  lab7/agent:1.0.0 lab7/jenkins:1.0.0

# 3. controller
kubectl apply -f k8s/01-namespaces.yaml \\
  -f k8s/02-jenkins-rbac.yaml \\
  -f k8s/03-agent-rbac.yaml \\
  -f k8s/04-jenkins.yaml
kubectl -n cicd rollout status deploy/jenkins

# 4. run the pipeline
open http://localhost:30080        # admin / admin
# or POST to /job/lab7-pipeline/buildWithParameters

# 5. regenerate the evidence and this PDF
bun automation/capture.mjs
bun automation/report.mjs</pre>
      <p style="font-size:9pt;color:#4b5563"><b>Capture pipeline.</b> <code>capture.mjs</code> runs each command with zsh, streams the real stdout and stderr into an xterm.js terminal inside headless Chromium, and screenshots the window. Browser steps (the app, the Jenkins build page, the Actions run) are captured with Playwright. <code>report.mjs</code> assembles the PNGs and this prose into an A4 landscape document with Chromium's PDF printer.</p>
    </div>
  </div>

  ${fig("teardown", "Teardown. Deleting the kind cluster removes the node and the local-path volumes, and the registry container goes with it.")}

  <div class="note"><b>Scope.</b> One kind node, one registry, one controller, no TLS on either registry or Jenkins, and a local admin credential. That is the right size for a lab and the wrong size for anything else. What is realistic is the pipeline shape: a pod per build, a build without a daemon, deploy by digest, a smoke gate, and a rollback that has been executed at least once.</div>
</div>

</body>
</html>`;

fs.mkdirSync(path.join(ROOT, "report"), { recursive: true });
const htmlPath = path.join(ROOT, "report/lab7-report.html");
fs.writeFileSync(htmlPath, html);

const unused = steps.filter((s) => !used.includes(s.id)).map((s) => s.id);
if (unused.length) console.log(`note: screenshots not used in the report: ${unused.join(", ")}`);

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto("file://" + htmlPath, { waitUntil: "load" });
const pdfPath = path.join(OUT, "lab7-report.pdf");
await page.pdf({
  path: pdfPath,
  format: "A4",
  landscape: true,
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: `<div style="width:100%;padding:0 13mm;font:7.6pt Menlo,monospace;color:#94a3b8;display:flex;justify-content:space-between">
    <span>Lab 7 - CI/CD with Jenkins, Kubernetes agent pods and GitHub Actions</span>
    <span>buildbeacon on kind</span></div>`,
  footerTemplate: `<div style="width:100%;padding:0 13mm;font:7.6pt Menlo,monospace;color:#94a3b8;display:flex;justify-content:space-between">
    <span>Bun 1.4.4 · Kubernetes 1.37 · Jenkins 2.580.3 · BuildKit 0.25.0</span>
    <span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
  margin: { top: "13mm", bottom: "14mm", left: "13mm", right: "13mm" },
});
await browser.close();

const size = fs.statSync(pdfPath).size;
console.log(`wrote ${path.relative(ROOT, pdfPath)} (${(size / 1024 / 1024).toFixed(1)} MB), ${figN} figures`);
