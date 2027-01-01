"""Recover the fixed worker bytes from the checked private assignment move."""

from hashlib import sha256
from pathlib import Path


MUTANT = Path(__file__).resolve().parents[1] / (
    "observation-certificates/python-vertical-slice/py/ocr-private-mutation.py.txt"
)
MUTANT_SHA = "52025f3b202849bd0d7d365d7d003d1436e21f7b58ac75e38e1cf18b81e683e6"
ORIGINAL_SHA = "1492e0f415dc977ef28771db1495cd5cf421e64ad049834247ff4516410fd329"


def original() -> bytes:
    mutant = MUTANT.read_bytes()
    if sha256(mutant).hexdigest() != MUTANT_SHA:
        raise ValueError("MUTATION_SOURCE_PIN")
    assignment = b"    OCR_MODEL_IDENTITY = identity\n"
    before_import = assignment + b"    from paddleocr import PaddleOCR\n"
    before_return = b"        )\n    return OCR_ENGINE\n"
    if any(mutant.count(span) != 1 for span in (assignment, before_import, before_return)):
        raise ValueError("MUTATION_INVERSE_AMBIGUOUS")
    restored = mutant.replace(before_import, before_import[len(assignment):], 1).replace(
        before_return, b"        )\n" + assignment + b"    return OCR_ENGINE\n", 1
    )
    if sha256(restored).hexdigest() != ORIGINAL_SHA:
        raise ValueError("ORIGINAL_SOURCE_PIN")
    return restored
