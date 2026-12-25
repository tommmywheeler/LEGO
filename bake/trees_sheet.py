import os; os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
import bpy, cv2, numpy as np
def rd(p): im=bpy.data.images.load(os.path.abspath(p)); im.alpha_mode='PREMUL'; a=np.array(im.pixels[:],np.float32).reshape(im.size[1],im.size[0],4); return a[::-1].copy()
from PIL import Image
out=[]
for i in range(4):
    a=rd(f'out/tree{i}.exr'); c=a[:,:,:3]; al=np.clip(a[:,:,3],0,1); m=al.copy(); col=c.copy() # premultiplied
    for s in (1,2,4,8,16,32,64): # spread colour under the transparent edge so mipmaps have no halo
        k=2*s+1; bc=cv2.blur(c,(k,k)); bm=cv2.blur(al,(k,k)); w=np.clip(1-m,0,1); col+=bc*w[...,None]; m+=bm*w
    col/=np.maximum(m,1e-4)[...,None]; col=np.clip(col/1.9,0,1); print(i,al.mean(),c[al>.9].mean(0)); out.append(np.dstack([np.power(col,1/2.2),np.clip(al*1.25,0,1)]))
im=Image.fromarray((np.hstack(out)*255).astype(np.uint8),'RGBA'); im.save('../shop/trees.webp',quality=84,method=6,exact=True)
bg=Image.new('RGBA',im.size,(150,180,210,255)); bg.alpha_composite(im); bg.convert('RGB').save('/tmp/trees.png'); print(im.size,os.path.getsize('../shop/trees.webp')//1024)
