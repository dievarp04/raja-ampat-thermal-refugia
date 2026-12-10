"""Native-grid monthly temperature advection and transect data. Run from any directory."""
from pathlib import Path
from scipy.io import netcdf_file
import json, csv
import numpy as np
import h5py
import rasterio
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'analysis_actual'; OUT.mkdir(exist_ok=True)
TABLE=ROOT/'outputs/tables'
def read(f,k):
 d=f[k]; a=d[:].astype(float); fill=d.attrs.get('_FillValue',None)
 if fill is not None: a[a==float(np.asarray(fill).flat[0])]=np.nan
 return a*float(np.asarray(d.attrs.get('scale_factor',1)).flat[0])+float(np.asarray(d.attrs.get('add_offset',0)).flat[0])
def clean(a):
 a=np.asarray(a); return np.where(np.isfinite(a),np.round(a,6),None).tolist()
def derivative(a,coord,axis):
 # centered only when both neighbors and center are wet; no bridging land
 b=np.moveaxis(a,axis,-1); r=np.full_like(b,np.nan); r[...,1:-1]=(b[...,2:]-b[...,:-2])/(coord[2:]-coord[:-2]); r[~np.isfinite(b)]=np.nan; return np.moveaxis(r,-1,axis)
D={'years':{}}; rows=[]
for y in (2016,2024):
 with h5py.File(ROOT/f'data/raw/cmems_glorys/cmems_glorys_3d_full_{y}.nc') as f:
  lat,lon,z=[read(f,k) for k in ('latitude','longitude','depth')]; dates=np.datetime64('1950-01-01')+f['time'][:].astype('timedelta64[h]'); T,S,U,V=[read(f,k) for k in ('thetao','so','uo','vo')]
 assert len(dates)==12 and all(str(t).startswith(str(y)) for t in dates)
 x=np.deg2rad(lon)*6371000; yy=np.deg2rad(lat)*6371000
 dx=derivative(T,x,-1)/np.cos(np.deg2rad(lat))[None,None,:,None]; dy=derivative(T,yy,-2)
 A=-(U*dx+V*dy)*86400
 speed=np.hypot(U,V)
 D['years'][str(y)]={'dates':[str(t)[:10] for t in dates],'z':clean(z),'lat':clean(lat),'lon':clean(lon),'T':clean(T),'S':clean(S),'U':clean(U),'V':clean(V),'speed':clean(speed),'A':clean(A)}
 for m in range(12):
  a=A[m,0]; valid=np.isfinite(a); vals=a[valid]; rows.append([y,m+1,z[0],valid.sum(),np.mean(vals),np.median(vals),np.mean(vals>0)*100,np.min(vals),np.max(vals)])
with open(TABLE/'04_adveksi_bulanan_native.csv','w',newline='') as f:
 w=csv.writer(f);w.writerow(['year','month','depth_m','valid_cells','mean_C_day','median_C_day','positive_pct','min_C_day','max_C_day']);w.writerows(rows)
D['summary']=[dict(zip(['year','month','depth','n','mean','median','positive','min','max'],map(float,r))) for r in rows]
with rasterio.open(ROOT/'data/raw/batimetri/croprajaampat.tif') as r:
 a=r.read(1,masked=True).astype(float).filled(np.nan); tr=r.transform
 D['bath']={'h':clean(np.where(np.isfinite(a),np.maximum(-a,0),np.nan)),'x0':tr.c,'y0':tr.f,'dx':tr.a,'dy':tr.e,'nx':r.width,'ny':r.height}
