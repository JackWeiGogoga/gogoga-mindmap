# Keep the target vaults isolated: the outer vm.sh run has only this group,
# while its standard six-lane setup copies the FROM build into both vaults.
import os
import subprocess

for vault, groups in [
    ("mm-test-2", ["t_notespanel", "t_toolbarhide", "t_toolbardrag", "t_tbconflict",
                   "t_inset", "t_tbinset", "t_barwhen"]),
    ("mm-test-5", ["t_sideinset"]),
]:
    env = dict(os.environ, MM_VAULT=vault,
               MM_VAULT_DIR="/Users/jackwei/data/obsidian-projects/gogoga/e2e/vaults/"+vault)
    print("DIAG target", vault, groups, flush=True)
    process = subprocess.Popen(["zsh", "runset.sh", *groups], env=env,
                               stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    for line in process.stdout:
        # The outer runset filters out ordinary headers; retain each inner
        # group label so every RESULT can be attributed to its actual group.
        print(("DIAG "+vault+" "+line) if line.startswith("=====") else line,
              end="", flush=True)
    if process.wait():
        raise RuntimeError("targeted runset failed: "+vault)
