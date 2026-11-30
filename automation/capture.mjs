// Drives the whole lab end to end and captures one xterm.js screenshot per step.
// Usage: bun automation/capture.mjs
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SHOTS = path.join(ROOT, "screenshots");
const CICD = "cicd";
const APP = "lab7";
const JOB = "lab7-pipeline";
const JENKINS = "http://localhost:30080";
const APP_URL = "http://localhost:30081";
const REPO = "K1NGS1LVER/lab7-ci-with-jenkins-pods";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function strip(s) {
  return s
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "")
    .replace(/\x1b\][^\x07]*\x07/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "");
}

function sh(cmd, { timeout = 1200000, cwd = ROOT } = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    const p = spawn("zsh", ["-lc", cmd], {
      cwd,
      env: { ...process.env, PATH: `/opt/homebrew/bin:${process.env.PATH}`, TERM: "xterm-256color", NO_COLOR: "1" },
    });
    let out = "";
    p.stdout.on("data", (d) => (out += d.toString()));
    p.stderr.on("data", (d) => (out += d.toString()));
    const timer = setTimeout(() => p.kill("SIGKILL"), timeout);
    p.on("close", (code) => {
      clearTimeout(timer);
      resolve({ out, code, ms: Date.now() - started });
    });
  });
}

async function waitForUrl(url, timeout = 120000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {}
    await sleep(500);
  }
  throw new Error(`timeout waiting for ${url}`);
}

// The Jenkins UI is behind authentication; a crumb + session cookie is the only way the
// REST trigger works without a plugin. PRE records the current build number so the WAIT
// below can tell a freshly triggered build from the one that was already there.
const CURL = `PRE=$(curl -s -u admin:admin '${JENKINS}/job/${JOB}/api/json?tree=lastBuild%5Bnumber%5D' | jq -r '.lastBuild.number // 0')
CJ=$(mktemp)
CRUMB=$(curl -s -c "$CJ" -u admin:admin ${JENKINS}/crumbIssuer/api/json | jq -r .crumb)
curl -s -b "$CJ" -c "$CJ" -u admin:admin -H "Jenkins-Crumb: $CRUMB" \\
  -X POST '${JENKINS}/job/${JOB}/buildWithParameters' -d 'FORCE_SMOKE_FAILURE=__VAL__'`;

// The first build on a fresh job has to use plain /build: Jenkins only registers the
// Jenkinsfile `parameters {}` block after the first run, so buildWithParameters 400s until then.
const BUILD = `PRE=$(curl -s -u admin:admin '${JENKINS}/job/${JOB}/api/json?tree=lastBuild%5Bnumber%5D' | jq -r '.lastBuild.number // 0')
CJ=$(mktemp)
CRUMB=$(curl -s -c "$CJ" -u admin:admin ${JENKINS}/crumbIssuer/api/json | jq -r .crumb)
curl -s -b "$CJ" -c "$CJ" -u admin:admin -H "Jenkins-Crumb: $CRUMB" \\
  -X POST '${JENKINS}/job/${JOB}/build'`;

/** Wait for a build newer than PRE to stop, then print a one-line verdict. */
const WAIT = `for i in $(seq 1 600); do
  sleep 2
  STATE=$(curl -s -u admin:admin '${JENKINS}/job/${JOB}/api/json?tree=lastBuild%5Bnumber%2Cbuilding%2Cresult%5D' | jq -r '.lastBuild | "\\(.number) \\(.building) \\(.result)"')
  set -- \${=STATE}
  [ "$1" -gt "$PRE" ] && [ "$2" = "false" ] && break
done
echo "build #$1 finished: $3"`;

fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch();
const termPage = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await termPage.goto("file://" + path.join(ROOT, "automation/terminal.html"));
await termPage.addStyleTag({ path: path.join(ROOT, "node_modules/@xterm/xterm/css/xterm.css") });
await termPage.addScriptTag({ path: path.join(ROOT, "node_modules/@xterm/xterm/lib/xterm.js") });
await termPage.addScriptTag({ path: path.join(ROOT, "node_modules/@xterm/addon-fit/lib/addon-fit.js") });
await termPage.evaluate(() => {
  const term = new Terminal({
    fontFamily: 'Menlo, "SF Mono", SFMono-Regular, monospace',
    fontSize: 14.5,
    lineHeight: 1.28,
    cursorBlink: false,
    convertEol: true,
    scrollback: 4000,
    theme: {
      background: "#0d1117",
      foreground: "#d6deeb",
      cursor: "#0d1117",
      selectionBackground: "#264f78",
      black: "#0d1117",
      red: "#ff7b72",
      green: "#7ee787",
      yellow: "#e3b341",
      blue: "#79c0ff",
      magenta: "#d2a8ff",
      cyan: "#56d4dd",
      white: "#c9d1d9",
      brightBlack: "#6e7681",
      brightRed: "#ffa198",
      brightGreen: "#56d364",
      brightYellow: "#e3b341",
      brightBlue: "#a5d6ff",
      brightMagenta: "#d2a8ff",
      brightCyan: "#76e3ea",
      brightWhite: "#f0f6fc",
    },
  });
  const fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  term.open(document.getElementById("term"));
  fit.fit();
  window.__term = term;
});

const steps = [];
let index = 0;

async function render(title, body, badge) {
  return await termPage.evaluate(
    ({ title, body, badge }) => {
      document.getElementById("title").textContent = title;
      document.getElementById("badge").textContent = badge;
      const term = window.__term;
      term.reset();
      term.write(body);
      return new Promise((resolve) =>
        setTimeout(() => {
          const active = term.buffer.active;
          const rows = active.baseY > 0 ? term.rows : active.cursorY + 1;
          resolve({ rows, rows_total: term.rows });
        }, 120),
      );
    },
    { title, body, badge },
  );
}

/** Capture a step from pre-recorded output (when the command already ran). */
async function record(id, { title, cmd, out, code = 0, ms = 0, note = "", badge = "zsh" }) {
  index++;
  const name = `${String(index).padStart(2, "0")}-${id}.png`;
  const body =
    (note ? `\x1b[2m# ${note}\x1b[0m\n` : "") +
    `\x1b[1;36m❯ ${cmd.replace(/\n/g, "\n  ")}\x1b[0m\n` +
    (strip(out).trimEnd() ? strip(out).trimEnd() + "\n" : "") +
    `\x1b[2m[exit ${code} · ${(ms / 1000).toFixed(1)}s]\x1b[0m`;
  const { rows, rows_total } = await render(title, body, badge);
  const height = Math.min(900, Math.max(340, 22 + 38 + 12 + Math.ceil((rows + 1) * 18.56) + 12));
  await sleep(250);
  await termPage.screenshot({ path: path.join(SHOTS, name), clip: { x: 0, y: 0, width: 1440, height } });
  steps.push({ id, title, cmd, exitCode: code, ms, screenshot: name, rows, rowsTotal: rows_total });
  console.log(`✓ ${name} (exit ${code}, ${(ms / 1000).toFixed(1)}s, ${rows}/${rows_total} rows)`);
  return { out, code };
}

async function shot(id, options) {
  const { title, cmd } = options;
  const { out, code, ms } = await sh(cmd);
  return await record(id, { ...options, out, code, ms });
}

async function browserShot(id, { title, url, before, after, height = 780, auth }) {
  index++;
  const name = `${String(index).padStart(2, "0")}-${id}.png`;
  const context = await browser.newContext({
    viewport: { width: 1440, height },
    deviceScaleFactor: 2,
    httpCredentials: auth,
  });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  if (before) await before(page);
  await sleep(2500);
  const contentHeight = await page.evaluate(() => document.body.scrollHeight);
  await page.screenshot({
    path: path.join(SHOTS, name),
    clip: { x: 0, y: 0, width: 1440, height: Math.min(height, Math.max(420, contentHeight)) },
  });
  if (after) await after(page);
  await context.close();
  steps.push({ id, title, cmd: url, screenshot: name });
  console.log(`✓ ${name} (browser)`);
}

console.log("• resetting");
await sh(
  `kind delete cluster --name lab7 >/dev/null 2>&1
docker rm -f kind-registry >/dev/null 2>&1
true`,
);

console.log("• capturing");

