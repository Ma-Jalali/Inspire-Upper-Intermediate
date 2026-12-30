from kit import *
from scenes_a import sea
def sky(c1, c2, mid=None, e=.95, y=14, z0=0, z1=11): mesh([(-32, y, -4), (32, y, -4), (32, y, 24), (-32, y, 24)], [(0, 1, 2, 3)], grad(c1, c2, 1, 2, z0, z1, e=e, mid=mid))
def hill(at, r, c, c2=None): return rough(sph(at, r, M(c, .9, c2=c2, cs=1.2, bump=.4, bs=30), seg=96), .12, 1.4)
def grass(n, x, y, z, c=('#4FA05A', '#7CC167'), h=.16, seed=2):
    q = random.Random(seed); V = [[], []]; F = [[], []]
    for i in range(n):
        k = i % 2; a = q.uniform(*x); b = q.uniform(*y); t = h*q.uniform(.5, 1.3); l = q.uniform(-.08, .08); m = len(V[k]); w = .018; zz = z(a, b) if callable(z) else z
        V[k] += [(a-w, b, zz), (a+w, b, zz), (a+l, b-.02, zz+t)]; F[k].append((m, m+1, m+2))
    for k in (0, 1): mesh(V[k], F[k], M(c[k], .7))
def flowers(n, x, y, z=0, cs=('#FF7FA3', '#FFFFFF', '#FFD24D'), k=1, seed=5):
    q = random.Random(seed)
    for i in range(n):
        a, b = q.uniform(*x), q.uniform(*y); h = q.uniform(.12, .3)*k; tube([(a, b, z), (a+.02, b, z+h)], .01*k, '#3F8E52'); c = cs[i % len(cs)]
        for j in range(5): t = j*1.257; sph((a+.02+.05*k*math.cos(t), b-.01, z+h+.05*k*math.sin(t)), (.035*k, .02*k, .035*k), c, seg=10)
        sph((a+.02, b-.03*k, z+h), .024*k, '#F6A821', seg=10)
def bird(x, y, z, k, c='#ffffff'): tube([(x-k, y, z+k*.3), (x-k*.45, y, z+k*.5), (x, y, z), (x+k*.45, y, z+k*.5), (x+k, y, z+k*.3)], .045, c, rs=[.2, 1, 1.1, 1, .2])
def sunrays(at, r, c, n=16, L=9):
    m = M(c, 1, a=.16, e=1); 
    for i in range(n): a = 2*math.pi*i/n; w = .07; mesh([(at[0], at[1], at[2]), (at[0]+L*math.cos(a-w), at[1], at[2]+L*math.sin(a-w)), (at[0]+L*math.cos(a+w), at[1], at[2]+L*math.sin(a+w))], [(0, 1, 2)], m)

