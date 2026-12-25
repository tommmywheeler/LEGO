exec(open('shop.py').read())
import numpy as np, time, struct, json
import cv2
OUT=HERE+'out/'; os.makedirs(OUT,exist_ok=True); T0=time.time(); log=lambda *a: print(f'[{time.time()-T0:6.0f}s]',*a,flush=True)
try:
    import oidn; HAS=True
except Exception as e: HAS=False; log('no oidn',e)
for i,o in enumerate(sum(groups.values(),[])): o.pass_index=i
# environment seen from where the rocket stands
sc.cycles.samples=96; c=bpy.data.cameras.new('pano'); c.type='PANO'; c.panorama_type='EQUIRECTANGULAR'; o=bpy.data.objects.new('pano',c); sc.collection.objects.link(o); o.matrix_world=Matrix.Translation(C(0,4,0))@Euler((math.pi/2,0,0)).to_matrix().to_4x4(); sc.camera=o
sc.render.resolution_x=768; sc.render.resolution_y=384; sc.render.image_settings.file_format='HDR'; sc.view_settings.view_transform='Raw' if 'Raw' in [v.identifier for v in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'; sc.render.filepath=OUT+'env.hdr'; bpy.ops.render.render(write_still=True); log('env')
def join(objs,name):
    dg=bpy.context.evaluated_depsgraph_get(); new=[]
    for ob in objs:
        me=bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); me.transform(ob.matrix_world); q=bpy.data.objects.new('j',me); 
        if 'art' not in me.uv_layers: me.uv_layers.new(name='art')
        new.append(q)
    for ob in objs: bpy.data.objects.remove(ob)
    for q in new: sc.collection.objects.link(q)
    bpy.ops.object.select_all(action='DESELECT')
    for q in new: q.select_set(True)
    bpy.context.view_layer.objects.active=new[0]; bpy.ops.object.join(); r=bpy.context.view_layer.objects.active; r.name=name; return r
# materials used random-per-object tint; after joining that is constant, which is fine
J={k:join(v,k) for k,v in groups.items()}; log('joined',{k:len(o.data.polygons) for k,o in J.items()})
SIZE={'room':(2048,1024),'bench':(4096,1536),'props':(4096,2048)}
for k in SIZE:
    o=J[k]; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; uv=o.data.uv_layers.new(name='lm'); o.data.uv_layers.active=uv; uv.active_render=False
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.0012 if k=='props' else .002,area_weight=.3,scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT'); log('uv',k)
def bake(o,size,kind,spp):
    im=bpy.data.images.new('b'+o.name+kind+str(size),size,size,float_buffer=True); im.colorspace_settings.name='Non-Color'
    for m in o.data.materials: nt=m.node_tree; n=nt.nodes.get('BK') or nt.nodes.new('ShaderNodeTexImage'); n.name='BK'; n.image=im; nt.nodes.active=n
    for q in bpy.data.objects: q.select_set(q==o)
    bpy.context.view_layer.objects.active=o; sc.cycles.samples=spp; b=sc.render.bake; b.margin=6; b.use_pass_direct=kind=='L'; b.use_pass_indirect=kind=='L'; b.use_pass_color=kind=='C'; bpy.ops.object.bake(type='DIFFUSE'); a=np.array(im.pixels[:],dtype=np.float32).reshape(size,size,4)[:,:,:3]; bpy.data.images.remove(im); return a
from PIL import Image
meta={}
for k,(hi,lo) in SIZE.items():
    o=J[k]; o.data.uv_layers.active=o.data.uv_layers['lm']; L=bake(o,lo,'L',{'room':72,'bench':96,'props':64}[k]); log('light',k,float(L.mean()),float(L.max())); np.save(OUT+k+'_L.npy',L)
    A=bake(o,hi,'C',2); log('colour',k); np.save(OUT+k+'_A.npy',A.astype(np.float16))
# meshes in game coordinates
def export(o,k):
    me=o.data; me.calc_loop_triangles(); n=len(me.loops); co=np.zeros(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); vi=np.zeros(n,np.int32); me.loops.foreach_get('vertex_index',vi); nr=np.zeros(n*3,np.float32); me.corner_normals.foreach_get('vector',nr); nr=nr.reshape(-1,3); uv=np.zeros(n*2,np.float32)
    if k!='metal': me.uv_layers['lm'].data.foreach_get('uv',uv)
    uv=uv.reshape(-1,2); tr=np.zeros(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('loops',tr); P=co[vi]; P=np.stack([P[:,0],P[:,2],-P[:,1]],1); Nn=np.stack([nr[:,0],nr[:,2],-nr[:,1]],1)
    if k=='metal':
        pm=np.zeros(len(me.polygons),np.int32); me.polygons.foreach_get('material_index',pm); ls=np.zeros(len(me.polygons),np.int32); me.polygons.foreach_get('loop_total',ls); mi=np.repeat(pm,ls); names=[m.name for m in me.materials]; uv=np.stack([np.array([['steel','iron','brass'].index(x) if x in('steel','iron','brass') else 0 for x in names])[mi]/2.,np.zeros(n)],1).astype(np.float32)
    lo,hi_=P.min(0),P.max(0); q=np.round((P-lo)/(hi_-lo)*65535).astype(np.uint16); nq=np.round(Nn*127).astype(np.int8); uq=np.round(np.clip(uv,0,1)*65535).astype(np.uint16); key=np.concatenate([q.astype(np.int32),nq.astype(np.int32),uq.astype(np.int32)],1); u,idx,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); ind=inv[tr].astype(np.uint32)
    # keep triangles near each other in the file
    first=np.full(len(u),-1,np.int64); order=[]; seen=np.zeros(len(u),bool); fl,pos=np.unique(ind,return_index=True); order=fl[np.argsort(pos)]; remap=np.zeros(len(u),np.uint32); remap[order]=np.arange(len(order)); ind=remap[ind]; idx=idx[order]
    meta[k]={'v':len(idx),'i':len(ind),'lo':lo.tolist(),'hi':hi_.tolist()}; pad=lambda b:b+b'\0'*((4-len(b)%4)%4); return pad(q[idx].tobytes())+pad(nq[idx].tobytes())+pad(uq[idx].tobytes())+pad(ind.tobytes())
blob=b''.join(export(J[k],k) for k in('room','bench','props','metal')); open(OUT+'shop.bin','wb').write(blob); meta['sun']=list(SUN); meta['lamp']=list(LP); json.dump(meta,open(OUT+'shop.json','w')); log('mesh',len(blob),meta); log('DONE')
