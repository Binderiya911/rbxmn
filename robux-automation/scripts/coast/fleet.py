"""Additional cars for Breakwater.blend. The scene builder provides the mesh primitives.
Coordinates in metres. Axle centres, window pillars, wheel radius and overhangs
are independent of the paint. Each set is occlusion-baked in isolation.
"""
# id, half width, rear, nose, rear axle, front axle, radius, sill line at glass,
# roof, glass base rear, roof trailing/leading edges, windshield foot, rim, race number
layouts = [
    ('lynx',   .956,-1.92,1.98,-1.22,1.24,.319,1.09,1.64,-1.81,-1.41,.27,1.035,'f3e7ca',24),
    ('storm',  .967,-2.25,2.21,-1.29,1.31,.33,1.095,1.57,-1.73,-.95,.26,1.07,'eaba43',55),
    ('nomad', 1.01,-2.07,2.16,-1.28,1.28,.402,1.35,2.02,-2.01,-1.81,.47,.96,'dad5c5',31),
    ('mesa',  1.026,-2.17,2.29,-1.35,1.34,.431,1.37,2.13,-2.10,-2.01,.71,1.03,'ced6da',86),
    ('viper', 1.018,-2.41,2.46,-1.40,1.47,.35,1.035,1.467,-1.99,-1.02,.035,.784,'c6c8cf',68),
    ('jackal',1.103,-2.55,2.55,-1.51,1.56,.47,1.443,2.005,-.92,-.795,.43,1.065,'f36424',46),
    ('atlas', 1.139,-2.73,2.56,-1.64,1.55,.57,1.739,2.82,.49,.58,2.06,2.46,'e3e8eb',92)
]

def use(name, material='trim'):
    global part,mat
    part,mat=name,material

def fillet(center,size,c,bevel=.05):
    x,y,z=center
    a,b,d=(u*.5 for u in size)
    t=min(a*.66,b*.66,d*.66,bevel)
    rings=[]
    for height,cut in [(-d,t),(-d+t,0),(d-t,0),(d,t)]:
        u,v=a-cut,b-cut
        rings.append([(x+i,y+j,z+height) for i,j in
            [(-u+t,-v),(u-t,-v),(u,-v+t),(u,v-t),(u-t,v),(-u+t,v),(-u,v-t),(-u,-v+t)]])
    face(c,rings[0][::-1])
    face(c,rings[-1])
    for p,q in zip(rings,rings[1:]):
        for j in range(8):
            face(c,[p[j-1],p[j],q[j],q[j-1]])

