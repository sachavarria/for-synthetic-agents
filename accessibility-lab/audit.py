"""Validate CAL-001 equivalence and measure bytes (Python 3, stdlib only)."""
from pathlib import Path
import csv, json, re
from html.parser import HTMLParser

ROOT = Path(__file__).resolve().parents[1] / "dist" / "accessibility" / "001"
FIELDS = ("id", "resource", "zone", "units")

def normalize(rows):
    return [{**r, "units": int(r["units"])} for r in rows]

def text_rows(path):
    return normalize([dict(zip(FIELDS, m)) for m in re.findall(
        r"^([A-H]): (\w+), (\w+), (\d+) units\.$",
        path.read_text(encoding="utf-8"), re.M)])

class Table(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows, self.row, self.cell = [], [], None
    def handle_starttag(self, tag, attrs):
        if tag == "tr": self.row = []
        if tag == "td": self.cell = ""
    def handle_data(self, data):
        if self.cell is not None: self.cell += data
    def handle_endtag(self, tag):
        if tag == "td":
            self.row.append(self.cell)
            self.cell = None
        if tag == "tr" and self.row:
            self.rows.append(dict(zip(FIELDS, self.row)))

reference = json.loads((ROOT / "data.json").read_text(encoding="utf-8"))
with (ROOT / "data.csv").open(encoding="utf-8", newline="") as f:
    csv_rows = normalize(list(csv.DictReader(f)))
table = Table()
table.feed((ROOT / "data.html").read_text(encoding="utf-8"))
variants = {"CSV": csv_rows, "HTML": normalize(table.rows),
            "text": text_rows(ROOT / "data.txt"),
            "fragments": text_rows(ROOT / "part-1.txt") + text_rows(ROOT / "part-2.txt")}
assert len(reference) == 8 and len({r["id"] for r in reference}) == 8
for name, rows in variants.items():
    assert rows == reference, f"Semantic mismatch: {name}"
print("PASS: all representations contain the same eight ordered records.")
for p in sorted(ROOT.iterdir()):
    if p.is_file(): print(f"{p.name:15} {p.stat().st_size:6} bytes")
print("Fragments combined:", sum((ROOT / f"part-{i}.txt").stat().st_size for i in (1, 2)), "bytes")
print("Raw bytes are not tokens, inference costs, or model-performance results.")
