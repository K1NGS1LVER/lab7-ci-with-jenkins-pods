# Lab 7 - CI/CD with Jenkins, Kubernetes agent pods and GitHub Actions

`buildbeacon` is a tiny Bun service whose only real job is to say which CI build is serving
your request. Everything interesting is around it: a Jenkins controller that runs inside the
cluster, one build pod per pipeline run, an image built without a Docker daemon, and a
deployment pinned to the digest of the image the pipeline just pushed.

| Piece | What it demonstrates |
| --- | --- |
| `Jenkinsfile` | Declarative pipeline, Kubernetes agent pod declared in code, parallel verify stages |
| `jenkins/` | Controller image: LTS core + pinned plugin list + configuration as code |
| `agent/` | Build agent image: Bun, git, kubectl, no Docker client |
| `k8s/` | Namespaces, namespaced RBAC for the controller and for agents, Jenkins Deployment |
| `kind/cluster.yaml` | kind cluster with pinned NodePorts and a plain-HTTP registry mirror |
| `.github/workflows/ci.yml` | The same app verified and deployed to a throwaway cluster on GitHub Actions |

## Pipeline stages

| Stage | What runs | Why |
| --- | --- | --- |
| Checkout | `git rev-parse HEAD` into `.build-sha` | one immutable commit identity for the whole run |
| Install | `bun install --frozen-lockfile` | lockfile is authoritative, no surprise upgrades |
| Verify | `tsc --noEmit` and `bun test` in parallel | cheaper to fail here than after a push |
| Build image | `buildctl build ... push=true` | rootless BuildKit, no Docker daemon, no privileged pod |
| Deploy | `envsubst` + `kubectl apply` + `rollout status` | deploy the digest that was just pushed |
| Smoke test | `scripts/smoke.sh` | asserts the serving pod reports this build number |

A failed smoke test rolls the Deployment back automatically (`post { failure { ... } }`).

## Run it

```sh
# 1. cluster + local registry
docker run -d --restart=always -p 127.0.0.1:5001:5000 --name kind-registry registry:2
kind create cluster --config kind/cluster.yaml
docker network connect kind kind-registry

# 2. platform images
docker build -t lab7/agent:1.0.0 agent/
docker build -t lab7/jenkins:1.0.0 jenkins/
kind load docker-image --name lab7 lab7/agent:1.0.0 lab7/jenkins:1.0.0

# 3. controller
kubectl apply -f k8s/01-namespaces.yaml -f k8s/02-jenkins-rbac.yaml \
  -f k8s/03-agent-rbac.yaml -f k8s/04-jenkins.yaml
kubectl -n cicd rollout status deploy/jenkins
```

Jenkins is then on <http://localhost:30080> (`admin` / `admin`), the job `lab7-pipeline` is
already configured, and the app lands on <http://localhost:30081>.

```sh
# trigger a build without the UI
curl -s -u admin:admin -X POST localhost:30080/job/lab7-pipeline/build
```

## Evidence

`automation/capture.mjs` drives the whole lab and screenshots every command through an
xterm.js terminal; `automation/report.mjs` assembles the PDF.

```sh
bun automation/capture.mjs
bun automation/report.mjs
```

## Teardown

```sh
kind delete cluster --name lab7
docker rm -f kind-registry
```
