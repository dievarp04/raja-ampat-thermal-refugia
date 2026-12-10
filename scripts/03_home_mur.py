"""Export the actual monthly MUR SST grids for the home-page explorer. Run from project root."""
from pathlib import Path
import json
import numpy as np
import xarray as xr
out={}
for year in (2016,2024):
    with xr.open_dataset(f'data/raw/nasa_mur/nasa_mur_sst_1km_{year}.nc') as ds:
        a=ds.sst.values.astype(float).round(3)
        out[str(year)]={'lat':ds.latitude.values.astype(float).round(5).tolist(),
                        'lon':ds.longitude.values.astype(float).round(5).tolist(),
                        'a':np.where(np.isfinite(a),a,None).tolist()}
Path('dashboard/home_mur.js').write_text('window.HOME_MUR='+json.dumps(out,separators=(',',':'),allow_nan=False)+';',encoding='utf-8')
