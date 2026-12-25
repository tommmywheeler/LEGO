# joins the baked light and the painted colour into one picture per group
import numpy as np, cv2, json, sys
from PIL import Image
O='/home/claude/brick/bake/out/'; D='/home/claude/brick/shop/'; import os; os.makedirs(D,exist_ok=True)
try: import oidn
except Exception: oidn=None
def clean(L):
    if oidn is not None and hasattr(oidn,'NewDevice'):
        try:
            d=oidn.NewDevice(); oidn.CommitDevice(d); f=oidn.NewFilter(d,'RT'); r=np.zeros_like(L); L=np.ascontiguousarray(L); oidn.SetSharedFilterImage(f,'color',L,oidn.FORMAT_FLOAT3,L.shape[1],L.shape[0]); oidn.SetSharedFilterImage(f,'output',r,oidn.FORMAT_FLOAT3,L.shape[1],L.shape[0]); oidn.SetFilter1b(f,'hdr',True) if hasattr(oidn,'SetFilter1b') else None; oidn.CommitFilter(f); oidn.ExecuteFilter(f)
            if r.max()>0: print('oidn ok'); return r
        except Exception as e: print('oidn failed',e)
    g=np.log1p(np.maximum(L,0)*4).astype(np.float32); g=cv2.bilateralFilter(g,9,.35,3.5); return np.expm1(g)/4
meta=json.load(open(O+'shop.json')) if os.path.exists(O+'shop.json') else {}; meta['scale']={}
KS=sys.argv[1:] or ['room','bench','props']
for k,q in [x for x in (('room',80),('bench',88),('props',84)) if x[0] in KS]:
    L=np.load(O+k+'_L.npy').astype(np.float32); A=np.load(O+k+'_A.npy').astype(np.float32); L=clean(L); n=A.shape[0]; L=cv2.resize(L,(n,n),interpolation=cv2.INTER_CUBIC); C=np.maximum(A*L,0); lum=C.max(2); used=lum[lum>1e-4]; s=float(np.percentile(used,99.6)); meta['scale'][k]=round(s,4); c=np.clip(C/s,0,1); c=np.where(c<=.0031308,c*12.92,1.055*np.power(c,1/2.4)-.055); im=Image.fromarray((np.flipud(c)*255+.5).astype(np.uint8)); im.save(D+k+'.webp',quality=q,method=6); print(k,s,os.path.getsize(D+k+'.webp')//1024,'KB')
if len(KS)<3: sys.exit()
import shutil; shutil.copy(O+'shop.bin',D); shutil.copy(O+'env.hdr',D); json.dump(meta,open(D+'shop.json','w')); print({f:os.path.getsize(D+f)//1024 for f in os.listdir(D)})
