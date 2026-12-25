# renders four trees with real branches and leaves into one sheet for the launch site
import bpy, math, random, numpy as np
from mathutils import Vector as V, Matrix, Quaternion as Q
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=40; sc.cycles.use_denoising=False; sc.render.film_transparent=True; sc.view_settings.view_transform='Standard'
W=sc.world=bpy.data.worlds.new('w'); W.use_nodes=True; W.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); W.node_tree.nodes['Background'].inputs[1].default_value=1.0
L=bpy.data.lights.new('s','SUN'); L.energy=2.2; L.angle=.5; lo=bpy.data.objects.new('s',L); lo.rotation_euler=(.35,.25,0); sc.collection.objects.link(lo)
def mat(n,c,tr=0,var=.0):
    m=bpy.data.materials.new(n); m.use_nodes=True; t=m.node_tree; b=t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=.7
    o=t.nodes.new('ShaderNodeObjectInfo'); h=t.nodes.new('ShaderNodeHueSaturation'); h.inputs['Color'].default_value=(*c,1); r=t.nodes.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value=1-var; r.inputs['To Max'].default_value=1+var; t.links.new(o.outputs['Random'],r.inputs['Value']); t.links.new(r.outputs[0],h.inputs['Value']); t.links.new(h.outputs[0],b.inputs['Base Color']); return m
def mesh(n,vs,fs,m): me=bpy.data.meshes.new(n); me.from_pydata(vs,[],fs); me.materials.append(m); return me
def put(me,M): o=bpy.data.objects.new(me.name,me); o.matrix_world=M; sc.collection.objects.link(o); return o
def tube(pts,rs,m,n=7):
    vs=[];fs=[]
    for i,(p,r) in enumerate(zip(pts,rs)):
        d=((pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)])).normalized(); a=d.orthogonal().normalized(); b=d.cross(a)
        vs+=[p+(a*math.cos(k/n*6.283)+b*math.sin(k/n*6.283))*r for k in range(n)]
        if i: fs+=[((i-1)*n+k,(i-1)*n+(k+1)%n,i*n+(k+1)%n,i*n+k) for k in range(n)]
    put(mesh('t',vs,fs,m),Matrix())
def twig(m,R,l=.5): # a spray of needles along +X
    vs=[];fs=[]
    for i in range(130):
        x=R.random()*l; a=R.random()*6.283; d=V((.75,math.cos(a)*.8,math.sin(a)*.55)).normalized(); s=d.cross(V((R.random(),R.random(),R.random()))).normalized()*.0075; q=V((x,0,0)); e=q+d*(.085+.05*R.random()); k=len(vs); vs+=[q-s,q+s,e]; fs.append((k,k+1,k+2))
    return mesh('twig',vs,fs,m)
def spray(m,R,n=30,s=.3): # a loose bunch of leaves
    vs=[];fs=[]
    for i in range(n):
        c=V((R.gauss(0,1),R.gauss(0,1),R.gauss(0,1)))*s*.5; q=Q((R.gauss(0,1),R.gauss(0,1),R.gauss(0,1),R.gauss(0,1))).normalized(); l=.05+.03*R.random(); k=len(vs); vs+=[c+q@V(p) for p in((-l,0,0),(-l*.2,l*.52,.012),(l,0,0),(-l*.2,-l*.52,.012))]; fs.append((k,k+1,k+2,k+3))
    return mesh('leaf',vs,fs,m)
