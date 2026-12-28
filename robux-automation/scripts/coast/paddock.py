"""Pit 07 and race landmarks. Executed in the Blender scene builder."""
# A freestanding workshop, displayed by itself when the race is not running.
part='Pit'
at(origin)
mat='track'
face('6c7581',[(-12,-12,0),(12,-12,0),(12,12,0),(-12,12,0)],[(0,0),(4,0),(4,4),(0,4)])
mat='trim'
cube((0,0,7.8),(24,24,.2),'111a27')
for a in range(4):
    at(origin,a*pi/2)
    cube((0,-11.6,3.74),(24,.23,7.6),'263248')
    cube((0,-11.43,.82),(24,.18,1.62),'142032')
    cube((0,-11.32,1.51),(24,.09,.16),orange)
    for i in range(-5,6):
        cube((i*2,-11.23,3.85),(.18,.26,7.7),'111b2b')
        cube((i*2,-11.08,1.19),(.24,.11,2.38),gold)
        if i==5:continue
        part='PitGlow'
        cube((i*2+1,-11.38,4.2),(1.84,.05,1.87),'76afd0' if a%2 else 'ffc891')
        part='Pit'
        for z in [3.65,4.18,4.72]:
            cube((i*2+1,-11.28,z),(1.9,.14,.069),dark)
        cube((i*2+1,-11.27,4.18),(.07,.14,2),dark)
    for x in [-8,-4,0,4,8]:
        cube((x,-10.91,3.8),(.24,.38,7.6),'141525')
        tube((x,-10.85,3.7),(x,-8,7.5),.14,'151829',5)
        cube((x,-6,7.4),(.24,12,.29),'151829')
        cube((x,-6.25,6.35),(2.7,.49,.17),dark)
        part='PitGlow'
        cube((x,-6.25,6.21),(2.58,.39,.115),white)
        part='Pit'
        for i in [-1,1]:
            tube((x+i,-6.25,6.4),(x+i,-6.25,7.8),.028,steel,4)
    # Parts cabinets, rims, tools and a race team flag.
    for i in range(3):
        x=1.5+i*1.45
        cube((x,-9.87,.61),(1.35,.84,1.18),'901d19' if i!=1 else '1a344a')
        cube((x,-9.86,1.23),(1.41,.94,.08),'708290')
        for j in range(6):
            cube((x,-9.44,.21+j*.17),(1.24,.065,.034),steel)
        for j in range(i+1):
            cube((x-.4+j*.16,-9.77,1.44),(.117,.14,.34),[red,white,blue][j])
    for x in [-3,-4.2,-5.4]:
        for j in range(3+int(x)%3):
            tube((x,-9.04,j*.366),(x,-9.04,j*.366+.35),.49,rub,14)
            tube((x,-9.04,j*.366+.35),(x,-9.04,j*.366+.36),.32,grey,14)
        cube((x,-9,.043),(1.1,1.12,.08),dark)
    for x in [-7,6]:
        cube((x,-10.3,3.41),(2.3,.05,4.31),'122137')
        for j in range(3):
            z=2.7+j*.62
            face(gold if j<2 else orange,[(x-1.08,-10.22,z),(x+1.08,-10.22,z+1.1),
                                        (x+1.08,-10.22,z+1.53),(x-1.08,-10.22,z+.43)])
        for i in range(6):
            cube((x-.94+i*.377,-10.22,1.59+i%2*.36),(.374,.02,.365),white)
    for i in range(25):
        a0=i*.06283
        def ring(r,b):return (r*cos(b),r*sin(b),.012)
        face(gold if i in [0,1,2,4] else 'a7a69c',
             [ring(3.56,a0),ring(3.63,a0),ring(3.63,a0+.059),ring(3.56,a0+.059)])
    for i in range(-10,11):
        cube((i*.34,-3.91,.012),(.104,.21,.012),'dfb43a',-.4)
    for i in [-8,-4,4,8]:
        cube((i,-6,.004),(.012,12,.004),dark)
    cube((0,-4.7,.012),(5,.24,.02),dark)
    part='PitGlow'
    cube((0,-4.7,.03),(4.9,.117,.02),white)
    part='Pit'
at(origin)
part='Coast'
# Stone arches over the road. The centre is high enough for the chase camera.
mat='land'
for i in [int(N*.26),int(N*.53)]:
    here(i,0)
    for k in [-1,1]:
        tube((k*18,0,-6),(k*17,0,9),6.6,'ad4e33',7,6.3)
        tube((k*17,0,9),(k*13,0,16),6.34,'dc8852',7,6)
        tube((k*14,0,16),(k*12,0,22),7.4,'9c513e',8,5.6)
        tube((k*12,0,22),(k*12,0,27),5.71,'db8b54',8,3.8)
    tube((-15,0,18),(15,0,17),5,'c57546',8,4.5)
    at(origin)

# Orange rally gates on the approach to the port.
mat='trim'
for i in list(range(13,45,7))+list(range(408,451,6))+list(range(N-40,N-5,8)):
    for k in [-1,1]:
        here(i,10.71*k)
        tube((0,0,0),(0,0,6),.053,dark,5)
        for j in range(10):
            w=k*(1.25 if j<8 else 1.25-(j-7)*.25)
            z=1.5+j*.43
            c=orange if j<5 else (white if j%2 else dark)
            face(c,[(0,0,z),(w,.24,z),(w,.24,z+.435),(0,0,z+.435)])
        at(origin)

# Wayfinding above the headlands. Distinct striped hot-air balloons.
for i,offset,altitude,accent in [(86,-55,29,'e02915'),(125,-75,53,'127aad'),(321,-34,35,'ff6d19'),(507,36,30,'ffc213')]:
    here(i,offset,altitude)
    cube((0,0,0),(2,2,1.55),'563939')
    for x in [-.82,.82]:
        for y in [-.82,.82]:
            tube((x,y,.74),(x*1.75,y*1.75,4.7),.063,dark,5)
    rings=[]
    for height,rad in [(4,2),(7,4.5),(10,6.25),(13,6.8),(16.2,6.4),(19,4.7),(20.5,2.8),(20.8,.08)]:
        rings.append([(cos(j*pi/12)*rad,sin(j*pi/12)*rad,height) for j in range(24)])
    for level,(lo,hi) in enumerate(zip(rings,rings[1:])):
        for j in range(24):
            col=white if j%4==0 else accent
            if level in [0,6]:col=dark
            if level==2:col=white if j%2==0 else dark
            face(col,[lo[j-1],lo[j],hi[j],hi[j-1]])
    at(origin)