def late():
    world('#ffdca8', .6, '#ffb27a'); sky('#FFE59B', '#F9874F', '#FFBE63'); sunrays((.2, 13.4, 3.1), 3, '#FFF3C4'); sph((.2, 12.5, 3.1), 2.1, grad('#FFE9A0', '#FFF9E0', 1, 2, 1, 5, e=1)); sun((58, 0, 205), 2.4, '#ffbf80', 5); light((-5, -8, 7), (0, 0, 1), 4, 520, '#fff0dc')
    hill((-5, 7, -2.2), (6, 3, 4), '#3F9C74', '#58B384'); hill((5.4, 6.5, -2.4), (6, 3, 4), '#2F8A6B', '#46A57C'); hill((0, 1, -4.0), (11, 6, 4), '#6CBF6A', '#4FA65C')
    m = M('#F1CF97', .9, bump=.4, bs=30); P = [(-1.3, -4), (-.6, -2.5), (.35, -1), (.3, .6), (-.5, 2.4), (.2, 4)]; w = [1.6, 1.35, 1.05, .75, .5, .3]; V = []; 
    for i in range(41):
        t = i/40*(len(P)-1); j = min(int(t), len(P)-2); f = t-j; f2 = f*f*(3-2*f); x = P[j][0]*(1-f2)+P[j+1][0]*f2; y = P[j][1]*(1-f)+P[j+1][1]*f; q = w[j]*(1-f)+w[j+1]*f
        for s in (-1, -.33, .33, 1): a = x+s*q; z = -4+4*math.sqrt(max(0, 1-(a/11)**2-((y-1)/6)**2)); V.append((a, y, z+.13))
    mesh(V, [(i*4+j, i*4+j+1, i*4+j+5, i*4+j+4) for i in range(40) for j in range(3)], m)
    tree((-2.75, 2.6, -.2), 1.9, 1.05, seed=2); tree((2.7, 3.2, -.2), 1.7, .95, '#4A9A4E', '#B4D86B', seed=4); tree((3.6, 1.2, -.4), 1.3, .8, seed=6)
    fz = lambda a, b: -4+4*math.sqrt(max(0, 1-(a/11)**2-((b-1)/6)**2))+.02
    grass(700, (-3.4, -.9), (-2.4, 1.5), fz); grass(500, (1.35, 3.4), (-2.2, 1.5), fz, seed=8); flowers(12, (-2.6, -1.7), (-1.8, 0), .0); flowers(9, (1.8, 2.6), (-1.6, 0), .0, seed=9)
    person((.12, -.3, 1.05), 1.02, '#7A4A30', 'bun', '#C9C6C4', '#E5573C', L=(-.62, -.55, .95), Rr=(.66, .35, .55), legs=[((-.3, -.75, -.1), (-.22, -.35, -.62)), ((.26, .1, -.5), (.35, .75, -.5))], rot=14, trousers='#27508C', shoes='#FFD24D', smile=1.3, extra=lambda: tor((0, 0, .2), .53, .05, '#1FA39A', (14, 0, 0)))
    bird(-1.6, 3, 4.3, .26); bird(-1.0, 3, 4.65, .18); camc(74, 2.6, 3.1)
def rope():
    world('#5b78b8', .5, '#1b2f66'); sky('#F3A36B', '#16325F', '#4F6BA6', z1=8, z0=1); light((-5, -8, 8), (0, 0, 1), 3, 800, '#fff0da'); light((5, 3, 6), (0, 0, 1), 2, 600, '#ffb77a')
    box((0, 4, -.1), (30, 20, .2), M('#C5523A', .9, bump=.5, bs=60, c2='#B4452F', cs=2), 0)
    for i in range(-4, 5): mesh([(i*1.25-.035-.0, -6, .01), (i*1.25+.035, -6, .01), (i*1.25*.85+.03, 9, .01), (i*1.25*.85-.03, 9, .01)], [(0, 1, 2, 3)], '#FFF1E2')
    for r in range(5): box((0, 9+r*.7, .4+r*.45), (30, .7, .9), '#2B4677', .02); [sph((x*.36+R.uniform(-.1, .1)+(r % 2)*.18, 8.8+r*.7, 1.05+r*.45), .13, R.choice(['#F2B99A', '#8D5534', '#FFD27A', '#E5573C', '#7FB2E8', '#F4F1EA']), seg=12) for x in range(-14, 15)]
    for x in (-3.4, 3.4):
        tube([(x, 8.5, 0), (x, 8.5, 4.2)], .07, '#1B2B4C'); box((x, 8.4, 4.4), (1.4, .15, .7), '#1B2B4C', .05); [sph((x-.45+.3*i, 8.28, 4.25+.3*j), .11, M('#FFF4CF', e=7), seg=16) for i in range(4) for j in range(2)]
    a = [((-.3, -.72, -.12), (-.25, -.42, -.68)), ((.26, .08, -.5), (.35, .72, -.55))]; b = [((-.28, .08, -.5), (-.3, .72, -.55)), ((.3, -.72, -.12), (.25, -.42, -.68))]
    person((-.92, -.5, 1.05), .98, '#A06A45', 'long', '#20140F', '#FFC93C', L=(-.68, .3, .7), Rr=(.74, -.35, .72), legs=a, rot=8, trousers='#25355F', eyes='none', shoes='#FF6B57', smile=1.4, extra=lambda: (blob([(0, -.2, .03, (.5, .34, .13))], M('#1E2438', .2, coat=1), v=.03)))
    person((1.02, -.2, 1.08), 1.05, '#6B402A', 'short', '#D9D6D0', '#F4F6FA', L=(-.76, -.52, .66), Rr=(.66, .35, .7), legs=b, rot=-6, trousers='#D9364A', shoes='#7FD0D8', look=(8, 0), extra=lambda: beard('#D9D6D0', .8))
    c = M('#FFE07A', .5, e=.5); tube([(-.2, -.8, 1.76), (.0, -.85, 1.6), (.22, -.78, 1.76)], .045, c); [tor((x, -.8, 1.78), .13, .04, c, (90, 0, 0)) for x in (-.24, .26)]
    camc(76, 2.5, 3.0)
