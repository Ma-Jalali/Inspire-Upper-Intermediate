"""Building blocks for the Library pictures (Blender, Cycles). z is up, the camera looks along +y."""
import bpy, math, random, os
from mathutils import Vector, Matrix, Euler, noise
C = bpy.context; D = bpy.data
_g = [None]; R = random.Random(7)

def lin(h, a=1):
    h = h.lstrip('#'); v = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple((x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4) for x in v) + (a,)
_m = {}
def M(c, r=.55, m=0, e=0, s=0, t=0, coat=0, bump=0, bs=14, a=1, sheen=0, c2=None, cs=4, wave=0, ior=1.45):
    """colour, roughness, metal, glow, skin-like softness, glass, varnish, bumps, second colour in patches"""
    if not isinstance(c, str): return c
    k = (c, r, m, e, s, t, coat, bump, bs, a, sheen, c2, cs, wave)
    if k in _m: return _m[k]
    x = D.materials.new('m'); x.use_nodes = True; n = x.node_tree.nodes; l = x.node_tree.links; b = n['Principled BSDF']
    I = b.inputs; I['Base Color'].default_value = lin(c); I['Roughness'].default_value = r; I['Metallic'].default_value = m; I['IOR'].default_value = ior
    if e: I['Emission Color'].default_value = lin(c); I['Emission Strength'].default_value = e
    if s: I['Subsurface Weight'].default_value = s; I['Subsurface Radius'].default_value = (1, .45, .3); I['Subsurface Scale'].default_value = .12
    if t: I['Transmission Weight'].default_value = t
    if coat: I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = .08
    if sheen: I['Sheen Weight'].default_value = sheen
    if a < 1: I['Alpha'].default_value = a
    if bump or c2:
        tc = n.new('ShaderNodeTexCoord')
        if c2:
            t2 = n.new('ShaderNodeTexNoise'); t2.inputs['Scale'].default_value = cs; t2.inputs['Detail'].default_value = 6; l.new(tc.outputs['Object'], t2.inputs['Vector'])
            rp = n.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].position = .38; rp.color_ramp.elements[1].position = .64
            rp.color_ramp.elements[0].color = lin(c); rp.color_ramp.elements[1].color = lin(c2); l.new(t2.outputs[0], rp.inputs[0]); l.new(rp.outputs[0], I['Base Color'])
        if bump:
            if wave: t1 = n.new('ShaderNodeTexWave'); t1.inputs['Distortion'].default_value = wave; t1.inputs['Detail'].default_value = 3
            else: t1 = n.new('ShaderNodeTexNoise'); t1.inputs['Detail'].default_value = 8
            t1.inputs['Scale'].default_value = bs; l.new(tc.outputs['Object'], t1.inputs['Vector'])
            bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .05; l.new(t1.outputs[0 if not wave else 1], bp.inputs['Height']); l.new(bp.outputs[0], I['Normal'])
    _m[k] = x; return x
