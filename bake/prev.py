exec(open('shop.py').read())
import time
sc.render.resolution_x=960; sc.render.resolution_y=540; sc.cycles.samples=40
for i,(p,t) in enumerate((((9,8,24),(0,4,0)),((-14,16,46),(0,8,-10)))):
    t0=time.time(); cam(p,t); sc.render.filepath=HERE+f'pv{i}.png'; bpy.ops.render.render(write_still=True); print('render',time.time()-t0)