def fridge():
    stage('#D9A46B', '#8ED0BE'); box((0, 7.0, 4), (40, .3, 12), M('#9FDCC9', .8), 0); studio(900, fill=.55, wc='#eafff6', rim=300)
    for i in range(-7, 8): 
        for j in range(-6, 6): box((i*1.1, 1+j*1.1, .0), (1.06, 1.06, .06), M('#F6E7CB' if (i+j) % 2 else '#E0A35B', .35, coat=.4), .02)
    f = M('#F1523F', .22, coat=1); ch = M('#E9EDF2', .18, m=1)
    with G((.12, .9, .12), (0, 0, -13)):
        for x in (-.95, .95): cyl((x, -.45, .02), .09, .2, '#2B2F3D')
        box((0, 0, 1.45), (2.55, 1.6, 2.65), f, .22); box((0, 0, 3.28), (2.55, 1.6, .98), f, .22); box((0, .05, 1.9), (2.4, 1.5, 3.6), M('#C93A2B', .4), .2)
        for z, h in ((2.15, .75), (3.12, .42)): tube([(-1.0, -.78, z+h/2), (-1.0, -.95, z+h/2-.06), (-1.0, -.95, z-h/2+.06), (-1.0, -.78, z-h/2)], .05, ch)
        box((.75, -.81, 3.42), (.5, .04, .12), ch, .02)
        with G((.22, -.85, 1.72), (0, 5, 0)):
            shape(rrect(1.4, 1.22, .02), .02, M('#FFFDF6', .9), b=.004); c = lambda p, q, r=.022: tube([(x, -.03, z) for x, z in p], r, M(q, .9), smooth=False)
            shape([(-.6, -.48), (.6, -.48), (.6, -.36), (.2, -.32), (-.2, -.37), (-.6, -.33)], .01, '#6BBE63', (0, -.02, 0), b=.003); shape([(-.5, -.34), (-.5, .0), (-.28, .22), (-.06, .0), (-.06, -.34)], .01, '#FFD25E', (0, -.022, 0), b=.003); c([(-.56, -.02), (-.28, .26), (0, -.02)], '#E5573C', .03); shape(rrect(.12, .2, .02, x=-.28, z=-.24), .01, '#8A5A34', (0, -.032, 0), b=.003); shape(circ(.12, .46, .38), .01, '#FFB02E', (0, -.02, 0), b=.003)
            [c([(.46+.16*math.cos(a), .38+.16*math.sin(a)), (.46+.22*math.cos(a), .38+.22*math.sin(a))], '#FFB02E', .014) for a in [i*.785 for i in range(8)]]
            for x, k, q in ((.12, 1, '#3B6FD1'), (.32, .72, '#D8437A'), (.52, 1, '#7C5CE0')): tor((x, -.03, -.36+.42*k), .07*k, .016, q, (90, 0, 0)); c([(x, -.36+.34*k), (x, -.36+.15*k)], q, .016); c([(x-.05*k, -.36), (x, -.36+.15*k), (x+.05*k, -.36)], q, .016); c([(x-.09*k, -.36+.24*k), (x+.09*k, -.36+.24*k)], q, .016)
        for x, z, q in ((-.4, 2.3, '#3B6FD1'), (.86, 2.26, '#FFC93C')): sph((x, -.93, z), (.085, .06, .085), M(q, .2, coat=1), seg=24)
        heart((-.55, -.9, 1.2), .12, '#FFFFFF', .06); star((-.72, -.88, 3.0), .11, '#FFC93C', .06); note((.72, -.86, 3.05), .34, .34, '#FFE27A', (0, -6, 0), 2)
        sph((.62, 0, 3.95), .17, M('#F2A62B', .4)); sph((.86, -.08, 3.94), .16, M('#E5573C', .35, coat=.5)); lathe([(0, 0), (.3, 0), (.36, .25), (.3, .5), (.12, .56), (.1, .62), (0, .62)], M('#4C8BD6', .3, coat=.6), (-.55, 0, 3.77))
    with G((-1.95, -.6, .03), (0, 0, 25)): box((0, 0, .1), (.55, .3, .2), '#3B6FD1', .05); 
    for i, c in enumerate(('#FFC93C', '#E5573C', '#3FA66B')): tube([(-1.8+i*.28, -1.3+.1*i, .08), (-1.3+i*.3, -1.05-.15*i, .08)], .055, c, rs=[1, 1], smooth=False); cyl((-1.8+i*.28, -1.3+.1*i, .08), .05, .02, c)
    camc(74, 2.55)
