import sys, os, importlib, time
sys.path.insert(0, os.path.dirname(__file__)); import kit
mods = [importlib.import_module(m[:-3]) for m in sorted(os.listdir(os.path.dirname(__file__))) if m.startswith('scenes_')]
S = {}; [S.update(m.S) for m in mods]
a = sys.argv[1:]; full = '--full' in a; names = [x for x in a if x[0] != '-'] or list(S); out = os.environ.get('OUT', os.path.dirname(__file__)+'/out')
for n in names:
    if full and os.path.exists(f'{out}/{n}.png'): continue
    t = time.time(); kit.reset(); f, k = S[n]
    try: f()
    except Exception as e: import traceback; traceback.print_exc(); continue
    w, h = ((540, 738) if k == 'c' else (620, 620)) if full else ((300, 410) if k == 'c' else (300, 300))
    if k == 's':
        c = kit.cam((0, -14, 6.2), (0, -.02, .0), 50); w, h = 1200, 120; c = c or __import__('bpy').context.scene.camera; c.data.type = 'ORTHO'; c.data.ortho_scale = 12.4; __import__('bpy').context.scene.render.film_transparent = True
    kit.render(f'{out}/{n}.png', w, h, 56 if full else 24); print('DONE', n, round(time.time()-t, 1), flush=True)
