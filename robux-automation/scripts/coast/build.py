"""Rebuild the original coastal circuit and modular coupe in Blender 5.1.
blender -b --factory-startup --python-exit-code 1 --python scripts/coast/build.py
"""
from pathlib import Path
from collections import defaultdict
from math import sin,cos,pi,sqrt,atan2,ceil
import json,random
import numpy as np
import bpy
from mathutils import Vector as V, Matrix

root=Path(__file__).resolve().parents[2]
out=root/'public/coast'
out.mkdir(exist_ok=True)
src=root/'assets/coast'
src.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
random.seed(25)
rand=random.uniform
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from surfaces import maps,pbr,bake_occlusion

def material(name,rough,metal=0,tex=None):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    n=m.node_tree
    p=n.nodes.get('Principled BSDF')
    p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    c=n.nodes.new('ShaderNodeVertexColor')
    c.layer_name='Color'
    c.location=(-720,200)
    base=c.outputs[0]
    if tex:
        t=n.nodes.new('ShaderNodeTexImage')
        t.image=tex
        t.location=(-760,-40)
        b=n.nodes.new('ShaderNodeMixRGB')
        b.blend_type='MULTIPLY'
        b.inputs[0].default_value=1
        b.location=(-440,200)
        n.links.new(base,b.inputs[1])
        n.links.new(t.outputs[0],b.inputs[2])
        base=b.outputs[0]
    n.links.new(base,p.inputs['Base Color'])
    return m

gravel,asphalt,paint,livery=[maps(src,n,size,seed) for seed,(n,size) in enumerate([
    ('strata',512),('tar',512),('enamel',256),('livery',1024)])]
mats={'land':material('Granite',.96,0,gravel[0]),'track':material('Asphalt',.93,0,asphalt[0]),
      'coating':material('RallyPaint',.32,.24,livery[0]),'trim':material('Hardware',.53,.15,paint[0]),
      'glass':material('Tint',.18,.42),'water':material('Sea',.48,.12),'rubber':material('Tread',.78,0,paint[0])}
for m,s,strength in [('land',gravel,.9),('track',asphalt,.95),('coating',livery,.35),('trim',paint,.6)]:
    pbr(mats[m],s,strength)
parts=defaultdict(list)
pivots={}
origin=V((0,0,0))
def at(point,angle=0):
    global base,rot
    base=V(point)
    rot=Matrix.Rotation(angle,3,'Z')
at(origin)
def world(p):
    return base+rot@V(p)
def face(color,points,uv=None):
    points=[world(p) for p in points]
    if part=='Paint':
        # Preserve legible text on both sides of the car.
        normal=(points[1]-points[0]).cross(points[2]-points[0]).normalized()
        if abs(normal.x)>.56:
            right=normal.x>0
            uv=[(.5+(y if right else -y)/4.8,(z-.25)/5.28+(0 if right else .3125)) for x,y,z in points]
        elif abs(normal.z)>.45:
            uv=[(.5+y/4.8,.8125+x/5.6) for x,y,z in points]
        else:
            uv=[(.08+x*.036,.672+.04*z) for x,y,z in points]
    if uv is None:
        axis=max(range(3),key=lambda i:abs((points[1]-points[0]).cross(points[2]-points[0])[i]))
        scale=7 if mat=='land' else 1.35
        uv=[(p[(axis+1)%3]/scale,p[(axis+2)%3]/scale) for p in points]
    parts[(part,mat)].append((points,color,uv))
