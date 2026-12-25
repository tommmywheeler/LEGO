# Models the workshop and bakes real light into it. Coordinates below are the game's (x right, y up, z towards you); 1 unit = 16 mm.
import bpy, math, random, sys, os
from mathutils import Vector, Matrix, Euler
random.seed(11); HERE='/home/claude/brick/bake/'
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'
C=lambda x,y,z:(x,-z,y)
groups={'room':[],'bench':[],'props':[],'metal':[]}
def hexc(h): 
    f=lambda v:(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4); return tuple(f(((h>>s)&255)/255) for s in(16,8,0))+(1,)
mats={}
def mat(name,build,rough=.6,metal=0):
    if name in mats: return mats[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    col=build(nt) if callable(build) else None
    if col is None: b.inputs['Base Color'].default_value=hexc(build)
    else: nt.links.new(col,b.inputs['Base Color'])
    mats[name]=m; return m
def N(nt,t,**k):
    n=nt.nodes.new('ShaderNode'+t)
    for a,v in k.items():
        if a in n.inputs: n.inputs[a].default_value=v
        else: setattr(n,a,v)
    return n
def coord(nt,scale=(1,1,1),kind='Object'):
    t=N(nt,'TexCoord'); m=N(nt,'Mapping'); m.inputs['Scale'].default_value=scale; nt.links.new(t.outputs[kind],m.inputs['Vector']); return m.outputs[0]
def ramp(nt,fac,stops):
    r=N(nt,'ValToRGB'); e=r.color_ramp.elements
    while len(e)<len(stops): e.new(.5)
    for el,(p,c) in zip(e,stops): el.position=p; el.color=hexc(c) if isinstance(c,int) else c
    nt.links.new(fac,r.inputs[0]); return r.outputs[0]
def noise(nt,vec,scale,detail=6,dist=0,rough=.55):
    n=N(nt,'TexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=detail; n.inputs['Distortion'].default_value=dist; n.inputs['Roughness'].default_value=rough; nt.links.new(vec,n.inputs['Vector']); return n.outputs[0]
def mix(nt,a,b,f,mode='MIX'):
    m=N(nt,'MixRGB',blend_type=mode)
    for s,i in((f,0),(a,1),(b,2)):
        if hasattr(s,'node'): nt.links.new(s,m.inputs[i])
        else: m.inputs[i].default_value=s if i==0 else (hexc(s) if isinstance(s,int) else s)
    return m.outputs[0]
def wood(a,b,c,ax=0,sc_=1.):
    def f(nt):
        s=[.9*sc_]*3; s[ax]=.045*sc_; v=coord(nt,s); g=noise(nt,v,1.5,9,1.1,.62); col=ramp(nt,g,[(.3,a),(.48,b),(.62,c),(.75,b)])
        s2=[3.2]*3; s2[ax]=.06; fine=noise(nt,coord(nt,s2),2.6,5,0,.7); col=mix(nt,col,ramp(nt,fine,[(.35,0x3a2413),(.55,0xffffff)]),.34,'MULTIPLY')
        st=noise(nt,coord(nt,(.05,.05,.05)),1.,5); col=mix(nt,col,ramp(nt,st,[(.36,0x6e5038),(.6,0xffffff)]),.55,'MULTIPLY'); i=N(nt,'ObjectInfo'); return mix(nt,col,ramp(nt,i.outputs['Random'],[(0,0xa8a09a),(1,0xffffff)]),.8,'MULTIPLY')
    return f
def paint(c,wear=.2,dirt=.35,under=0x6d6a63):
    def f(nt):
        n=noise(nt,coord(nt,(.09,.09,.09)),2.4,8,.4,.65); col=mix(nt,c,ramp(nt,n,[(.35,0x8f877a),(.62,0xffffff)]),dirt,'MULTIPLY')
        if wear: 
            w=noise(nt,coord(nt,(.6,.6,.6)),1.8,8,0,.75); col=mix(nt,col,under,ramp(nt,w,[(.70-wear*.15,(0,0,0,1)),(.74-wear*.1,(1,1,1,1))]))
        return col
    return f
def wallpaint(nt):
    br=N(nt,'TexBrick'); br.inputs['Color1'].default_value=hexc(0xd9d4c6); br.inputs['Color2'].default_value=hexc(0xcdc7b7); br.inputs['Mortar'].default_value=hexc(0xa39d8f); br.inputs['Scale'].default_value=1; br.inputs['Mortar Size'].default_value=.12; br.inputs['Mortar Smooth'].default_value=.5; br.inputs['Brick Width'].default_value=13.4; br.inputs['Row Height'].default_value=4.7
    t=N(nt,'TexCoord'); s=N(nt,'SeparateXYZ'); c=N(nt,'CombineXYZ'); a=N(nt,'Math',operation='ADD'); nt.links.new(t.outputs['Object'],s.inputs[0]); nt.links.new(s.outputs[0],a.inputs[0]); nt.links.new(s.outputs[1],a.inputs[1]); nt.links.new(a.outputs[0],c.inputs[0]); nt.links.new(s.outputs[2],c.inputs[1]); nt.links.new(c.outputs[0],br.inputs['Vector'])
    n=noise(nt,coord(nt,(.03,.03,.012)),2.2,9,.6,.62); col=mix(nt,br.outputs[0],ramp(nt,n,[(.34,0x968b78),(.6,0xffffff)]),.55,'MULTIPLY'); f=noise(nt,coord(nt,(1.2,1.2,1.2)),1.,6); 
    return mix(nt,col,ramp(nt,f,[(.35,0xb8b0a2),(.6,0xffffff)]),.35,'MULTIPLY')
def concrete(nt):
    n=noise(nt,coord(nt,(.04,.04,.04)),2,10,.3,.68); return ramp(nt,n,[(.3,0x4f4a43),(.5,0x7d776d),(.7,0x958e82)])
def ply(nt): 
    v=coord(nt,(.02,.3,.3)); g=noise(nt,v,1.6,8,1.6); return mix(nt,ramp(nt,g,[(.35,0x9d7747),(.55,0xb98f5a),(.7,0xa87f4c)]),ramp(nt,noise(nt,coord(nt,(.05,.05,.05)),1.4,5),[(.35,0x9a8a76),(.65,0xffffff)]),.5,'MULTIPLY')
def img(f,rot=0):
    def g(nt):
        t=N(nt,'TexImage'); t.image=bpy.data.images.load(HERE+f); u=N(nt,'UVMap',uv_map='art'); nt.links.new(u.outputs[0],t.inputs[0]); return t.outputs[0]
    return g
def card(nt): return mix(nt,0xa67c50,ramp(nt,noise(nt,coord(nt,(.4,.05,.4)),2,6),[(.3,0x8b7a66),(.65,0xffffff)]),.6,'MULTIPLY')
def link(o,g,m,bev=0,seg=2):
    if o.name not in sc.collection.objects: sc.collection.objects.link(o)
    if m is not None: o.data.materials.clear(); o.data.materials.append(m)
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='ANGLE'
    groups[g].append(o); return o
def tf(o,p,r=(0,0,0)): # r: turns about the game's x, y, z
    R=Euler((r[0],-r[2],r[1]),'XYZ').to_matrix().to_4x4() if not isinstance(r,Matrix) else r; o.matrix_world=Matrix.Translation(C(*p))@R; return o
def mesh(name,verts,faces):
    me=bpy.data.meshes.new(name); me.from_pydata(verts,[],faces); me.update(); return bpy.data.objects.new(name,me)
def box(g,m,w,h,d,x,y,z,r=(0,0,0),bev=.05,seg=2):
    a,b,c=w/2,d/2,h/2; o=mesh('box',[(-a,-b,-c),(a,-b,-c),(a,b,-c),(-a,b,-c),(-a,-b,c),(a,-b,c),(a,b,c),(-a,b,c)],[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]); link(o,g,m,min(bev,w*.2,h*.2,d*.2),seg); return tf(o,(x,y,z),r)
def lathe(g,m,prof,x,y,z,r=(0,0,0),seg=32,smooth=True,closed=False):
    V=[];F=[]; n=len(prof)
    for i in range(seg):
        a=i/seg*2*math.pi
        for q,h in prof: V.append((q*math.cos(a),q*math.sin(a),h))
    for i in range(seg):
        j=(i+1)%seg
        for k in range(n-1+(1 if closed else 0)): F.append((i*n+k,j*n+k,j*n+(k+1)%n,i*n+(k+1)%n))
    o=mesh('lathe',V,F); link(o,g,m)
    if smooth:
        for p in o.data.polygons: p.use_smooth=True
        o.data.set_sharp_from_angle(angle=.6)
    return tf(o,(x,y,z),r)
def cyl(g,m,r,h,x,y,z,rot=(0,0,0),r2=None,seg=28,b=.06): r2=r if r2 is None else r2; b=min(b,h*.2,r*.3); return lathe(g,m,[(0,-h/2),(r-b,-h/2),(r,-h/2+b),(r2,h/2-b),(max(r2-b,0),h/2),(0,h/2)],x,y,z,rot,seg)
def tube(g,m,pts,r,seg=10):
    cu=bpy.data.curves.new('c','CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=3; cu.resolution_u=8; s=cu.splines.new('NURBS'); s.points.add(len(pts)-1); s.use_endpoint_u=True; s.order_u=min(4,len(pts))
    for p,q in zip(s.points,pts): p.co=C(*q)+(1,)
    cu.use_fill_caps=True; o=bpy.data.objects.new('tube',cu); sc.collection.objects.link(o); dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); o=bpy.data.objects.new('tube',me); 
    for p in me.polygons: p.use_smooth=True
    return link(o,g,m)
def prism(g,m,pts,d,x,y,z,r=(0,0,0),bev=.05): # flat outline in x,y pushed out along z
    n=len(pts); V=[(p[0],d/2,p[1]) for p in pts]+[(p[0],-d/2,p[1]) for p in pts]; F=[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]; o=mesh('prism',V,F)
    import bmesh; bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free(); link(o,g,m,bev); return tf(o,(x,y,z),r)
def sheet(g,m,w,h,x,y,z,r=(0,0,0),flat=False,curl=0,seg=14):
    V=[];F=[];U=[]
    for j in range(seg+1):
        for i in range(seg+1):
            u,v=i/seg,j/seg; k=curl*((2*u-1)**2*.6+(2*v-1)**4*.5); V.append(((u-.5)*w,-(v-.5)*h if False else ((v-.5)*h if flat else -k),k if flat else (v-.5)*h)); U.append((u,v))
    for j in range(seg):
        for i in range(seg): a=j*(seg+1)+i; F.append((a,a+1,a+seg+2,a+seg+1))
    o=mesh('sheet',V,F); uv=o.data.uv_layers.new(name='art')
    for l in o.data.loops: uv.data[l.index].uv=U[l.vertex_index]
    link(o,g,m); return tf(o,(x,y,z),r)
# ---------- materials
BENCH=mat('bench',wood(0x7a5230,0xa87848,0xbf9160),.55); TIMB=mat('timber',wood(0x8a6238,0xb48955,0xc79e6b,0),.7); TIMV=mat('timberv',wood(0x7f5a34,0xa67c4a,0xb98f5d,2),.7); TIMZ=mat('timberz',wood(0x7f5a34,0xa67c4a,0xb98f5d,1),.7); DARKW=mat('darkwood',wood(0x3d2616,0x5e3d24,0x74502f,0),.6); OAK=mat('oak',wood(0x9b6b3a,0xc0905a,0xd0a56e,2,2.),.45)
WALL=mat('wall',wallpaint,.9); CONC=mat('conc',concrete,.85); PEG=mat('ply',ply,.75); CEIL=mat('ceil',paint(0xd8d4c8,0,.4),.9); CARD=mat('card',card,.85)
STEEL=mat('steel',0xb4b8bb,.28,1); IRON=mat('iron',0x55595d,.42,1); BRASS=mat('brass',0xc79a4c,.3,1); BLACK=mat('black',0x17181a,.5); RUB=mat('rubber',0x1d1e20,.75)
RED=mat('red',paint(0xa9211a,.25,.3),.35); BLUE=mat('blue',paint(0x1d4f86,.3,.35),.4); GREEN=mat('green',paint(0x2f5b45,.3,.35),.45); YEL=mat('yel',paint(0xd59f14,.15,.25),.4); CREAM=mat('cream',paint(0xe4dcc4,.1,.3),.5); GREY=mat('grey',paint(0x6d757c,.3,.3),.5); WHITE=mat('white',paint(0xe9e7e0,.05,.25),.5); ORG=mat('org',paint(0xd26015,.1,.25),.45); TEAL=mat('teal',paint(0x1f6f72,.15,.3),.4)
PAPER=mat('paper',0xe9e3d2,.9); GRAPH=mat('graph',0x2b2b2d,.5)
im=lambda f,r=.8: mat(f,img(f),r)
W='room'; P='props'; M='metal'; R=random.uniform
# ---------- shell
box(W,WALL,300,140,3,20,10,-39.5,bev=0); box(W,WALL,3,140,56,-79.5,10,-60+22,bev=0); box(W,WALL,3,140,120,-79.5,10,30+62,bev=0); box(W,WALL,3,64,62,-79.5,-28,1,bev=0); box(W,WALL,3,30,62,-79.5,67,1,bev=0)
box(W,WALL,3,140,220,169,10,70,bev=0); box(W,WALL,300,140,3,20,10,170,bev=0); box(W,CONC,300,3,220,20,-61,70,bev=0); box(W,CEIL,300,2,220,20,81,70,bev=0)
for i in range(9): box(W,TIMZ,4,9,214,-66+i*28,75.5,68,bev=.2)
# window with bars, looking out to the light
for z in(-29,-9.5,11,31.5): box(W,WHITE,2.4,50,1.7,-78.4,28,z)
for y in(3.6,20,36,52.4): box(W,WHITE,2.4,1.7,62,-78.4,y,1.2)
box(W,TIMZ,8,1.6,68,-75,2.2,1.2,bev=.2); 
for z,h,m_ in((-22,6,TEAL),(-15,4.4,CREAM),(22,7,ORG)): lathe(P,m_,[(0,0),(2.1,0),(2.6,h),(2.35,h),(1.95,.5),(0,.5)],-74.6,3,z)
for k in range(26): a=R(0,6.28); tube(P,GREEN,[(-74.6,9.4,22),(-74.6+math.cos(a)*1.4,12+R(0,3),22+math.sin(a)*1.4),(-74.6+math.cos(a)*R(2,4.6),12+R(-1,7),22+math.sin(a)*R(2,4.6))],.16)
# ---------- bench: separate boards, front apron, legs, drawers
for i in range(6): 
    z=-31.6+i*11.15; box('bench',BENCH,R(148,152),3.2,11.02,8+R(-1,1),-2.2+R(-.05,.05),z,(0,0,0),.16,3)
box('bench',TIMB,150,8,2.2,8,-7.8,28.6,bev=.2)
for x in(-60,74): 
    for z in(-30,24): box(W,TIMV,7,54,7,x,-32,z,bev=.25)
box(W,TIMB,140,2,54,7,-46,-3,bev=.2); box(W,TIMV,34,26,48,50,-22,-3,bev=.2)
for i in range(3): box(W,TIMB,30,7.2,1.2,50,-14-i*8.2,21.8,bev=.15); cyl(M,BRASS,.9,1.4,50,-14-i*8.2,23,(math.pi/2,0,0))
for x,m_ in((-40,CARD),(-14,GREY),(12,CARD)): box(W,m_,22,14,26,x,-38,-2,(0,R(-.2,.2),0),bev=.2)
# ---------- back wall: pegboard, shelf, plan
box(W,PEG,78,44,1,10,24,-37.4,bev=.08)
HOLE=mat('hole',0x1a130c,.95)
V=[];F=[]
for iy in range(27):
    for ix in range(48):
        x,y=-28.0+ix*1.6,3.4+iy*1.6; b=len(V); V+= [C(x+math.cos(a/8*6.283)*.2,y+math.sin(a/8*6.283)*.2,-36.88) for a in range(8)]; F.append(tuple(range(b,b+8)))
link(mesh('holes',V,F),W,HOLE)
for x,w in((10,80),): box(W,TIMB,w,1.8,1.6,x,46.8,-37,bev=.1); box(W,TIMB,w,1.8,1.6,x,1.4,-37,bev=.1)
for x in(-29.6,49.6): box(W,TIMV,1.8,46,1.6,x,24,-37,bev=.1)
hook=lambda x,y: tube(M,STEEL,[(x,y+.6,-36.8),(x,y,-36.4),(x,y-.2,-35),(x,y+.35,-34.5)],.11)
# screwdrivers with turned handles
for i,(m_,L) in enumerate(((RED,9),(RED,7.6),(YEL,6.6),(BLUE,5.6),(BLUE,4.6))):
    x=-24+i*2.7; y=29.5; lathe(P,m_,[(0,0),(.55,0),(.78,.6),(.62,1.5),(.8,3),(.74,4.6),(.45,5.1),(0,5.2)],x,y-5.2,-35.4,seg=12); cyl(P,BLACK,.5,.5,x,y-5.3,-35.4); cyl(M,STEEL,.2,L,x,y-5.4-L/2,-35.4,b=.02); hook(x-.9,y-2); hook(x+.9,y-2)
# combination spanners in a row
def spanner(x,y,L,s):
    a=[]; n=18
    for i in range(n+1): t=.6+i/n*(2*math.pi-1.2)+math.pi/2+.26; a.append((math.cos(t)*1.05*s,L/2+math.sin(t)*1.05*s))
    prism(M,STEEL,a+[(math.cos(t)*.52*s,L/2+math.sin(t)*.52*s) for t in (math.pi/2+.26-.75,math.pi/2+.26+math.pi,math.pi/2+.26+.75)][::1],.38*s,x,y,-35.6,bev=.04); prism(M,STEEL,[(-.36*s,-L/2+.6),(.36*s,-L/2+.6),(.3*s,L/2-.7*s),(-.3*s,L/2-.7*s)],.3*s,x,y,-35.6,bev=.06)
    lathe(M,STEEL,[(.5*s,-.2*s),(.98*s,-.2*s),(.98*s,.2*s),(.5*s,.2*s)],x,y-L/2,-35.6,(math.pi/2,0,0),24,True,True)
for i in range(8): spanner(-6+i*2.35,26.5-(-(i*.45)),11.5-i*.95,1.05-i*.07); hook(-6+i*2.35,26.5+i*.45+(11.5-i*.95)/2-.9)
# hammer, saw, pliers, square, clamps, level
lathe(P,OAK,[(0,0),(.62,0),(.78,1.5),(.56,5),(.5,9),(.6,13),(0,13)],18.6,12.5,-35.2,seg=16); box(M,IRON,2,1.7,1.7,18.6,26.4,-35.2,bev=.25); cyl(M,IRON,1,1.7,20.5,26.4,-35.2,(0,0,math.pi/2)); prism(M,IRON,[(0,-.8),(0,.8),(-3,.1),(-3.1,-.35)],1.3,17.7,26.4,-35.2,bev=.1)
prism(M,STEEL,[(0,0),(19,2.4),(19,3.5),(0,6.6)],.12,24,24.5,-35.6,(0,0,-.12),.01); prism(P,OAK,[(0,-.6),(5.2,-1.2),(6.2,1),(5.2,3),(5.7,6),(3.2,7.2),(1.2,6.4),(0,5)],1.1,19.0,25.3,-35.6,(0,0,-.12),.22); 
for k,(x,m_) in enumerate(((26,RED),(31.4,BLUE),(36.6,BLACK))):
    for s in(1,-1): tube(P,m_,[(x+s*.35,17,-35.3),(x+s*1.5,14.4,-35.2),(x+s*1.4,11.5,-35.2),(x+s*.95,8.6,-35.2)],.42); prism(M,IRON,[(0,0),(s*1.15,.4),(s*.75,2.6),(s*.12,4.2),(0,4.2)],.65,x,16.8,-35.3,bev=.08)
    cyl(M,STEEL,.55,.9,x,17.3,-35.2,(math.pi/2,0,0)); hook(x,16)
prism(M,STEEL,[(0,0),(11,0),(11,1.1),(1.3,1.1),(1.3,8),(0,8)],.22,38.5,24,-35.6,bev=.02)
box(P,YEL,17,2.2,1.2,37,34.5,-35.7,bev=.12); cyl(P,mat('vial',0xb7d95a,.1),.45,2.2,37,34.8,-35.1,(0,0,math.pi/2))
for x,c in((-23,ORG),(-16.6,BLACK)): 
    for k in range(5): a=k*.7; tube(P,c,[(x+math.cos(t/12*6.283)*(2.5+.16*k),10.8+math.sin(t/12*6.283)*(2.9+.13*k),-35.2+.2*math.sin(k*2+t)) for t in range(13)],.26)
lathe(P,YEL,[(1.35,-.75),(2.35,-.75),(2.35,.75),(1.35,.75)],-10,10.8,-35.2,(math.pi/2,0,0),34,True,True); lathe(P,CREAM,[(1.2,-.65),(2.05,-.65),(2.05,.65),(1.2,.65)],-5,10.6,-35.2,(math.pi/2,0,0),34,True,True)
for x in(2,7.4): prism(M,IRON,[(0,0),(4,0),(4,1),(1,1),(1,6.6),(4,6.6),(4,7.6),(0,7.6)],.8,x,6.6,-35.6,bev=.08); cyl(M,STEEL,.32,5,x+3.4,6.2,-35.6,b=.02); cyl(M,STEEL,.62,.35,x+3.4,8.6,-35.6)
sheet(W,im('plan.png',.85),37,26.7,-52,25,-37.7,curl=.7); sheet(W,im('sketch.png',.85),12,16,63,20,-37.6,(0,0,.05),curl=.6)
for x,y in((-69.6,37.4),(-34.4,37.6),(-69.8,12.6),(-34.4,12.4)): box(W,CREAM,3.6,1.5,.05,x,y,-37.3,(0,0,.7 if x*(y-25)>0 else -.7),bev=0)
for x,y in((57.8,27.4),(68.4,27.8)): cyl(P,RED,.45,.5,x,y,-37.2,(math.pi/2,0,0))
# long shelf above with boxes, tins and books
for y in(52,): 
    box(W,TIMB,196,2,13,38,y,-31.6,bev=.18)
    for x in(-50,-10,30,70,112): box(W,IRON if False else GREY,1,8,11,x,y-4.6,-32.4,bev=.1)
x=-54
def tin(g,m_,r,h,x,y,z): cyl(g,m_,r,h,x,y+h/2,z,seg=36); lathe(M,STEEL,[(r*.7,0),(r+.12,0),(r+.12,.35),(r*.86,.42),(r*.84,.1),(r*.7,.1)],x,y+h-.1,z,(0,0,0),36,True,True)
for m_,r,h in((GREEN,4.2,8),(RED,4.2,8),(CREAM,3.4,6.4),(BLUE,4.4,8.4)): tin(P,m_,r,h,x+r,53,-31.5+R(-.8,.8)); x+=2*r+.8
box(P,CARD,17,12,10.5,-6,59,-31.4,(0,.06,0),bev=.15); box(P,WHITE,8,3.6,.06,-6.2,58.6,-26,(0,.06,0),bev=0); box(P,CARD,13,8,10,11,57,-31.2,(0,-.05,0),bev=.15)
x=20
for i in range(15): w,h=R(1.3,2.9),R(8.4,11.6); m_=random.choice([mat('bk%d'%k,paint(c,0,.3),.7) for k,c in enumerate((0x7c2b22,0x2b4a63,0x3f5c3c,0x9a7a3a,0x35302c,0xb8a684,0x5b3a4c))]); box(P,m_,w,h,7.6,x+w/2,53+h/2,-31.5,(0,0,0),bev=.12); box(P,PAPER,w*.74,h*.96,7.3,x+w/2,53+h/2-.05,-31.2,bev=0); x+=w+.06
for i,(m_,w) in enumerate(((GREY,15),(BLUE,14),(GREEN,15))): box(P,m_,w,9,10,66+i*17,57.5,-31.5,(0,R(-.05,.05),0),bev=.25); box(M,STEEL,3.4,1.4,.3,66+i*17,58,-26.3,bev=.06)
# ---------- parts cabinet on the bench, right
cx,cz=62,-27; box(P,BLUE,35,.8,13,cx,-.2,cz,bev=.1); box(P,BLUE,35,.8,13,cx,27.4,cz,bev=.1)
for s in(-17.1,17.1): box(P,BLUE,.8,28,13,cx+s,13.6,cz,bev=.1)
box(P,BLUE,34,27,.6,cx,13.6,cz-6,bev=0)
BR=[mat('abs%d'%i,c,.28) for i,c in enumerate((0xc4170f,0xf0b810,0x0c55a5,0xefefe9,0x1f8a3c,0xd96a12,0x1b1f22,0x8b9298))]
def stud(g,m_,x,y,z,r=(0,0,0)): cyl(g,m_,.15,.1,x,y,z,r,seg=10,b=.01)
def brick(g,m_,w,d,h,x,y,z,r): # w,d in studs
    o=box(g,m_,w*.5-.01,h,d*.5-.01,0,0,0,bev=0); L=[o]
    for i in range(w):
        for j in range(d): s=lathe(g,m_,[(.15,-.05),(.15,.05),(0,.05)],(i-(w-1)/2)*.5,h/2+.05,(j-(d-1)/2)*.5,seg=9); L.append(s)
    T=Matrix.Translation(C(x,y,z))@Euler((r[0],-r[2],r[1])).to_matrix().to_4x4()
    for q in L: q.matrix_world=T@q.matrix_world
SZ=((2,2,.6),(4,2,.6),(2,1,.6),(1,1,.6),(4,1,.2),(2,2,.2),(3,2,.6),(4,2,.2),(6,1,.6))
heap=lambda g,x0,y0,z0,w,d,n,h,ms: [brick(g,random.choice(ms),*random.choice(SZ),x0+R(-w,w),y0+R(0,h),z0+R(-d,d),(R(-.7,.7),R(0,6.3),R(-.7,.7))) for _ in range(n)]
CL=mat('clear',0xcfd8de,.2)
for r_ in range(5):
    for c in range(4):
        x,y=cx-12.6+c*8.4,2.9+r_*5.3; box(P,CL,7.9,.25,11,x,y-2.3,cz+.3,bev=0); box(P,BLUE,8.3,.3,12.4,x,y+2.65,cz,bev=0)
        for s in(-3.9,3.9): box(P,CL,.16,3.4,11,x+s,y-.6,cz+.3,bev=0)
        box(P,CL,7.9,2.5,.2,x,y-1.1,cz+5.9,bev=.04); box(P,WHITE,3.4,1.1,.05,x,y-.8,cz+6.04,bev=0); heap(P,x,y-2,cz+2.6,2.8,2.4,17,2.1,[BR[(r_*4+c)%8]])
tin(P,im('lab2.png',.45) if False else GREY,2.4,5.4,cx-11,27.8,cz); box(P,ORG,13,6.4,7,cx+4,31,cz,(0,.12,0),bev=.4); box(P,BLACK,9,1.2,1.2,cx+4,35.6,cz,(0,.12,0),bev=.3)
# ---------- on the bench
B=-.6
# vice
vx,vz=-44,4; g=.45
def V3(lx,ly,lz): c,s=math.cos(g),math.sin(g); return (vx+lx*c+lz*s,B+ly,vz-lx*s+lz*c)
for m_,w,h,d,l in((GREEN,7,1.4,9,(0,.7,0)),(GREEN,4.6,4,6,(0,3.2,-.6)),(GREEN,8.6,3.4,2.2,(0,6.4,2.2)),(GREEN,8.6,3.4,2,(0,6.4,6)),(GREEN,3.4,2.6,8,(0,3.9,5)),(GREEN,4.2,1,4,(0,8,-1))): box(P,m_,w,h,d,*V3(*l),(0,g,0),bev=.3,seg=3)
for l in((0,7.4,3.45),(0,7.4,4.85)): box(M,STEEL,8.4,1.6,.4,*V3(*l),(0,g,0),bev=.05)
cyl(M,STEEL,.6,6,*V3(0,3.9,10.4),(math.pi/2,g,0)); tube(M,STEEL,[V3(-4.4,4.4,13),V3(0,3.9,13),V3(4.4,3.4,13)],.3); 
for x in(-4.6,4.6): lathe(M,STEEL,[(0,-.6),(.5,-.4),(.6,0),(.5,.4),(0,.6)],*V3(x,3.9+(-x*.12),13),seg=14)
# jars with screws and pencils, tins, glue, spray cans
def jar(x,z,h,r): lathe(P,CL,[(r-.2,0),(r,.15),(r,h-.5),(r*.86,h),(r*.86-.12,h),(r-.16,h-.6),(r-.16,.3),(0,.3)],x,B,z,seg=32)
for i in range(9): m_=random.choice([RED,YEL,BLUE,BLACK,OAK]); a=R(0,6.3); tx,tz=math.cos(a)*1.1,math.sin(a)*1.1; tube(P,m_,[(-27+tx*.6,B+.4,-24+tz*.6),(-27+tx*1.9,B+R(8,11),-24+tz*1.9)],.24)
lathe(P,TEAL,[(0,0),(2.3,0),(2.4,.2),(2.5,6.4),(2.3,6.4),(2.2,.6),(0,.6)],-27,B,-24)
for i in range(5): a=i*1.3; x,z=-34+math.cos(a)*.9,-22+math.sin(a)*.9; tube(P,OAK,[(x,B+.5,z),(x+math.cos(a)*1.2,B+9.5,z+math.sin(a)*1.2)],.22); cyl(M,BRASS,.34,1.1,x+math.cos(a)*1.25,B+9.9,z+math.sin(a)*1.25); lathe(P,random.choice([BLACK,DARKW]),[(0,0),(.36,0),(.42,.8),(.05,2),(0,2)],x+math.cos(a)*1.3,B+10.3,z+math.sin(a)*1.3,seg=12)
lathe(P,CREAM,[(0,0),(2.2,0),(2.3,.2),(2.3,5.8),(2.1,5.8),(2.05,.6),(0,.6)],-34,B,-22)
def can(img_,x,z,r,h,rot): 
    o=cyl(P,im(img_,.35),r,h,x,B+h/2+.2,z,(0,rot,0),seg=40); uv=o.data.uv_layers.new(name='art')
    for p in o.data.polygons:
        us=[]
        for l in p.loop_indices: v=o.data.vertices[o.data.loops[l].vertex_index].co; us.append(math.atan2(v.y,v.x)/6.2832+.5)
        for l,u in zip(p.loop_indices,us): v=o.data.vertices[o.data.loops[l].vertex_index].co; uv.data[l].uv=(u+1 if max(us)-u>.5 else u,v.z/h+.5)
    return o
can('lab2.png',33,-26,2.05,9,.4); lathe(M,STEEL,[(2.05,0),(1.9,.4),(1.2,1.1),(.6,1.3)],33,B+9.1,-26); cyl(P,WHITE,.7,1,33,B+10.9,-26); can('lab3.png',38.4,-23.4,2.05,9,1.2); lathe(P,RED,[(2,0),(2,3.4),(1.7,3.8),(0,3.8)],38.4,B+9.1,-23.4)
can('lab1.png',26.4,-20,1.75,6.6,2.6); lathe(P,CREAM,[(1.75,0),(1.5,.7),(.8,1.4),(.7,2)],26.4,B+6.7,-20); lathe(P,RED,[(.8,0),(.72,1),(.2,2.6),(0,2.6)],26.4,B+8.6,-20,seg=16)
# mug of tea with a coaster
mx,mz=-22,-9; cyl(P,DARKW,3.2,.5,mx,B+.25,mz); lathe(P,mat('glaze',0x24506b,.15),[(0,0),(1.9,0),(2.3,.4),(2.4,4.8),(2.18,4.8),(2.1,.6),(0,.6)],mx,B+.5,mz,seg=40); cyl(P,mat('tea',0x3a1c0c,.08),2.1,.1,mx,B+4.6,mz,seg=40); tube(P,mats['glaze'],[(mx-2.2,B+4.6,mz),(mx-4,B+4.5,mz+.4),(mx-4.1,B+2.4,mz+.4),(mx-2.3,B+1.6,mz)],.34)
# notebook, pencil, rule, calipers
box(P,DARKW if False else RED,13.6,.35,17.2,25,B+.18,17.5,(0,-.32,0),bev=.1); box(P,PAPER,13,.9,16.6,25,B+.75,17.5,(0,-.32,0),bev=.05); sheet(P,im('note.png',.9),12.9,16.5,25,B+1.23,17.5,(0,-.32,0),flat=True,curl=.12)
a=math.pi/2; o=cyl(P,YEL,.32,9,29.5,B+1.7,17,(0,0,a),seg=6); tf(o,(28.5,B+1.65,16),Euler((0,math.pi/2,.7),'XYZ').to_matrix().to_4x4())
sheet(P,im('rule.png',.3),22,1.87,-8,B+.16,16.6,(0,.1,0),flat=True); box(P,GREY,22,.12,1.9,-8,B+.07,16.6,(0,.1,0),bev=.02)
def cal(lx,lz,w,h,d,ly,m_,gname=M,g2=-.55): c,s=math.cos(g2),math.sin(g2); box(gname,m_,w,h,d,-28+lx*c+lz*s,B+ly,15-lx*s+lz*c,(0,g2,0),bev=.04)
cal(0,0,16,.35,1.5,.4,STEEL); cal(-3,0,4.4,.8,3.2,.55,BLACK,P); cal(-3.1,-.1,2.6,.1,1.3,1,mat('lcd',0x9fb08a,.2),P)
for x in(-7.6,-4.9): cal(x,2.6,.9,.35,4.4,.4,STEEL); cal(x,-1.5,.6,.35,1.9,.4,STEEL)
# hand plane, wood offcuts, shavings, sandpaper
box(M,IRON,5,.6,17,45,B+.3,3,(0,.35,0),bev=.1); box(P,OAK,3.6,2.6,4.6,46.2,B+2,6.6,(0,.35,0),bev=.7,seg=4); lathe(P,OAK,[(0,0),(.8,0),(1.1,1),(.7,1.8),(1.2,3),(0,3.7)],42.6,B+.6,-3.4,seg=20); prism(M,STEEL,[(0,0),(.4,0),(-2.4,5.4),(-2.8,5.2)],3.2,44.8,B+.5,2,(0,.35+math.pi/2,0),.03)
for i in range(34): 
    a=R(0,6.3); x,z=44+R(-13,13),3+R(-11,11); r0=R(.35,.95); tube(P,OAK,[(x+math.cos(a+t*.8)*r0*(1-t*.05),B+.45+math.sin(t*.8)*r0*.5+.3,z+math.sin(a+t*.8)*r0+t*.18) for t in range(9)],.05,6)
for w,h,d,x,z,ry in((13,1.6,4,60,14,.3),(9,1.6,4,58,18.6,-.5),(11,2.2,3,63,6,1.0)): box(P,TIMB,w,h,d,x,B+h/2,z,(0,ry,0),bev=.08)
box(P,ORG,9,.08,11,-60,B+.06,18,(0,.4,0),bev=0)
# trays of loose bricks and a scatter around the mat
for x,z,ry in((-24,3.6,.12),(25.5,1.5,-.1)):
    box(P,GREY,14,.35,9.6,x,B+.2,z,(0,ry,0),bev=.08)
    for dx,dz,w,d in((0,4.7,14,.35),(0,-4.7,14,.35),(6.9,0,.35,9.4),(-6.9,0,.35,9.4)): c,s=math.cos(ry),math.sin(ry); box(P,GREY,w,2.4,d,x+dx*c+dz*s,B+1.3,z-dx*s+dz*c,(0,ry,0),bev=.08)
    heap(P,x,B+.7,z,5.6,3.5,120,1.7,BR)
for i in range(44):
    a=R(0,6.3); q=R(8.6,20); x,z=math.cos(a)*q*1.25,math.sin(a)*q*.8
    if z>11.5 or abs(x+24)<9 and abs(z-3.6)<7 or abs(x-25)<9 and abs(z-1.5)<7 or abs(x+22)<5 and abs(z+9)<5: continue
    w,d,h=random.choice(SZ); inmat=abs(x)<13.6 and abs(z)<13.6; brick(P,random.choice(BR),w,d,h,x,B+(.14 if inmat else 0)+h/2+.01,z,(0,R(0,6.3),0))
# a finished model rocket on the shelf end and one on the bench, half built
def model_rocket(x,y,z,s,c): cyl(P,WHITE,.9*s,8*s,x,y+6*s,z); lathe(P,c,[(.9*s,0),(.8*s,1.2*s),(.5*s,2.8*s),(0,3.8*s)],x,y+10*s,z); [prism(P,c,[(.9*s,0),(2.8*s,-2.6*s),(2.8*s,-1*s),(.9*s,2.6*s)],.22*s,x,y+3.2*s,z,(0,k*math.pi/2+.4,0),.03) for k in range(4)]; cyl(M,IRON,.6*s,1*s,x,y+1.6*s,z,r2=.4*s)
model_rocket(122,53,-31,1.25,RED); model_rocket(131,53,-32,.9,BLUE)
# task lamp
lx,lz=36,-16; lathe(P,TEAL,[(0,0),(4.6,0),(4.7,.5),(4,1.1),(.9,1.6),(.8,2.4),(0,2.4)],lx,B,lz,seg=40)
def rod(a,b,r,m_,gname=M): d=Vector(C(*b))-Vector(C(*a)); L=d.length; o=cyl(gname,m_,r,L,0,0,0,seg=14,b=.02); o.matrix_world=Matrix.Translation((Vector(C(*a))+Vector(C(*b)))/2)@d.to_track_quat('Z','Y').to_matrix().to_4x4()
E,H=(41,18,-17.5),(24,33,-12)
for s in(-.5,.5): rod((lx,B+1.8,lz+s),(E[0],E[1],E[2]+s),.24,STEEL); rod((E[0],E[1],E[2]+s),(H[0],H[1],H[2]+s),.24,STEEL)
cyl(P,BLACK,.9,1.7,*E,(math.pi/2,0,0)); ax=Vector((-.42,-1,.2)).normalized(); o=lathe(P,TEAL,[(1.1,3.4),(1.5,3.2),(1.7,2),(5,-2.4),(4.85,-2.4),(1.5,1.9),(1.2,2.9),(0,3)],0,0,0,seg=44); o.matrix_world=Matrix.Translation(C(H[0]-1.4,H[1]-2,H[2]+.8))@(-Vector(C(*ax))).to_track_quat('Z','Y').to_matrix().to_4x4(); LP=Vector((H[0]-1.4,H[1]-2,H[2]+.8))+ax*1.4
tube(P,BLACK,[(lx,B+1,lz-2),(lx+8,B+.3,lz-8),(52,B+.3,-34),(54,8,-37)],.2)
# the far side of the room, seen when you walk round
box(W,DARKW,60,130,3,70,4,167,bev=.3); box(W,GREEN,46,118,4,72,-2,165.5,bev=.4); cyl(M,BRASS,1.6,2,53,-6,162.6,(math.pi/2,0,0))
for y in(-34,-6,22,46): box(W,TIMB,120,2.2,20,-6,y,157,bev=.2)
for x in(-65,53): box(W,TIMV,3,112,20,x,-4,157,bev=.2)
for y in(-32.9,-4.9,23.1):
    x=-60
    while x<44: w=R(9,20); m_=random.choice([CARD,CARD,GREY,GREEN,BLUE,CREAM,RED]); h=R(9,21); box(P if False else W,m_,w,h,15,x+w/2,y+h/2,157,(0,R(-.08,.08),0),bev=.25); x+=w+R(.6,4)
for y in(-36,): box(W,TIMV,56,2.6,26,140,y+26,60,bev=.2); box(W,GREY,46,30,22,140,-25,60,bev=.5)
box(W,RED,34,30,20,140,-9+15,60+0,bev=.6)
for i in range(4): box(W,RED,32,5.6,1,140-0,-4+i*7+3,49.6,bev=.15); box(M,STEEL,10,1,.8,140,-4+i*7+4.6,48.9,bev=.2)
# ---------- cutting mat (its own sharp texture); the building plate and rocket are drawn live
sheet('bench',im('mat.png',.7),27,27,0,B+.13,0,flat=True,seg=2); box(P,GREEN,27.1,.12,27.1,0,B+.06,0,bev=0)
# ---------- light
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.62,.78,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=1.8
def area(p,to,sx,sy,e,c): l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; l.energy=e; l.color=c; o=bpy.data.objects.new('a',l); sc.collection.objects.link(o); d=Vector(C(*to))-Vector(C(*p)); o.matrix_world=Matrix.Translation(C(*p))@d.to_track_quat('-Z','Y').to_matrix().to_4x4(); o.visible_camera=False; return o
SUN=Vector((-.80,.50,.33)).normalized()
s=bpy.data.lights.new('s','SUN'); s.energy=13; s.angle=.012; s.color=(1,.83,.6); o=bpy.data.objects.new('s',s); sc.collection.objects.link(o); o.matrix_world=(Vector(C(*SUN))).to_track_quat('Z','Y').to_matrix().to_4x4()
area((-82,28,1.2),(0,10,1.2),60,48,95000,(.72,.85,1)); area((20,78,60),(20,0,50),120,40,90000,(1,.93,.82))
l=bpy.data.lights.new('b','SPOT'); l.energy=26000; l.spot_size=1.9; l.spot_blend=.5; l.shadow_soft_size=1.3; l.color=(1,.79,.52); o=bpy.data.objects.new('b',l); sc.collection.objects.link(o); d=Vector(C(*(-SUN))); o.matrix_world=Matrix.Translation(C(*LP))@(Vector(C(*(Vector((0,2,1))-LP)))).to_track_quat('-Z','Y').to_matrix().to_4x4()
bl=cyl(P,mat('bulb',0xffffff),1.2,.8,*(LP-ax*.4)); b=mats['bulb'].node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value=(1,.8,.55,1); b.inputs['Emission Strength'].default_value=30
sc.view_settings.view_transform='AgX'
sc.cycles.max_bounces=6; sc.cycles.diffuse_bounces=5; sc.cycles.use_denoising=True; sc.cycles.sample_clamp_indirect=30
def cam(p,to,f=34,name='cam'): c=bpy.data.cameras.new(name); c.angle=math.radians(f*1.6); o=bpy.data.objects.new(name,c); sc.collection.objects.link(o); d=Vector(C(*to))-Vector(C(*p)); o.matrix_world=Matrix.Translation(C(*p))@d.to_track_quat('-Z','Y').to_matrix().to_4x4(); sc.camera=o
print('objects',{k:len(v) for k,v in groups.items()})