def grad(c1, c2, r=.6, axis=2, lo=0, hi=1, e=0, mid=None):
    """a colour that changes from c1 at lo to c2 at hi (world space)"""
    x = D.materials.new('g'); x.use_nodes = True; n = x.node_tree.nodes; l = x.node_tree.links; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = r
    g = n.new('ShaderNodeNewGeometry'); s = n.new('ShaderNodeSeparateXYZ'); mr = n.new('ShaderNodeMapRange'); rp = n.new('ShaderNodeValToRGB')
    mr.inputs[1].default_value = lo; mr.inputs[2].default_value = hi; l.new(g.outputs['Position'], s.inputs[0]); l.new(s.outputs[axis], mr.inputs[0]); l.new(mr.outputs[0], rp.inputs[0])
    rp.color_ramp.elements[0].color = lin(c1); rp.color_ramp.elements[1].color = lin(c2); rp.color_ramp.interpolation = 'EASE'
    if mid: q = rp.color_ramp.elements.new(.5); q.color = lin(mid)
    l.new(rp.outputs[0], b.inputs['Base Color'])
    if e: l.new(rp.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = e; b.inputs['Base Color'].default_value = (0, 0, 0, 1); l.remove(b.inputs['Base Color'].links[0])
    return x

class G:
    """everything made inside is one group: with G((x,y,z), rot, scale):"""
    def __init__(s, at=(0, 0, 0), rot=(0, 0, 0), k=1): s.a = (at, rot, k)
    def __enter__(s):
        o = D.objects.new('g', None); C.collection.objects.link(o); at, rot, k = s.a; put(o, at, rot); o.scale = (k,)*3 if not isinstance(k, tuple) else k; _g.append(o); return o
    def __exit__(s, *a): _g.pop()
def put(o, at=(0, 0, 0), rot=(0, 0, 0)):
    o.location = at; o.rotation_euler = [math.radians(v) for v in rot]; o.parent = _g[-1]; return o
def _fin(o, c, smooth=True):
    if c is not None: o.data.materials.clear(); o.data.materials.append(M(c))
    if smooth and hasattr(o.data, 'polygons'):
        for p in o.data.polygons: p.use_smooth = True
    return o
def mesh(v, f, c, at=(0, 0, 0), rot=(0, 0, 0), smooth=True):
    m = D.meshes.new('m'); m.from_pydata(v, [], f); m.update(); o = D.objects.new('o', m); C.collection.objects.link(o); put(o, at, rot); return _fin(o, c, smooth)
def sub(o, n=2): x = o.modifiers.new('s', 'SUBSURF'); x.levels = x.render_levels = n; return o
def bev(o, b, n=4):
    if b: x = o.modifiers.new('b', 'BEVEL'); x.width = b; x.segments = n; x.limit_method = 'ANGLE'; x.angle_limit = math.radians(35); y = o.modifiers.new('w', 'WEIGHTED_NORMAL'); y.keep_sharp = True
    return o
def rough(o, k=.05, s=2, seed=0):
    """uneven, hand-made surface"""
    t = D.textures.new('t', 'CLOUDS'); t.noise_scale = 1/s; x = o.modifiers.new('d', 'DISPLACE'); x.texture = t; x.strength = k; x.texture_coords = 'GLOBAL' if seed else 'LOCAL'; return o
def box(at, sz, c, b=.06, rot=(0, 0, 0)):
    w, d, h = [v/2 for v in sz]; v = [(x*w, y*d, z*h) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    return bev(mesh(v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], c, at, rot), min(b, min(sz)*.48))
def sph(at, r, c, rot=(0, 0, 0), seg=48):
    r = (r, r, r) if not isinstance(r, tuple) else r; n = seg//2; v = []; f = []
    for i in range(n+1):
        t = math.pi*i/n
        for j in range(seg): a = 2*math.pi*j/seg; v.append((r[0]*math.sin(t)*math.cos(a), r[1]*math.sin(t)*math.sin(a), r[2]*math.cos(t)))
    for i in range(n):
        for j in range(seg): k = (j+1) % seg; f.append((i*seg+j, (i+1)*seg+j, (i+1)*seg+k, i*seg+k))
    return mesh(v, f, c, at, rot)
def lathe(p, c, at=(0, 0, 0), rot=(0, 0, 0), seg=72, smooth=True, k=6):
    """turned on a wheel: p = [(radius, height)...]"""
    if smooth and len(p) > 2:
        q = []; 
        for i in range(len(p)-1):
            a, b, d, e = p[max(0, i-1)], p[i], p[i+1], p[min(len(p)-1, i+2)]
            for j in range(k):
                t = j/k; q.append(tuple(max(0, .5*(2*b[n]+(d[n]-a[n])*t+(2*a[n]-5*b[n]+4*d[n]-e[n])*t*t+(3*b[n]-a[n]-3*d[n]+e[n])*t**3)) if n == 0 else .5*(2*b[n]+(d[n]-a[n])*t+(2*a[n]-5*b[n]+4*d[n]-e[n])*t*t+(3*b[n]-a[n]-3*d[n]+e[n])*t**3) for n in (0, 1)))
        p = q+[p[-1]]
    v = [(r*math.cos(2*math.pi*j/seg), r*math.sin(2*math.pi*j/seg), z) for r, z in p for j in range(seg)]
    f = [(i*seg+j, i*seg+(j+1) % seg, (i+1)*seg+(j+1) % seg, (i+1)*seg+j) for i in range(len(p)-1) for j in range(seg)]
    return mesh(v, f, c, at, rot)
def cyl(at, r, h, c, b=.05, rot=(0, 0, 0), r2=None, seg=64):
    r2 = r if r2 is None else r2; v = []; n = seg
    for q, z in ((r, -h/2), (r2, h/2)): v += [(q*math.cos(2*math.pi*j/n), q*math.sin(2*math.pi*j/n), z) for j in range(n)]
    f = [tuple(reversed(range(n))), tuple(range(n, 2*n))]+[(j, (j+1) % n, n+(j+1) % n, n+j) for j in range(n)]
    return bev(mesh(v, f, c, at, rot), min(b, h*.45, max(r, r2)*.45))
def tor(at, Rr, r, c, rot=(0, 0, 0), arc=360, seg=80):
    v = []; n = 20; s = seg; full = arc >= 360
    for i in range(s+(0 if full else 1)):
        a = math.radians(arc)*i/s
        for j in range(n): t = 2*math.pi*j/n; v.append(((Rr+r*math.cos(t))*math.cos(a), (Rr+r*math.cos(t))*math.sin(a), r*math.sin(t)))
    f = [(i*n+j, ((i+1) % s if full else i+1)*n+j, ((i+1) % s if full else i+1)*n+(j+1) % n, i*n+(j+1) % n) for i in range(s) for j in range(n)]
    return mesh(v, f, c, at, rot)
def tube(p, r, c, at=(0, 0, 0), rot=(0, 0, 0), close=False, rs=None, smooth=True):
    """a rope, arm or stem through the points; rs = thickness at each point"""
    cu = D.curves.new('c', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 8; cu.resolution_u = 14; cu.use_fill_caps = True
    if smooth:
        s = cu.splines.new('BEZIER'); s.bezier_points.add(len(p)-1)
        for i, q in enumerate(p): b = s.bezier_points[i]; b.co = q; b.handle_left_type = b.handle_right_type = 'AUTO'; b.radius = rs[i] if rs else 1
    else:
        s = cu.splines.new('POLY'); s.points.add(len(p)-1)
        for i, q in enumerate(p): s.points[i].co = (*q, 1); s.points[i].radius = rs[i] if rs else 1
    s.use_cyclic_u = close; o = D.objects.new('t', cu); C.collection.objects.link(o); put(o, at, rot); cu.materials.append(M(c)); return o
def limb(p, r, c, **k):
    """a tube with round ends"""
    tube(p, r, c, **k); rs = k.get('rs') or [1]*len(p); at = k.get('at', (0, 0, 0))
    with G(at, k.get('rot', (0, 0, 0))): sph(p[0], r*rs[0], c, seg=24); sph(p[-1], r*rs[-1], c, seg=24)
def shape(ps, d, c, at=(0, 0, 0), rot=(0, 0, 0), b=.03, smooth=False):
    """a cut-out facing the camera: ps = outline(s) in (x, z), d = thickness"""
    if not isinstance(ps[0][0], (tuple, list)): ps = [ps]
    cu = D.curves.new('s', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = max(.001, d/2-b); cu.bevel_depth = b; cu.bevel_resolution = 4; cu.resolution_u = 16
    for p in ps:
        s = cu.splines.new('BEZIER' if smooth else 'POLY')
        if smooth:
            s.bezier_points.add(len(p)-1)
            for i, q in enumerate(p): k = s.bezier_points[i]; k.co = (q[0], q[1], 0); k.handle_left_type = k.handle_right_type = 'AUTO'
        else:
            s.points.add(len(p)-1)
            for i, q in enumerate(p): s.points[i].co = (q[0], q[1], 0, 1)
        s.use_cyclic_u = True
    o = D.objects.new('s', cu); C.collection.objects.link(o); cu.materials.append(M(c)); o.rotation_mode = 'XYZ'
    o.location = at; o.parent = _g[-1]; e = Euler([math.radians(v) for v in rot]).to_matrix() @ Euler((math.pi/2, 0, 0)).to_matrix(); o.rotation_euler = e.to_euler(); return o
def rrect(w, h, r=.1, n=8, x=0, z=0):
    r = min(r, w/2, h/2); o = []
    for cx, cz, a in ((w/2-r, h/2-r, 0), (-w/2+r, h/2-r, 90), (-w/2+r, -h/2+r, 180), (w/2-r, -h/2+r, 270)):
        o += [(x+cx+r*math.cos(math.radians(a+90*i/n)), z+cz+r*math.sin(math.radians(a+90*i/n))) for i in range(n+1)]
    return o
def circ(r, x=0, z=0, n=48, a0=0, a1=360): return [(x+r*math.cos(math.radians(a0+(a1-a0)*i/n)), z+r*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n if a1-a0 >= 360 else n+1)]
def hpts(s=1, n=60): return [(s*.0625*16*math.sin(t)**3, s*.0625*(13*math.cos(t)-5*math.cos(2*t)-2*math.cos(3*t)-math.cos(4*t))) for t in [2*math.pi*i/n for i in range(n)]]
def heart(at, s, c, d=None, rot=(0, 0, 0)):
    """a full, rounded heart"""
    P = hpts(s, 72); N = len(P); K = 10; d = d or s*.8; V = []; F = []; q = -.06*s
    for sg in (-1, 1):
        k0 = len(V)
        for i in range(K+1): t = i/K; y = sg*d/2*math.sqrt(max(0, 1-t**2.4)); V += [(p[0]*t, y, q+(p[1]-q)*t) for p in P]
        F += [((k0+i*N+j, k0+i*N+(j+1) % N, k0+(i+1)*N+(j+1) % N, k0+(i+1)*N+j)[::sg]) for i in range(K) for j in range(N)]
    return mesh(V, F, c, at, rot)
def star(at, s, c, d=None, rot=(0, 0, 0), n=5, k=.5): return shape([(s*(1 if i % 2 == 0 else k)*math.sin(math.pi*i/n), s*(1 if i % 2 == 0 else k)*math.cos(math.pi*i/n)) for i in range(2*n)], d or s*.35, c, at, rot, b=s*.1)
_f = {}
def txt(s, at, size, c, d=.05, rot=(0, 0, 0), font='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', b=.008):
    cu = D.curves.new('x', 'FONT'); cu.body = s; cu.size = size; cu.extrude = d/2; cu.bevel_depth = min(b, size*.014); cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    if os.path.exists(font): _f[font] = _f.get(font) or D.fonts.load(font); cu.font = _f[font]
    o = D.objects.new('x', cu); C.collection.objects.link(o); cu.materials.append(M(c)); o.location = at; o.parent = _g[-1]
    o.rotation_euler = (Euler([math.radians(v) for v in rot]).to_matrix() @ Euler((math.pi/2, 0, 0)).to_matrix()).to_euler(); return o
def blob(bs, c, at=(0, 0, 0), rot=(0, 0, 0), v=.05, sm=6):
    """balls melted together: hair, clouds, dough. bs = [(x,y,z,r or (rx,ry,rz))]"""
    V = []; F = []; seg = 28; n = 14
    for x, y, z, r in bs:
        r = (r, r, r) if not isinstance(r, tuple) else r; k = len(V)
        for i in range(n+1):
            t = math.pi*i/n
            for j in range(seg): a = 2*math.pi*j/seg; V.append((x+r[0]*math.sin(t)*math.cos(a), y+r[1]*math.sin(t)*math.sin(a), z+r[2]*math.cos(t)))
        F += [(k+i*seg+j, k+(i+1)*seg+j, k+(i+1)*seg+(j+1) % seg, k+i*seg+(j+1) % seg) for i in range(n) for j in range(seg)]
    o = mesh(V, F, c, at, rot); x = o.modifiers.new('r', 'REMESH'); x.mode = 'VOXEL'; x.voxel_size = v; x.use_smooth_shade = True
    if sm: y = o.modifiers.new('m', 'SMOOTH'); y.iterations = sm; y.factor = .5
    return o
def near(o):
    C.view_layer.update(); return o.matrix_world.translation

# ---------- light and camera ----------
def light(at, to, sz, p, c='#ffffff', kind='AREA'):
    l = D.lights.new('l', kind); l.energy = p; l.color = lin(c)[:3]
    if kind == 'AREA': l.size = sz
    else: l.shadow_soft_size = sz
    o = D.objects.new('l', l); C.scene.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to)-Vector(at)).to_track_quat('-Z', 'Y').to_euler(); return o
def sun(rot, p, c='#fff2dd', soft=6):
    l = D.lights.new('l', 'SUN'); l.energy = p; l.color = lin(c)[:3]; l.angle = math.radians(soft); o = D.objects.new('l', l); C.scene.collection.objects.link(o); o.rotation_euler = [math.radians(v) for v in rot]; return o
def world(c, p=1, c2=None):
    w = D.worlds.new('w'); C.scene.world = w; w.use_nodes = True; n = w.node_tree.nodes; l = w.node_tree.links; b = n['Background']; b.inputs[0].default_value = lin(c); b.inputs[1].default_value = p
    if c2:
        tc = n.new('ShaderNodeTexCoord'); s = n.new('ShaderNodeSeparateXYZ'); r = n.new('ShaderNodeValToRGB'); l.new(tc.outputs['Generated'], s.inputs[0]); l.new(s.outputs[2], r.inputs[0]); r.color_ramp.elements[0].color = lin(c); r.color_ramp.elements[1].color = lin(c2); r.color_ramp.elements[0].position = 0; r.color_ramp.elements[1].position = .5; l.new(r.outputs[0], b.inputs[0])
def cam(at, to, lens=60, dof=None, f=2.8):
    c = D.cameras.new('c'); c.lens = lens; c.sensor_fit = 'HORIZONTAL'; o = D.objects.new('c', c); C.scene.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to)-Vector(at)).to_track_quat('-Z', 'Y').to_euler(); C.scene.camera = o
    if dof: c.dof.use_dof = True; c.dof.focus_distance = dof; c.dof.aperture_fstop = f
