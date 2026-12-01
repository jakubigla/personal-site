#!/usr/bin/env -S uv run --script --quiet
# /// script
# requires-python = ">=3.11"
# dependencies = ["pyyaml==6.0.4"]
# ///
"""Fail a workflow that weakens the deploy trust boundary.

Only the deploy job may hold the OIDC token and it must not install anything; every action is
pinned by commit SHA; the client-name denylist secret (DENYLIST) reaches only jobs that install
nothing, run on a fresh GitHub-hosted machine, use no action but checkout and download-artifact,
run only bash or sh scripts and hold no OIDC token, since anything installed or left behind beside
it could read it; package installs come from the lockfile with lifecycle scripts off; and the
release artifact the deploy job publishes is uploaded by a job it needs; and the deploy job's
post-deploy live check runs after the invalidation wait, directly after a SHA-pinned sparse checkout
of the run's own commit into a folder of its own, as exactly one command that clears every AWS and
OIDC credential and runs that folder's script, and no step of the job fetches code, runs a local
action, sets later steps' environment or unpacks the artifact over that folder, nor do the job's or
the workflow's env set any key but the few allowed (ADR-0018). The role's trust policy
gates only on the repository and the main branch, not on a workflow or job, so every workflow file
is checked: the one that deploys with --require-deploy, every other with --forbid-deploy.

usage: check-workflow-security.py [--require-deploy | --forbid-deploy] <workflow.yml> [<mise.toml>]
"""
import os
import re
import shlex
import sys
import tomllib

import yaml

