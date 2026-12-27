"""The Windows installer (vlab/install.ps1) downloads into a staging folder and then mirrors chosen top-level folders into
the app. Every folder it downloads must be among those it copies — 第 212 轮 the robot labs' factory/digital files were
downloaded and then thrown away with the staging folder, and the lab server answered 500 on the Windows install test."""
import re
from pathlib import Path

PS1 = Path(__file__).resolve().parents[1] / "install.ps1"


def test_every_downloaded_folder_is_copied_into_the_app():
    s = PS1.read_text(encoding="utf-8-sig")
    fetched = {m.split("/")[0] for m in re.findall(r'Get-(?:File|Dir) "([^"$]+)', s)}
    fetched |= {m.split("/")[0] for m in re.findall(r'Get-File "([a-z_]+)/[^"]*\$f"', s)}
    copied = set(re.findall(r'"(\w+)"', re.search(r"foreach \(\$part in @\(([^)]*)\)\)", s).group(1)))
    assert fetched and fetched <= copied, f"downloaded but not copied: {fetched - copied}"