def hands():
    world('#ffe3ea', .7, '#f6b6d6'); sky('#FFE4D2', '#EE8FB4', '#FBC0CB'); studio(620, '#ffe6c8', '#ffc9dd', fill=.62, rim=400, wc='#ffe3ea')
    box((0, 6, -.1), (40, 30, .2), M('#8CC97A', .95, c2='#74B867', cs=1), 0); grass(1100, (-3.2, 3.2), (-1.6, 2.4), 0, ('#5FAE5E', '#93D07C'), .15)
    for i in range(6): cyl((R.uniform(-.1, .1), -1.9+i*.65, .02), .42-.03*i, .05, M('#EADBC4', .9, bump=.4), .02)
    m = M('#FFFFFF', .6)
    for x in (-1.75, 1.75): tube([(x, 1.1, 0), (x, 1.1, 3.0)], .075, m, smooth=False)
    A = [(1.75*math.cos(a), 1.1, 3.0+1.2*math.sin(a)) for a in [math.pi*i/14 for i in range(15)]]; tube(A, .075, m)
    q = random.Random(4); pts = A+[(s*1.75, 1.1, z) for s in (-1, 1) for z in (.3, .7, 1.1, 1.5, 1.9, 2.3, 2.7)]
    for i, p in enumerate(pts):
        leafball((p[0]+q.uniform(-.08, .08), p[1], p[2]), .3, '#4E9B4F', '#8CC76B', 50, i, 1.3)
        for j in range(3): c = q.choice(['#FFFFFF', '#F58FB4', '#E5385E', '#FFD0DC', '#FFE3A8']); r = q.uniform(.1, .17); d = (p[0]+q.uniform(-.25, .25), p[1]-.27, p[2]+q.uniform(-.22, .22)); [sph((d[0]+r*.55*math.cos(t), d[1]-.02, d[2]+r*.55*math.sin(t)), (r*.55, r*.4, r*.55), M(c, .6, s=.2), seg=12) for t in [k*1.257 for k in range(5)]]; sph((d[0], d[1]-.07, d[2]), r*.42, M(c, .5), seg=12)
    for s in (-1, 1):
        L = [(s*1.6, 1, 4.0-.0), (s*2.3, .6, 3.55), (s*3.3, .3, 4.1)]; tube(L, .012, '#8B5A6B')
        for t in (.12, .3, .5, .7, .88): u = 1-t; p = [u*u*L[0][i]+2*u*t*(L[1][i]*1.0)+t*t*L[2][i] for i in range(3)]; sph((p[0], p[1], p[2]-.12), .075, M('#FFD98A', e=5), seg=16)
    dress = M('#FFFFFF', .8, bump=.25, bs=8, sheen=.4)
    with G((.52, -.2, 0)): lathe([(0, 0), (.86, 0), (.84, .1), (.6, .55), (.4, .95), (.3, 1.2)], dress)
    person((.52, -.2, .85), .92, '#E3A47C', 'bun', '#3A2018', '#FFFFFF', L=(-.62, -.25, .95), Rr=(.35, -.55, .45), rot=22, look=(8, -4), eyes='shut', extra=lambda: [sph((.2*x, -.05, .62-.1*abs(x)), .075, c, seg=16) for x, c in ((-1.6, '#F58FB4'), (-.8, '#fff'.ljust(7, 'f')), (0, '#F58FB4'), (.8, '#ffffff'), (1.6, '#F58FB4'))])
    person((-.55, -.15, .85), .97, '#9A6240', 'short', '#1E1312', '#27407A', L=(-.45, -.5, .5), Rr=(.62, -.28, .92), legs=[((0-.2, -.05, -.4), (-.22, 0, -.68)), ((.2, -.05, -.4), (.22, 0, -.68))], rot=-20, look=(-8, 4), trousers='#27407A', shoes='#3A2A22', extra=None)
    heart((-.02, -.4, 3.05), .16, M('#E5385E', .3, coat=.8)); flowers(16, (-2.7, -1.4), (-1.4, .4), 0, k=1.3); flowers(14, (1.5, 2.7), (-1.4, .4), 0, k=1.3, seed=8)
    q = random.Random(9); [sph((q.uniform(-2.4, 2.4), q.uniform(-1.5, 1), q.uniform(.4, 5)), (.07, .02, .05), M('#FFC4D4', .7), (q.uniform(0, 90),)*3, seg=10) for i in range(26)]
    camc(72, 2.5, 3.1)