DEPLOY = "deploy"
SHA = re.compile(r"^[^@\s]+@[0-9a-f]{40}$")
INSTALL = re.compile(r"\b(npm\s+(ci|install|i|add)|yarn(\s+(install|add))?|pnpm\s+(install|i|add)|pip3?\s+install|uv\s+(sync|pip)|bundle\s+install|mise\s+run\s+\S*install)\b")
# A sync that deletes is only safe when it leaves the hashed-asset prefix alone (ADR-0011).
SCOPED = re.compile(r"""--exclude[ =]["']?_astro/\*["']?""")
# Anything that fetches and runs third-party code: package installs, npx, a terraform provider
# download, pre-commit's hook environments, a browser download.
FETCH = re.compile(r"\b(npx|pre-commit|terraform\s+(-chdir=\S+\s+)?init|tflint\s+--init|playwright\s+install)\b")
# What hands a job the denylist secret: its name (secret names ignore case), or every secret at
# once through toJSON(secrets) or an indexed secrets[...] lookup. The bare word stays case-sensitive
# so a job merely named "denylist" is not one. `secrets: inherit`, which hands a reusable workflow
# every secret, is rejected on its own in any job.
SECRET = re.compile(r"\bDENYLIST\b|(?i:\bsecrets\s*\.\s*denylist\b|\btojson\s*\(\s*secrets\s*\)|\bsecrets\s*\[)")
# A job holding the secret runs where nothing earlier left a file, a cache or a tool behind.
FRESH_RUNNER = "ubuntu-latest"
# The only actions such a job may use: the repo's own code and an artifact another job built.
SECRET_ACTIONS = ("actions/checkout@", "actions/download-artifact@")
# Tools that fetch and run third-party code on use: a package manager, a runner that downloads an
# interpreter or tool (uv, uvx, mise), or a script piped from the network into a shell.
SECRET_FETCH = re.compile(
    r"\b(uvx?|npm|npx|pnpm|yarn|pipx?|pip3|mise|gem|cargo|brew|apt|apt-get|bundle)\b"
    r"|\b(curl|wget)\b[^\n]*\|\s*(sudo\s+)?(ba|z|da)?sh\b"
)
SHELL_SHEBANG = re.compile(rb"^#!\s*(/usr/bin/env\s+(-S\s+)?)?(/usr)?(/bin/)?(ba)?sh(\s|$)")
# The only runner labels the deploy job may name: a GitHub-hosted image, spelled out. A variable, an
# expression, a list or a custom label could resolve to a machine earlier jobs left files on.
HOSTED_LABEL = re.compile(r"^ubuntu-(latest|\d{2}\.\d{2}(-arm)?)$")
# Text an outsider writes: the PR title and description and the branch name. Inside a run: block the
# runner expands `${{ }}` before the shell parses it, so these must reach a step through env only.
UNTRUSTED = re.compile(
    r"\$\{\{[^}]*\b(github\.event\.pull_request\.(title|body|head\.ref)|github\.head_ref)\b[^}]*\}\}"
)
# The deploy job's live check: a script of this repo, run after the invalidation wait.
LIVE_CHECK = "scripts/live-check.py"
# What a step running beside the deploy role could use or fetch the script with. Cleared with
# `env -u` so the check sees plain unauthenticated requests only.
LIVE_CLEARED = (
    "AWS_ACCESS_KEY_ID",
    "AWS_SECRET_ACCESS_KEY",
    "AWS_SESSION_TOKEN",
    "AWS_PROFILE",
    "ACTIONS_ID_TOKEN_REQUEST_TOKEN",
    "ACTIONS_ID_TOKEN_REQUEST_URL",
)
LIVE_FETCH = re.compile(
    r"\b(curl|wget|gh|uvx?|pipx?|pip3|npm|npx|pnpm|yarn|apt|apt-get|brew|gem|cargo|mise)\b|\bgit\s+(clone|fetch|pull|archive)\b"
)
# The whole live check run: block, once line continuations and spacing are folded: env clearing
# variables, then the isolated interpreter on one script path, then only the script's own options.
# Anything before, after or between (a copy over the script, a second command, a redirect) is refused.
LIVE_VALUE = r"[A-Za-z0-9_./-]+"
LIVE_RUN = re.compile(
    rf"env(?P<cleared>(?: -u [A-Z_]+)+) python3 -I (?P<script>{LIVE_VALUE})(?: --(?:expect-html|domain) {LIVE_VALUE})*"
)
# Keys the live check step may carry. Each other one changes what the step runs or whether it counts.
LIVE_STEP_KEYS = {"name", "id", "run", "timeout-minutes"}
LIVE_STEP_WHY = {
    "working-directory": "resolves the script path inside another folder, the artifact's included",
    "shell": "runs the step through an interpreter of its choosing",
    "env": "can set PATH, BASH_ENV or a credential for the check",
    "continue-on-error": "lets a mismatch pass the run",
    "if": "can skip the check",
}
# Keys the checkout before it may carry: the run's own commit, no token, a folder of its own.
CHECKOUT_STEP_KEYS = {"name", "id", "uses", "with"}
CHECKOUT_WITH_KEYS = {"persist-credentials", "path", "sparse-checkout", "sparse-checkout-cone-mode", "ref"}
# A step that writes these files sets the environment or PATH of every later step, the check's included.
RUNNER_FILES = re.compile(r"\bGITHUB_(ENV|PATH)\b")
# The env keys the deploy job and the workflow may set for every step: none on the job, and on the
# workflow only the pinned mise version the build jobs read.
JOB_ENV_KEYS = frozenset()
WORKFLOW_ENV_KEYS = frozenset({"MISE_VERSION"})
NODE_INSTALL = re.compile(r"\bnpm\s+(ci|install|i|add)\b[^\n;&|]*")


def perms(node):
    """The scopes a permissions value grants, 'write-all' standing for every scope."""
    value = node.get("permissions") if isinstance(node, dict) else None
    if value == "write-all":
        return {"id-token": "write", "*": "write"}
    return value if isinstance(value, dict) else {}


def steps_of(job):
    return [s for s in (job.get("steps") or []) if isinstance(s, dict)]


def runs_of(job):
    return [str(s["run"]) for s in steps_of(job) if "run" in s]


