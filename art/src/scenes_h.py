from kit import *
def plank(c1, c2, night):
    """one oak shelf, seen from a little above; the books stand on its top"""
    world('#ffffff' if not night else '#e8dcd0', .75 if not night else .7); light((-3, -5, 7), (0, 0, 0), 6, 520 if not night else 420, '#fff3df' if not night else '#ffd9a8'); light((5, -4, 4), (0, 0, 0), 4, 160 if not night else 120, '#ffffff')
    for i in range(3): box((0, .52-.36*i, 0), (26, .355, .34), M(c1, .42, coat=.35, bump=.12, bs=3, wave=7, c2=c2, cs=1.1), .025)
    box((0, -.41, -.0), (26, .06, .38), M(c1, .4, coat=.4, bump=.1, bs=3, wave=9, c2=c2, cs=1.5), .028)
def oak(): plank('#E0AC74', '#C98B52', False)
def walnut(): plank('#B0774A', '#8A5836', True)
S = {'oak': (oak, 's'), 'walnut': (walnut, 's')}
