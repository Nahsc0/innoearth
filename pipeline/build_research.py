"""Build the public research snapshot from official APIs and bundled GIS layers."""
import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from shapely import make_valid, union_all
from shapely.geometry import shape

from build_data import area_km2

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "apps/web/data"
if not DATA.is_dir():
    DATA = ROOT / "data"
COUNTRIES = {"NGA": "Nigeria", "GHA": "Ghana", "KEN": "Kenya",
             "SEN": "Senegal", "ZAF": "South Africa", "ETH": "Ethiopia"}
SITES = [("Kaduna", 10.51, 7.43), ("Zaria", 11.08, 7.72), ("Kafanchan", 9.58, 8.29)]
WDI_URL = ("https://api.worldbank.org/v2/country/NGA;GHA;KEN;SEN;ZAF;ETH/"
           "indicator/EG.ELC.ACCS.RU.ZS?date=2015:2025&format=json&per_page=200")
POWER_PARAMETER = "ALLSKY_SFC_SW_DWN"


def fetch(url):
    request = Request(url, headers={"User-Agent": "InnoEarthAI/1.0 (research; admin@innohealthafrica.org)"})
    with urlopen(request, timeout=35) as response:
        raw = response.read(2_000_001)
    if len(raw) > 2_000_000:
        raise ValueError("Unexpected provider response size")
    return json.loads(raw), hashlib.sha256(raw).hexdigest()


def layer(name):
    path = DATA / name
    raw = path.read_bytes()
    features = json.loads(raw)["features"]
    return union_all([make_valid(shape(f["geometry"])) for f in features]), hashlib.sha256(raw).hexdigest()


def benchmark():
    aoi, aoi_hash = layer("kaduna.geojson")
    sep, sep_hash = layer("september.geojson")
    oct_, oct_hash = layer("october.geojson")
    predicted = sep.intersection(aoi)
    reference = oct_.intersection(aoi)
    tp = area_km2(predicted.intersection(reference))
    fp = area_km2(predicted.difference(reference))
    fn = area_km2(reference.difference(predicted))
    scores = {"iou": tp / (tp + fp + fn), "precision": tp / (tp + fp),
              "recall": tp / (tp + fn), "f1": 2 * tp / (2 * tp + fp + fn)}
    return {"id": "kaduna-water-persistence-v1", "predictionPeriod": "2022-09-01/2022-09-30",
            "referencePeriod": "2022-10-01/2022-10-25",
            "areaKm2": {k: round(v, 3) for k, v in {"tp": tp, "fp": fp, "fn": fn}.items()},
            "metrics": {k: round(v, 6) for k, v in scores.items()},
            "sha256": {"kaduna.geojson": aoi_hash, "september.geojson": sep_hash, "october.geojson": oct_hash},
            "method": "September mapped water persisted unchanged into October. Compare with October mapped water using WGS84 geodesic polygon areas.",
            "limitations": "Single event comparison to a later product from the same source. Cloud and coverage differences can affect both maps. This is a persistence benchmark, not independent ground truth or operational validation."}


def electricity():
    body, checksum = fetch(WDI_URL)
    rows = []
    for code, name in COUNTRIES.items():
        observations = [{"year": int(r["date"]), "accessPct": float(r["value"])}
                        for r in body[1] if r["countryiso3code"] == code
                        and r["value"] is not None and 0 <= float(r["value"]) <= 100]
        rows.append({"country": name, "code": code, "series": sorted(observations, key=lambda x: x["year"])})
    if not all(row["series"] for row in rows):
        raise ValueError("Missing World Bank series")
    return {"indicator": "EG.ELC.ACCS.RU.ZS", "source": WDI_URL,
            "license": "World Bank Open Data terms (CC BY 4.0 unless indicated otherwise)",
            "sha256": checksum, "countries": rows}


def solar():
    rows = []
    for name, lat, lon in SITES:
        url = "https://power.larc.nasa.gov/api/temporal/climatology/point?" + urlencode({
            "parameters": POWER_PARAMETER, "community": "RE", "latitude": lat, "longitude": lon, "format": "JSON",
        })
        data, checksum = fetch(url)
        values = data["properties"]["parameter"][POWER_PARAMETER]
        months = [values[key] for key in ("JAN", "FEB", "MAR", "APR", "MAY", "JUN",
                                         "JUL", "AUG", "SEP", "OCT", "NOV", "DEC")]
        units = data["parameters"][POWER_PARAMETER]["units"]
        if units != "kW-hr/m^2/day":
            raise ValueError(f"Unexpected NASA POWER unit: {units}")
        if any(not isinstance(v, (float, int)) or not 0 < v < 20 for v in months):
            raise ValueError(f"Invalid NASA POWER climatology for {name}")
        rows.append({"site": name, "coordinates": [lon, lat], "source": url, "sha256": checksum,
                     "units": units, "months": months,
                     "product": data["header"]["title"], "sourceCoverage": data["header"].get("sources", [])})
    return rows


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reuse-providers", action="store_true", help="Rebuild GIS metrics using the last API snapshot")
    args = parser.parse_args()
    target = DATA / "research.json"
    if args.reuse_providers:
        previous = json.loads(target.read_text(encoding="utf-8"))
        providers = {k: previous[k] for k in ("electricity", "solar", "providerRetrievedAt")}
    else:
        providers = {"electricity": electricity(), "solar": solar(),
                     "providerRetrievedAt": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    snapshot = {"schemaVersion": 1, **providers, "benchmark": benchmark()}
    tmp = target.with_suffix(".tmp")
    tmp.write_text(json.dumps(snapshot, indent=2) + "\n", encoding="utf-8")
    tmp.replace(target)


if __name__ == "__main__":
    main()