def stage(c, c2=None, y=8, r=3, floor=-.005):
    """a paper sweep: floor c, going up into c2"""
    p = [(-14, floor)]+[(y-r+r*math.sin(math.radians(a)), floor+r-r*math.cos(math.radians(a))) for a in range(0, 91, 6)]+[(y, 16)]
    v = [(x, q[0], q[1]) for q in p for x in (-24, 24)]; f = [(2*i, 2*i+1, 2*i+3, 2*i+2) for i in range(len(p)-1)]
    return mesh(v, f, M(c, .8) if not c2 else grad(c, c2, .8, 2, floor, floor+8))
def camc(lens=74, z=2.62, h=3.6, x=0, f=0): cam((x, -12, h), (0, 0, z), lens, 11.5 if f else None, f or 2.8)
def camp(lens=78, z=1.72, h=3.3, x=0, f=0): cam((x, -12, h), (0, 0, z), lens, 11.5 if f else None, f or 2.8)
def lamps(ps, p=60, c='#ffc98a', sz=.3):
    for q in ps: light(q, (0, 0, 0), sz, p, c, 'POINT')
def studio(key=900, warm='#fff1df', cool='#cfe0ff', fill=.55, rim=500, wc='#ffffff', side=1):
    light((-5*side, -6, 8), (0, 0, 1), 4, key, warm); light((5.5*side, 1.5, 5.5), (0, -.5, 1), 2, rim*.55, cool); world(wc, fill)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); _m.clear(); _f.clear(); _g[:] = [None]; R.seed(7)
