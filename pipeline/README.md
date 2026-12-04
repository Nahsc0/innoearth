# Research snapshot pipeline

Install the geospatial dependencies with python -m pip install -r pipeline/requirements.txt.
From this repository root run python pipeline/build_research.py to refresh the World Bank and NASA POWER inputs and recompute the bundled Kaduna baseline. Add --reuse-providers to recompute the benchmark with the last downloaded API snapshot. The public output is data/research.json. Field reports are held separately by the research coordinator.