await shot("environment", {
  title: "lab7 — toolchain",
  cmd: `echo "macOS    $(sw_vers -productVersion)"
echo "bun      $(bun --version)"
echo "docker   $(docker --version | cut -d, -f1)"
echo "kind     $(kind version)"
echo "kubectl  $(kubectl version --client -o json | jq -r .clientVersion.gitVersion)"
echo "gh       $(gh --version | head -1)"
echo
echo "docker context: $(docker context show)"
kubectl config get-contexts -o name`,
});

await shot("project-layout", {
  title: "lab7 — project layout",
  cmd: `find . -path ./node_modules -prune -o -path ./.git -prune -o -path ./screenshots -prune -o -type f -print | sed 's|^\\./||' | sort`,
});

await shot("publish", {
  title: "lab7 — the pipeline builds what is on GitHub",
  note: "Jenkins clones anonymously, so the source has to be pushed before a build means anything",
  cmd: `git add -A
git -c commit.gpgsign=false commit -qm "lab7: capture run" 2>/dev/null || echo "# nothing to commit"
git push
echo
gh repo view --json name,visibility,url -q '"repo     \\(.name)\\nvisible  \\(.visibility)\\nurl      \\(.url)"'
git log --oneline -1`,
});

await shot("registry", {
  title: "lab7 — in-cluster registry, on the kind network",
  note: "one registry container, shared by the node and by the pipeline pods",
  cmd: `docker run -d --restart=always -p 127.0.0.1:5001:5000 --name kind-registry registry:2 >/dev/null
docker network connect kind kind-registry
docker ps --filter name=kind-registry --format '{{.Names}}  {{.Image}}  {{.Status}}'
echo
echo "# who can reach it:"
docker network inspect kind --format '{{range .Containers}}{{.Name}} {{end}}'`,
});

await shot("cluster-create", {
  title: "lab7 — the kind cluster",
  note: "containerd is told about the plain-HTTP registry before the node starts",
  cmd: `kind create cluster --config kind/cluster.yaml 2>&1 | tail -6
kubectl wait --for=condition=Ready node/lab7-control-plane --timeout=120s
kubectl get nodes -o wide`,
});

await shot("containerd-mirror", {
  title: "lab7 — the registry mirror inside the node",
  note: "containerd cannot use cluster DNS, so the mirror is declared at cluster creation",
  cmd: `docker exec lab7-control-plane cat /etc/containerd/config.toml \\
  | sed -n '/registry.mirrors/,$p' | head -14 | sed 's/^/  /'
echo
echo "# the node reaches the registry by container name, over plain HTTP:"
docker exec lab7-control-plane wget -qO- http://kind-registry:5000/v2/_catalog; echo`,
});

await shot("agent-image", {
  title: "lab7 — the agent image",
  note: "build tools only: no Docker client, no daemon socket, no privileged mode",
  cmd: `docker build -t lab7/agent:1.0.0 agent/ 2>&1 | tail -3
docker run --rm --entrypoint sh lab7/agent:1.0.0 \\
  -c 'for b in bun git kubectl envsubst jq curl; do printf "%-9s %s\\n" "$b" "$(command -v $b)"; done; id'`,
});

await shot("jenkins-image", {
  title: "lab7 — the controller image",
  note: "plugins are pinned, configuration is a file in the image",
  cmd: `docker build -t lab7/jenkins:1.0.0 jenkins/ 2>&1 | tail -3
echo
cat jenkins/plugins.txt | sed 's/^/  /'`,
});

await shot("kind-load", {
  title: "lab7 — load the platform images into the node",
  cmd: `kind load docker-image --name lab7 lab7/agent:1.0.0 lab7/jenkins:1.0.0
docker exec lab7-control-plane crictl images | grep lab7`,
});

await shot("namespaces", {
  title: "lab7 — two namespaces, on purpose",
  cmd: `kubectl apply -f k8s/01-namespaces.yaml
kubectl get ns cicd lab7 --show-labels
echo
echo "# the build agents live in cicd but may only touch lab7:"
kubectl -n cicd get role lab7-deployer -o yaml | sed -n '/^rules:/,/^---/p' | head -22`,
});