def cube(pos,dims,c,angle=0):
    r=Matrix.Rotation(angle,3,'Z')
    p=[V(pos)+r@V((x*dims[0]/2,y*dims[1]/2,z*dims[2]/2)) for z in [-1,1] for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    for indices in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
        face(c,[p[j] for j in indices])
def tube(a,b,r,c,n=8,end=None):
    u=(V(b)-V(a)).normalized()
    x=u.orthogonal().normalized()
    y=u.cross(x)
    ring=[x*cos(j*2*pi/n)+y*sin(j*2*pi/n) for j in range(n)]
    p=[V(a)+r*d for d in ring]
    q=[V(b)+(r if end is None else end)*d for d in ring]
    face(c,p[::-1])
    face(c,q)
    for j in range(n):
        face(c,[p[j-1],p[j],q[j],q[j-1]])
def loft(rows,c):
    # sections from tail to nose, each row lists left/right half-width and height
    rings=[]
    for y,section in rows:
        rings.append([V((k*x,y,z)) for k in [-1,1] for x,z in (section if k<0 else section[::-1])])
    face(c,rings[0][::-1])
    face(c,rings[-1])
    for p,q in zip(rings,rings[1:]):
        for j in range(len(p)):
            face(c,[p[j-1],p[j],q[j],q[j-1]])

white='fff6d7'
dark='151c26'
grey='384455'
steel='92a1a7'
rub='212330'
orange='ff6427'
gold='ffbc17'
glass='13263b'
red='ed3428'
blue='1086b6'
mat='coating'
part='Paint'
loft([(y,[(w-.13,.44),(w,.65),(w,.97),(w-.10,h)]) for y,w,h in
      [(-2.27,.85,1.11),(-1.91,.95,1.18),(-1.27,.98,1.17),(.92,.94,1.14),(1.87,.95,1.04),(2.31,.84,1.01)]], 'ffffff')
loft([(y,[(.86,1.035),(w,h)]) for y,w,h in [(-1.85,.83,1.18),(-.75,.735,1.665),(.42,.72,1.665),(1.24,.80,1.118)]],'ffffff')
mat='glass'
part='Cab'
for k in (-1,1):
    face(glass,[(.836*k,-1.54,1.225),(.752*k,-.71,1.61),(.746*k,.38,1.61),(.844*k,1.07,1.19)])
    face(grey,[(.839*k,-1.54,1.23),(.752*k,-.71,1.61),(.755*k,-.53,1.61),(.84*k,-.99,1.218)])
    tube((k*.85,-.54,1.19),(k*.76,-.54,1.63),.033,dark,6)
face('305068',[(-.69,.462,1.65),(.69,.462,1.65),(.795,1.193,1.161),(-.795,1.193,1.161)])
face(glass,[(-.68,-.802,1.65),(.68,-.802,1.65),(.758,-1.817,1.208),(-.758,-1.817,1.208)])
mat='trim'
part='Body'
cube((0,0,.42),(1.59,4.21,.29),dark)
cube((0,-2.282,.824),(1.72,.068,.38),dark)
cube((0,2.312,.772),(1.72,.08,.34),dark)
cube((0,-2.32,.57),(1.88,.19,.15),grey)
cube((0,-2.33,.475),(1.27,.17,.075),steel)
cube((0,-2.331,.82),(.47,.028,.176),gold)
for x in [-.13,-.045,.04,.125]:
    cube((x,-2.35,.82),(.044,.013,.097),dark)
for k in [-1,1]:
    for y in [-1.39,1.42]:
        # The raised coupe runs a 720 mm tire, with a separate arch lip and inner liner.
        tube((k*.86,y,.367),(k*.989,y,.367),.41,dark,20)
        for j in range(12):
            a=pi/12*j
            f=lambda ang,x,r:(k*x,y+cos(ang)*r,.36+sin(ang)*r)
            face(grey,[f(a,1.10,.432),f(a+pi/12,1.10,.432),f(a+pi/12,.92,.503),f(a,.92,.503)])
            face(dark,[f(a,1.10,.432),f(a+pi/12,1.10,.432),f(a+pi/12,1.10,.392),f(a,1.10,.392)])
            if j%2==0:
                tube(f(a+.13,1.092,.412),f(a+.13,1.11,.412),.012,steel,6)
        cube((k*.966,y-.43,.297),(.261,.043,.352),dark)
        cube((k*.966,y-.458,.152),(.251,.01,.034),red)
    cube((k*.945,0,.509),(.15,1.63,.17),dark)
    tube((k*1.04,-.79,.43),(k*1.04,.83,.43),.051,steel)
    cube((k*.972,0,.665),(.037,1.65,.094),white)
    cube((k*.979,-.37,1.002),(.05,.241,.044),dark)
    cube((k*.987,.61,1.26),(.262,.17,.11),grey)
    cube((k*.999,.515,1.26),(.205,.021,.079),steel)
    # Three projector lenses under a smoked brow.
    cube((k*.563,2.359,.824),(.511,.032,.178),'292735')
    for d in [-.161,0,.161]:
        x=k*(.563+d)
        tube((x,2.37,.815),(x,2.39,.815),.074,steel,12)
        part='Lens'
        tube((x,2.39,.815),(x,2.396,.815),.05,white if d<.16 else orange,12)
        part='Body'
    for d in range(4):
        cube((k*.24,2.37,.68+.055*d),(.48,.028,.018),grey)
    for d in range(8):
        cube((k*(.06+.1*d),2.46,.458),(.03,.067,.11),dark)
    # Hood latches, tow eyes and riveted bumper plates.
    cube((k*.58,1.94,1.049),(.118,.125,.018),grey)
    tube((k*.58,1.94,1.052),(k*.58,1.94,1.071),.032,steel,8)
    for j in range(4):
        tube((k*(.18+j*.18),-2.39,.575),(k*(.18+j*.18),-2.428,.575),.02,steel,6)
    tube((k*.47,-2.42,.525),(k*.47,-2.5,.356),.036,red,6)
    tube((k*.47,-2.5,.356),(k*.34,-2.5,.356),.036,red,6)
    tube((k*.34,-2.5,.356),(k*.34,-2.42,.525),.036,red,6)
    for i in range(2):
        x=k*(.606+i*.187)
        tube((x,-2.28,.382),(x,-2.5,.382),.09,steel,12)
        tube((x,-2.5,.382),(x,-2.505,.382),.066,dark,12)
    if k==1:
        for j in range(5):
            y=-.91-j*.173
            cube((0,y,1.647-j*.076),(1.48,.063,.039),grey)
    tube((k*.84,2.38,.51),(k*.68,2.44,.894),.049,grey)
tube((-.68,2.44,.894),(.68,2.44,.894),.05,grey)
cube((0,2.323,.51),(1.89,.205,.13),grey)
for x in [-.32,0,.32]:
    tube((x,2.397,.755),(x,2.455,.755),.13,dark,12)
    part='Lens'
    tube((x,2.455,.755),(x,2.461,.755),.105,gold,12)
    part='Body'
    for j in [-1,0,1]:
        cube((x+j*.045,2.465,.755),(.011,.013,.204),dark)
cube((0,2.43,.336),(1.76,.29,.071),dark)
for x in [-.61,.61]:
    tube((x,2.49,.35),(x,2.38,.52),.021,steel,6)
face(dark,[(-.71,.463,1.661),(.71,.463,1.661),(.738,.61,1.562),(-.738,.61,1.562)])
for j in range(4):
    x=-.25+j*.13
    face(orange if j==0 else white,[(x,.478,1.662),(x+.094,.478,1.662),(x+.031,.589,1.586),(x-.063,.589,1.586)])
part='Tail'
for k in [-1,1]:
    for i in range(3):
        cube((k*(.353+i*.171),-2.324,.855),(.133,.039,.137),'ff2114')
part='Wing'
for k in [-1,1]:
    tube((k*.63,-1.977,1.12),(k*.63,-2.164,1.456),.057,dark,6)
    cube((k*1.028,-2.15,1.446),(.046,.368,.21),gold)
cube((0,-2.15,1.478),(2.081,.277,.082),dark)
cube((0,-2.294,1.495),(2.044,.039,.045),white)
part='Lights'
for k in [-1,1]:
    cube((k*.55,.26,1.71),(.068,.11,.128),dark)
cube((0,.26,1.816),(1.31,.207,.171),dark)
for i in range(-3,4):
    cube((i*.172,.37,1.817),(.144,.034,.105),white)
    cube((i*.172,.144,1.817),(.132,.034,.059),gold)
part='Turbo'
cube((0,1.527,1.187),(.69,.55,.18),dark)
for k in [-1,1]:
    tube((k*.36,-2.08,1.1),(k*.36,-2.08,1.425),.135,grey,12)
    tube((k*.36,-2.08,1.34),(k*.36,-2.28,1.385),.113,'54faff',12)
# Kestrel's running gear is built with the rest of the fleet.
# Blender XY course, clockwise. Resample by arc length for physics and UVs.
knots=[(-164,-45,4),(-164,71,4),(-120,147,6),(-40,142,13),(8,88,18),(72,114,20),(151,100,12),(187,22,9),(127,-33,5),(155,-116,4),(89,-158,4),(9,-119,6),(-82,-160,9),(-150,-129,5)]
curve=[]
for i in range(len(knots)):
    a,b,c,d=[V(knots[j%len(knots)]) for j in range(i-1,i+3)]
    for j in range(100):
        t=j/100
        curve.append(.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t))
