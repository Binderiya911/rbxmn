"""UV materials for Breakwater. Run in Blender via build.py."""
import bpy
import numpy as np


def store_map(folder, name, data, srgb=False):
    size = data.shape[0]
    image = bpy.data.images.new(name, width=size, height=size, alpha=False)
    if not srgb:
        image.colorspace_settings.name = 'Non-Color'
    pixels = np.ones((size, size, 4), dtype='f')
    pixels[:, :, :3] = np.clip(data, 0, 1)
    image.pixels.foreach_set(pixels.ravel())
    image.filepath_raw = str(folder / (name+'.png'))
    image.file_format = 'PNG'
    image.save()
    image.pack()
    return image


def noise(rng, size, rows, cols=None):
    # Smooth, periodic value noise. Resample both axes separately.
    cols = cols or rows
    grid = rng.standard_normal((rows, cols))
    for n in (cols, rows):
        t = np.arange(size)*n/size
        i = t.astype(int)
        f = (t-i)**2*(3-2*(t-i))
        grid = (grid[:, i]*(1-f)+grid[:, (i+1)%n]*f).T
    return grid


def enamel(rng, size, fine, broad):
    # Two side projections and an orthographic top projection, each in metres.
    v, u = np.mgrid[0:size, 0:size]/size
    side = v < .625
    z = .25+(v % .3125)*5.28
    y = (u-.5)*4.8
    x = (v-.8125)*5.6
    sign = np.where(v < .3125, 1, -1)
    along = sign*y
    ink = np.zeros((size, size, 3))
    # Saturated red acts as a paint mask in the browser. All ink is neutral.
    ink[:] = [1, 0, 0]
    navy = [.008, .014, .029]
    ivory = [.99, .94, .79]
    silver = [.54, .60, .64]
    band = z + .31*along
    ink[side & (band < .99)] = navy
    ink[side & (band > .89) & (band < .924)] = silver
    ink[side & (band > 1.03) & (band < 1.12)] = ivory
    ink[side & (band > 1.18) & (band < 1.212)] = navy
    # Checker stripe just above the sill and white angular rear quarter.
    checker = (np.floor(18*along)+np.floor(18*z)) % 2
    ink[side & (z < .73) & (checker == 0)] = ivory
    ink[side & (along < -1.15) & (band < .48)] = ivory
    ink[side & (np.abs(np.abs(along)-.72) < .008)] = navy
    # Matching double stripe on the roof and bonnet.
    band2 = np.abs(x)
    ink[~side & (band2 < .395)] = navy
    ink[~side & (band2 < .325) & (band2 > .036)] = ivory
    ink[~side & (np.abs(band2-.45) < .021)] = ivory
    ink[~side & (np.abs(band2-.62)<.09) & (y > 1.3) & (y < 1.83) &
        (((y+.28*band2)*15 % 1) < .54)] = navy

    # 07 is a hand-drawn stencil. The number faces the spectator on both doors.
    def number(a,b,mask):
        ink[mask & (abs(a)<.32) & (abs(b)<.224)] = navy
        ink[mask & (abs(a)<.3) & (abs(b)<.202)] = ivory
        a = a-.152*b
        left = abs(a+.118)
        outer = (left < .101) & (abs(b)<.155) & (left+abs(b)<.218)
        inner = (left < .034) & (abs(b)<.093)
        seven = (a>.018) & (a<.229) & (b<.155) & (b>.092)
        seven |= (abs(a-.137-.41*b)<.036) & (abs(b)<.151)
        ink[mask & ((outer & ~inner) | seven)] = navy
    number(y, z-.926, side)
    number(x*.65, (y+.16)*.65, ~side)
    # Alternate roof and door stencils for the three rivals, tucked under the rear glass.
    digits=['111101101101111','010110010010111','111001111100111',
            '111001111001111','101101111001001','111100111001111',
            '111100111101111','111001001001001','111101111101111','111101111001111']
    for offset,code in zip([-.48,0,.48],['18','42','93']):
        a,b=y+1.33,x-offset
        frame=(abs(a)<.337)&(abs(b)<.232)&(~side)
        ink[frame]=navy
        ink[frame&(abs(a)<.3)&(abs(b)<.20)]=ivory
        for j,digit in enumerate(code):
            for index,bit in enumerate(digits[int(digit)]):
                if bit=='0':continue
                px=(j-.5)*.244+(index%3-1)*.065
                pz=(2-index//3)*.058
                ink[frame&(abs(a-.13*b-px)<.034)&(abs(b-pz)<.03)]=navy
    # Chips and fine horizontal scratches. Give the rocker panels a sandy tide line.
    dust = np.where(side, np.clip((.88-z+fine*.065+broad*.064)*1.62,0,.88),.018)
    scratches = noise(rng, size, size, 50)
    chip = ((scratches > 2.15) & (fine > -.6)) | (fine+broad*.45 > 2.58)
    ink[chip] = [.34,.36,.38]
    ink *= np.clip(.9+.045*fine+.05*broad,.62,1)[:,:,None]
    ink += dust[:,:,None]*np.array([.005,.003,.002])
    grime = dust*np.clip(fine*.3+.44,0,.9)
    ink = ink*(1-grime[:,:,None]) + grime[:,:,None]*np.array([.36,.245,.135])
    height = .006*fine+ .018*broad - .14*chip - .028*(ink[:,:,0] < .2)
    return ink, height, .228+.045*broad+.028*fine+.35*dust+.39*chip, .38-.27*dust


def maps(folder, name, size, seed):
    rng = np.random.default_rng(seed)
    fine = noise(rng,size,size)
    broad = noise(rng,size,9)
    mid = noise(rng,size,48)
    if name == 'livery':
        albedo, height, rough, metal = enamel(rng,size,fine,broad)
    elif name == 'tar':
        crack = np.maximum(0, 1-abs(noise(rng,size,6)+.12*mid+.038*fine)*17)
        aggregate = .46*mid+.43*fine+.25*noise(rng,size,156)
        shoulder = np.exp(-((np.abs(np.arange(size)/size-.5)-.138)/.055)**2)
        albedo = (.834+.06*broad+.171*aggregate-.43*crack-.146*shoulder)[:,:,None]
        height = .18*aggregate-.52*crack
        rough, metal = .8+.07*mid-.16*shoulder+.08*fine, 0
    elif name == 'strata':
        layers = noise(rng,size,72,6)
        seam = np.exp(-abs(layers+.27*broad+.12*mid)*9)
        grain = .044*fine+.045*mid+.085*broad+.048*layers-.17*seam
        albedo = (.805+grain)[:,:,None]*np.array([1,.975,.946])
        height = .11*fine+.20*mid+.26*layers-.36*seam
        rough,metal=.887+.043*mid,0
    else:
        wear = np.maximum(0,noise(rng,size,size,9)-1.6)
        albedo = (.82+.029*fine+.052*broad-.29*wear)[:,:,None]
        height = .037*fine-.15*wear
        rough,metal=.47+.082*broad+.058*fine+.22*wear,.29
    dx,dy = (np.roll(height,1,i)-np.roll(height,-1,i) for i in (1,0))
    normal = np.dstack((dx,dy,np.ones_like(dx)))
    normal /= np.linalg.norm(normal,axis=2)[:,:,None]
    # RGB packed occlusion, perceptual roughness, metallic. Recesses hold more dirt.
    orm = np.ones_like(normal)
    orm[:,:,0]=1+np.minimum(0,height)*.81
    orm[:,:,1]=np.clip(rough,.12,1)
    orm[:,:,2]=metal
    return (store_map(folder,name,albedo,True),
            store_map(folder,name+'_n',.5+.5*normal),
            store_map(folder,name+'_orm',orm))


def pbr(material, maps, strength):
    tree = material.node_tree
    shader = tree.nodes.get('Principled BSDF')
    for i,tex in enumerate(maps[1:]):
        t = tree.nodes.new('ShaderNodeTexImage')
        t.image=tex
        t.location=(-775,-365-320*i)
        if i==0:
            node=tree.nodes.new('ShaderNodeNormalMap')
            node.location=(-362,-340)
            node.inputs['Strength'].default_value=strength
            tree.links.new(t.outputs[0],node.inputs['Color'])
            tree.links.new(node.outputs[0],shader.inputs['Normal'])
        else:
            node=tree.nodes.new('ShaderNodeSeparateColor')
            node.location=(-362,-680)
            tree.links.new(t.outputs[0],node.inputs[0])
            tree.links.new(node.outputs[1],shader.inputs['Roughness'])
            tree.links.new(node.outputs[2],shader.inputs['Metallic'])

def bake_occlusion(parts):
    """Local hemispherical visibility from the actual meshes. Bake into vertex color."""
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    from math import cos,sin
    rays = {}
    for static, count, radius in ((False,12,.67),(True,8,6.8)):
        if static and not any(name=='Coast' for name,_ in parts):continue
        vertices=[]
        faces=[]
        for (name,_), group in parts.items():
            if name.startswith('Pit') or (name=='Coast')!=static or name in ('Water','Wing','Lights','Turbo','Lens'): continue
            for vs,_,_ in group:
                start=len(vertices)
                vertices.extend(vs)
                faces.append(tuple(range(start,start+len(vs))))
        tree=BVHTree.FromPolygons(vertices,faces)
        directions=[]
        for i in range(count):
            z=((i+.5)/count)**.5
            a=i*2.39996
            r=(1-z*z)**.5
            directions.append(Vector((r*cos(a),r*sin(a),z)))
        def visibility(p,n):
            key=tuple(round(x,2) for x in (*p,*n))
            if key in rays:return rays[key]
            rotation=n.to_track_quat('Z','Y')
            occluded=0
            for d in directions:
                offset=rotation@d
                distance=tree.ray_cast(p,offset,radius)[3]
                if distance is not None:occluded+=1-distance/radius
                elif not static and offset.z<0:occluded+=max(0,1+p.z/(offset.z*radius))
            ao=1-.81*occluded/count
            rays[key]=ao
            return ao
        for (name,material),group in parts.items():
            if name.startswith('Pit') or (name=='Coast')!=static or name=='Water' or (static and material=='trim'):continue
            for vs,_,_ in group:
                center=sum(vs,Vector())/len(vs)
                normal=(vs[1]-vs[0]).cross(vs[2]-vs[0]).normalized()
                if static and (material=='track' or abs(normal.z)>.72) and normal.z<0:normal.negate()
                if normal.length<.5:continue
                if not static and normal.dot(center-Vector((0,0,.81)))<0:normal.negate()
                offset=normal*(.059 if static else .006)
                yield id(vs),[visibility(p.lerp(center,.04)+offset,normal) for p in vs]