await shot("jenkins-deploy", {
  title: "lab7 — the controller comes up",
  cmd: `kubectl apply -f k8s/02-jenkins-rbac.yaml -f k8s/03-agent-rbac.yaml -f k8s/04-jenkins.yaml
kubectl -n ${CICD} rollout status deploy/jenkins --timeout=300s
kubectl -n ${CICD} get deploy,svc,pvc
echo
kubectl -n ${CICD} get pods -o wide`,
});

await shot("jenkins-ready", {
  title: "lab7 — configuration as code, no setup wizard",
  cmd: `for i in $(seq 1 60); do curl -fsS ${JENKINS}/login >/dev/null 2>&1 && break; sleep 2; done
kubectl -n ${CICD} logs deploy/jenkins | grep -iE 'Configuration as Code|import|Started' | tail -3
echo
echo "# the job exists because casc.yaml declared it:"
curl -s -u admin:admin '${JENKINS}/api/json?tree=jobs%5Bname%5D' | jq -r '.jobs[].name'
echo "# anonymous access is denied:"
curl -s -o /dev/null -w 'GET /api/json -> HTTP %{http_code}\\n' ${JENKINS}/api/json`,
});

await browserShot("jenkins-ui", {
  title: "lab7 — Jenkins, configured by the pipeline itself",
  url: `${JENKINS}/job/${JOB}/`,
  auth: { username: "admin", password: "admin" },
  height: 820,
});

await shot("pod-template", {
  title: "lab7 — the agent pod is declared in the Jenkinsfile",
  cmd: `sed -n '/kind: Pod/,+22p' Jenkinsfile | sed 's/^/  /'`,
});

await shot("build-trigger", {
  title: "lab7 — trigger a build, watch the pod appear",
  note: "a crumb and a session cookie, because CSRF protection is on",
  cmd: `${BUILD}
for i in $(seq 1 60); do
  POD=$(kubectl -n ${CICD} get pods -l jenkins=slave -o name 2>/dev/null | head -1)
  [ -n "$POD" ] && break
  sleep 1
done
kubectl -n ${CICD} get pods -o wide
echo
kubectl -n ${CICD} get $POD \\
  -o custom-columns='CONTAINER:.spec.containers[*].name,IMAGE:.spec.containers[*].image' --no-headers | tr -s ' ' '\\n' | head -8
echo
kubectl -n ${CICD} get $POD -o json | jq -c '{serviceAccount: .spec.serviceAccountName, securityContext: .spec.securityContext}'`,
});

await shot("agent-pod", {
  title: "lab7 — two containers, no Docker daemon",
  cmd: `POD=$(kubectl -n ${CICD} get pods -l jenkins=slave --sort-by=.status.startTime -o name | tail -1)
kubectl -n ${CICD} get $POD -o json | jq -r '.spec.containers[] | "  \\(.name)\\t\\(.image)"'
echo
echo "# what the agent is allowed to touch:"
for q in 'get secrets -n cicd' 'list pods -n cicd' 'patch deployments -n lab7' 'get pods -n lab7'; do
  printf '  %-26s %s\\n' "$q" "$(kubectl auth can-i $q --as=system:serviceaccount:${CICD}:jenkins-agent 2>&1)"
done`,
});

await shot("build-green", {
  title: "lab7 — a green build, end to end",
  cmd: `${WAIT}
echo
curl -s -u admin:admin '${JENKINS}/job/${JOB}/lastBuild/consoleText' \\
  | grep -E 'Checkout|Install|Typecheck|Unit tests|Build image|Deploy|Smoke test|SMOKE|deploying|rolled out|pushed |Finished' | tail -14`,
});

await browserShot("jenkins-build-ui", {
  title: "lab7 — the build page, with every stage green",
  url: `${JENKINS}/job/${JOB}/lastBuild/`,
  auth: { username: "admin", password: "admin" },
  height: 800,
});