curve.append(curve[0])
length=np.cumsum([0]+[(b-a).length for a,b in zip(curve,curve[1:])])
N=round(length[-1]/2)
path=[V([np.interp(d,length,[p[k] for p in curve]) for k in range(3)]) for d in np.arange(N)*length[-1]/N]
def right(i):
    v=path[(i+1)%N]-path[(i-1)%N]
    return V((v.y,-v.x,0)).normalized()
def pos(i,x,h=0):
    return path[i%N]+right(i)*x+V((0,0,h))
def here(i,x,h=0):
    r=right(i)
    at(pos(i,x,h),atan2(r.y,r.x))
geometry={'length':round(length[-1],4),'points':[[round(x,4) for x in v] for v in path]}
(root/'src/services/coast-line.mjs').write_text('// Generated by scripts/coast/build.py\nexport default '+json.dumps(geometry,separators=(',',':'))+';\n')
part='Water'
mat='water'
face('199da9',[(-800,-800,0),(800,-800,0),(800,800,0),(-800,800,0)])
for i in range(1700):
    x,y=rand(-341,341),rand(-328,328)
    face(random.choice(['52caca','29adba','b4ece7']),[(x,y,.025),(x+rand(1,7),y,.025),(x+rand(-1,2),y+.24,.025)])