def jar():
    stage('#3E6B4C', '#4F7F5C'); box((0, 3.4, 4), (30, .2, 14), M('#5B8A66', .9), 0); studio(850, '#ffe4bd', fill=.4, rim=420, cool='#ffd38a')
    q = random.Random(1)
    for i in range(-5, 6):
        for j in range(0, 10): 
            x = i*.95+(j % 2)*.47; z = j*.75; [sph((x+s*.07, 3.28, z+.05), (.04, .02, .13), '#7BA881', (0, s*28, 0), seg=10) for s in (-1, 1)]; sph((x, 3.28, z+.17), .035, '#E9C46A', seg=10)
    wood((0, .6, -1.26), (14, 2.6, 3), '#B97C4B', '#8E5930'); lace = M('#FFFDF5', .9); box((.15, -.05, .25), (2.6, 1.5, .03), lace, .01)
    for i in range(9): shape([(-.145, 0), (.145, 0), (0, -.26)], .02, lace, (-1.02+.145+i*.29-.02, -.82, .26), b=.004); sph((-1.02+.145+i*.29-.02, -.83, .13), .035, lace, seg=12)
    gl = M('#EAF7F2', .03, t=1, ior=1.12); o = lathe([(0, .02), (.85, .02), (1.0, .14), (1.03, .6), (1.02, 1.35), (.9, 1.68), (.72, 1.82), (.72, 1.98)], gl, (.15, -.05, .26)); x = o.modifiers.new('s', 'SOLIDIFY'); x.thickness = .035
    with G((.15, -.05, .3)):
        for i in range(150): a = q.uniform(0, 6.28); r = .78*math.sqrt(q.random()); z = .08+1.02*(i/150)**1; coin((r*math.cos(a), r*math.sin(a), z), .2, (q.uniform(-28, 28), q.uniform(-28, 28), 0))
        lathe([(0, 1.98), (.78, 1.98), (.8, 2.0), (.8, 2.24), (.74, 2.28), (.3, 2.28)], M('#E5573C', .35, coat=.5), smooth=False); tor((0, 0, 2.04), .8, .03, '#C6432B'); tor((0, 0, 2.2), .8, .03, '#C6432B'); box((0, 0, 2.29), (.62, .09, .02), '#3A1410', .005)
        shape(rrect(1.0, .52, .08), .02, M('#FFF6DD', .9), (0, -1.05, .8), b=.004); txt('Wedding', (0, -1.07, .8), .19, '#8A4B2A', .01, font='/usr/share/fonts/truetype/liberation/LiberationSerif-BoldItalic.ttf', b=0)
    coin((.3, -.1, 3.05), .27, (70, 25, 0)); coin((-.15, 0, 3.45), .22, (110, -30, 20)); coin((1.55, -.6, .3), .24, (6, 0, 0)); coin((1.65, -.5, .36), .24, (-5, 8, 0)); coin((-1.25, -.75, .29), .24, (0, 0, 0))
    with G((-2.0, .75, .24), (0, 0, 14)): shape([rrect(1.15, 1.45, .06), rrect(.78, 1.08, .04)[::-1]], .12, M('#D9A441', .35, m=.6), (0, 0, .74), b=.03); box((0, .05, .74), (1, .04, 1.3), '#FCE6C9', 0); person((-.17, -.02, .42), .3, '#C98A62', 'old', '#E9E5DF', '#8E6CC0', extra=lambda: glasses()); person((.2, -.0, .42), .24, '#C98A62', 'short', '#2B1B17', '#E5573C')
    with G((2.05, .7, .24)): lathe([(0, 0), (.35, 0), (.52, .25), (.5, .55), (.3, .75), (0, .78)], M('#F2E9FF', .2, coat=.8)); sph((0, 0, .84), .08, '#E58AA8'); tube([(-.48, 0, .3), (-.75, 0, .45), (-.82, 0, .68)], .07, M('#F2E9FF', .2, coat=.8), rs=[1.4, 1, .8]); tor((.55, 0, .42), .2, .045, M('#F2E9FF', .2, coat=.8), (90, 0, 0)); [sph((math.cos(a)*.13, -.49, .36+math.sin(a)*.13), .055, '#E58AA8', seg=14) for a in [k*1.257 for k in range(5)]]; sph((0, -.52, .36), .05, '#FFD24D', seg=14)
    camc(76, 2.35, 3.2)
