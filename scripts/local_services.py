"""Local launcher for the original JansunwAI stack."""

import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import socket
import subprocess
import sys
import time
from urllib.error import URLError
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
RUN = ROOT / ".local-run"
STATE = RUN / "session.json"
SCRIPT = Path(__file__).resolve()
SPAM_PYTHON = ROOT / ".venv" / "spam" / "bin" / "python"
SERVICES = {
    "backend": (5050, "/health"),
    "spam": (8000, "/openapi.json"),
    "citizen": (5173, "/"),
    "admin": (5174, "/"),
}


def prepare_settings():
    local = ROOT / ".env.local"
    if not local.is_file():
        raise RuntimeError("Copy .env.example to .env.local and add your MongoDB connection string.")
    content = local.read_text()
    if not re.search(r"^\s*(?:export\s+)?MONGO_URI\s*=\s*[^\s#]", content, re.M):
        raise RuntimeError("Add MONGO_URI to .env.local before starting.")
    assignment = re.compile(r"^\s*(?:export\s+)?JWT_SECRET[ \t]*=[ \t]*([^\r\n]*)", re.M)
    existing = assignment.search(content)
    if not existing or not existing[1].split("#", 1)[0].strip().strip("'\""):
        value = f"JWT_SECRET={secrets.token_urlsafe(48)}"
        updated = assignment.sub(value, content, count=1) if existing else content.rstrip("\r\n") + "\n" + value + "\n"
        local.chmod(0o600)
        local.write_text(updated)
        print("Created a local JWT signing secret.", flush=True)


def install(name, folder, command, stamp_parts, executable):
    fingerprint = hashlib.sha256(b"\x00".join(stamp_parts)).hexdigest()
    stamp = RUN / f"{name}.dependencies"
    if executable.exists() and stamp.is_file() and stamp.read_text() == fingerprint:
        return
    log_path = RUN / f"{name}-install.log"
    print(f"Installing {name} dependencies…", flush=True)
    with log_path.open("w") as log:
        result = subprocess.run(command, cwd=folder, stdout=log, stderr=subprocess.STDOUT)
    if result.returncode:
        raise RuntimeError(f"Could not install {name} dependencies. See {log_path}.")
    stamp.write_text(fingerprint)


def prepare_dependencies():
    if any(shutil.which(cmd) is None for cmd in ("node", "npm")):
        raise RuntimeError("Install Node.js 22 and npm, then try again.")
    node_version = subprocess.check_output(["node", "--version"]).strip()
    if int(node_version.decode().removeprefix("v").split(".", 1)[0]) < 22:
        raise RuntimeError("Use Node.js 22 or newer for the local launcher.")
    for folder_name, flags in (("backend", ["--legacy-peer-deps"]), ("client", []), ("admin", [])):
        folder = ROOT / folder_name
        executable = folder / "node_modules" / ("express" if folder_name == "backend" else ".bin/vite")
        install(folder_name, folder, ["npm", "ci", "--no-audit", "--no-fund", *flags],
                [(folder / "package-lock.json").read_bytes(), node_version], executable)
    if not SPAM_PYTHON.exists():
        subprocess.run([sys.executable, "-m", "venv", str(SPAM_PYTHON.parents[1])], check=True)
    requirements = ROOT / "scripts" / "requirements-local.txt"
    # Fingerprint the venv's own interpreter, not whichever python3 runs this launcher.
    venv_config = SPAM_PYTHON.parents[1] / "pyvenv.cfg"
    install("spam", ROOT, [str(SPAM_PYTHON), "-m", "pip", "install", "--disable-pip-version-check", "-r", str(requirements)],
            [requirements.read_bytes(), venv_config.read_bytes()], SPAM_PYTHON)


def read_state():
    try:
        return json.loads(STATE.read_text())
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def supervisor_is_running(state):
    pid, token = state.get("pid"), state.get("token")
    if not isinstance(pid, int) or pid < 2 or not isinstance(token, str) or not token:
        return False
    result = subprocess.run(["ps", "-ww", "-p", str(pid), "-o", "command="], capture_output=True, text=True)
    return result.returncode == 0 and f"{SCRIPT} serve {token}" in result.stdout


def listening_pids(port):
    result = subprocess.run(["lsof", "-nP", "-t", f"-iTCP:{port}", "-sTCP:LISTEN"], capture_output=True, text=True)
    return {int(pid) for pid in result.stdout.split()}


def describe(pid):
    command = subprocess.run(["ps", "-ww", "-p", str(pid), "-o", "command="],
                             capture_output=True, text=True).stdout.strip()
    cwd_out = subprocess.run(["lsof", "-a", "-p", str(pid), "-d", "cwd", "-Fn"],
                             capture_output=True, text=True).stdout
    cwd = next((line[1:] for line in cwd_out.splitlines() if line.startswith("n")), "")
    return command, cwd


def belongs_to_project(command, cwd):
    root = str(ROOT)
    return cwd == root or cwd.startswith(root + os.sep) or root in command