def wheel(k,y,r,spokes):
    use('Wheel'+('F' if y>0 else 'R')+('L' if k<0 else 'R'),'rubber')
    x=w-.018
    pivots[part]=V((k*x,y,r))
    depth=.174 if truck else .156 if offroad else .131 if muscle else .116
    def p(offset,radius,angle):
        return (k*(x+offset),y+cos(angle)*radius,r+sin(angle)*radius)
    def hub(a,b,size,c,n=20,end=None):
        tube(p(a,0,0),p(b,0,0),size,c,n,end)
    rim=r*(.51 if truck else .54 if offroad else .69)
    hub(-depth,depth,r*.895,'151617',24)
    hub(-depth*.8,depth*.8,r*.97,'1c1e21',24)
    hub(depth,depth+.012,r*.782,'28292b',24)
    hub(depth+.012,depth+.028,rim,alloy,24)
    hub(depth+.028,depth+.032,rim-.021,'12141c')
    hub(depth+.033,depth+.037,rim*.79,'777d84')
    hub(depth+.037,depth+.044,rim*.61,'23262d')
    # Offset caliper behind the rotating alloy spokes.
    cube(p(depth+.041,.63*rim,2.9),(.019,.072,.14),red)
    for n in range(spokes):
        a=n*2*pi/spokes
        for i in (-1,1):
            face(alloy,[p(depth+.049,.05,a+i*.22),p(depth+.059,.18,a+i*.145),
                        p(depth+.033,rim-.01,a+.11+i*.058),p(depth+.047,rim-.011,a+.11)])
        tube(p(depth+.047,.052,a),p(depth+.056,rim-.02,a+.11),.021,alloy,5,.013)
    hub(depth+.046,depth+.072,.087,alloy,10)
    hub(depth+.072,depth+.08,.045,dark,8)
    for i in range(5):
        a=i*2*pi/5
        tube(p(depth+.071,.063,a),p(depth+.082,.063,a),.011,dark,5)
    # Split tread blocks, raised shoulder, bead locks and alternating sidewall print.
    for j in range(24):
        a=j*pi/12
        for b in [-1,1]:
            start=a+.039*b
            face('313339',[p(0,r,a),p(b*depth*.83,r,start),
                           p(b*depth*.83,r,start+.166),p(0,r,a+.166)])
            face('242529',[p(b*depth*.83,r,start),p(b*depth,r*.89,start-.023),
                           p(b*depth,r*.89,start+.144),p(b*depth*.83,r,start+.166)])
        if j%12<5:
            face('d8d4c1',[p(depth+.014,r*.81,a),p(depth+.014,r*.87,a),
                          p(depth+.014,r*.87,a+.144),p(depth+.014,r*.81,a+.12)])
        if offroad and j%2==0:
            face(white,[p(depth+.03,rim-.019,a),p(depth+.03,rim-.003,a),
                        p(depth+.03,rim-.003,a+.049),p(depth+.03,rim-.019,a+.049)])

def digit(k,x,y,z,number,c):
    # Stencilled door digits on a raised enamel rally plate.
    seg=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgecd','abc','abcdefg','abcdfg']
    for i,n in enumerate(str(number)):
        o=y+(i-.5)*.156*k
        for glyph,a,b,u,v in [('a',0,1,1,.3),('d',0,-1,1,.3),('g',0,0,1,.3),
                ('f',-.43,.5,.29,1),('b',.43,.5,.29,1),('e',-.43,-.5,.29,1),('c',.43,-.5,.29,1)]:
            if glyph in seg[int(n)]:
                cube((x*k,o+k*.115*a,z+.102*b),(.006,u*.114,v*.103),c)