def installs(cmd, tasks, seen=()):
    """Whether a command installs or fetches third-party code, following `mise run <task>`."""
    if INSTALL.search(cmd) or FETCH.search(cmd):
        return True
    for name in re.findall(r"\bmise\s+run\s+(\S+)", cmd):
        task = tasks.get(name)
        if task is None or name in seen:
            continue
        run = task.get("run", [])
        deps = task.get("depends", [])
        cmds = [str(r) for r in ([run] if isinstance(run, str) else run)]
        cmds += [f"mise run {d}" for d in ([deps] if isinstance(deps, str) else deps)]
        if any(installs(c, tasks, (*seen, name)) for c in cmds):
            return True
    return False


def holds_denylist(node):
    return bool(SECRET.search(yaml.safe_dump(node)))


def commands(run):
    """The first word of each command in a run: block, skipping VAR=value prefixes."""
    for part in re.split(r"[;&|\n()]+", run):
        try:
            words = shlex.split(part, comments=True)
        except ValueError:
            words = part.split()
        while words and re.match(r"^[A-Za-z_][A-Za-z0-9_]*=", words[0]):
            words = words[1:]
        if words:
            yield words[0]


def foreign_scripts(run, base):
    """Repo scripts a run: block executes whose interpreter line is not bash or sh: a `uv run` or
    node shebang would fetch or run a toolchain beside the secret."""
    for cmd in commands(run):
        if "/" not in cmd:
            continue
        path = os.path.join(base, cmd)
        if not os.path.isfile(path):
            continue
        with open(path, "rb") as fh:
            first = fh.readline()
        if not SHELL_SHEBANG.match(first):
            yield cmd


def own_folder(path):
    """A path as a workspace folder of its own, or None for the workspace root, a parent, an absolute
    path or an expression, any of which could cover files other steps rely on."""
    path = str(path or "").strip()
    if not path or "$" in path or path.startswith(("/", "~")):
        return None
    norm = os.path.normpath(path)
    return None if norm.split("/")[0] in (".", "..") else norm


def overlaps(a, b):
    return a == b or a.startswith(b + "/") or b.startswith(a + "/")


def run_defaults(node):
    """The keys a workflow's or job's defaults.run sets."""
    defaults = node.get("defaults") if isinstance(node, dict) else None
    run = defaults.get("run") if isinstance(defaults, dict) else None
    return run if isinstance(run, dict) else {}