def render(path, w, h, samples=64):
    s = C.scene; s.render.engine = 'CYCLES'; y = s.cycles; y.device = 'CPU'; y.samples = samples; y.use_adaptive_sampling = True; y.adaptive_threshold = .03; y.use_denoising = True; y.max_bounces = 7; y.diffuse_bounces = 3; y.glossy_bounces = 3; y.transmission_bounces = 6; y.transparent_max_bounces = 10; y.caustics_reflective = y.caustics_refractive = False; y.sample_clamp_indirect = 6
    s.render.resolution_x = w; s.render.resolution_y = h; s.render.resolution_percentage = 100; s.render.image_settings.file_format = 'PNG'; s.render.filepath = path
    vs = [i.identifier for i in s.view_settings.bl_rna.properties['view_transform'].enum_items]; s.view_settings.view_transform = 'Khronos PBR Neutral' if 'Khronos PBR Neutral' in vs else 'Standard'
    bpy.ops.render.render(write_still=True)

# ---------- people ----------
def person(at, k=1, skin='#E8B08A', hair='short', hc='#2B1B17', top='#E5573C', L=None, Rr=None, legs=None, rot=0, look=(0, 0), smile=1, shoes='#ffffff', trousers='#2F3E63', extra=None, sit=False, sleeve=True, blush=True, eyes='open', tilt=0, bodyh=1.15):
    """a small clay person. The origin is the hips; L and Rr are where the hands go."""
    sk = M(skin, .5, s=.25); tp = M(top, .8, bump=.25, bs=40, sheen=.3); h = M(hc, .5, bump=.22, bs=7, sheen=.2)
    with G(at, (0, 0, rot), k):
        lathe([(0, -.12), (.4, -.1), (.5, .1), (.47, .5), (.36, bodyh-.18), (.2, bodyh), (0, bodyh+.03)], tp)
        cyl((0, 0, bodyh+.02), .15, .3, sk, .02); tor((0, 0, bodyh-.01), .19, .055, tp)
        for s, q in ((-1, L), (1, Rr)):
            q = q or (s*.62, -.08, .1); sh = (s*.36, 0, bodyh-.24); mid = tuple((a+b)/2 for a, b in zip(sh, q)); mid = (mid[0]+s*.16, mid[1]+.02, mid[2]-.12)
            limb([sh, mid, q], .13, tp if sleeve else sk, rs=[1.1, 1, .85]); sph(q, .145, sk, seg=28)
            if sleeve: tor(q, .001, .001, tp)
            else: limb([sh, tuple(a*.55+b*.45 for a, b in zip(sh, mid))], .155, tp)
        if legs:
            for s, (kn, ft) in zip((-1, 1), legs):
                limb([(s*.22, 0, 0), kn, ft], .17, M(trousers, .8, bump=.2, bs=40), rs=[1.15, 1, .8])
                with G(ft, (0, 0, 0)): sph((0, -.1, -.08), (.16, .27, .13), M(shoes, .5)); box((0, -.1, -.2), (.3, .5, .07), '#F4F1EA', .03)
        with G((0, 0, bodyh+.62), (look[1], tilt, look[0])):
            sph((0, 0, 0), (.5, .47, .52), sk); [sph((s*.5, .03, -.04), (.08, .1, .13), sk, seg=24) for s in (-1, 1)]
            for s in (-1, 1):
                if eyes == 'shut': tube([(s*.19-.075, -.45, .0), (s*.19, -.475, -.035), (s*.19+.075, -.45, .0)], .016, '#241A1A')
                elif eyes == 'open': sph((s*.18, -.435, .02), (.05, .035, .068), M('#1E1719', .15, coat=1), seg=24); sph((s*.18+.016, -.468, .045), .014, M('#ffffff', e=1), seg=12)
                tube([(s*.18-.075, -.45, .14), (s*.18, -.462, .165), (s*.18+.075, -.44, .145)], .017, M(hc if hair != 'old' else '#D8D3CB'))
                if blush: sph((s*.29, -.385, -.11), (.085, .03, .055), M('#EE7D6E', .7, a=.45), seg=20)
            sph((0, -.49, -.05), (.05, .05, .045), sk, seg=20)
            if smile: tube([(-.11*smile, -.455, -.17), (0, -.465, -.17-.075*smile), (.11*smile, -.455, -.17)], .017, '#7A2B26')
            else: tube([(-.06, -.46, -.2), (.06, -.46, -.2)], .016, '#7A2B26')
            H = {'short': [(0, .08, .19, (.54, .5, .38)), (-.3, -.2, .36, (.2, .2, .16)), (-.05, -.28, .43, (.24, .2, .17)), (.24, -.24, .4, (.2, .2, .15)), (.02, 0, .56, (.3, .3, .1)), (-.47, .02, .1, (.08, .16, .16)), (.47, .02, .1, (.08, .16, .16)), (0, .25, 0, (.48, .3, .4))],
                 'bob': [(0, .08, .17, (.57, .52, .42)), (-.47, .02, -.12, (.15, .28, .36)), (.47, .02, -.12, (.15, .28, .36)), (0, .3, -.1, (.5, .28, .42)), (-.18, -.3, .37, (.22, .16, .13)), (.2, -.3, .37, (.2, .16, .13))],
                 'long': [(0, .08, .18, (.57, .52, .42)), (-.46, .1, -.3, (.17, .26, .6)), (.46, .1, -.3, (.17, .26, .6)), (0, .34, -.35, (.5, .24, .7)), (-.22, -.3, .36, (.24, .15, .15)), (.26, -.27, .36, (.18, .15, .16))],
                 'bun': [(0, .1, .17, (.55, .5, .39)), (0, .2, .66, .23), (-.26, -.22, .3, (.26, .2, .2)), (.26, -.22, .3, (.26, .2, .2)), (-.46, .03, 0, (.09, .16, .2)), (.46, .03, 0, (.09, .16, .2)), (0, .25, 0, (.48, .3, .4)), (-.2, -.28, .38, (.22, .14, .12)), (.2, -.28, .38, (.22, .14, .12))],
                 'pony': [(0, .06, .2, (.53, .5, .38)), (0, .5, .32, .17), (.12, .75, .12, (.15, .22, .3)), (.2, .85, -.15, (.11, .15, .25)), (0, .25, 0, (.48, .3, .4)), (-.15, -.3, .39, (.26, .14, .12)), (.24, -.26, .38, (.18, .14, .12))],
                 'curly': [(.5*math.cos(a)*q, .1+.42*math.sin(a)*q, .16+z, .2) for z, q in ((-.05, 1.02), (.2, .95), (.42, .55)) for a in [i*math.pi/5+z for i in range(10)] if not (math.sin(a) < -.35 and z < .1)]+[(0, .1, .3, .4)],
                 'afro': [(.6*math.cos(a)*q, .12+.5*math.sin(a)*q, .2+z, .27) for z, q in ((-.1, 1.02), (.22, .98), (.52, .6)) for a in [i*math.pi/5+z for i in range(10)] if not (math.sin(a) < -.3 and z < .15)]+[(0, .1, .35, .5)],
                 'old': [(-.46, .06, .05, (.13, .24, .22)), (.46, .06, .05, (.13, .24, .22)), (0, .36, .05, (.42, .16, .26))]}.get(hair)
            if H: o = blob(H, h, v=.035, sm=4)
            if extra: extra()