def panels():
    # Differing nose tapers, beltlines, greenhouse positions and rear profiles.
    use('Color','alloy')
    end=rear if not pickup else -.85
    fall=.03 if box or truck else .11 if muscle else .157
    taildrop=.03 if offroad or hatch else .095
    def row(y,width,top):
        return (y,[(width-.116,sill),(width-.026,sill+.1),(width,top-.115),
                   (width-.035,top-.046),(width-.127,top)])
    loft([row(end,w-.073,belt-taildrop),row(end+.217,w,belt-.014),row(ca,w,belt),
          row(cb,w,belt),row(nose-.323,w-.018,belt-fall*.56),row(nose,w-.103,belt-fall)],'ffffff')
    # The cab has an explicit bevel at the rain gutter and a raked screen.
    a=w-(.136 if box or truck else .157)
    b=a-(.047 if box or truck else .115)
    def cabin(y,width,z):
        return (y,[(width,belt-.04),(width,z-.057),(width-.051,z)])
    loft([cabin(ca,a,belt+.063),cabin(ra,b,roof-.012),cabin(rb,b,roof),
          cabin(cb,a,belt+.071)],'ffffff')
    if pickup:
        # Open bed, embossed rear gate, separate boxed fenders.
        for k in [-1,1]:
            fillet((k*(w-.086),(rear-.84)*.5,belt-.44),(.176,-rear-.81,.83),'ffffff')
        fillet((0,rear+.068,belt-.44),(2*w-.12,.137,.83),'ffffff')
    if truck:
        fillet((0,-1.112,1.62),(2*w-.13,3.15,1.886),'ffffff',.12)
    use('Cab','glass')
    for k in [-1,1]:
        # One sloping glass plane and separate pillars leave a real painted surround.
        def side(f,h):
            return (k*((a+.014)*(1-h)+(b+.014)*h),
                ((1-f)*ca+f*cb)*(1-h)+((1-f)*ra+f*rb)*h,belt+.043+(roof-belt-.108)*h)
        face('203448',[side(.033,.052),side(.038,.956),side(.962,.956),side(.967,.052)])
        for f in ([.35,.61] if box else [.53] if not truck else [.24]):
            face('0c121e',[side(f-.021,.048),side(f-.022,.97),side(f+.022,.97),side(f+.021,.048)])
    for foot,edge,k in [(ca,ra,-1),(cb,rb,1)]:
        face('254459',[(-a+.066,foot+k*.013,belt+.091),(a-.066,foot+k*.013,belt+.091),
                       (b-.044,edge+k*.105,roof-.032),(-b+.044,edge+k*.105,roof-.032)])
    use('Body')
    for k in [-1,1]:
        yy=cb-.21
        tube((k*(a-.04),yy,belt+.058),(k*(w+.074),yy,belt+.206),.035,dark,6)
        fillet((k*(w+.095),yy,belt+.214),(.222,.167,.122),dark,.031)
        cube((k*(w+.095),yy-.085,belt+.214),(.163,.014,.074),steel)
        tube((k*(b-.04),ra,roof-.058),(k*(b-.04),rb,roof-.046),.024,grey,6)
        if box:
            tube((k*(b-.09),ra+.17,roof+.067),(k*(b-.09),rb-.12,roof+.067),.031,steel,6)
            for y in [ra+.17,rb-.12]:
                cube((k*(b-.09),y,roof),(.08,.15,.132),dark)
        # Door reveal, rocker, kick plate and stone guard.
        for y in ([ca+.17,cb-.15] if truck or pickup else [-.62,.674]):
            tube((k*(w+.001),y,belt-.102),(k*(w-.019),y,sill+.152),.009,dark,4)
        door=1.35 if truck else 0
        cube((k*w,door-.34,belt-.131),(.04,.205,.038),dark)
        cube((k*(w-.008),0,sill+.055),(.127,ay-by-.69,.118),dark)
        tube((k*(w+.053),by+.38,sill+.018),(k*(w+.053),ay-.38,sill+.018),.043,steel,6)
        # Angled team stripes, contrasting race plate and small technical decals.
        z=belt-.315
        if truck:
            door=-.93
            z=1.88
        sx=w-.051 if truck else w+.004
        for j in range(3):
            u=door-.58+j*.131
            face([white,accent,ink][j],[(k*sx,u-.16,z-.201),(k*sx,u,z+.156),
                                       (k*sx,u+.088,z+.156),(k*sx,u-.074,z-.201)])
        cube((k*(sx+.004),door,z),(.018,.414,.345),ink)
        cube((k*(sx+.017),door,z+.014),(.012,.377,.284),white)
        digit(k,sx+.027,door,z+.014,number,ink)
        for j in range(3):
            cube((k*(sx+.004),door+.385,z-.089+j*.059),(.019,.24-j*.035,.028),[white,accent,ink][j])
        if truck:
            for j in range(7):
                cube((k*(sx+.01),-2.27+j*.12,2.2),(.039,.069,.293),dark)
            for j in range(3):
                cube((k*sx,-1.1,1.22-j*.112),(.045,2.98,.074),[white,accent,ink][j])
    if not box and not truck and not pickup:
        for j in range(2):
            for x0,x1 in [(.025,.224),(-.224,-.025)]:
                v=[(cb,belt+.017),(nose-.323,belt-fall*.56+.012),(nose,belt-fall+.012)]
                y,z=v[j]
                y1,z1=v[j+1]
                face(ink if muscle else accent,[(x0,y,z),(x1,y,z),(x1,y1,z1),(x0,y1,z1)])
    if not muscle:
        cube((0,(ra+rb)*.5,roof+.005),(.62,rb-ra-.09,.018),ink if box else accent)
    def wind(q,x):
        y=(1-q)*(cb+.013)+q*(rb+.105)
        z=(1-q)*(belt+.091)+q*(roof-.032)
        return (x,y+.013,z)
    face(ink,[wind(.87,-b+.05),wind(.87,b-.05),wind(1,b-.05),wind(1,-b+.05)])
    for j in range(5):
        u=(j-2)*.11
        face(accent if j<2 else white,[(x,y+.006,z) for x,y,z in
          [wind(.894,u),wind(.894,u+.073),wind(.974,u+.1),wind(.974,u+.027)]])
    # Windshield wipers.
    for i in [-.33,.33]:
        tube((i-.24,cb+.01,belt+.093),(i+.24,cb-.032,belt+.128),.013,dark,5)