def live_check_failures(job, workflow=None):
    """The live check step runs the script a sparse checkout of the run's own commit put in a folder
    of its own in the step directly before, so no step can replace it in between; it runs after the
    invalidation wait, with the AWS and OIDC credentials cleared, and is exactly that one command."""
    bad = []
    steps = steps_of(job)
    live = [i for i, s in enumerate(steps) if LIVE_CHECK in str(s.get("run", ""))]
    if not live:
        return [f"job {DEPLOY!r} has no step running {LIVE_CHECK}, so nothing checks the live site after a deploy"]
    first = live[0]
    waited = any("invalidation-completed" in str(s.get("run", "")) for s in steps[:first])
    if not waited:
        bad.append(f"job {DEPLOY!r} runs the live check before the CloudFront invalidation wait")
    # Job and workflow env reach the live check step's shell, where PATH or BASH_ENV would run the
    # artifact's code before the script; only the keys named here may be set there.
    for where, node, allowed in ((f"job {DEPLOY!r}", job, JOB_ENV_KEYS), ("the workflow", workflow, WORKFLOW_ENV_KEYS)):
        env = (node or {}).get("env") if isinstance(node, dict) else None
        if env is None:
            continue
        if not isinstance(env, dict):
            bad.append(f"{where} sets env from an expression ({env!r}), which could set PATH or BASH_ENV for the live check")
            continue
        for key in env:
            if str(key).upper().startswith("AWS_"):
                bad.append(f"{where} sets {key} for every step, so the live check would hold an AWS credential")
            elif key not in allowed:
                bad.append(f"{where} sets env {key} for every step, the live check's included; " + (f"only {', '.join(sorted(allowed))} may" if allowed else "no key may") + " be set there")
    # A default working directory or shell reaches the live check step without it naming one.
    for where, node in ((f"job {DEPLOY!r}", job), ("the workflow", workflow)):
        for key in ("working-directory", "shell"):
            if key in run_defaults(node):
                bad.append(f"{where} sets defaults.run.{key}, which the live check step would inherit")
    folders = set()
    for i in live:
        step = steps[i]
        run = str(step["run"])
        for key in step:
            if key not in LIVE_STEP_KEYS:
                why = LIVE_STEP_WHY.get(key, "is not one of " + ", ".join(sorted(LIVE_STEP_KEYS)))
                bad.append(f"the live check step sets {key}, which {why}")
        line = " ".join(run.replace("\\\n", " ").split())
        command = LIVE_RUN.fullmatch(line)
        if command is None:
            bad.append(f"the live check step must be exactly `env -u <each credential> python3 -I <checkout folder>/{LIVE_CHECK}` and its options, nothing more: {line}")
        else:
            cleared = command["cleared"].split()[1::2]
            for name in LIVE_CLEARED:
                if name not in cleared:
                    bad.append(f"the live check step does not clear {name} (env -u {name})")
        before = steps[i - 1] if i > 0 else {}
        if not str(before.get("uses", "")).startswith("actions/checkout@"):
            bad.append(f"the live check step does not come directly after the sparse checkout of {LIVE_CHECK}, so a step in between could replace the script")
            continue
        for key in before:
            if key not in CHECKOUT_STEP_KEYS:
                bad.append(f"the checkout before the live check sets {key}, so it could be skipped or fail and leave the folder as an earlier step filled it")
        with_ = before.get("with") or {}
        for key in with_:
            if key not in CHECKOUT_WITH_KEYS:
                bad.append(f"the checkout before the live check sets with: {key}; only " + ", ".join(sorted(CHECKOUT_WITH_KEYS)) + " are allowed")
        if LIVE_CHECK not in str(with_.get("sparse-checkout", "")).split():
            bad.append(f"the checkout before the live check is not a sparse checkout of {LIVE_CHECK}")
        if str(with_.get("ref", "${{ github.sha }}")).strip() != "${{ github.sha }}":
            bad.append(f"the checkout before the live check fetches {with_.get('ref')!r}, not the run's own commit")
        if with_.get("repository"):
            bad.append(f"the checkout before the live check fetches another repository ({with_['repository']})")
        if with_.get("persist-credentials") is not False:
            bad.append("the checkout before the live check leaves its token in the workspace (persist-credentials must be false)")
        folder = own_folder(with_.get("path"))
        if folder is None:
            bad.append(f"the checkout before the live check writes to {with_.get('path') or 'the workspace root'!r}, not a folder of its own")
            continue
        folders.add(folder)
        if command is not None and command["script"] != f"{folder}/{LIVE_CHECK}":
            bad.append(f"the live check step runs {command['script']}, not {folder}/{LIVE_CHECK}, the script the checkout before it fetched")
    # Defence in depth: no step fetches code or sets later steps' environment, and the artifact
    # lands in a folder of its own.
    for i, step in enumerate(steps):
        if i not in live and "run" in step and LIVE_FETCH.search(str(step["run"])):
            bad.append(f"job {DEPLOY!r} fetches code beside the live check script: {str(step['run']).strip().splitlines()[0]}")
        # A local action is a file of the workspace, which the artifact can supply, and it can write
        # $GITHUB_ENV or $GITHUB_PATH out of this check's sight.
        if str(step.get("uses", "")).strip().startswith("./"):
            bad.append(f"job {DEPLOY!r} uses the local action {step['uses']}, which runs workspace code and can set the live check's environment")
        if "run" in step and RUNNER_FILES.search(str(step["run"])):
            bad.append(f"job {DEPLOY!r} writes $GITHUB_ENV or $GITHUB_PATH, which would set the live check's environment or PATH: {str(step['run']).strip().splitlines()[0]}")
        if str(step.get("uses", "")).startswith("actions/download-artifact@"):
            path = (step.get("with") or {}).get("path")
            folder = own_folder(path)
            if folder is None or any(overlaps(folder, f) for f in folders):
                bad.append(f"job {DEPLOY!r} unpacks an artifact into {path or 'the workspace root'!r}, over the live check script; give it a folder of its own")
    return bad