def sails():
    world('#d8efff', .7, '#6fb4e8'); sky('#FFE9C9', '#5AA9DE', '#A9DDF2', z1=8); sun((48, 12, -35), 3, '#fff0d2'); sph((-3.4, 13, 4.2), 1.1, M('#FFF3C4', e=1)); sea('#1C5E93', '#8FDCE4', 0, .3, 17, 5)
    for x, y, z, k, c, s in ((2.7, 7, 4.9, 1.6, '#8496AE', 1), (4.2, 8, 4.0, 1.5, '#A3B2C6', 2), (-3.6, 9, 2.9, 1.0, '#FFFFFF', 3), (.4, 11, 2.2, 1.1, '#FFFFFF', 4)): cloud((x, y, z), k, c, s)
    with G((0, .3, .1), (0, 13, -24), 1.04):
        w = M('#C98B52', .45, coat=.5, bump=.2, bs=3, wave=5); V = []; n = 24; m = 9
        for i in range(n+1):
            t = i/n*2-1; b = .72*(1-max(0, t)**2.2)*(1-.25*max(0, -t)**3); 
            for j in range(m+1): a = math.pi*j/m; V.append((t*1.75+.12*max(0, t)*(1-math.sin(a)), b*math.cos(a), .5+.14*t*t-.72*math.sin(a)**.8*(1-.55*max(0, t)**2)))
        o = mesh(V, [(i*(m+1)+j, i*(m+1)+j+1, (i+1)*(m+1)+j+1, (i+1)*(m+1)+j) for i in range(n) for j in range(m)], M('#FFFFFF', .35, coat=.5)); o.modifiers.new('s', 'SOLIDIFY').thickness = .07
        for s in (1, -1): tube([V[i*(m+1)+(0 if s > 0 else m)] for i in range(n+1)], .055, '#E5573C'); tube([(V[i*(m+1)+(1 if s > 0 else m-1)][0], V[i*(m+1)+(1 if s > 0 else m-1)][1]*1.05, V[i*(m+1)+(1 if s > 0 else m-1)][2]-.05) for i in range(n+1)], .04, '#27508C')
        [box((x, 0, .28), (.3, 1.15, .06), w, .02) for x in (-.9, -.1)]; tube([(.35, 0, -.1), (.35, 0, 3.75)], .05, w, smooth=False); tube([(.35, 0, .62), (-1.45, .22, .66)], .038, w, smooth=False)
        def sail(P, c, bul):
            V = []; F = []; N = 16
            for i in range(N+1):
                for j in range(N+1): u = i/N; v = j/N; a = [P[0][k]*(1-u)+P[1][k]*u for k in range(3)]; d = [P[2][k] for k in range(3)]; p = [a[k]*(1-v)+d[k]*v for k in range(3)]; p[1] -= bul*math.sin(math.pi*u)*math.sin(math.pi*v**.8); V.append(p)
            F = [(i*(N+1)+j, i*(N+1)+j+1, (i+1)*(N+1)+j+1, (i+1)*(N+1)+j) for i in range(N) for j in range(N)]; o = mesh(V, F, M(c, .85, bump=.1, bs=30, s=.15)); o.modifiers.new('s', 'SOLIDIFY').thickness = .02
        sail([(.3, 0, .72), (-1.45, .2, .76), (.3, 0, 3.6)], '#FFF7E8', .45); sail([(.45, 0, .75), (1.95, 0, .85), (.4, 0, 3.35)], '#F4654A', .45)
        for t in (.3, .55): tube([(.28-1.72*(1-t)*u, -.45*math.sin(math.pi*u)*math.sin(math.pi*t**.8)-.03+.2*u*(1-t), .74+2.86*t+.03*u) for u in [k/8 for k in range(9)]], .012, '#D9CDB4')
        shape([(0, 0), (-.5, .12), (0, .26)], .03, '#FFC93C', (.35, 0, 3.5), b=.008); person((-.72, -.12, .52), .5, '#C98A62', 'short', '#20140F', '#FFC93C', L=(-.75, -.1, .6), Rr=(.7, -.3, .9), rot=20, extra=lambda: beard('#20140F', .6))
    q = random.Random(3)
    for i in range(46): a = q.uniform(-1.9, 1.7); sph((a+.2, -.45-.2*(1-abs(a)/2)+q.uniform(-.3, .15), .12+q.uniform(-.02, .12)), q.uniform(.04, .13), M('#FFFFFF', .7), seg=14)
    bird(-1.6, 3, 4.6, .28); bird(-.95, 3.4, 4.9, .2); camc(74, 2.5, 2.9)
