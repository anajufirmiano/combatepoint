import os
import subprocess
import sys
from pathlib import Path


def test_seed_dev_imports_app_when_run_as_file():
    """Rodando como arquivo (python scripts/seed_dev.py, sem -m e sem PYTHONPATH) acha o pacote app."""
    scripts = Path(__file__).resolve().parent.parent / "scripts"
    code = (
        "import importlib.util, sys\n"
        "spec = importlib.util.spec_from_file_location('s', sys.argv[1])\n"
        "spec.loader.exec_module(importlib.util.module_from_spec(spec))\n"
    )
    env = {k: v for k, v in os.environ.items() if k != "PYTHONPATH"}
    r = subprocess.run(
        [sys.executable, "-c", code, str(scripts / "seed_dev.py")],
        cwd=scripts,
        env=env,
        capture_output=True,
        text=True,
    )
    assert r.returncode == 0, r.stderr