def denylist_failures(workflow, tasks, base="."):
    """The DENYLIST secret may sit only in a job that installs nothing, runs on a fresh
    GitHub-hosted machine, uses no action but checkout and download-artifact, runs only shell
    scripts and holds no OIDC token."""
    bad = []
    if holds_denylist(workflow.get("env") or {}):
        bad.append("the workflow sets DENYLIST for every job; only a job that installs nothing may hold it")
    for name, job in workflow.get("jobs", {}).items():
        if not isinstance(job, dict) or not holds_denylist(job):
            continue
        if job.get("uses"):
            bad.append(f"job {name!r} hands DENYLIST to reusable workflow {job['uses']}, which this check cannot read")
        elif job.get("runs-on") != FRESH_RUNNER:
            bad.append(f"job {name!r} holds DENYLIST but runs on {job.get('runs-on')!r}, not a fresh {FRESH_RUNNER} machine")
        for step in steps_of(job):
            uses = str(step.get("uses", ""))
            if uses and not uses.startswith(SECRET_ACTIONS):
                bad.append(f"job {name!r} holds DENYLIST and uses {uses.split('@')[0]}; only checkout and download-artifact may run beside it")
        if perms(job).get("id-token") == "write" or perms(workflow).get("id-token") == "write":
            bad.append(f"job {name!r} holds DENYLIST and id-token: write")
        for run in runs_of(job):
            if installs(run, tasks) or SECRET_FETCH.search(run):
                bad.append(f"job {name!r} holds DENYLIST and installs or fetches third-party code: {run.strip().splitlines()[0]}")
            for script in foreign_scripts(run, base):
                bad.append(f"job {name!r} holds DENYLIST and runs {script}, whose interpreter line is not bash or sh")
    return bad