def quiet():
    stage('#C98F5E', '#E9D9B8'); box((0, 3.6, 4), (30, .2, 14), M('#BFE0CB', .9), 0); studio(780, '#ffe9cc', fill=.55, rim=350); wood((0, 3.45, .3), (30, .15, .6), '#FFFFFF', '#F1EDE4')
    q = random.Random(2)
    for i in range(5):
        for j in range(3): note((-2.2+i*1.1+q.uniform(-.08, .08), 3.42, 2.9+j*.78+q.uniform(-.08, .08)) if j < 2 or i in (0, 4) else (9, 3, 0), .55, .55, q.choice(['#FFE27A', '#FFB9C6', '#A9DDF2', '#FFFFFF', '#C8E6A0']), (0, q.uniform(-9, 9), 0), 3, '#E5573C' if q.random() < .4 else None, '#E5573C')
    for x in (1.9,): tube([(x, 1, 7), (x, 1, 4.6)], .02, '#2B2F3D', smooth=False); lathe([(.08, .5), (.12, .46), (.5, .08), (.55, 0)], M('#1F8A7A', .4), (x, 1, 4.1)); sph((x, 1, 4.15), .17, M('#FFE0A0', e=6))
    person((-1.55, .9, .75), .95, '#E8B08A', 'short', '#8A5A34', '#3B6FD1', rot=-38, look=(-14, 0)); person((1.55, .9, .75), .95, '#C98A62', 'old', '#E9E5DF', '#8E6CC0', rot=38, look=(14, 0), extra=glasses)
    person((0, 1.0, .85), 1.02, '#F0C09A', 'bob', '#1C1517', '#E5573C', L=(-.35, -.75, .42), Rr=(.36, -.75, .42), smile=1.2)
    cyl((0, -.35, .85), 1.75, .12, M('#D9A268', .4, bump=.2, bs=2, wave=5, c2='#C48A50', cs=2), .05, seg=96); cyl((0, -.35, .4), .13, .85, '#3A3F50'); cyl((0, -.35, .04), .7, .08, '#3A3F50')
    cup((-.02, -1.05, .9), .52, '#FFFFFF', '#B98A5E', foam=True); cup((-1.05, -.7, .9), .46, '#1F8A7A', rot=150); cup((1.05, -.65, .9), .46, '#FFC93C', rot=20)
    with bubble((0, .3, 3.62), 1.15, .62, '#FFC93C', side=1, e=.25): star((0, -.12, 0), .21, M('#FFFFFF', .4, e=.4), .06)
    camc(74, 2.8)
