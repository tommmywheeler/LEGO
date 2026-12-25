# printed things in the workshop: plan, notebook page, labels, ruler, cutting mat (all original drawings)
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import random, math, glob
random.seed(4)
F=lambda s,b=True: ImageFont.truetype([p for p in glob.glob('/usr/share/fonts/**/*.ttf',recursive=True) if ('Bold' in p)==b and ('Sans' in p) and 'Oblique' not in p and 'Italic' not in p and 'Mono' not in p][0],s)
def noise(im,a):
    n=Image.effect_noise(im.size,a).convert('L'); return Image.blend(im,Image.merge('RGB',(n,n,n)),.06)
def plan():
    W,H=1800,1300; im=Image.new('RGB',(W,H),(22,62,112)); d=ImageDraw.Draw(im)
    for i in range(0,W,50): d.line([(i,0),(i,H)],fill=(42,84,136) if i%250 else (66,108,160),width=1)
    for i in range(0,H,50): d.line([(0,i),(W,i)],fill=(42,84,136) if i%250 else (66,108,160),width=1)
    w=(222,234,246); cy=520; L=lambda p,k=4: d.line(p,fill=w,width=k,joint='curve')
    og=[(200+t*320/30,cy-90*math.sin(math.pi/2*(t/30)**.7)) for t in range(31)]; L(og); L([(x,2*cy-y) for x,y in og])
    for a,b in((520,740),(740,1330)): d.rectangle([a,cy-90,b,cy+90],outline=w,width=4)
    d.rectangle([575,cy-45,690,cy+45],outline=w,width=3); d.rectangle([600,cy-22,664,cy+30],outline=w,width=3)
    for s in(1,-1): L([(1060,cy-s*90),(1210,cy-s*260),(1360,cy-s*260),(1330,cy-s*90)])
    d.rectangle([1330,cy-55,1400,cy+55],outline=w,width=4); L([(1400,cy-30),(1530,cy-78),(1530,cy+78),(1400,cy+30)])
    for x in range(120,1650,44): d.line([(x,cy),(x+26,cy)],fill=w,width=2)
    for t,x,y in(('NOSE',330,880),('CREW',630,880),('AIRFRAME',930,880),('WINGS',1210,170),('ENGINE',1460,880)):
        f=F(38); tw=d.textlength(t,font=f); d.text((x-tw/2,y),t,font=f,fill=w); L([(x,y+(50 if y<400 else -8)),(x,cy-(265 if y<400 else -115))],2)
    L([(200,980),(1530,980)],3)
    for x in(200,1530): L([(x,960),(x,1000)],3)
    d.text((120,1110),'HIGH ALTITUDE ROCKET   SHEET 1',font=F(56),fill=w); d.text((120,1190),'drag = 1/2 x density x speed squared x Cd x area',font=F(32,False),fill=w)
    d.rectangle([40,40,W-40,H-40],outline=w,width=5); noise(im,60).save('plan.png')
def note():
    W,H=900,1150; im=Image.new('RGB',(W,H),(240,235,220)); d=ImageDraw.Draw(im)
    for i in range(0,W,36): d.line([(i,0),(i,H)],fill=(196,212,224))
    for i in range(0,H,36): d.line([(0,i),(W,i)],fill=(196,212,224))
    k=(38,48,70); d.text((70,60),'How high?',font=F(60),fill=k); d.line([(100,560),(100,200)],fill=k,width=5); d.line([(100,560),(800,560)],fill=k,width=5)
    for c,h in(((170,40,30),120),((30,84,150),210),((40,120,60),310)):
        d.line([(100+x*640,560-h*math.sin(min(1,x*1.15)*math.pi*.86)) for x in[i/40 for i in range(41)]],fill=c,width=6,joint='curve')
    for i,t in enumerate(('1. flat top   440 m','2. cone   490 m','3. curved   500 m','longer body = steadier','next: TWO stages','goal: 1000 m !!')): d.text((80,620+i*78),t,font=F(42,False),fill=k)
    noise(im,40).save('note.png')
