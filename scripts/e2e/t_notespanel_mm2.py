# Target only the missing notespanel verification at the confirmed 1024 x 800
# vault, without changing any vault's saved window bounds or zoom.
import os
import subprocess

env = dict(os.environ, MM_VAULT="mm-test-2",
           MM_VAULT_DIR="/Users/jackwei/data/obsidian-projects/gogoga/e2e/vaults/mm-test-2")
print("DIAG targeted t_notespanel in mm-test-2", flush=True)
subprocess.run(["zsh", "runset.sh", "t_notespanel"], env=env, check=True)