def night():
    world('#2a3f86', .35, '#0c1740'); sky('#2B4A97', '#0B1433', z0=0, z1=7, e=.9, y=12); light((-4, -6, 5), (0, 0, 1), 4, 170, '#a9c1ff')
    q = random.Random(5); [sph((q.uniform(-5, 5), 11.5, q.uniform(3, 9.5)), q.uniform(.02, .05), M('#FFFFFF', e=6), seg=8) for i in range(70)]
    sph((2.35, 11, 5.15), .62, M('#FFF1C2', e=2.2)); 
    for x, w, h, c in ((-4, 1.5, 3.4, '#182552'), (-2.5, 1.4, 2.4, '#1C2C61'), (2.9, 1.7, 3.0, '#1C2C61'), (4.4, 1.5, 4.0, '#182552')):
        box((x, 8, h/2), (w, 1, h), c, .03); [box((x-w/2+.25+i*.3, 7.48, .4+j*.4), (.15, .03, .2), M('#FFD27A', e=3) if q.random() < .4 else '#28397A', .01) for i in range(int(w/.32)) for j in range(int(h/.42))]
    with G((-.05, 3.4, .0)):
        w = M('#3E558F', .7); box((0, 0, 1.55), (2.9, 1.4, 3.1), w, .06); box((0, 0, 3.15), (3.1, 1.6, .14), '#2D4177', .04); box((0, -.2, .45), (1.0, 1.3, .9), M('#FFE3A6', e=2.4), .02); box((0, -.75, .98), (1.4, .5, .1), '#E9EEF9', .03)
        for i in range(5):
            for j in range(4):
                if j == 0 and i in (1, 2, 3): continue
                on = (i, j) in ((0, 3), (1, 2), (3, 3), (4, 1), (2, 1), (0, 0)); box(((i-2)*.54, -.71, .68+j*.62), (.34, .05, .4), M('#FFD27A', e=3.2) if on else M('#1B2A5C', .15), .02); box(((i-2)*.54, -.74, .46+j*.62), (.42, .08, .05), '#5A72B0', .01)
        box((0, -.55, 3.62), (.85, .18, .8), M('#FFFFFF', .5, e=1.2), .06); [box((0, -.66, 3.62), s, M('#FF4C4C', .4, e=2), .02) for s in ((.5, .05, .16), (.16, .05, .5))]
    wood((0, -.7, -1.35), (14, 3.0, 3), '#8A5735', '#5E371E'); d = .15
    envelope((-.72, -.95, .75), (-12, -8, 14), 1.15); envelope((.78, -.65, .66), (-14, 9, -12), 1.0, '#CFE0FB', '#3B6FD1'); note((.1, -1.55, .2), 1.0, .7, '#FFFDF3', (-84, 0, 12), 4, None, None, '#6B7FB0')
    with G((1.95, -.55, d)): cyl((0, 0, .05), .34, .1, '#E5573C'); tube([(0, 0, .1), (.12, 0, .9), (-.3, 0, 1.6)], .035, '#E9EEF9'); 
    with G((1.55, -.6, 1.75), (0, 28, 0)): lathe([(.1, .2), (.16, .16), (.42, -.2)], M('#E5573C', .4)).modifiers.new('s', 'SOLIDIFY').thickness = .03; sph((0, 0, -.08), .13, M('#FFE9B8', e=16))
    lamps([(1.4, -.75, 1.45)], 95); cup((-1.95, -1.0, d), .5, '#3FA6A0', rot=160); steam((-1.95, -1.0, .75), .55, w=.14, r=.03, a=.35, n=2); tube([(.75, -1.7, .2), (1.2, -1.35, .2)], .03, '#FFC93C', smooth=False)
    camc(74, 2.55, 3.1)
S = {k: (globals()[k], 'c') for k in ('late', 'rope', 'fridge', 'hands', 'jar', 'sails', 'quiet', 'night')}