def mat():
    N=2048; im=Image.new('RGB',(N,N),(28,74,66)); d=ImageDraw.Draw(im); k=(172,196,170)
    for i in range(29):
        p=60+i*(N-120)//28; w=3 if i%4==0 else 1; d.line([(60,p),(N-60,p)],fill=k if w>1 else (92,132,118),width=w); d.line([(p,60),(p,N-60)],fill=k if w>1 else (92,132,118),width=w)
        if i%4==0: d.text((p+4,28),str(i),font=F(24),fill=k)
    for _ in range(150):
        x,y,a,l=random.random()*N,random.random()*N,random.random()*6.3,random.uniform(60,520); d.line([(x,y),(x+math.cos(a)*l,y+math.sin(a)*l)],fill=random.choice([(18,54,48),(44,94,84)]),width=1)
    for _ in range(60):
        x,y,r=random.random()*N,random.random()*N,random.uniform(2,7); d.ellipse([x-r,y-r,x+r,y+r],fill=random.choice([(150,40,30),(200,190,170),(30,60,110),(190,150,40)]))
    noise(im,50).save('mat.png')
def rule():
    W,H=2000,170; im=Image.new('RGB',(W,H),(176,180,183)); d=ImageDraw.Draw(im)
    for i in range(301):
        x=20+i*(W-40)/300; d.line([(x,0),(x,64 if i%10==0 else 46 if i%5==0 else 30)],fill=(20,22,24),width=2)
        if i%10==0 and i: d.text((x-16,74),str(i//10),font=F(36),fill=(20,22,24))
    im.save('rule.png')
def label(n,t,s,bg,fg):
    im=Image.new('RGB',(1024,512),bg); d=ImageDraw.Draw(im); d.rectangle([0,0,1024,60],fill=fg); d.rectangle([0,452,1024,512],fill=fg)
    for r in range(2):
        f=F(84); w=d.textlength(t,font=f); d.text((256+512*r-w/2,150),t,font=f,fill=fg); f=F(38,False); w=d.textlength(s,font=f); d.text((256+512*r-w/2,280),s,font=f,fill=fg)
    noise(im,40).save(n+'.png')
def sketch():
    W,H=900,1200; im=Image.new('RGB',(W,H),(236,229,208)); d=ImageDraw.Draw(im); c=lambda *p,**k: d.line(p,width=9,joint='curve',**k)
    j=lambda p:[(x+random.uniform(-4,4),y+random.uniform(-4,4)) for x,y in p]
    d.polygon(j([(450,130),(360,330),(540,330)]),fill=(196,50,36)); d.rectangle([362,330,538,820],outline=(40,40,60),width=9); d.rectangle([395,370,505,480],fill=(40,170,165)); 
    for x in(425,465): d.ellipse([x,405,x+16,425],fill=(20,20,20))
    for s in(1,-1): d.polygon(j([(450+s*90,600),(450+s*230,800),(450+s*230,900),(450+s*90,810)]),fill=(40,86,170))
    for i in range(26): x=random.uniform(380,520); d.line([(x,830),(x+random.uniform(-60,60),1040)],fill=random.choice([(240,150,30),(226,80,30),(250,205,70)]),width=12)
    for _ in range(14): x,y=random.uniform(60,840),random.uniform(80,1000); d.line([(x-12,y),(x+12,y)],fill=(230,170,30),width=6); d.line([(x,y-12),(x,y+12)],fill=(230,170,30),width=6)
    d.text((250,1080),'ME + PIP',font=F(80),fill=(40,40,60)); noise(im,40).save('sketch.png')
plan();note();mat();rule();sketch();label('lab1','WOOD GLUE','750 ml',(222,210,170),(150,38,28));label('lab2','PRIMER GREY','fast dry spray',(196,198,196),(40,52,64));label('lab3','SIGNAL RED','gloss enamel',(222,214,200),(176,30,22));label('lab4','AXLES & PINS','sorted, keep shut',(230,226,212),(30,56,96))