def beard(c, full=1): blob([(0, -.33, -.3, (.26, .16, .15*full)), (-.27, -.22, -.2, (.13, .16, .16)), (.27, -.22, -.2, (.13, .16, .16))], M(c, .7, bump=.5, bs=12), v=.03, sm=3); tube([(-.1, -.5, -.19), (0, -.52, -.25), (.1, -.5, -.19)], .02, '#7A2B26')
def glasses(c='#26304A'):
    for s in (-1, 1): tor((s*.19, -.49, .02), .125, .018, M(c, .3), (90, 0, 0)); tube([(s*.31, -.46, .03), (s*.5, -.05, .05)], .016, M(c, .3))
    tube([(-.065, -.5, .03), (.065, -.5, .03)], .016, M(c, .3))

# ---------- things used in several pictures ----------
def leafball(at, r, c='#4E9B4F', c2='#86C46A', n=170, seed=1, k=1.0):
    """a crown of real little leaves"""
    q = random.Random(seed); sph(at, r*.8, M(c, .8)); V = []; F = [[], []]
    ms = [M(c, .55, s=.1), M(c2, .55, s=.1)]
    for i in range(n):
        d = Vector((q.gauss(0, 1), q.gauss(0, 1), q.gauss(0, 1))).normalized(); p = d*r*q.uniform(.78, 1.05); u = d.orthogonal().normalized(); w = d.cross(u); a = q.uniform(0, 6.3); e = u*math.cos(a)+w*math.sin(a); t = d.cross(e); e = (e+d*q.uniform(.1, .9)).normalized(); s = r*.27*k*q.uniform(.7, 1.2); b = len(V)
        V += [p, p+e*s*.5+t*s*.32+d*.02, p+e*s*1.1, p+e*s*.5-t*s*.32+d*.02]; F[q.random() < .45].append((b, b+1, b+2, b+3))
    for m, f in zip(ms, F): o = mesh([tuple(x) for x in V], f, m, at); x = o.modifiers.new('s', 'SOLIDIFY'); x.thickness = r*.02