with h5py.File(next((ROOT/'data/raw/tpxo10').glob('*.nc'))) as f:
 h,ur,um=[read(f,k) for k in ('hz','U_rms3','U_max')]; mask=(h>0)&(ur>0)&(um>0)&np.isfinite(ur)&np.isfinite(um)
 with np.errstate(divide='ignore',invalid='ignore'): sr=np.where(mask,np.log10(h/ur**3),np.nan); sm=np.where(mask,np.log10(h/um**3),np.nan)
 D['sh']={'lat':clean(read(f,'lat')),'lon':clean(read(f,'lon')),'eff':clean(sr),'max':clean(sm),'n':int(mask.sum())}
 with open(TABLE/'05_sensitivitas_SH.csv','w',newline='') as g:
  w=csv.writer(g);w.writerow(['threshold_log10','valid_cells','eff_cells','max_cells']);
  for t in [2,2.3,2.7,3]:w.writerow([t,mask.sum(),np.sum(sr<t),np.sum(sm<t)])
# Daily DHW stays on its native grid and uses only available dates.
D['daily']={}
for y in (2016,2024):
 p=next((ROOT/'data/raw/crw_dhw').glob(f'*{y}*'))
 if h5py.is_hdf5(p):
  with h5py.File(p) as f:
   lat,lon,a=[read(f,k) for k in ('latitude','longitude','CRW_DHW')]; dates=np.datetime64('1981-01-01')+f['time'][:].astype('timedelta64[s]')
 else:
  with netcdf_file(p,mmap=False) as f:
   lat,lon,a=[f.variables[k].data.astype(float).copy() for k in ('latitude','longitude','CRW_DHW')]; dates=np.datetime64('1970-01-01')+f.variables['time'].data.astype('timedelta64[s]');a[a<0]=np.nan
 a[(a<0)|(a>100)]=np.nan
 D['daily'][str(y)]={'lat':clean(lat),'lon':clean(lon),'dates':[str(t)[:10] for t in dates],'a':clean(a)}
 assert all(str(t).startswith(str(y)) for t in dates)
# Zone sensitivity uses exactly the legacy derived grid and declared zone bounds.
g=json.loads((ROOT/'dashboard/data/json/grids.json').read_text()); shape=(g['ny'],g['nx']); grid=lambda k:np.array(g[k],dtype=float).reshape(shape)
sh,ga,d16,d24=map(grid,['sh_max','gamma_m2','dhw_max_16','dhw_max_24']); LON,LAT=np.meshgrid(g['lon'],g['lat'])
sm=np.clip((4.5-sh)/3.5,0,1); sg=np.clip(ga/4,0,1); sd=np.clip(1-(.7*d24/14+.3*d16/5.5),0,1)
zones=[('Sagawin–Batanta Utara',-.95,-.72,130.52,131.02),('Dampier Barat–Fam/Penemu',-.68,-.46,130.14,130.54),('Dampier Timur–Kri/Mansuar',-.62,-.45,130.54,130.86),('Mayalibit–Waigeo Timur',-.40,-.05,130.60,131.15)]
D['zones']=[]
for name,y0,y1,x0,x1 in zones:
 mask=(LAT>=y0)&(LAT<=y1)&(LON>=x0)&(LON<=x1)&np.isfinite(sm)&np.isfinite(sg)&np.isfinite(sd)
 D['zones'].append(dict(name=name,n=int(mask.sum()),mix=float(sm[mask].mean()),gamma=float(sg[mask].mean()),thermal=float(sd[mask].mean()),dhw=float(d24[mask].mean())))
with open(TABLE/'06_sensitivitas_zonasi.csv','w',newline='') as f:
 w=csv.writer(f);w.writerow(['zone','n','mix_component','gamma_component','thermal_component','DHW2024_mean','original_score','thermal_only_score']);w.writerows([[z['name'],z['n'],z['mix'],z['gamma'],z['thermal'],z['dhw'],100*(.45*z['mix']+.25*z['gamma']+.30*z['thermal']),100*z['thermal']] for z in D['zones']])
(OUT/'actual_data.js').write_text('window.ACTUAL = '+json.dumps(D,allow_nan=False,separators=(',',':'))+';\n',encoding='utf8')
print('Generated',len(rows),'monthly summaries; valid TPXO cells',D['sh']['n'])