await shot("registry-pushed", {
  title: "lab7 — what BuildKit pushed",
  cmd: `curl -s localhost:5001/v2/_catalog | jq -c
echo
curl -s localhost:5001/v2/buildbeacon/tags/list | jq -c
echo
DIGEST=$(curl -s -I -H 'Accept: application/vnd.docker.distribution.manifest.v2+json' \\
  localhost:5001/v2/buildbeacon/manifests/$(curl -s localhost:5001/v2/buildbeacon/tags/list | jq -r '.tags[]' | grep -v buildcache | sort -V | tail -1) \\
  | sed -n 's/^[Dd]ocker-Content-Digest: *//p' | tr -d '\\r')
echo "digest $DIGEST"
curl -s localhost:5001/v2/buildbeacon/manifests/$DIGEST \\
  -H 'Accept: application/vnd.docker.distribution.manifest.v2+json' | jq -c '{schemaVersion, layers: (.layers|length), config: .config.digest}'`,
});

await shot("deploy-digest", {
  title: "lab7 — the Deployment is pinned to a digest, not a tag",
  cmd: `kubectl -n ${APP} get deploy buildbeacon \\
  -o jsonpath='{.spec.template.spec.containers[0].image}{"\\n"}'
echo
kubectl -n ${APP} rollout history deploy/buildbeacon
echo
kubectl -n ${APP} get pods -o wide`,
});

await shot("app-api", {
  title: "lab7 — the deployed build answers for itself",
  cmd: `curl -s ${APP_URL}/api/info | jq
echo
curl -s -o /dev/null -w 'healthz -> HTTP %{http_code}\\n' ${APP_URL}/healthz
curl -s -o /dev/null -w 'readyz  -> HTTP %{http_code}\\n' ${APP_URL}/readyz
curl -s ${APP_URL}/metrics | grep -E '^buildbeacon_' | head -4`,
});

await browserShot("app-ui", {
  title: "lab7 — the app, serving build #N",
  url: APP_URL,
  height: 760,
});

await shot("build-failure", {
  title: "lab7 — the smoke gate catches a bad deploy",
  note: "FORCE_SMOKE_FAILURE makes the assertion unsatisfiable on purpose",
  cmd: `${CURL.replace("__VAL__", "true")}
${WAIT}
echo
curl -s -u admin:admin '${JENKINS}/job/${JOB}/lastBuild/consoleText' | grep -E 'simulating|SMOKE|rolling|rolled out|Finished' | tail -10`,
});

await shot("rollback", {
  title: "lab7 — the failure path rolled the Deployment back",
  cmd: `kubectl -n ${APP} rollout history deploy/buildbeacon
echo
echo "# the bad revision is still in the history, the good one is serving:"
kubectl -n ${APP} get rs -o custom-columns='NAME:.metadata.name,IMAGE:.spec.template.spec.containers[0].image,REPLICAS:.status.replicas' | sed 's|kind-registry:5000/||'
echo
curl -s ${APP_URL}/api/info | jq -c '{buildNumber,shortSha,builtBy}'`,
});

await browserShot("failed-build-ui", {
  title: "lab7 — the same failure, in the Jenkins UI",
  url: `${JENKINS}/job/${JOB}/lastBuild/`,
  auth: { username: "admin", password: "admin" },
  height: 780,
});

await shot("actions", {
  title: "lab7 — the same app on GitHub Actions",
  note: "a different CI system, its own throwaway cluster, the same smoke script",
  cmd: `gh run list --repo ${REPO} --limit 4
echo
RUN=$(gh run list --repo ${REPO} --limit 1 --json databaseId,conclusion -q '.[0].databaseId')
gh run view "$RUN" --repo ${REPO} --json jobs \\
  -q '.jobs[] | "  \\(.name)  ->  \\(.conclusion)"'
echo
gh run view "$RUN" --repo ${REPO} --log 2>/dev/null | grep -E 'SMOKE|rolled out|buildbeacon' | tail -5`,
});

await browserShot("actions-ui", {
  title: "lab7 — the Actions run",
  url: `https://github.com/${REPO}/actions`,
  height: 820,
});

await shot("teardown", {
  title: "lab7 — teardown",
  cmd: `kind delete cluster --name lab7
docker rm -f kind-registry
kubectl config get-contexts -o name`,
});

await browser.close();

fs.mkdirSync(path.join(ROOT, "output"), { recursive: true });
const manifest = { generatedAt: new Date().toISOString(), job: JOB, steps };
fs.writeFileSync(path.join(ROOT, "output/steps.json"), JSON.stringify(manifest, null, 2));
console.log(`\n${steps.length} screenshots written to screenshots/`);