def tree(at, h=2.4, r=1, c='#3F8E52', c2='#8CC76B', trunk='#7A4C2E', seed=1):
    with G(at):
        tube([(0, 0, 0), (.05, 0, h*.4), (-.04, 0, h)], .13*r, M(trunk, .8, bump=.6, bs=6, wave=4), rs=[1.6, 1, .7]); tube([(0, 0, h*.55), (.35*r, 0, h*.8), (.5*r, 0, h)], .07*r, M(trunk, .8))
        for i, (x, y, z, q) in enumerate([(0, 0, h+.35*r, .8), (-.6, .1, h, .58), (.62, .05, h+.05, .6), (.1, -.35, h-.05, .55), (-.2, .1, h+.85*r, .5)]): leafball((x*r, y*r, z), q*r, c, c2, 150, seed*10+i)
def cloud(at, k=1, c='#ffffff', seed=1, e=0):
    blob([(0, 0, 0, .5), (.55, .05, -.08, .38), (-.55, 0, -.1, .36), (.2, .1, .28, .4), (-.28, .05, .2, .34), (.95, 0, -.2, .22), (-.92, 0, -.22, .2)], M(c, .9, e=e, s=.2), at, v=.05, sm=8).scale = (k, k*.7, k*.8)
def steam(at, h=1.2, c='#ffffff', a=.55, n=3, w=.3, r=.06):
    for i in range(n):
        x = (i-(n-1)/2)*w; q = 1 if i % 2 else .82; tube([(at[0]+x+(.09 if j % 2 else -.09), at[1], at[2]+h*q*j/5) for j in range(6)], r, M(c, 1, a=a*.55, e=.35), rs=[.1, .8, 1.15, 1.0, .6, .05])