def check(workflow, tasks, require_deploy, forbid_deploy=False, base="."):
    bad = []
    jobs = workflow.get("jobs", {})
    if perms(workflow).get("id-token") == "write":
        bad.append("the workflow grants id-token: write to every job; only the deploy job may hold it")
    for name, job in jobs.items():
        if name != DEPLOY and perms(job).get("id-token") == "write":
            bad.append(f"job {name!r} holds id-token: write; only {DEPLOY!r} may")
    deploy = jobs.get(DEPLOY)
    if deploy is not None and forbid_deploy:
        bad.append(f"job {DEPLOY!r} is only allowed in the deploying workflow, not here")
    if deploy is None:
        if require_deploy:
            bad.append(f"no job named {DEPLOY!r}")
    else:
        runner = deploy.get("runs-on")
        if not isinstance(runner, str) or not HOSTED_LABEL.match(runner):
            bad.append(f"job {DEPLOY!r} runs on {runner!r}; it must name a literal GitHub-hosted label such as ubuntu-latest, never a variable, expression or self-hosted label")
        if perms(deploy).get("id-token") != "write":
            bad.append(f"job {DEPLOY!r} does not hold id-token: write, so it cannot assume the role")
        for step in steps_of(deploy):
            uses = str(step.get("uses", ""))
            if uses.startswith("jdx/mise-action") or uses.startswith("actions/setup-"):
                bad.append(f"job {DEPLOY!r} installs a toolchain ({uses.split('@')[0]}) while holding the OIDC token")
        for run in runs_of(deploy):
            if INSTALL.search(run) or re.search(r"\bnpx\b", run):
                bad.append(f"job {DEPLOY!r} runs a package install: {run.strip().splitlines()[0]}")
            if re.search(r"\bs3\s+(rm|rb|mv)\b|\bs3api\s+delete", run):
                bad.append(f"job {DEPLOY!r} deletes from the bucket, which would remove hashed assets: {run.strip().splitlines()[0]}")
            if re.search(r"--delete\b", run) and not SCOPED.search(run):
                bad.append(f"job {DEPLOY!r} syncs with --delete without excluding _astro/*, which would remove hashed assets: {run.strip().splitlines()[0]}")
        if require_deploy or any(LIVE_CHECK in r for r in runs_of(deploy)):
            bad += live_check_failures(deploy, workflow)
        needs = deploy.get("needs", [])
        needs = [needs] if isinstance(needs, str) else needs
        wanted = {str(s.get("with", {}).get("name")) for s in steps_of(deploy) if str(s.get("uses", "")).startswith("actions/download-artifact@")}
        if not wanted:
            bad.append(f"job {DEPLOY!r} does not download the release artifact")
        uploaded = {
            str(s.get("with", {}).get("name"))
            for n in needs
            for s in steps_of(jobs.get(n, {}))
            if str(s.get("uses", "")).startswith("actions/upload-artifact@")
        }
        if wanted and not wanted <= uploaded:
            bad.append(f"job {DEPLOY!r} downloads {sorted(wanted - uploaded)}, which no job it needs uploads")
    for name, job in jobs.items():
        # A job-level `uses:` calls a reusable workflow, which runs with the caller's token scope
        # and secrets; a local ./ workflow is this repository's own reviewed code.
        reusable = job.get("uses")
        # inherit hands the called workflow every secret, DENYLIST included, out of this check's sight.
        if str(job.get("secrets", "")).strip().lower() == "inherit":
            bad.append(f"job {name!r} passes secrets: inherit; name each secret the called workflow needs instead")
        if reusable and not str(reusable).startswith("./") and not SHA.match(str(reusable)):
            bad.append(f"job {name!r} calls reusable workflow {reusable}, not pinned by a full commit SHA")
        for step in steps_of(job):
            uses = step.get("uses")
            if uses and not str(uses).startswith("./") and not SHA.match(str(uses)):
                bad.append(f"job {name!r} uses {uses}, not pinned by a full commit SHA")
    bad += denylist_failures(workflow, tasks, base)
    for n, j in jobs.items():
        for run in runs_of(j):
            if UNTRUSTED.search(run):
                bad.append(f"job {n!r} interpolates PR-author text into a run step; pass it through env instead: {run.strip().splitlines()[0]}")
    commands = [(f"job {n!r}", r) for n, j in jobs.items() for r in runs_of(j)]
    for tname, task in tasks.items():
        run = task.get("run", [])
        commands += [(f"mise task {tname!r}", str(r)) for r in ([run] if isinstance(run, str) else run)]
    for where, cmd in commands:
        for m in NODE_INSTALL.finditer(cmd):
            if "--ignore-scripts" not in m.group(0):
                bad.append(f"{where} installs packages with lifecycle scripts on: {m.group(0).strip()}")
            if re.match(r"npm\s+(install|i|add)\b", m.group(0)):
                bad.append(f"{where} installs outside the lockfile (use npm ci): {m.group(0).strip()}")
    return bad


def main():
    args = sys.argv[1:]
    require_deploy = "--require-deploy" in args
    forbid_deploy = "--forbid-deploy" in args
    args = [a for a in args if a not in ("--require-deploy", "--forbid-deploy")]
    if require_deploy and forbid_deploy:
        sys.exit(__doc__)
    if not args:
        sys.exit(__doc__)
    sys.argv = [sys.argv[0], *args]
    with open(sys.argv[1]) as fh:
        workflow = yaml.safe_load(fh)
    tasks = {}
    # Scripts a job runs are read from the repo root, which is where mise.toml sits.
    base = "."
    if len(sys.argv) > 2:
        with open(sys.argv[2], "rb") as fh:
            tasks = tomllib.load(fh).get("tasks", {})
        base = os.path.dirname(sys.argv[2]) or "."
    bad = check(workflow, tasks, require_deploy, forbid_deploy, base)
    if bad:
        print(f"workflow security failures in {sys.argv[1]}:\n  " + "\n  ".join(bad))
        sys.exit(1)
    print(f"{sys.argv[1]}: only {DEPLOY} holds the OIDC token, actions are pinned, installs are locked, DENYLIST meets no install and runs only on a fresh machine")


main()