def trim():
    use('Body')
    for k in [-1,1]:
        for y in [by,ay]:
            # Deep wheel wells, rolled lips and bolt-on fender flares.
            radius=r+.058
            lip=.154 if offroad else .108
            tube((k*(w-.205),y,r),(k*(w+.009),y,r),radius,'11131b',18)
            def arch(a,x,d):
                return (k*(w+x),y+d*cos(a),r+sin(a)*d)
            steps=8 if box else 13
            for i in range(steps):
                a=pi*i/steps
                b=pi*(i+1)/steps
                for x,u,t,v,c in [(-.072,radius+.062,lip-.017,radius+.021,ink if offroad else grey),
                                (lip-.017,radius+.021,lip,radius-.004,grey),(lip,radius-.004,lip-.005,radius-.028,dark)]:
                    face(c,[arch(a,x,u),arch(b,x,u),arch(b,t,v),arch(a,t,v)])
                if i%2==0:
                    tube(arch(a+.1,lip-.016,radius+.009),arch(a+.1,lip+.004,radius+.009),.011,steel,5)
            cube((k*(w-.01),y-radius+.013,r*.755),(lip*2,.055,r*.903),dark)
            cube((k*(w-.01),y-radius-.019,r*.39),(lip*1.96,.015,.036),accent)
            if offroad:
                tube((k*(w-.222),y-.284,.385),(k*(w-.183),y-.387,.992),.045,accent,6)
    # Split skid plate, stepped grille, brake ducts and bumper.
    h=belt-(.39 if truck else .305)
    fillet((0,nose+.03,h),(w*1.83,.153,.55 if truck else .28),dark)
    fillet((0,nose+.097,sill+.026),(w*1.84,.274,.136),grey)
    fillet((0,nose+.186,sill-.025),(1.024,.168,.113),steel if offroad else dark)
    for j in range(7):
        cube(((j-3)*.122,nose+.279,sill-.025),(.073,.02,.075),dark)
    for i in range(5 if truck else 3):
        cube((0,nose+.113,h-.09+i*.073),(.913,.027,.022),grey)
    for k in [-1,1]:
        if classic or muscle:
            for i in range(2 if muscle else 1):
                x=k*(.711-i*.238)
                tube((x,nose+.081,h),(x,nose+.15,h),.117 if muscle else .156,steel,14)
                use('Lens')
                tube((x,nose+.15,h),(x,nose+.16,h),.086 if muscle else .128,white,14)
                use('Body')
        else:
            fillet((k*.678,nose+.112,h+.017),(.484,.069,.164),grey,.025)
            use('Lens')
            for j in range(3 if not truck else 2):
                cube((k*(.562+.125*j),nose+.153,h+.03),(.103,.034,.086 if truck else .068),white)
            cube((k*.68,nose+.151,h-.043),(.38,.025,.019),accent)
            use('Body')
        if offroad:
            tube((k*.77,nose+.164,sill+.098),(k*.54,nose+.262,h+.127),.047,grey,7)
            tube((0,nose+.262,h+.127),(k*.54,nose+.262,h+.127),.047,grey,7)
        else:
            cube((k*.692,nose+.159,sill+.194),(.31,.12,.104),ink)
        for i in [-1,1]:
            tube((k*.35+i*.064,nose+.229,sill+.015),(k*.35+i*.064,nose+.307,sill-.083),.022,red,5)
        tube((k*.35-.064,nose+.307,sill-.083),(k*.35+.064,nose+.307,sill-.083),.022,red,5)
    # Rear styling is the most visible at speed.
    fillet((0,rear-.01,sill+.053),(1.82*w,.253,.2),grey)
    fillet((0,rear-.068,belt-.282),(1.78*w,.142,.247),ink)
    cube((0,rear-.15,belt-.302),(.448,.022,.158),gold)
    for i in range(5):
        cube(((i-2)*.069,rear-.165,belt-.302),(.033,.013,.084),ink)
    for k in [-1,1]:
        for j in range(3):
            x=k*(.403+j*.168)
            use('Tail')
            if muscle:
                fillet((x,rear-.149,belt-.261),(.089,.04,.192),red,.014)
            elif offroad:
                cube((k*.748,rear-.15,belt-.351+j*.078),(.244,.043,.051),red)
            else:
                cube((x,rear-.15,belt-.237+j*.013),(.136,.039,.098),red)
        use('Body')
        for x in [.54,.704]:
            tube((k*x,rear+.106,sill-.085),(k*x,rear-.225,sill-.085),.082,steel,12)
            tube((k*x,rear-.224,sill-.085),(k*x,rear-.232,sill-.085),.06,dark,12)
        for x in [.146,.307]:
            cube((k*x,rear-.074,sill-.121),(.038,.311,.18),ink)
    if box or pickup:
        # Spare on the swing-away tailgate or lying inside the tubular pickup bed.
        if box:
            tube((0,rear-.018,belt+.141),(0,rear-.313,belt+.141),.414,dark,20)
            tube((0,rear-.314,belt+.141),(0,rear-.351,belt+.141),.264,alloy,14)
            tube((0,rear-.351,belt+.141),(0,rear-.376,belt+.141),.185,ink,10)
        else:
            cube((0,-1.66,.818),(1.953,1.76,.174),dark)
            for k in [-1,1]:
                tube((k*.451,-1.786,.87),(k*.451,-1.786,1.247),.432,dark,18)
                tube((k*.451,-1.786,1.247),(k*.451,-1.786,1.255),.22,grey,12)
                tube((k*.883,-2.34,belt),(k*.84,-1.034,roof),.056,steel,6)
                tube((k*.883,-2.34,belt),(-k*.84,-1.034,roof),.041,accent,6)
                tube((k*.89,-1.058,belt),(k*.84,-1.034,roof),.044,steel,6)
    if truck:
        # Cab-over cooling grille, wind visor and exposed cargo section bracing.
        cube((0,nose+.03,1.016),(1.544,.064,.51),ink)
        for j in range(5):
            cube((0,nose+.073,.85+j*.09),(1.48,.057,.032),steel)
        fillet((0,rb+.12,roof+.044),(1.996,.42,.125),dark)
        for k in [-1,1]:
            cube((k*1.185,cb-.31,2.024),(.19,.157,.437),ink)
            tube((k*.965,cb-.31,2.29),(k*1.185,cb-.31,2.238),.027,steel,5)
            for i in range(3):
                cube((k*1.15,.413,.717+i*.143),(.19,.534,.045),steel)
            for z in [1.39,1.51,2.443]:
                cube((k*1.099,-1.11,z),(.04,2.88,.066),accent if z<1.41 else white)
            for u in [-2.48,-1.794,.256]:
                cube((k*1.108,u,1.925),(.046,.052,1.244),ink)
            for j in range(4):
                cube((k*.712,rear-.064,1.792+j*.168),(.16,.044,.078),accent if j%2 else white)
            cube((k*.757,-1.066,2.573),(.156,2.92,.04),accent)
            tube((k*.874,rear+.22,.883),(k*.874,rear+.22,2.612),.075,grey,8)
            cube((k*.71,rear+.018,2.023),(.219,.13,.975),dark)
        for j in range(5):
            cube((0,rear+.014,1.723+j*.118),(.842,.181,.068),grey)
        for j in range(5):
            cube(((j-2)*.292,rb+.339,roof+.048),(.126,.025,.058),gold)
    if classic:
        cube((0,nose+.118,h),(.943,.024,.209),white)
        for i in range(9):
            cube(((i-4)*.104,nose+.138,h),(.059,.032,.133),ink)
        for k in [-1,1]:
            for j in [1,2]:
                cube((k*(w+.004),0,belt-.442-j*.073),(.02,1.544,.049),accent)
    if pickup:
        for k in [-1,1]:
            for i in range(3):
                y=-2.273+i*.235
                face(ink if i!=1 else orange,[(k*(w+.007),y,1.35),(k*(w+.007),y+.18,1.35),
                    (k*(w+.007),y+.51,1.072),(k*(w+.007),y+.342,1.072)])
            cube((k*.52,1.79,belt+.024),(.4,.682,.06),dark)
            for j in range(4):
                cube((k*.52,1.56+j*.134,belt+.069),(.384,.032,.024),orange)
    if model=='nomad':
        for k in [-1,1]:
            for j in range(3):
                cube((k*.402,nose-.634,belt+.018),(.057,.886,.044),white)
                cube((k*.738,ra+.35+j*.235,roof+.012),(.056,.12,.039),steel)
            cube((k*(w+.015),0,belt-.537),(.043,1.19,.113),white)
    if rally:
        # A recessed radiator behind a trapezoidal intake and paired ducts.
        cube((0,nose+.179,sill+.203),(.771,.087,.241),ink)
        for j in range(5):
            cube((0,nose+.229,sill+.121+j*.04),(.697,.017,.011),steel)
        for k in [-1,1]:
            for j in range(3):
                cube((k*.546,1.263+j*.106,belt+.009-j*.009),(.214,.061,.034),dark)
            cube((k*.537,rear-.033,belt-.021),(.542,.191,.081),ink)
            cube((k*.623,rear-.132,belt-.049),(.281,.035,.062),accent)
        fillet((0,1.318,belt+.032),(.636,.468,.121),ink)
        cube((0,1.56,belt+.046),(.526,.026,.066),grey)
        fillet((0,-.062,roof+.044),(.511,.419,.107),ink)
        tube((0,ra+.19,roof),(.01,ra+.023,roof+.36),.011,grey,5)
    if muscle:
        for i in range(6):
            u=.12+i*.148
            cube((0,ca+(ra-ca)*u-.021,belt+.101+(roof-belt)*u),(1.46,.109,.028),ink)
        for k in [-1,1]:
            for j in range(3):
                cube((k*.55,1.32+j*.14,belt+.016-j*.01),(.247,.064,.041),ink)
    if classic:
        use('Body')
        fillet((0,(ra+rb)*.5,roof+.037),(1.814,rb-ra+.081,.116),white)