def cup(at, k=1, c='#ffffff', drink='#5A3420', saucer=True, rot=0, foam=False):
    with G(at, (0, 0, rot), k):
        if saucer: lathe([(0, .02), (.35, .02), (.62, .1), (.72, .15), (.7, .18), (.55, .12), (0, .09)], M(c, .25, coat=.6))
        lathe([(0, .1), (.24, .1), (.3, .16), (.44, .45), (.5, .82), (.47, .83), (.4, .45), (.2, .2), (0, .18)], M(c, .25, coat=.6)); tor((.52, 0, .5), .2, .05, M(c, .25, coat=.6), (90, 0, 0))
        cyl((0, 0, .72), .452, .02, M(drink, .15, coat=1), 0)
        if foam: heart((0, -.02, .745), .22, M('#F3DFC3', .6), .02, (-90, 0, 0))
def bread(at, k=1, rot=0, c='#C97B35', c2='#E9B061', cuts=3, L=.95):
    with G(at, (0, 0, rot), k):
        o = sph((0, 0, .34), (L, .5, .42), M(c, .6, c2=c2, cs=3, bump=.5, bs=9), seg=64)
        for i in range(cuts):
            x = (i-(cuts-1)/2)*L*.5; q = math.sqrt(max(0, 1-(x/L)**2)); tube([(x-.16, -.3*q, .34+.32*q), (x, -.12*q, .34+.385*q), (x+.16, .1*q, .34+.385*q)], .055, M('#F7DCA6', .8, bump=.6, bs=18), rs=[.2, 1, .2])
def coin(at, r=.3, rot=(90, 0, 0), c='#F5B82E'):
    with G(at, rot): g = M(c, .22, m=.85); cyl((0, 0, 0), r, r*.22, g, .02); [tor((0, 0, s*r*.11), r*.8, r*.05, g) for s in (-1, 1)]; [star((0, 0, s*r*.12), r*.42, g, r*.05, (90, 0, 0)) for s in (-1, 1)]
class Re:
    def __init__(s, o): s.o = o
    def __enter__(s): _g.append(s.o); return s.o
    def __exit__(s, *a): _g.pop()
def phone(at, rot=(0, 0, 0), k=1, c='#22263C', screen='#F4F6FF', w=1.1, h=2.1, glow=.55):
    """with phone(...): draws on its screen (about y = -.1)"""
    with G(at, rot, k) as o:
        shape(rrect(w, h, .17), .16, M(c, .25, coat=.8), b=.045); shape(rrect(w-.14, h-.14, .12), .02, M(screen, .3, e=glow), (0, -.085, 0), b=.004); shape(rrect(.26, .06, .03), .02, M(c, .3), (0, -.1, h/2-.15), b=.003)
    return Re(o)
