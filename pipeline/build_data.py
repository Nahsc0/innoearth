"""Clip the pinned UNOSAT event to GRID3 Kaduna LGAs and derive geodesic areas."""
import hashlib
import io
import json
from pathlib import Path
from zipfile import ZipFile

import shapefile
from pyproj import CRS, Geod
from shapely import make_valid, union_all
from shapely.geometry import mapping, shape
from shapely.geometry.polygon import orient

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "apps/web/data"
CACHE = ROOT / ".cache"
NAMES = {
    "Birnin Gwari", "Chikun", "Giwa", "Igabi", "Ikara", "Jaba", "Jema'A",
    "Kachia", "Kaduna North", "Kaduna South", "Kagarko", "Kajuru", "Kaura",
    "Kauru", "Kubau", "Kudan", "Lere", "Makarfi", "Sabon Gari", "Sanga",
    "Soba", "Zangon Kataf", "Zaria",
}
EVENT = "VIIRS_20221001_20221025_MaximumFloodWaterExtent_Nigeria"
BASELINE = "VIIRS_20220901_20220930_MaximumFloodWaterExtent_Nigeria"
GEOD = Geod(ellps="WGS84")


def polygons(geometry):
    if geometry.is_empty:
        return
    if geometry.geom_type == "Polygon":
        yield orient(geometry)
    elif hasattr(geometry, "geoms"):
        for part in geometry.geoms:
            yield from polygons(part)


def area_km2(geometry):
    return sum(abs(GEOD.geometry_area_perimeter(part)[0])
               for part in polygons(geometry)) / 1_000_000


def write_json(name, data):
    (DATA / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def read_water(archive, basename, aoi):
    stem = f"FL20221019NGA_SHP/{basename}"
    crs = CRS.from_wkt(archive.read(stem + ".prj").decode())
    horizontal = crs.sub_crs_list[0] if crs.is_compound else crs
    if not horizontal.equals(CRS.from_epsg(4326), ignore_axis_order=True):
        raise ValueError(f"Unexpected source CRS: {crs}")
    with shapefile.Reader(shp=io.BytesIO(archive.read(stem + ".shp"))) as reader:
        clipped = []
        for record in reader.iterShapes():
            west, south, east, north = record.bbox
            x1, y1, x2, y2 = aoi.bounds
            if west > x2 or east < x1 or south > y2 or north < y1:
                continue
            intersection = make_valid(shape(record.__geo_interface__)).intersection(aoi)
            clipped.extend(polygons(intersection))
    return union_all(clipped)


def main():
    source = CACHE / "source-ADM2.json"
    archive_path = CACHE / "unosat.zip"
    boundaries = json.loads(source.read_text(encoding="utf-8-sig"))
    selected = [f for f in boundaries["features"] if f["properties"]["shapeName"] in NAMES]
    if len(selected) != len(NAMES) or {f["properties"]["shapeName"] for f in selected} != NAMES:
        raise ValueError("Expected exactly 23 uniquely named Kaduna LGAs")
    geometries = {f["properties"]["shapeName"]: make_valid(shape(f["geometry"])) for f in selected}
    aoi = union_all(list(geometries.values()))
    if not (6 < aoi.bounds[0] < aoi.bounds[2] < 10 and 8 < aoi.bounds[1] < aoi.bounds[3] < 12):
        raise ValueError("Unexpected Kaduna extent")
    write_json("kaduna.geojson", {"type": "FeatureCollection", "features": selected})
    registry = {
        "boundary": {
            "provider": "GRID3 via geoBoundaries",
            "license": "CC BY 4.0",
            "metadata": json.loads((DATA / "source-ADM2.metadata.json").read_text(encoding="utf-8-sig")),
            "sha256": hashlib.sha256(source.read_bytes()).hexdigest(),
            "processing": "Select 23 named Kaduna LGAs from simplified ADM2 snapshot",
        },
        "flood": {
            "provider": "UNITAR / UNOSAT",
            "license": "CC BY-SA (version unspecified in HDX metadata)",
            "source": "https://data.humdata.org/dataset/satellite-detected-water-extents-between-1-and-25-october-2022-over-nigeria",
            "archive": "https://unosat.org/static/unosat_filesystem/3427/FL20221019NGA_SHP.zip",
            "sha256": hashlib.sha256(archive_path.read_bytes()).hexdigest(),
            "processing": "Make valid; clip to union of simplified GRID3 Kaduna LGAs; dissolve overlaps; use WGS84 ellipsoidal area",
            "periods": {},
        },
    }
    with ZipFile(archive_path) as archive:
        for name, basename, start, end in [
            ("october", EVENT, "2022-10-01", "2022-10-25"),
            ("september", BASELINE, "2022-09-01", "2022-09-30"),
        ]:
            water = read_water(archive, basename, aoi)
            write_json(f"{name}.geojson", {"type": "FeatureCollection", "features": [
                {"type": "Feature", "geometry": mapping(part), "properties": {"start": start, "end": end}}
                for part in polygons(water)
            ]})
            registry["flood"]["periods"][name] = {
                "start": start, "end": end, "layer": basename,
                "stateKm2": round(area_km2(water), 3),
                "lgaKm2": {key: round(area_km2(water.intersection(geometry)), 3)
                           for key, geometry in sorted(geometries.items())},
            }
    write_json("registry.json", registry)


if __name__ == "__main__":
    main()