def aim(p,d,s,roll=0): d=d.normalized(); return Matrix.Translation(p)@(d.to_track_quat('X','Z')@Q((1,0,0),roll)).to_matrix().to_4x4()@Matrix.Scale(s,4)
bark=lambda c:mat('bark',c)
def conifer(x,seed,H,wide,col,droop):
    R=random.Random(seed); g=mat('n',col,0,.38); b=bark((.12,.075,.045)); tw=[twig(g,R) for _ in range(5)]; tube([V((x+math.sin(i)*.012*H/8,0,i/10*H)) for i in range(11)],[.018*H*(1-i/10.4) for i in range(11)],b)
    z=H*.07
    while z<H*.985:
        t=z/H; r=wide*(1-t)**.9*(.78+.42*R.random())+.04; a=R.random()*6.283; el=.35*t-droop*(1-t)+R.gauss(0,.06); d=V((math.cos(a)*math.cos(el),math.sin(a)*math.cos(el),math.sin(el))); pts=[V((x,0,z))+d*(r*k/6)+V((0,0,(k/6)**2*r*.16)) for k in range(7)]; tube(pts,[.022*(1-k/7) for k in range(7)],b,4)
        side=d.cross(V((0,0,1))).normalized(); n=max(3,int(r*9))
        for k in range(n):
            u=.18+.82*(k+R.random()*.6)/n; p=V((x,0,z))+d*(r*u)+V((0,0,u*u*r*.16))
            for s in(-1,1): put(R.choice(tw),aim(p,d*.75+side*s*(.85+R.random()*.3)+V((0,0,-.25-.2*R.random())),(.55+.75*(1-u))*(.8+.4*R.random())*min(1,.22+1.5*(1-t)),R.random()*6))
        put(R.choice(tw),aim(pts[-1]-d*.1,d,.8*min(1,.2+1.5*(1-t)),R.random()*6)); z+=H*.0085*(1.25-t*.7)
    put(tw[0],aim(V((x,0,H*.96)),V((0,0,1)),.55))
def broad(x,seed,H,col,spread,barkc,dens=1):
    R=random.Random(seed); g=mat('l',col,0,.34); b=bark(barkc); lv=[spray(g,R) for _ in range(6)]
    def grow(p,d,l,r,n):
        pts=[p];q=p;e=d
        for i in range(5): e=(e+V((R.gauss(0,.13),R.gauss(0,.13),R.gauss(.05,.08)))).normalized(); q=q+e*l/5; pts.append(q)
        tube(pts,[r*(1-.09*i) for i in range(6)],b,7 if n>2 else 4)
        if n<=2:
            for c in pts[1:]:
                for _ in range(int((5 if n==0 else 2)*dens)+(R.random()<.5)): put(R.choice(lv),Matrix.Translation(c+V((R.gauss(0,.16),R.gauss(0,.16),R.gauss(0,.13))))@Q((R.gauss(0,1),R.gauss(0,1),R.gauss(0,1),R.gauss(0,1))).normalized().to_matrix().to_4x4()@Matrix.Scale(.8+.5*R.random(),4))
        if n==0: return
        m=4 if n>=3 else 3; a0=R.random()*6.28
        for i in range(m):
            a=a0+i/m*6.283+R.gauss(0,.25); s=e.orthogonal().normalized(); s=Q(e,a)@s; grow(pts[-1] if i%2 else pts[-2],(e+s*spread*(.75+.5*R.random())).normalized(),l*(.68+.14*R.random()),r*.6,n-1)
        grow(pts[-1],(e+V((0,0,.3))).normalized(),l*.7,r*.62,n-1)
    grow(V((x,0,0)),V((0,0,1)),H*.25,H*.024,4)
conifer(0,3,8.6,2.0,(.035,.085,.028),.32); conifer(8,8,8.8,1.55,(.05,.105,.045),.12); broad(16,12,6.0,(.085,.16,.028),.7,(.14,.105,.075)); broad(24,34,6.6,(.13,.20,.04),.42,(.42,.40,.36),.8)
print('objects',len(bpy.data.objects))
c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=9; co=bpy.data.objects.new('c',c); sc.collection.objects.link(co); sc.camera=co; c.clip_end=200; sc.render.resolution_x=512; sc.render.resolution_y=768; sc.render.image_settings.file_format='OPEN_EXR'; sc.render.image_settings.color_mode='RGBA'
for i in range(4): co.location=(i*8,-60,4.42); co.rotation_euler=(math.pi/2,0,0); sc.render.filepath=f'/home/claude/brick/bake/out/tree{i}.exr'; bpy.ops.render.render(write_still=True)