part='Coast'
mat='land'
def strip(i,x0,z0,x1,z1,c,scale=6):
    v=i*2/scale
    face(c,[pos(i,x0,z0),pos(i,x1,z1),pos(i+1,x1,z1),pos(i+1,x0,z0)],[(x0/scale,v),(x1/scale,v),(x1/scale,v+2/scale),(x0/scale,v+2/scale)])
def rock(x,y,z,r,h,c):
    rings=[]
    for offset,w in [(0,1),(.69,.83),(1,.52)]:
        ring=[]
        for j in range(7):
            a=(j+.14*offset)*2*pi/7
            ring.append(V((x+r*w*cos(a)*rand(.8,1.17),y+r*w*sin(a)*rand(.8,1.13),z+h*(offset+rand(-.07,.07)))))
        rings.append(ring)
    for a,b in zip(rings,rings[1:]):
        for j in range(7):
            face(c,[a[j-1],a[j],b[j],b[j-1]])
    face('eaba86',rings[-1])
for i in range(N):
    mat='track'
    for k in [-1,1]:
        strip(i,0,0,k*7,0,'525665',7)
    mat='land'
    for k in [-1,1]:
        strip(i,7*k,-.012,12*k,-.04,'c88d52')
        strip(i,12*k,-.04,16*k,-.41,'da9f60')
        strip(i,16*k,-.41,21*k,-25,'b66d48')
    mat='trim'
    if i%5<2: strip(i,-.086,.022,.086,.022,white)
    for k in [-1,1]:
        strip(i,k*6.52,.029,k*6.69,.029,white)
        strip(i,k*6.91,.024,k*7.47,.024,red if i%4<2 else white)
        if i%2==0:
            a=pos(i,k*9.95,.58)
            b=pos(i+2,k*9.95,.58)
            tube(a,b,.255,steel if i%8 else orange,4)
            tube(a-V((0,0,.66)),a+V((0,0,.26)),.132,grey,5)
        if i%8==0 and (right(i-5)-right(i+5)).dot((path[(i+1)%N]-path[i]).normalized())*k < -.13:
            here(i,10.4*k)
            cube((0,0,1.58),(.135,.14,3.1),dark)
            cube((0,0,2.56),(2.45,.135,1.49),dark)
            for a in [-.53,.53]:
                for b in [-1,1]:
                    tube((a-k*.22,-.086,2.56),(a+k*.25,-.086,2.56+.55*b),.131,gold,5)
            at(origin)
    mat='land'
    if i%5==0:
        for k in [-1,1]:
            if k==-1 and i<N*.27: continue
            if k==1 and N*.65<i<N*.84: continue
            p=pos(i,k*rand(22,30))
            rock(p.x,p.y,-4,rand(4,10),p.z+rand(4,17),random.choice(['b46649','a45439','de9060','d68154']))
    if i%9==0:
        p=pos(i,rand(-15,-12))
        rock(p.x,p.y,p.z-1,rand(.8,2),rand(1.3,3.5),'e8a666')
    if i%13==0:
        here(i,-13)
        mat='trim'
        tube((0,0,-.6),(.54,0,6),.28,'885446',7,.16)
        for h in [1,2.4,3.8,5.2]:
            tube((h*.08,0,h),(h*.08,0,h+.16),.295-h*.019,'69423a',7,.27-h*.018)
        for j in range(8):
            a=j*pi/4
            u,v=cos(a),sin(a)
            top=rand(5.1,6.8)
            for tier in [0,1]:
                def leaf(l,w,h):
                    f=1-tier*.39
                    return (.54+f*(l*u-w*v),f*(l*v+w*u),h+l*(.42 if tier else -.24))
                for a in [-1,1]:
                    face(['327454','55924e','729f44','9fb944'][tier*2+(j+a//2)%2],
                         [leaf(0,0,6),leaf(1.49,a*.53,6.65),leaf(3.48,0,top),leaf(1.49,0,6.96)])
        at(origin)
# Grid slots, roadside agave and timber stakes give the shoulders scale.
mat='trim'
for i in range(0,N,7):
    for k in [-1,1]:
        here(i,11.1*k)
        if i%3==0:
            cube((0,0,.59),(.14,.18,1.6),white)
            cube((0,-.097,1.16),(.14,.04,.21),orange)
        else:
            for j in range(8):
                a=i+j*2.4
                u,v=cos(a),sin(a)
                r=.52+.32*sin(j+i)
                face(['7c943c','b9b644','587542'][j%3],[(0,0,-.11),(.34*u+.145*v,.34*v-.145*u,.34),
                     (r*u,r*v,1.38-r),(.34*u-.145*v,.34*v+.145*u,.34)])
        at(origin)
for i in [0,3]:
    for k in [-1,1]:
        here(i,k*2.1)
        cube((0,2.36,.043),(2.81,.105,.011),white)
        for q in [-1,1]:
            cube((q*1.36,1.93,.043),(.09,.91,.011),white)
        at(origin)
mat='land'
# Isolated coastal mesas with talus slopes, eroded necks and overhanging caps.
for i in range(36):
    a=i*pi/18
    r=rand(292,423)
    x,y=r*cos(a),r*sin(a)
    h=rand(12,68)*(1.45 if i%4==0 else 1)
    w=rand(16,49)
    rings=[]
    for level,radius in [(-.18,1.6),(.18,1.06),(.27,.72),(.32,.64),(.81,.55),(.84,.62),(.98,.61)]:
        rings.append([(x+w*radius*cos(j*pi/5)*rand(.94,1.06),
                       y+w*radius*sin(j*pi/5)*rand(.94,1.06),
                       h*(level+rand(-.014,.014))) for j in range(10)])
    for lo,hi,c in zip(rings,rings[1:],['874537','a5593b','d98d58','a95138','803831','c36343']):
        for j in range(10):
            face(c,[lo[j-1],lo[j],hi[j],hi[j-1]])
    face('d88156',rings[-1])
mat='trim'
# freight yard and portal cranes
for i in range(int(N*.68),int(N*.82),4):
    here(i,14)
    for level in range(1+int(rand(0,2))):
        c=random.choice([red,orange,blue,gold,'4e968c'])
        cube((0,0,level*2.64+1.25),(3,7.6,2.62),c)
        for j in [-3.65,-2,-1,0,1,2,3.65]:
            cube((-1.51,j,level*2.64+1.25),(.13,.16,2.55),grey if abs(j)>3 else c)
    at(origin)
for i in [7,27,int(N*.67),int(N*.75)]:
    here(i,17 if i>27 else -18)
    for k in [-1,1]:
        tube((k*3,0,-6),(k,0,21),.57,orange,5)
        tube((0,k*3,-6),(0,k,21),.57,orange,5)
        tube((0,0,25),(k*14,0,18),.12,dark,5)
    cube((0,0,18),(32,1.7,1.3),orange)
    cube((0,0,22),(2,2,6),gold)
    cube((4,0,19.5),(3,2.3,2.1),glass)
    tube((11,0,18),(11,0,11),.09,dark,5)
    cube((11,0,11),(1,1,1),gold)
    at(origin)
for i in [int(N*.32),int(N*.59)]:
    here(i,-16)
    for j in range(6):
        tube((0,0,4*j-2),(0,0,4*j+2),3.45-j*.22,red if j%2 else white,12,3.23-j*.22)
    tube((0,0,22),(0,0,23),3.1,dark,12)
    tube((0,0,23),(0,0,26),2.21,gold,12)
    tube((0,0,26),(0,0,28),3,red,12,.1)
    at(origin)
here(0,0)
for k in [-1,1]:
    cube((k*8.6,0,3.84),(.68,1.1,7.68),dark)
    cube((k*8.6,-.58,3.14),(.42,.2,6.26),gold)
cube((0,0,7.25),(18,1,2.21),dark)
for i in range(24):
    for j in range(3):
        c=white if (i+j)%2==0 else dark
        cube(((i-11.5)*.6,-.54,6.63+j*.6),(.60,.1,.60),c)
        cube(((i-11.5)*.6,-.6+j*.6,.026),(.60,.60,.021),c)
at(origin)
with open(Path(__file__).with_name("paddock.py"),encoding='utf8') as stage:
    exec(compile(stage.read(),stage.name,'exec'))
print('Baking ambient occlusion',flush=True)
mats['alloy']=material('Factory enamel',.264,.32,paint[0])
pbr(mats['alloy'],paint,.28)
with open(Path(__file__).with_name("fleet.py"),encoding='utf8') as factory:
    exec(compile(factory.read(),factory.name,'exec'))
def make_assets(parts,pivots,model='',index=0):
    if model:
        parent=bpy.data.objects.new('Fleet_'+model,None)
        bpy.context.collection.objects.link(parent)
        parent.location=(index*4,0,0)
    occlusion=dict(bake_occlusion(parts))
    # One object per material and independently animated part.
    for (name,material_id),faces in parts.items():
        coords=[]
        indices=[]
        colors=[]
        uv=[]
        pivot=pivots.get(name,origin)
        for vs,c,tc in faces:
            indices.append(tuple(range(len(coords),len(coords)+len(vs))))
            coords.extend([v-pivot for v in vs])
            rgb=tuple((int(c[i:i+2],16)/255)**2.2 for i in [0,2,4])
            for ao in occlusion.get(id(vs),[1]*len(vs)):
                colors.append(tuple(value*ao for value in rgb)+(1,))
            uv.extend(tc)
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(coords,[],indices)
        mesh.update()
        mesh.uv_layers.new().data.foreach_set('uv',np.array(uv,dtype='f').ravel())
        col=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
        col.data.foreach_set('color',np.array(colors,dtype='f').ravel())
        obj=bpy.data.objects.new(name if name!='Coast' else 'Coast_'+material_id,mesh)
        bpy.context.collection.objects.link(obj)
        obj.location=pivot
        if model:
            obj.name=model+'__'+('Paint' if name=='Color' else name)
            obj.parent=parent
        mesh.materials.append(mats[material_id])
        print(obj.name,len(mesh.polygons))
make_assets(parts,pivots)
for i,(code,batch) in enumerate(fleet_groups.items(),1):
    make_assets(*batch,code,i)
bpy.ops.wm.save_as_mainfile(filepath=str(src/'Breakwater.blend'))
bpy.ops.export_scene.gltf(filepath=str(out/'breakwater.gltf'),export_format='GLTF_SEPARATE',export_vertex_color='ACTIVE',export_yup=True)
# Use the packed ORM's red channel for micro-occlusion in addition to vertex AO.
gltf=out/'breakwater.gltf'
data=json.loads(gltf.read_text())
for m in data['materials']:
    orm=m['pbrMetallicRoughness'].get('metallicRoughnessTexture')
    if orm:m['occlusionTexture']={**orm,'strength':.9}
gltf.write_text(json.dumps(data,indent=2))
