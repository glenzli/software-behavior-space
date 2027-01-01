"""Read only the two reviewed Git objects, with no partial clone downloads."""
from hashlib import sha256
import os
from pathlib import Path
import subprocess

ORIGINS = {
    "storybook": ("storybook-co-editor", "9e3353d39418f1577248dfe74d986099ebd4e16f",
                  "app/src/components/studio/useIllustrationQueue.ts",
                  "c9d93aa7c5fb32ca10fa59034d977f6964ad77ceee0ac772d58ddc5994fa1e50"),
    "ocr": ("infer-runtime", "3eaf67c5d98d8f9789ee86cf90e200fe5d1a2911", "workers/ocr_worker.py",
            "1492e0f415dc977ef28771db1495cd5cf421e64ad049834247ff4516410fd329"),
}


def read(case):
    repo, revision, path, checksum = ORIGINS[case]
    root = Path(os.environ.get("SBS_REPO_ROOT", Path(__file__).resolve().parents[3]))
    if not root.is_absolute():
        raise ValueError("INVALID_REPO_ROOT")
    env = {**os.environ, "GIT_NO_REPLACE_OBJECTS": "1", "GIT_NO_LAZY_FETCH": "1",
           "GIT_OPTIONAL_LOCKS": "0", "GIT_TERMINAL_PROMPT": "0"}
    try:
        raw = subprocess.run(
            ["git", "--no-replace-objects", "-C", str(root / repo), "cat-file", "blob", revision + ":" + path],
            env=env, capture_output=True, check=True, timeout=5,
        ).stdout
    except (OSError, subprocess.SubprocessError) as error:
        raise ValueError("ORIGINAL_UNAVAILABLE") from error
    if sha256(raw).hexdigest() != checksum:
        raise ValueError("ORIGINAL_DIGEST")
    return raw