def upgrades():
    # Independent meshes for each car's front kit, aero/suspension and power upgrade.
    use('Lights')
    if model in ('lynx','storm','viper'):
        y=nose+.227
        z=belt-.134
        cube((0,y,z-.112),(1.02,.071,.069),steel)
        for i in range(2 if muscle else 4):
            x=(i-.5)*.479 if muscle else (i-1.5)*.234
            tube((x,y-.161,z),(x,y+.037,z),.116,ink,12)
            tube((x,y+.037,z),(x,y+.049,z),.088,gold,12)
    else:
        for k in [-1,1]:
            cube((k*.595,rb-.14,roof+.077),(.058,.11,.219),grey)
        cube((0,rb-.14,roof+.208),(1.414,.14,.146),ink)
        for i in range(8):
            cube(((i-3.5)*.174,rb-.065,roof+.213),(.142,.035,.107),gold)
    use('Wing')
    if box:
        for x in [-.726,.726]:
            cube((x,(ra+rb)/2,roof+.211),(.058,rb-ra-.094,.098),grey)
        for i in range(7):
            y=ra+.23+i*(rb-ra-.46)/6
            cube((0,y,roof+.146),(1.561,.083,.059),ink)
        for k in [-1,1]:
            fillet((k*.422,ra+.772,roof+.32),(.624,.867,.27),accent)
            for a in [-1,1]:
                cube((k*.422+a*.193,ra+.772,roof+.462),(.046,.859,.017),ink)
    elif pickup or truck:
        for k in [-1,1]:
            tube((k*.94,by+.42,sill),(k*1.158,by+.681,sill+.233),.039,accent,6)
            tube((k*1.158,by+.681,sill+.233),(k*1.158,ay-.584,sill+.233),.051,accent,6)
            tube((k*1.158,ay-.584,sill+.233),(k*.92,ay-.323,sill),.039,accent,6)
            for y in [by,ay]:
                for i in range(4):
                    tube((k*1.021,y-.468,.75+i*.064),(k*1.09,y-.47,.775+i*.064),.078,accent,7)
    else:
        z=roof+.087 if hatch else belt+(.187 if muscle else .45)
        y=ra-.156 if hatch else rear+.084
        for k in [-1,1]:
            tube((k*.664,y+.126,z-(.161 if hatch else z-belt+.091)),(k*.683,y,z),.048,grey,6)
            if not muscle:
                cube((k*.997,y,z),(.059,.351,.214),accent)
        fillet((0,y,z),(2.041,.307,.082),ink,.026)
        cube((0,y-.155,z+.022),(1.94,.02,.038),accent)
    use('Turbo')
    if muscle:
        fillet((0,1.338,belt+.187),(.671,.69,.423),steel)
        for i in [-1,0,1]:
            tube((i*.201,1.516,belt+.281),(i*.201,1.799,belt+.281),.098,ink,10)
            tube((i*.201,1.799,belt+.281),(i*.201,1.824,belt+.281),.07,red,10)
    elif offroad:
        for k in ([-1,1] if truck or pickup else [1]):
            tube((k*w,cb+.131,belt-.23),(k*.952,rb+.174,roof+.044),.073,grey,9)
            tube((k*.952,rb+.174,roof+.044),(k*.952,rb+.385,roof+.103),.085,ink,9,.105)
            tube((k*.952,rb+.385,roof+.103),(k*.952,rb+.391,roof+.104),.079,steel,9)
    else:
        cube((0,nose+.234,sill+.133),(.807,.126,.254),ink)
        for j in range(6):
            cube((0,nose+.301,sill+.036+j*.037),(.791,.023,.018),steel)
        for k in [-1,1]:
            tube((k*.457,nose+.245,sill+.042),(k*.597,nose+.145,sill+.162),.063,accent,8)

