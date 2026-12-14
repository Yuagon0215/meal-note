"""Run the offline CLI from Python 3 using only the standard library."""

import json
from pathlib import Path
import subprocess

cli = Path(__file__).resolve().parents[1] / "scripts" / "food.ts"
output = subprocess.check_output(["node", str(cli), "ごはん", "150"], encoding="utf-8")
matches = json.loads(output)
rice = next((food for food in matches if food["sourceCode"] == "01088"), None)
if rice is None:
    raise SystemExit("Cooked rice (01088) missing from search results.")

print(rice["displayName"], rice["grams"], "g", rice["nutrition"]["calories"], "kcal")
