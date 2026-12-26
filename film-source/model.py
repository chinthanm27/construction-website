# house.json -> src/model-data.js: the house as boxes for the live 3D architect's model
import json
P=json.load(open('film-source/house.json'))['pieces']
SITE,FRAME,WALL,FINISH,GLASS,ROOM,CAR=0,1,2,3,4,5,6
kind=dict(concrete=FRAME,slab=FRAME,white=WALL,floor=WALL,louvre=FINISH,siding=FINISH,timber=FINISH,granite=FINISH,door=FINISH,dark=FINISH,steel=FINISH,glass=GLASS,compound=SITE,rug=ROOM,linen=ROOM)
B=[]
for i,q in enumerate(P):
    if i<6 or i in(300,304) or 305<=i: continue
    for m in q['ms']:
        if m['mat'] not in kind: continue
        v=m['p'];o=q['pos'];b=[f(v[a::3])+o[a] for a in range(3) for f in(min,max)]
        g=kind[m['mat']]
        if 280<=i<=295: g=ROOM
        if i==182 and m['mat']!='door': continue
        B.append([round(x*100) for x in b]+[g])
for b in([-630,-240,45,105,182,338],[-540,-320,105,165,195,325]):B.append(b+[CAR])
for k in range(5):B.append([-650,-165,0,4,520+k*85,520+k*85+72,SITE])
for k in range(4):B.append([60,210,0,4,505+k*115,505+k*115+90,SITE])
# An edge where the neighbouring box carries the same surface on is not a real edge: leave it out
def inside(p,me):return any(j!=me and all(b[a*2]<=p[a]<=b[a*2+1] for a in range(3)) for j,b in enumerate(B) if b[6]==B[me][6])
for n,b in enumerate(B):
    flags=0
    for f in range(6):
        a,hi=f//2,f%2;u,w=[(1,2),(0,2),(0,1)][a]
        for e in range(4):
            ax,end=(u,w)[e//2],e%2;ot=w if ax==u else u;hit=0
            for t in(.1,.3,.5,.7,.9):
                p=[0,0,0];p[ax]=b[ax*2+end]+(3 if end else -3);p[ot]=b[ot*2]+(b[ot*2+1]-b[ot*2])*t
                p[a]=b[a*2+hi]+(-2 if hi else 2);s=list(p);s[a]=b[a*2+hi]+(2 if hi else -2);hit+=inside(p,n) and not inside(s,n)
            if hit<4:flags|=1<<(f*4+e)
    b.append(flags)
open('src/model-data.js','w').write('// Made by film-source/model.py. Per box: x0,x1,y0,y1,z0,z1 in cm, group, edge flags\nexport const BOXES = '+json.dumps([x for b in B for x in b],separators=(',',':'))+';\n')
print(len(B),'boxes')