w,offroad,muscle,truck,alloy=.977,False,True,False,'eead3a'
for k in [-1,1]:
    for y in [-1.39,1.42]:
        wheel(k,y,.36,6)
fleet_groups={}
original_parts,original_pivots=parts,pivots
for layout in layouts:
    model,w,rear,nose,by,ay,r,belt,roof,ca,ra,rb,cb,alloy,number=layout
    parts,pivots=defaultdict(list),{}
    offroad=model in ('nomad','mesa','jackal','atlas')
    hatch,muscle,pickup,truck,classic=(model==m for m in ('lynx','viper','jackal','atlas','mesa'))
    box=model in ('nomad','mesa')
    rally=model in ('lynx','storm')
    accent={'lynx':'e5333c','storm':'ffcd25','nomad':'d93428','mesa':'fff1b3',
            'viper':'ded9ba','jackal':'fe6124','atlas':'fcac15'}[model]
    ink='111928'
    sill=r*.92
    panels()
    trim()
    upgrades()
    for k in [-1,1]:
        for y in [by,ay]:
            wheel(k,y,r,{'lynx':10,'storm':12,'viper':5,'nomad':6,'mesa':8,'jackal':7,'atlas':9}[model])
    fleet_groups[model]=(parts,pivots)
parts,pivots=original_parts,original_pivots