def alive(pid):
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def terminate(pids):
    for pid in pids:
        try:
            os.kill(pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline and any(alive(pid) for pid in pids):
        time.sleep(0.1)
    for pid in pids:
        if alive(pid):
            try:
                os.kill(pid, signal.SIGKILL)
            except ProcessLookupError:
                pass


def free_ports(strict):
    """Stop leftover JansunwAI processes on the service ports (e.g. a manual `npm run dev`)."""
    stray, foreign = set(), []
    for name, (port, _) in SERVICES.items():
        for pid in listening_pids(port):
            command, cwd = describe(pid)
            if belongs_to_project(command, cwd):
                stray.add(pid)
            else:
                foreign.append(f"Port {port} ({name}) is used by another program: PID {pid} {command[:100]}")
    if stray:
        print(f"Stopping {len(stray)} leftover JansunwAI process(es) on the service ports.", flush=True)
        terminate(stray)
    if foreign:
        message = "\n".join(foreign)
        if strict:
            raise RuntimeError(message + "\nClose it and try again.")
        print(message, flush=True)


def check_ports():
    for name, (port, _) in SERVICES.items():
        with socket.socket() as listener:
            listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                listener.bind(("127.0.0.1", port))
            except OSError as error:
                raise RuntimeError(f"Port {port} is in use ({name}). Close the other service before starting.") from error


def ready():
    for port, path in SERVICES.values():
        try:
            with urlopen(f"http://127.0.0.1:{port}{path}", timeout=0.9) as response:
                if response.status != 200:
                    return False
        except (URLError, TimeoutError):
            return False
    return True


def print_urls():
    print("Citizen app  http://localhost:5173")
    print("Admin app    http://localhost:5174")
    print(f"Local logs   {RUN}")


def start():
    if supervisor_is_running(read_state()):
        print("JansunwAI is already running; restarting it.", flush=True)
    stop(quiet=True)
    free_ports(strict=True)
    check_ports()
    prepare_settings()
    prepare_dependencies()
    token = secrets.token_hex(16)
    with (RUN / "supervisor.log").open("w") as log:
        child = subprocess.Popen(
            [sys.executable, str(SCRIPT), "serve", token], cwd=ROOT,
            stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, start_new_session=True,
        )
    STATE.write_text(json.dumps({"pid": child.pid, "token": token}))
    print("Starting backend, spam checker, citizen app and admin app…", flush=True)
    try:
        deadline = time.monotonic() + 120
        while child.poll() is None and time.monotonic() < deadline:
            if ready():
                print("JansunwAI is running.")
                print_urls()
                return
            time.sleep(0.3)
        raise RuntimeError(f"JansunwAI did not start. Check the service logs in {RUN}.")
    except (RuntimeError, KeyboardInterrupt):
        stop(quiet=True)
        raise


def stop(quiet=False):
    state = read_state()
    was_running = supervisor_is_running(state)
    if was_running:
        os.kill(state["pid"], signal.SIGTERM)
        deadline = time.monotonic() + 12
        while supervisor_is_running(state) and time.monotonic() < deadline:
            time.sleep(0.2)
        if supervisor_is_running(state):
            os.kill(state["pid"], signal.SIGKILL)
    STATE.unlink(missing_ok=True)
    if not quiet:
        free_ports(strict=False)
        print("JansunwAI stopped." if was_running else "JansunwAI is stopped.")


def service_commands():
    node = shutil.which("node")
    return {
        "backend": (ROOT / "backend", [node, str(ROOT / "backend" / "server.js")],
                    {"HOST": "127.0.0.1", "PORT": str(SERVICES["backend"][0])}),
        "spam": (ROOT / "scripts", [str(SPAM_PYTHON), str(ROOT / "scripts" / "main.py")],
                 {"OPENBLAS_NUM_THREADS": "1", "OMP_NUM_THREADS": "1"}),
        **{
            service: (ROOT / folder, [node, str(ROOT / folder / "node_modules" / "vite" / "bin" / "vite.js"),
                                      "--host", "127.0.0.1", "--port", str(SERVICES[service][0]), "--strictPort"], {})
            for service, folder in (("citizen", "client"), ("admin", "admin"))
        },
    }


def finish_children(children):
    # Each service owns its process group, including subprocesses such as esbuild.
    for child in children.values():
        try:
            os.killpg(child.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
    deadline = time.monotonic() + 4
    while time.monotonic() < deadline and any(child.poll() is None for child in children.values()):
        time.sleep(0.1)
    for child in children.values():
        try:
            os.killpg(child.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        child.wait()


def serve():
    stopping = False

    def request_stop(_signal, _frame):
        nonlocal stopping
        stopping = True

    signal.signal(signal.SIGTERM, request_stop)
    signal.signal(signal.SIGINT, request_stop)
    commands = service_commands()
    children, crashes = {}, {name: [] for name in commands}

    def launch(name, mode):
        cwd, command, env = commands[name]
        with (RUN / f"{name}.log").open(mode) as log:
            children[name] = subprocess.Popen(command, cwd=cwd, env={**os.environ, **env},
                                              stdout=log, stderr=subprocess.STDOUT, start_new_session=True)

    try:
        for name in commands:
            if stopping:
                break
            launch(name, "w")
        while not stopping:
            for name, child in list(children.items()):
                if child.poll() is None:
                    continue
                # A crash (e.g. a MongoDB blip) restarts that service; repeated crashes stop the stack.
                now = time.monotonic()
                crashes[name] = [t for t in crashes[name] if now - t < 120] + [now]
                if len(crashes[name]) > 5:
                    raise RuntimeError(f"{name} keeps exiting (status {child.returncode}). See {name}.log.")
                print(f"{name} exited with status {child.returncode}; restarting.", flush=True)
                try:
                    os.killpg(child.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                time.sleep(2)
                if not stopping:
                    launch(name, "a")
            time.sleep(0.2)
    finally:
        finish_children(children)


def main():
    os.umask(0o077)
    RUN.mkdir(mode=0o700, exist_ok=True)
    action = sys.argv[1]
    if action == "serve":
        serve()
        return
    with (RUN / "lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        {"start": start, "stop": stop}[action]()


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, OSError, subprocess.CalledProcessError) as error:
        print(error, file=sys.stderr)
        sys.exit(1)
    except KeyboardInterrupt:
        sys.exit(130)