def bubble(at, w, h, c='#ffffff', rot=(0, 0, 0), side=-1, d=.16, e=0):
    with G(at, rot) as o: m = M(c, .45, coat=.3, e=e); shape(rrect(w, h, min(w, h)*.42), d, m, b=.05); shape([(side*w*.12, -h*.36), (side*w*.34, -h*.36), (side*w*.36, -h*.78)], d*.9, m, b=.04)
    return Re(o)
def envelope(at, rot=(0, 0, 0), k=1, c='#FFF6E4', seal='#E1465C', w=1.5, h=1):
    with G(at, rot, k):
        shape(rrect(w, h, .06), .09, M(c, .8, bump=.1, bs=60), b=.02); shape([(-w/2+.04, h/2-.03), (0, -h*.06), (w/2-.04, h/2-.03)], .03, M(c, .8), (0, -.06, 0), b=.01)
        tube([(-w/2+.05, -.05, -h/2+.05), (-.12, -.055, -.02)], .008, '#D8C7A3', smooth=False); tube([(w/2-.05, -.05, -h/2+.05), (.12, -.055, -.02)], .008, '#D8C7A3', smooth=False)
        heart((0, -.1, -.03), .15, M(seal, .35, coat=.6), .07)
def note(at, w=.6, h=.6, c='#FFE27A', rot=(0, 0, 0), lines=3, mark=None, pin=None, ink='#8A6A2E'):
    with G(at, rot):
        shape(rrect(w, h, .02), .02, M(c, .85), b=.004)
        for i in range(lines): q = w*(.68 if i < lines-1 else .4); tube([(-w*.34, -.018, h*.26-i*h*.2), (-w*.34+q, -.018, h*.26-i*h*.2)], .012, M(ink, .8), smooth=False)
        if mark: heart((0 if not lines else w*.2, -.03, -h*.22 if lines else 0), h*.16 if lines else h*.26, M(mark, .4), .04)
        if pin: sph((0, -.06, h*.42), .055, M(pin, .25, coat=1), seg=24)
def plant(at, k=1, pot='#D9704A', c='#3F8E52', c2='#83C26B', n=11, seed=3):
    q = random.Random(seed)
    with G(at, (0, 0, 0), k):
        lathe([(0, 0), (.24, 0), (.33, .42), (.37, .44), (.37, .52), (.31, .52), (.28, .45), (0, .44)], M(pot, .75, bump=.2, bs=20), smooth=False)
        for i in range(n):
            a = i*2.4; t = q.uniform(.25, .6); h = q.uniform(.55, 1.05); p = (t*math.cos(a), t*math.sin(a)*.7, .45+h); tube([(0, 0, .44), (p[0]*.35, p[1]*.35, .45+h*.6), p], .018, c); sph((p[0]*1.1, p[1]*1.1, p[2]), (.17, .05, .1), M(c if i % 2 else c2, .45), (0, -q.uniform(20, 60)*(1 if p[0] > 0 else -1), math.degrees(a) if p[1] else 0), seg=20)
def wood(at, sz, c='#B97C4B', c2='#93592F', rot=(0, 0, 0), b=.04): return box(at, sz, M(c, .6, bump=.25, bs=1.6, wave=6, c2=c2, cs=2.2), b, rot)
def books(at, cs, rot=0, k=1, lie=True):
    with G(at, (0, 0, rot), k):
        z = 0
        for i, c in enumerate(cs):
            h = .2+.05*(i % 2); w = 1.25-.08*(i % 3); box((0, 0, z+h/2), (w, .85, h), M(c, .6), .035, (0, 0, (-1)**i*4)); box((.02, -.02, z+h/2), (w-.03, .85, h*.68), M('#FBF3E0', .9), .01, (0, 0, (-1)**i*4)); z += h
def noteicon(at, k=1, c='#FFD24D', rot=(0, 0, 0), two=True):
    with G(at, rot, k):
        m = M(c, .3, coat=.6); sph((-.26, 0, -.35), (.2, .13, .15), m, (0, 20, 0)); tube([(-.09, 0, -.32), (-.09, 0, .45)], .05, m, smooth=False)
        if two: sph((.36, 0, -.22), (.2, .13, .15), m, (0, 20, 0)); tube([(.53, 0, -.19), (.53, 0, .58)], .05, m, smooth=False); box((.22, 0, .5), (.7, .1, .16), m, .04, (0, -12, 0))
        else: tube([(-.09, 0, .45), (.12, 0, .3), (.2, 0, .02)], .06, m, rs=[1, 1.2, .3])
