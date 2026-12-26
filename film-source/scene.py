import bpy, json, math, random, sys, os, time
from mathutils import Matrix, Vector, Euler
import argparse
ap=argparse.ArgumentParser()
ap.add_argument('--root');ap.add_argument('--p',default='1');ap.add_argument('--res',default='960x540');ap.add_argument('--spp',type=int,default=48)
ap.add_argument('--cam',default='film');ap.add_argument('--out',default='t');ap.add_argument('--border',default='');ap.add_argument('--paint',default='');ap.add_argument('--opaque',action='store_true');ap.add_argument('--light',type=float,default=-1);ap.add_argument('--sky',default='evening_road_01_puresky');ap.add_argument('--rot',type=float,default=65);ap.add_argument('--portrait',action='store_true');ap.add_argument('--rot2',type=float,default=280);ap.add_argument('--normal',action='store_true');ap.add_argument('--mb',type=int,default=7);ap.add_argument('--tb',type=int,default=24);ap.add_argument('--at',type=float,default=.02);ap.add_argument('--dn',default='OPENIMAGEDENOISE');ap.add_argument('--tl',default='');ap.add_argument('--fast',action='store_true')
A=ap.parse_args()
R=A.root.replace('\\','/')+'/';TX=R+'ph2/tex/';MD=R+'ph2/mod/'
random.seed(5);rnd=random.uniform
T0=time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;col=sc.collection
clamp=lambda v,a=0.,b=1.:min(b,max(a,v));span=lambda p,a,b:clamp((p-a)/(b-a));smooth=lambda t:t*t*(3-2*t)
C3=lambda x,y,z:Vector((x,-z,y))
CM=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))

# ---------------- materials ----------------
imgs={}
def img(n,srgb):
    k=(n,srgb)
    if k not in imgs:
        i=bpy.data.images.load(TX+n+'.jpg',check_existing=False);i.colorspace_settings.name='sRGB' if srgb else 'Non-Color';imgs[k]=i
    return imgs[k]
def srgb(h):
    c=[((h>>s)&255)/255 for s in(16,8,0)];return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)+(1,)
def newmat(n):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;return m,t,t.nodes['Principled BSDF']
def N(t,ty,**k):
    n=t.nodes.new(ty)
    for a,b in k.items():
        if a.startswith('_'): n.inputs[a[1:].replace('_',' ')].default_value=b
        else: setattr(n,a,b)
    return n
def pbr(name,tex=None,size=1.,tint=0xffffff,rough=.7,bump=.5,flat=0.,coord='UV',usr=True,metal=0.,mul=1.):
    """scanned surface; flat pulls the photo towards an even tint"""
    m,t,b=newmat(name);L=t.links
    if tex:
        tc=N(t,'ShaderNodeTexCoord');mp=N(t,'ShaderNodeMapping');mp.inputs['Scale'].default_value=(1/size,)*3
        L.new(tc.outputs[coord],mp.inputs['Vector'])
        i=N(t,'ShaderNodeTexImage',image=img(tex+'_d',True));L.new(mp.outputs[0],i.inputs[0])
        src=i.outputs[0]
        if flat:
            bw=N(t,'ShaderNodeRGBToBW');L.new(src,bw.inputs[0]);mr=N(t,'ShaderNodeMapRange');L.new(bw.outputs[0],mr.inputs[0])
            mr.inputs[1].default_value=.0;mr.inputs[2].default_value=.8;mr.inputs[3].default_value=1-flat;mr.inputs[4].default_value=1.+flat*.25;src=mr.outputs[0]
        mx=N(t,'ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY');mx.inputs[0].default_value=1;L.new(src,mx.inputs[6]);mx.inputs[7].default_value=tuple(c*mul for c in srgb(tint)[:3])+(1,)
        L.new(mx.outputs[2],b.inputs['Base Color'])
        if bump:
            ni=N(t,'ShaderNodeTexImage',image=img(tex+'_n',False));L.new(mp.outputs[0],ni.inputs[0]);nm=N(t,'ShaderNodeNormalMap');nm.inputs[0].default_value=bump;L.new(ni.outputs[0],nm.inputs[1]);L.new(nm.outputs[0],b.inputs['Normal'])
        if usr and os.path.exists(TX+tex+'_r.jpg'):
            ri=N(t,'ShaderNodeTexImage',image=img(tex+'_r',False));L.new(mp.outputs[0],ri.inputs[0]);mm=N(t,'ShaderNodeMath',operation='MULTIPLY');mm.inputs[1].default_value=rough;L.new(ri.outputs[0],mm.inputs[0]);L.new(mm.outputs[0],b.inputs['Roughness'])
        else: b.inputs['Roughness'].default_value=rough
    else:
        b.inputs['Base Color'].default_value=srgb(tint);b.inputs['Roughness'].default_value=rough
    b.inputs['Metallic'].default_value=metal
    return m
def leafmat(name,h,s,v,var=.06,trans=.35):
    m,t,b=newmat(name);L=t.links
    oi=N(t,'ShaderNodeObjectInfo');geo=N(t,'ShaderNodeNewGeometry');ad=N(t,'ShaderNodeMath',operation='FRACT');a2=N(t,'ShaderNodeMath',operation='ADD');L.new(oi.outputs['Random'],a2.inputs[0]);L.new(geo.outputs['Random Per Island'],a2.inputs[1]);L.new(a2.outputs[0],ad.inputs[0])
    hs=N(t,'ShaderNodeHueSaturation');import colorsys;hs.inputs['Color'].default_value=colorsys.hsv_to_rgb(h,s,v)+(1,)
    mr=N(t,'ShaderNodeMapRange');mr.inputs[3].default_value=.5-var;mr.inputs[4].default_value=.5+var*.7;L.new(ad.outputs[0],mr.inputs[0]);L.new(mr.outputs[0],hs.inputs['Hue'])
    m2=N(t,'ShaderNodeMapRange');m2.inputs[3].default_value=.6;m2.inputs[4].default_value=1.4;L.new(ad.outputs[0],m2.inputs[0]);L.new(m2.outputs[0],hs.inputs['Value'])
    L.new(hs.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.42
    tr=N(t,'ShaderNodeBsdfTranslucent');L.new(hs.outputs[0],tr.inputs[0]);mx=N(t,'ShaderNodeMixShader');mx.inputs[0].default_value=trans
    L.new(b.outputs[0],mx.inputs[1]);L.new(tr.outputs[0],mx.inputs[2]);L.new(mx.outputs[0],t.nodes['Material Output'].inputs[0]);return m
def emit(name,colr,st):
    m=bpy.data.materials.new(name);m.use_nodes=True;t=m.node_tree;t.nodes.clear();e=N(t,'ShaderNodeEmission');e.inputs[0].default_value=srgb(colr);e.inputs[1].default_value=st;o=N(t,'ShaderNodeOutputMaterial');t.links.new(e.outputs[0],o.inputs[0]);return m,e
def glassmat():
    m=bpy.data.materials.new('glass');m.use_nodes=True;t=m.node_tree;t.nodes.clear();L=t.links
    tr=N(t,'ShaderNodeBsdfTransparent');tr.inputs[0].default_value=(.86,.9,.9,1);g=N(t,'ShaderNodeBsdfGlossy');g.inputs['Roughness'].default_value=.0;f=N(t,'ShaderNodeFresnel');f.inputs[0].default_value=1.5
    ma=N(t,'ShaderNodeMath',operation='ADD');ma.inputs[1].default_value=.03;L.new(f.outputs[0],ma.inputs[0]);mx=N(t,'ShaderNodeMixShader');L.new(ma.outputs[0],mx.inputs[0]);L.new(tr.outputs[0],mx.inputs[1]);L.new(g.outputs[0],mx.inputs[2]);o=N(t,'ShaderNodeOutputMaterial');L.new(mx.outputs[0],o.inputs[0]);return m

lampm,lampe=emit('lamp',0xffc684,6.);ledm,lede=emit('led',0xff9a44,5.)
PAINT={'slate':0x4c4a4c,'oxide':0x8c2a17,'marigold':0xc98a1c,'green':0x46543a,'lime':0xd8cdbf}
MAT=dict(
 concrete=pbr('concrete','concrete_wall_008',2.6,0xbdbbb8,.95,.8,flat=.55),slab=pbr('slab','concrete_wall_008',3.1,0xb5b3b0,.95,.7,flat=.55),
 slabW=pbr('slabW','painted_plaster_wall',2.6,0xeee9e0,.9,.35,flat=.25),
 white=pbr('white','painted_plaster_wall',2.6,0xeee9e0,.9,.35,flat=.25),siding=pbr('siding','teak_veneer',1.3,PAINT.get(A.paint,PAINT['slate']),.55,.6,flat=.35),
 timber=pbr('timber','teak_veneer',1.5,0xc07a48,.6,.5,mul=.9),door=pbr('door','sapele_veneer',.9,0x9a5a3c,.5,.4,mul=.8),louvre=pbr('louvre','sapele_veneer',.8,0x9c4a34,.55,.4,mul=.75),
 granite=pbr('granite','granite_tile_04',1.8,0x6a6765,.5,.5),floor=pbr('floor','teak_veneer',2.2,0xd2bda6,.35,.3),dark=pbr('dark',tint=0x1c1a1a,rough=.35),
 linen=pbr('linen','painted_plaster_wall',.6,0xe9e2d6,1,1.2,flat=.2),rug=pbr('rug','concrete_floor_02',.35,0xb9a48d,1,1.8,flat=.4),steel=pbr('steel',tint=0x8b8a88,rough=.38,metal=.9),
 car=pbr('car',tint=0x5c120b,rough=.12,metal=.3),trunk=pbr('trunk','palm_tree_bark',1.,0xffffff,.95,1.),compound=pbr('compound','painted_plaster_wall',2.4,0xc9bfb2,.95,.7,flat=.5),
 paver=pbr('paver','concrete_floor_02',1.3,0xffffff,.8,1.,coord='Object',mul=1.5),brickPlain=pbr('brickPlain','concrete_floor_02',.8,0xb05a40,.95,1.,flat=.5),glass=glassmat(),lamp=lampm,
 mortar=pbr('mortar','concrete_floor_02',.8,0xa8a198,1,1,flat=.4),pipe=pbr('pipe',tint=0xd9d5cc,rough=.4),
)
MAT['?']=MAT['steel']
# bricks: laterite red, varied per brick
m,t,b=newmat('brick');L=t.links;oi=N(t,'ShaderNodeObjectInfo');cr=N(t,'ShaderNodeValToRGB');cr.color_ramp.elements[0].color=srgb(0x6e3626);cr.color_ramp.elements[1].color=srgb(0xa05f48);L.new(oi.outputs['Random'],cr.inputs[0])
tc=N(t,'ShaderNodeTexCoord');mp=N(t,'ShaderNodeMapping');L.new(tc.outputs['Object'],mp.inputs[0]);L.new(oi.outputs['Location'],mp.inputs[1]);ns=N(t,'ShaderNodeTexNoise');ns.inputs['Scale'].default_value=22;ns.inputs['Detail'].default_value=6;L.new(mp.outputs[0],ns.inputs['Vector'])
mx=N(t,'ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY');mx.inputs[0].default_value=.55;L.new(cr.outputs[0],mx.inputs[6]);L.new(ns.outputs[0],mx.inputs[7]);L.new(mx.outputs[2],b.inputs['Base Color']);bp=N(t,'ShaderNodeBump');bp.inputs['Strength'].default_value=.5;bp.inputs['Distance'].default_value=.02;L.new(ns.outputs[0],bp.inputs['Height']);L.new(bp.outputs[0],b.inputs['Normal']);b.inputs['Roughness'].default_value=.95;MAT['brick']=m

# ---------------- helpers ----------------
def mesh(name,v,f,mat=None,uv=None,smooth_=False):
    me=bpy.data.meshes.new(name);me.from_pydata(v,[],f)
    if uv is not None:
        l=me.uv_layers.new();
        for i,lp in enumerate(me.loops): l.data[i].uv=uv[lp.vertex_index]
    for x in ([mat] if mat and not isinstance(mat,list) else mat or []): me.materials.append(x)
    if smooth_: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    me.update();return me
def add(name,me,parent=None,loc=None):
    o=bpy.data.objects.new(name,me);col.objects.link(o)
    if parent:o.parent=parent
    if loc is not None:o.location=loc
    return o
def bevel(o,w=.012):
    d=o.modifiers.new('b','BEVEL');d.width=w;d.segments=2;d.limit_method='ANGLE';d.harden_normals=False
def boxmesh(name,w,h,d,mat):  # three-space size, origin at base centre
    v=[C3(x*w/2,y*h,z*d/2) for x in(-1,1) for y in(0,1) for z in(-1,1)];f=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
    me=mesh(name,v,f,mat);return me

# ---------------- the house ----------------
H=json.load(open(R+'bl/house.json'));P=[]
def weld(m):
    v=m['p'];n=len(v)//3;idx={};rm=[];vv=[];uv=[]
    for i in range(n):
        vv.append(C3(v[3*i],v[3*i+1],v[3*i+2]))
    fs=m['i'] or list(range(n));f=[tuple(fs[i:i+3]) for i in range(0,len(fs),3)]
    u=m['uv'];return vv,f,[(u[2*i],u[2*i+1]) for i in range(n)] if u else None
skip_big=0
for q in H['pieces']:
    nv=sum(len(m['p']) for m in q['ms'])//3
    mats={m['mat'] for m in q['ms']}
    if 'crane' in mats or 'palm' in mats: continue       # tower crane left out, palms are rebuilt below
    if 'soilPlain' in mats or 'car' in mats: continue
    e=bpy.data.objects.new('piece',None);col.objects.link(e);obs=[]
    for m in q['ms']:
        v,f,uv=weld(m);k=m['mat']
        me=mesh(k,v,f,MAT.get(k,MAT['steel']),uv)
        import bmesh
        bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0005);bmesh.ops.dissolve_limit(bm,angle_limit=.02,verts=bm.verts,edges=bm.edges,delimit={'UV'}) if len(v)<=24 else None;bm.to_mesh(me);bm.free()
        o=add('p_'+k,me,e);
        if len(v)<=24 and k not in('glass','lamp'): bevel(o,.014 if k in('white','concrete','slab') else .006)
        elif len(v)>40: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); 
        if k not in('car',) and len(v)>40 and len(v)<900:
            d=o.modifiers.new('e','EDGE_SPLIT');d.split_angle=.6
        obs.append((o,k))
    P.append((q,e,obs))
# front windows get curtains and rooms get light; see lights below

cut=add('cut',boxmesh('cut',4.2,1.8,1.4,MAT['white']),loc=C3(-2.45,4.22,3.3));cut.hide_render=True;cut.display_type='WIRE'
for q,e,obs in P:
    for o,k in obs:
        if k not in('white','siding') or q['t2'] is not None:continue
        v=[x.co for x in o.data.vertices];x0=min(a.x for a in v)+q['pos'][0];x1=max(a.x for a in v)+q['pos'][0];z0=min(-a.y for a in v)+q['pos'][2];z1=max(-a.y for a in v)+q['pos'][2];y0=min(a.z for a in v)+q['pos'][1];y1=max(a.z for a in v)+q['pos'][1]
        if x1>-4.5 and x0<-.4 and z1>2.7 and z0<3.9 and y1>4.3 and y0<5.9 and z0>2.2:
            b_=o.modifiers.new('cut','BOOLEAN');b_.object=cut;b_.solver='EXACT'
def extra(k,w,h,d,x,y,z,t0):
    e=bpy.data.objects.new('piece',None);col.objects.link(e);o=add('x',boxmesh('x',w,h,d,MAT[k]),e);bevel(o,.006) if k!='glass' else None
    P.append((dict(t0=t0,t1=t0+.03,t2=None,t3=None,kind='grow',pos=[x,y,z]),e,[(o,k)]))
for x in(-4.51,-3.48,-2.45,-1.42,-.39):extra('dark',.07,1.8,.16,x,4.22,3.3,.825)
for y in(4.22,5.95):extra('dark',4.2,.07,.16,-2.45,y,3.3,.822)
extra('glass',4.1,1.7,.015,-2.45,4.27,3.29,.84)
BR=[]
me=boxmesh('brick',1,.186,.2,MAT['brick']);v=[x.co.copy() for x in me.vertices];mo=boxmesh('mo',1.03,.2,.176,MAT['mortar'])
mo.materials.append(MAT['mortar']);mo.polygons.foreach_set('material_index',[1]*len(mo.polygons))
bm=bmesh.new();bm.from_mesh(me);bmesh.ops.bevel(bm,geom=bm.edges[:],offset=.005,segments=1,affect='EDGES');n0=len(bm.faces);bm.from_mesh(mo)
bm.faces.ensure_lookup_table()
bme=bpy.data.meshes.new('brick2');bm.to_mesh(bme);bm.free();bme.materials.append(MAT['brick']);bme.materials.append(MAT['mortar'])
WIN=(-4.55,-.35,4.22,6.02)
H['bricks']=[b for b in H['bricks'] if not(b['z']>2.9 and b['y']>4.1 and b['y']<6.0 and WIN[0]<b['x']<WIN[1])]
for lv in {b['lvl'] for b in H['bricks']}:
    g=[b for b in H['bricks'] if b['lvl']==lv];lo=min(b['t'] for b in g);hi=max(b['t'] for b in g);g.sort(key=lambda b:(round(b['y'],2),round(b['z'],1),b['x']))
    for i,b in enumerate(g):b['t']=lo+(hi-lo)*i/len(g)
for b_ in H['bricks']:
    o=add('br',bme);BR.append((b_,o))

SITEKIT=[]
sbm=boxmesh('sbm',1,.186,.2,MAT['brick'])
def kit(o,t0,t1):SITEKIT.append((o,t0,t1));return o
for px,pz,t1 in((-10.4,7.6,.60),(-8.9,8.2,.52),(9.6,7.4,.56)):
    ang=rnd(-.2,.2)
    kit(add('pal',boxmesh('pal',1.25,.12,1.05,MAT['timber']),loc=C3(px,.03,pz)),.3,t1+.04).rotation_euler=(0,0,ang)
    for lay in range(6):
        for ix in range(2):
            for iz in range(5):
                o=kit(add('sb',sbm),.31+lay*.006,t1-lay*.03);w_=.56;lx=(ix-.5)*.59+rnd(-.012,.012);lz=(iz-2)*.205;ca,sa=math.cos(ang),math.sin(ang)
                o.matrix_world=Matrix.Translation(C3(px,.15+lay*.19,pz))@Matrix.Rotation(ang+rnd(-.015,.015),4,'Z')@Matrix.Translation(Vector((lx,lz,0)))@Matrix.Diagonal((w_,1,1,1))
def heap(x,z,r,h,mat,t0,t1):
    v=[];f=[];uv=[];n=56
    for j in range(n):
        for i in range(n):
            a=(i/(n-1)-.5)*2*r;b_=(j/(n-1)-.5)*2*r;d=math.hypot(a,b_)/r;w=.10*math.sin(a*3.1+b_*1.7)+.06*math.sin(a*7-b_*5);y=h*max(0,1-d*(1+w))**.85;y+=.02*math.sin(a*23+b_*17)*(y>0);v.append(C3(a,y-.03,b_));uv.append((a,b_))
    for j in range(n-1):
        for i in range(n-1):q=j*n+i;f.append((q,q+n,q+n+1,q+1))
    kit(add('heap',mesh('heap',v,f,mat,uv,True),loc=C3(x,0,z)),t0,t1)
sandm=pbr('sand','red_laterite_soil_stones',1.1,0x8a6238,1,1.2,flat=.75,mul=.9)
heap(10.6,9.6,2.0,1.15,sandm,.10,.80);heap(-10.6,10.4,1.7,.8,pbr('agg','concrete_floor_02',.35,0xa29d97,1,2.,flat=.3),.10,.58)
plank=pbr('plank','teak_veneer',1.1,0x9a8570,.9,.8,flat=.6)
for y in(2.18,4.38,6.58):
    for i in range(6):
        for k in range(3):kit(add('board',boxmesh('bd',2.7,.045,.24,plank),loc=C3(-6.4+i*2.72,y+rnd(0,.012),6.1+k*.27)),.50,.592).rotation_euler=(rnd(-.006,.006),0,rnd(-.012,.012))
# ---------------- plants ----------------
def leafcluster(n,L0,mat,droop=.25):
    v=[];f=[]
    for i in range(n):
        d=Vector((rnd(-1,1),rnd(-1,1),rnd(-.5,1))).normalized();a=Vector((rnd(-1,1),rnd(-1,1),rnd(-1,1))).cross(d).normalized();g=(d+Vector((0,0,-droop))+Vector((rnd(-.5,.5),rnd(-.5,.5),rnd(-.3,.3)))).normalized();up=a.cross(g)
        c=d*rnd(.25,.85);l=rnd(.7,1.15)*L0;w=l*.34;b0=len(v)
        for s,ww,dz in((0,.0,0),(.28,.85,.03),(.58,.8,.0),(1.,0,-.16)):
            m_=c+g*l*s+up*dz*l
            v+= [m_-a*w*ww+up*.10*w*ww*2, m_, m_+a*w*ww+up*.10*w*ww*2]
        for r in range(3):
            j=b0+r*3;f+=[(j,j+3,j+4,j+1),(j+1,j+4,j+5,j+2)]
    return mesh('leaves',v,f,mat,None,True)
green=leafmat('creeper',.27,.62,.16);pink=leafmat('boug',.94,.78,.5,.03);palmg=leafmat('palmleaf',.25,.6,.13,.03,.3)
LC=[leafcluster(26,.55,green) for _ in range(4)];PC=[leafcluster(30,.45,pink,.1) for _ in range(2)]
LV=[]
lm=[i for i in H['inst'] if i['mat']=='leaf'][0]['m'];pv=[i for i in H['inst'] if i['mat']=='paver'][0]['m']
nl=len(lm)//16
for i in range(nl):
    a=lm[i*16:i*16+16];pos=C3(*a[12:15]);s=Vector(a[0:3]).length
    if i>=nl-55 and rnd(0,1)<.8: o=add('lv',PC[i%2])
    else:o=add('lv',LC[i%4])
    o.location=pos;o.rotation_euler=(rnd(-.4,.4),rnd(-.4,.4),rnd(0,6.28));LV.append((o,s*1.25,.88+rnd(0,.07)))
PV=[]
pm=boxmesh('pav',1.52,.07,.5,MAT['paver'])
for i in range(len(pv)//16):
    a=pv[i*16:i*16+16];o=add('pav',pm);o.location=C3(a[12],-.02,a[14]);o.rotation_euler=(rnd(-.004,.004),rnd(-.004,.004),rnd(-.006,.006));bevel(o,.01) if i==0 else None;PV.append((o,.87+(a[14]-6)*.004+abs(a[12])*.002))
if PV: 
    dg=bpy.context.evaluated_depsgraph_get();pmb=bpy.data.meshes.new_from_object(PV[0][0].evaluated_get(dg));PV[0][0].modifiers.clear()
    for o,_ in PV:o.data=pmb

def tube(path,rad,sides=10):
    v=[];f=[];uv=[];acc=0
    for i,p in enumerate(path):
        d=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized();a=d.orthogonal().normalized();b_=d.cross(a);acc+=(p-path[max(i-1,0)]).length
        for k in range(sides+1):
            an=k/sides*6.2832;v.append(p+(a*math.cos(an)+b_*math.sin(an))*rad[i]);uv.append((k/sides,acc*.35))
        if i:
            for k in range(sides):
                j=(i-1)*(sides+1)+k;f.append((j,j+1,j+sides+2,j+sides+1))
    return v,f,uv
def palm(h,seed):
    random.seed(seed);lean=Vector((rnd(-1.3,1.3),rnd(-.8,.8),0));root=bpy.data.objects.new('palm',None);col.objects.link(root)
    pth=[lean*(i/14)**2+Vector((0,0,h*i/14)) for i in range(15)];rad=[.17-.055*i/14+(.12 if i==0 else 0)+rnd(-.006,.006) for i in range(15)]
    v,f,uv=tube(pth,rad,14);add('trunk',mesh('tr',v,f,MAT['trunk'],uv,True),root)
    v=[];f=[];top=pth[-1]
    nf=26
    for k in range(nf):
        az=k*2.39996+rnd(-.15,.15);age=k/nf;el=1.3-age*1.5+rnd(-.12,.12);L_=rnd(3.6,4.6);out=Vector((math.cos(az),math.sin(az),0));side=Vector((-out.y,out.x,0))
        pts=[];p_=top.copy();e_=el;tw=rnd(-.35,.35);st=22
        for i in range(st+1):
            pts.append(p_.copy());dd=out*math.cos(e_)+Vector((0,0,math.sin(e_)));p_=p_+dd*(L_/st);e_-=(.052+.05*age)*(1+i/st)
        tv,tf,_=tube(pts,[.035*(1-i/(st+1))+.004 for i in range(st+1)],4);b0=len(v);v+=tv;f+=[tuple(x+b0 for x in q) for q in tf]
        nl_=58
        for i in range(nl_):
            s=.1+.9*i/nl_;x=s*st;a=int(min(x,st-1));pt=pts[a].lerp(pts[a+1],x-a);dd=(pts[a+1]-pts[a]).normalized();nn=side.cross(dd);ln=1.0*math.sin(math.pi*(.12+.80*s))**.8*rnd(.88,1.08)
            for sg in(-1,1):
                g=(side*sg*(.86)+dd*.55+nn*(-.12+tw*.3*sg)).normalized();dr=rnd(.45,.95);b0=len(v);w=.026
                for j,(sj,wj) in enumerate(((0,.5),(.35,1),(.7,.75),(1,.0))):
                    c=pt+g*ln*sj+Vector((0,0,-1))*ln*dr*sj*sj*.75;v+= [c-dd*w*wj,c+dd*w*wj]
                    if j:f.append((b0+2*j-2,b0+2*j-1,b0+2*j+1,b0+2*j))
    add('crown',mesh('cr',v,f,palmg),root);return root
random.seed(9)
PALMS=[palm(9.6,1),palm(11.2,2),palm(8.2,3)]
SWAY=[]
def dup(root,loc,rot,s):
    e=bpy.data.objects.new('i',None);SWAY.append(e) if root in PALMS else None;col.objects.link(e);e.location=loc;e.rotation_euler=(0,0,rot);e.scale=(s,)*3
    for c in root.children: n=c.copy();col.objects.link(n);n.parent=e
    return e
def load(name):
    before=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=MD+f'{name}/{name}.gltf');new=[o for o in bpy.data.objects if o not in before]
    r=[]
    for o in new:
        if o.type=='MESH':
            mw=o.matrix_world.copy();o.parent=None;o.matrix_world=mw;r.append(o)
    for o in new:
        if o.type!='MESH':bpy.data.objects.remove(o)
    return r
def bbox(o):
    c=[o.matrix_world@Vector(x) for x in o.bound_box];return Vector(map(min,*c)),Vector(map(max,*c))
def group(obs,variant=False):
    """centre each object (or the set) on its base so it can be placed"""
    out=[]
    for g in ([[o] for o in obs] if variant else [obs]):
        lo=Vector((1e9,)*3);hi=-lo
        for o in g:
            a,b_=bbox(o);lo=Vector(map(min,lo,a));hi=Vector(map(max,hi,b_))
        off=Vector(((lo.x+hi.x)/2,(lo.y+hi.y)/2,lo.z));r=bpy.data.objects.new('lib',None);col.objects.link(r)
        for o in g:
            o.matrix_world=Matrix.Translation(-off)@o.matrix_world;mw=o.matrix_world.copy();o.parent=r;o.matrix_world=mw
        r['h']=hi.z-lo.z;r['w']=max(hi.x-lo.x,hi.y-lo.y);out.append(r)
    return out
def hide(r):
    r.hide_render=True
    for c in r.children:c.hide_render=True
def place(r,loc,rot,h=None,s=None):
    e=dup(r,loc,rot,(h/r['h'] if h else s or 1))
    for c in e.children:c.hide_render=False
    return e
bpy.context.view_layer.update()
_b=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=R+'ph/mod/cement_bag/cement_bag.gltf');_n=[o for o in bpy.data.objects if o not in _b]
_m=[o for o in _n if o.type=='MESH']
for o in _m:mw=o.matrix_world.copy();o.parent=None;o.matrix_world=mw
for o in _n:
    if o.type!='MESH':bpy.data.objects.remove(o)
bpy.context.view_layer.update();BAG=group(_m[:1])[0];hide(BAG)
for i in range(13):
    e=place(BAG,C3(8.0+(i%3)*.62-(i//9)*.1,.02+(i//6)*BAG['h']*.92,10.2+((i//3)%2)*.85),rnd(-.12,.12)+(3.14 if rnd(0,1)<.5 else 0))
    for c_ in e.children:SITEKIT.append((c_,.30+i*.003,.66-i*.006))
LIB={}
for n,var in(('jacaranda_tree',0),('tree_small_02',0),('fern_02',1),('shrub_04',1),('shrub_01',1),('weed_plant_02',1),('periwinkle_plant',1),('potted_plant_02',0),('potted_plant_04_',0),('grass_medium_01',1),('sofa_02',0),('mid_century_lounge_chair',0),('modern_ceiling_lamp_01',0)):
    if n.endswith('_'):continue
    LIB[n]=group(load(n),bool(var));print(n,[ (round(r['h'],2),round(r['w'],2)) for r in LIB[n]],sum(len(c.data.polygons) for r in LIB[n] for c in r.children),flush=True)
    for r in LIB[n]:hide(r)
    if n.startswith(('grass','shrub','fern','weed','peri','jaca','tree')):
        for mt in {sl.material for r in LIB[n] for c in r.children for sl in c.material_slots if sl.material}:
            nt=mt.node_tree;pb=[x for x in nt.nodes if x.type=='BSDF_PRINCIPLED'][0];ip=pb.inputs['Base Color']
            if ip.links:
                src=ip.links[0].from_socket;hs=nt.nodes.new('ShaderNodeHueSaturation');hs.inputs['Value'].default_value=2.6 if n[0]=='g' else 1.5;hs.inputs['Saturation'].default_value=.92;nt.links.new(src,hs.inputs['Color']);nt.links.new(hs.outputs[0],ip)
for nm in ('modern_arm_chair_01','modern_coffee_table_01','dining_table','dining_chair_02','potted_plant_04'):
    MDold=R+'ph/mod/';before=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=MDold+f'{nm}/{nm}.gltf');new=[o for o in bpy.data.objects if o not in before];ms=[o for o in new if o.type=='MESH']
    for o in ms: mw=o.matrix_world.copy();o.parent=None;o.matrix_world=mw
    for o in new:
        if o.type!='MESH':bpy.data.objects.remove(o)
    LIB[nm]=group(ms);hide(LIB[nm][0])

# trees behind and beside the plot (three-space x,z)
random.seed(21)
for x,z,h,k in [(-17,-13,10.5,0),(-27,-9,9,0),(-23,-22,13,0),(17.5,-14,11.5,0),(27,-10,9.5,0),(24,-23,13,0),(-9,-21,12,0),(6,-24,13,0),(-36,-18,13,0),(37,-20,13,0),(-14.5,-6,6.2,1),(15.5,-5,6.8,1),(-20,-2,5.4,1),(21,-3,5.6,1),(32,-4,7,1),(-31,-3,6.5,1),(-3,-15,8.5,1),(13,-15,8,1),(-46,-14,12,0),(47,-15,12,0)]:
    place(LIB[['jacaranda_tree','tree_small_02'][k]][0],C3(x,0,z),rnd(0,6.28),h=h)
for x,z,i,s in [(-10.6,-9,0,1.05),(-13.8,-3.5,1,.85),(10.2,-9.5,1,1.05),(13.6,-4,0,.95),(1.5,-12.5,1,1.15),(-4.8,-13,0,1.2),(-19,-8,1,1.0),(19.5,-8.5,2,1.2),(-25,-5,0,.85),(26,-7,1,.8),(16.4,1.5,2,.8),(-17.5,2,2,.82),(8,-14,2,1.45),(-29,-14,1,1.1),(31,-13,0,1.2)]:
    dup(PALMS[i],C3(x,0,z),rnd(0,6.28),s)
for _i in range(26):   # plantation carries on past both edges of the view
    sd=-1 if _i%2 else 1;x=sd*rnd(44,95);z=rnd(-40,-6)
    place(LIB['jacaranda_tree'][0],C3(x,0,z),rnd(0,6.28),h=rnd(10,14))
    dup(PALMS[_i%3],C3(sd*rnd(33,80),0,rnd(-26,-3)),rnd(0,6.28),rnd(.85,1.2))
for r in PALMS:
    for c in r.children:c.hide_render=True
# understorey hides the horizon
for _ in range(150):
    x=rnd(-48,48);z=rnd(-19,-11.6) if abs(x)<13 else rnd(-13,-1.5)-abs(x)*.05
    n=random.choice(['shrub_04','shrub_01','fern_02','weed_plant_02']);r=random.choice(LIB[n]);place(r,C3(x,0,z),rnd(0,6.28),h=rnd(1.0,2.6)*(1 if n!='fern_02' else .6))
bush=[leafcluster(420,.2,leafmat('bush%d'%i,.27+.02*i,.6,.09+.02*i),.2) for i in range(2)]
for _ in range(92):
    o=add('far',bush[_%2]);s=rnd(3.2,5.2);o.scale=(s*1.3,s,s);o.location=C3(-125+_*2.75,s*.5,rnd(-34,-27));o.rotation_euler=(0,0,rnd(0,6.28))
for _ in range(150):
    x=rnd(-50,50);z=rnd(-16,-11.8) if abs(x)<13 else rnd(-12,-3)-abs(x)*.06;o=add('bush',bush[_%2]);s=rnd(.9,1.9);o.scale=(s*1.3,s*1.3,s);o.location=C3(x,s*.35,z);o.rotation_euler=(0,0,rnd(0,6.28))
# planting that arrives at handover
GARD=[]
for x,z,n,h in [(-3.9,6.0,'fern_02',.55),(-4.8,5.9,'periwinkle_plant',.5),(-2.9,6.05,'fern_02',.5),(-5.7,5.95,'fern_02',.5),(7.2,4.7,'shrub_04',1.2),(6.6,4.9,'fern_02',.6),(8.2,4.2,'weed_plant_02',.6),(-8.8,4.6,'shrub_01',1.4),(-9.6,5.4,'fern_02',.7),(-8.2,5.6,'periwinkle_plant',.5),(9.8,3.1,'shrub_04',1.5),(10.6,4.6,'fern_02',.8),(-10.6,1.5,'shrub_04',1.7),(10.7,.4,'shrub_01',1.7),(9.2,5.0,'periwinkle_plant',.5),(-10.8,7.3,'weed_plant_02',.6),(11,7.4,'weed_plant_02',.6),(-10.4,3.4,'fern_02',.9)]:
    for k in range(3): GARD.append((place(random.choice(LIB[n]),C3(x+rnd(-.35,.35),0,z+rnd(-.25,.25)),rnd(0,6.28),h=h*rnd(.75,1.2)),.88+rnd(0,.05)))
INT=[]
F=.53
for n,x,y,z,r,s,t in [('sofa_02',.6,F,-2.75,0,1,.88),('mid_century_lounge_chair',2.0,F,-1.0,-2.2,1,.885),('modern_coffee_table_01',.55,F,-1.3,1.57,1.1,.885),('dining_table',4.5,F,.4,0,.8,.885),('dining_chair_02',4.0,F,-.4,0,1,.89),('dining_chair_02',4.95,F,-.4,0,1,.89),('dining_chair_02',4.0,F,1.25,3.14,1,.89),('dining_chair_02',4.95,F,1.25,3.14,1,.89),('modern_arm_chair_01',2.55,.5,3.2,.25,.95,.895),('modern_arm_chair_01',3.85,.5,3.2,-.25,.95,.9),('potted_plant_02',-.85,.5,3.15,0,1.15,.9),('potted_plant_02',1.75,.5,2.95,1,1.0,.902),('potted_plant_02',-1.05,F,1.4,2,1.4,.89),('modern_ceiling_lamp_01',4.5,2.35,.4,0,1,.89)]:
    INT.append((place(LIB[n][0],C3(x,y,z),r,s=s),t))

# ---------------- ground ----------------
def plane(x0,x1,z0,z1,y,mat,nx=1,nz=1,hf=None):
    v=[];uv=[];f=[]
    for j in range(nz+1):
        for i in range(nx+1):
            x=x0+(x1-x0)*i/nx;z=z0+(z1-z0)*j/nz;v.append(C3(x,y+(hf(x,z) if hf else 0),z));uv.append((x,-z))
    for j in range(nz):
        for i in range(nx):
            a=j*(nx+1)+i;f.append((a,a+nx+1,a+nx+2,a+1))
    return add('pl',mesh('pl',v,f,mat,uv,True))
grassm=pbr('lawn','leafy_grass',2.2,0x8fa858,1,.8,mul=1.1)
plane(-90,90,-90,13.4,0,grassm)
# laterite patch while the site is open
m,t,b=newmat('soil');L=t.links;tc=N(t,'ShaderNodeTexCoord');mp=N(t,'ShaderNodeMapping');mp.inputs['Scale'].default_value=(.33,)*3;L.new(tc.outputs['UV'],mp.inputs[0]);i=N(t,'ShaderNodeTexImage',image=img('red_laterite_soil_stones_d',True));L.new(mp.outputs[0],i.inputs[0])
br=N(t,'ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY');br.inputs[0].default_value=1;L.new(i.outputs[0],br.inputs[6]);br.inputs[7].default_value=(1.5,1.35,1.2,1);L.new(br.outputs[2],b.inputs['Base Color']);ni=N(t,'ShaderNodeTexImage',image=img('red_laterite_soil_stones_n',False));L.new(mp.outputs[0],ni.inputs[0]);nm=N(t,'ShaderNodeNormalMap');L.new(ni.outputs[0],nm.inputs[1]);L.new(nm.outputs[0],b.inputs['Normal']);b.inputs['Roughness'].default_value=.95
sx=N(t,'ShaderNodeSeparateXYZ');L.new(tc.outputs['UV'],sx.inputs[0]);ns=N(t,'ShaderNodeTexNoise');ns.inputs['Scale'].default_value=.9;ns.inputs['Detail'].default_value=8;L.new(tc.outputs['UV'],ns.inputs['Vector'])
def MA(op,a,b_):
    n=N(t,'ShaderNodeMath',operation=op)
    for k,x in enumerate((a,b_)):
        if isinstance(x,(int,float)):n.inputs[k].default_value=x
        elif x is not None:L.new(x,n.inputs[k])
    return n.outputs[0]
ax=MA('SUBTRACT',10.4,MA('ABSOLUTE',sx.outputs[0],None));az=MA('SUBTRACT',9.6,MA('ABSOLUTE',MA('ADD',sx.outputs[1],1.2),None));edge=MA('MINIMUM',ax,az)
soilK=N(t,'ShaderNodeValue');val=MA('ADD',MA('MULTIPLY',edge,.28),MA('MULTIPLY',MA('SUBTRACT',ns.outputs[0],.5),2.2));val=MA('ADD',val,MA('SUBTRACT',MA('MULTIPLY',soilK.outputs[0],5.),4.2));al=N(t,'ShaderNodeClamp');L.new(MA('MULTIPLY',val,3.),al.inputs[0]);L.new(al.outputs[0],b.inputs['Alpha'])
SOIL=plane(-12,12,-11.5,12.2,.012,m,60,60,lambda x,z:.02*math.sin(x*1.7)*math.cos(z*1.3)+.02)
# kerb, footpath, damp road
kerb=pbr('kerb','concrete_floor_02',1.6,0xffffff,.8,.8,mul=1.3)
for k in range(-46,46):
    o=add('k',boxmesh('kb',1.18,.16,.28,kerb),loc=C3(k*1.2,-.04,15.3));bevel(o,.02)
plane(-90,90,13.4,15.2,.05,pbr('path','concrete_pavers',1.7,0xffffff,.75,1.,mul=1.1))
m,t,b=newmat('road');L=t.links;tc=N(t,'ShaderNodeTexCoord');mp=N(t,'ShaderNodeMapping');mp.inputs['Scale'].default_value=(.3,)*3;L.new(tc.outputs['UV'],mp.inputs[0]);i=N(t,'ShaderNodeTexImage',image=img('asphalt_02_d',True));L.new(mp.outputs[0],i.inputs[0])
ns=N(t,'ShaderNodeTexNoise');ns.inputs['Scale'].default_value=.35;ns.inputs['Detail'].default_value=5;L.new(tc.outputs['UV'],ns.inputs['Vector']);wet=N(t,'ShaderNodeMapRange');wet.inputs[1].default_value=.42;wet.inputs[2].default_value=.62;L.new(ns.outputs[0],wet.inputs[0])
dk=N(t,'ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY');dk.inputs[0].default_value=1;L.new(i.outputs[0],dk.inputs[6]);dk.inputs[7].default_value=(.6,.62,.66,1);L.new(dk.outputs[2],b.inputs['Base Color'])
rr=N(t,'ShaderNodeMapRange');rr.inputs[3].default_value=.6;rr.inputs[4].default_value=.13;L.new(wet.outputs[0],rr.inputs[0]);L.new(rr.outputs[0],b.inputs['Roughness']);ni=N(t,'ShaderNodeTexImage',image=img('asphalt_02_n',False));L.new(mp.outputs[0],ni.inputs[0]);nm=N(t,'ShaderNodeNormalMap');s_=N(t,'ShaderNodeMapRange');s_.inputs[3].default_value=.8;s_.inputs[4].default_value=.12;L.new(wet.outputs[0],s_.inputs[0]);L.new(s_.outputs[0],nm.inputs[0]);L.new(ni.outputs[0],nm.inputs[1]);L.new(nm.outputs[0],b.inputs['Normal'])
plane(-90,90,15.4,60,-.06,m)

# grass: real blades instanced on tiny triangles
def scatter(n,fn,src,s0,s1,name):
    v=[];f=[]
    while len(f)<n:
        q=fn()
        if q is None:continue
        x,z=q;s=rnd(s0,s1);a=rnd(0,6.28);b0=len(v)
        for k in range(3): v.append(C3(x+math.cos(a+k*2.0944)*s,0,z-math.sin(a+k*2.0944)*s))
        f.append((b0,b0+1,b0+2))
    p=add(name,mesh(name,v,f));p.instance_type='FACES';p.use_instance_faces_scale=True;p.show_instancer_for_render=False
    a0=math.sqrt(3*math.sqrt(3)/4)
    for c in src.children:
        k=c.copy();col.objects.link(k);k.parent=p;k.matrix_parent_inverse=Matrix();k.matrix_basis=Matrix.Scale(1/a0,4)@c.matrix_basis;k.hide_render=False
    return p
GR=LIB['grass_medium_01'];print('grass sizes',[(r['h'],r['w'],len(r.children[0].data.polygons)) for r in GR])
inplot=lambda x,z:-11.5<x<11.5 and -10.6<z<13.3
def outer():
    x=rnd(-34,34);z=rnd(-9,13.35);return None if inplot(x,z) else (x,z)
def bare():
    x=rnd(-11.6,11.6);z=rnd(-10,13.35);return (x,z)
def lawn():
    x=rnd(-11.5,11.5);z=rnd(-4,13.35)
    if -7.4<x<7.4 and z<5.6:return None
    if z>5.6 and (z-5.7)%.7<.5 and z<13.2 and rnd(0,1)<.94:return None
    return (x,z)
k=.35 if A.fast else 1
GO=[scatter(int(9000*k),outer,r,.7,1.25,'go') for r in GR[:4]]
GB=[scatter(int(8000*k),bare,r,.7,1.15,'gb') for r in GR[:4]]
GL=[scatter(int(4200*k),lawn,r,.45,.8,'gl') for r in GR[:4]]

# ---------------- lights ----------------
LT=[]
def light(kind,x,y,z,power,colr=0xffb266,size=.1,rot=None,spot=1.3,sy=None,ref=1):
    d=bpy.data.lights.new('l',kind);d.color=srgb(colr)[:3]
    if kind=='AREA':
        d.shape='RECTANGLE';d.size=size;d.size_y=sy or size
    elif kind=='SPOT': d.spot_size=spot;d.spot_blend=.7;d.shadow_soft_size=.04
    else:d.shadow_soft_size=size
    o=add('l',d,loc=C3(x,y,z));o.rotation_euler=rot or (0,0,0);o.visible_camera=False;LT.append((o,d,power));return o
for x in(-.6,1.6,3.8):light('SPOT',x,3.38,4,75)
light('SPOT',6.8,3.38,4,45)
for x in(-2.2,-.8,.4):light('SPOT',x,8.8,1.5,55)
for x in(-4.4,-2,.4):light('SPOT',x,6.27,3.78,75,spot=1.5)
for x in(-5.6,-4.5,-3.4):light('SPOT',x,3.0,4.7,40)
for x in(2.4,4,5.6):light('SPOT',x,6.45,1.62,42,spot=1.4)
light('AREA',2.2,3.35,-1.2,150,0xffd9b4,2.6);light('AREA',4.6,3.35,.2,120,0xffd9b4,1.6);light('AREA',4.2,3.35,-3.4,90,0xffd9b4,1.6)
light('AREA',-4.2,3.35,-2.4,70,0xffd9b4,2);light('AREA',-4.4,3.35,2.6,90,0xffb877,2)
light('AREA',-2.4,6.3,1.4,150,0xffb877,2.4);light('AREA',4,6.4,-2,110,0xffb877,2.4);light('AREA',-1.4,8.9,-1.2,130,0xffb877,2)
light('SPOT',-3.7,.15,7.0,30,0xffc48a,rot=(math.pi*.86,0,0),spot=1.6);light('SPOT',9.2,.15,5.2,40,0xffc48a,rot=(math.pi*.9,.1,0),spot=1.6);light('SPOT',-9.3,.15,6.2,40,0xffc48a,rot=(math.pi*.9,-.1,0),spot=1.6)
for x_,z_ in((-7.6,8.2),(-7.6,11.4),(7.4,8.2),(7.4,11.4),(-3.1,6.6),(2.9,6.6)):
    e=bpy.data.objects.new('piece',None);col.objects.link(e);o=add('x',boxmesh('x',.13,.62,.13,MAT['dark']),e);o2=add('x',boxmesh('x',.135,.07,.135,lampm),e);o2.location=C3(0,.5,0);bevel(o,.008)
    P.append((dict(t0=.86,t1=.89,t2=None,t3=None,kind='grow',pos=[x_,0,z_]),e,[(o,'dark'),(o2,'lamp')]));light('POINT',x_,.52,z_+.14,16,0xffb266,.06)
LED=[]
for w,h,d,x,y,z in [(6.3,.02,.03,-2.0,6.33,3.5),(5.6,.02,.03,-1.55,8.88,.95),(4.5,.02,.03,4.0,6.47,1.5),(5.9,.015,.02,1.62,.3,4.52),(5.9,.015,.02,1.62,.46,4.12)]:
    LED.append(add('led',boxmesh('led',w,h,d,ledm),loc=C3(x,y,z)))
# curtains: soft folded cloth behind the glass
cm,ct,cb=newmat('curtain');cb.inputs['Base Color'].default_value=srgb(0xf0e6d6);cb.inputs['Roughness'].default_value=1;tr=N(ct,'ShaderNodeBsdfTranslucent');tr.inputs[0].default_value=srgb(0xf3e2c8);mx=N(ct,'ShaderNodeMixShader');mx.inputs[0].default_value=.55;ct.links.new(cb.outputs[0],mx.inputs[1]);ct.links.new(tr.outputs[0],mx.inputs[2]);ct.links.new(mx.outputs[0],ct.nodes['Material Output'].inputs[0])
CUR=[]
def curtain(x0,x1,y0,y1,z):
    n=int((x1-x0)*60);v=[];f=[]
    for i in range(n+1):
        x=x0+(x1-x0)*i/n;w=.035*math.sin(x*34)+.012*math.sin(x*71+1);v+=[C3(x,y0,z+w),C3(x,y1,z+w*.7)]
        if i:f.append((2*i-2,2*i,2*i+1,2*i-1))
    CUR.append(add('cur',mesh('cur',v,f,cm,None,True)))
curtain(2.7,3.25,.56,3.2,1.95);curtain(4.6,5.15,.56,3.2,1.95);curtain(-4.45,-3.7,4.25,6.0,2.95);curtain(-1.15,-.42,4.25,6.0,2.95);curtain(-2.45,-2.05,6.74,8.7,.3);curtain(-1.45,-1.05,6.74,8.7,.3);curtain(-.75,-.4,6.74,8.7,.3);curtain(.2,.55,6.74,8.7,.3)
# simple back rooms so lit windows have depth
SHELF=add('sh',boxmesh('sh',1.6,.9,.3,MAT['timber']),loc=C3(-1,6.74,-3.5));PIC=add('pic',boxmesh('pic',1.5,1.0,.04,MAT['dark']),loc=C3(.6,1.75,-4.7));ART=[]
_m,_t,_b=newmat('art');_i=N(_t,'ShaderNodeTexImage');_i.image=bpy.data.images.load(R+'bl/art.jpg');_t.links.new(_i.outputs[0],_b.inputs['Base Color']);_b.inputs['Roughness'].default_value=.4
ART.append(add('art',mesh('art',[C3(-.68,.06,0),C3(.68,.06,0),C3(.68,.94,0),C3(-.68,.94,0)],[(0,1,2,3)],_m,[(0,0),(1,0),(1,1),(0,1)]),loc=C3(.6,1.75,-4.65)))
for _x,_c in((.12,'louvre'),(1.05,'linen')):
    _o=add('cush',boxmesh('cu',.42,.4,.14,MAT[_c]),loc=C3(_x,1.0,-2.72));_o.rotation_euler=(-.3,.06,.1);_d=_o.modifiers.new('s','BEVEL');_d.width=.066;_d.segments=6;_o.data.polygons.foreach_set('use_smooth',[True]*6);ART.append(_o)


# ---------------- sky and camera ----------------
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;t=w.node_tree;bg=t.nodes['Background'];e=N(t,'ShaderNodeTexEnvironment');e.image=bpy.data.images.load(R+f'ph2/sky/{A.sky}.hdr');mp=N(t,'ShaderNodeMapping');tc=N(t,'ShaderNodeTexCoord');t.links.new(tc.outputs['Generated'],mp.inputs[0]);t.links.new(mp.outputs[0],e.inputs[0])
mp.inputs['Rotation'].default_value=(0,0,math.radians(A.rot));gm=N(t,'ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY');gm.inputs[0].default_value=1;gm.inputs[7].default_value=(.74,.82,1.12,1);e2=N(t,'ShaderNodeTexEnvironment');e2.image=bpy.data.images.load(R+'ph2/sky/belfast_sunset_puresky.hdr');mp2=N(t,'ShaderNodeMapping');t.links.new(tc.outputs['Generated'],mp2.inputs[0]);t.links.new(mp2.outputs[0],e2.inputs[0])
smx=N(t,'ShaderNodeMix',data_type='RGBA');t.links.new(e.outputs[0],smx.inputs[6]);t.links.new(e2.outputs[0],smx.inputs[7]);t.links.new(smx.outputs[2],gm.inputs[6]);t.links.new(gm.outputs[2],bg.inputs[0]);bg.inputs[1].default_value=.42
cd=bpy.data.cameras.new('c');cam=add('cam',cd);sc.camera=cam;cd.sensor_width=36;cd.sensor_fit='HORIZONTAL';cd.clip_end=500
def look(frm,to,lens,sx=0,sy=0):
    a,b_=C3(*frm),C3(*to);cam.location=a;cam.rotation_euler=(b_-a).to_track_quat('-Z','Y').to_euler();cd.lens=lens*(1.42 if A.portrait else 1);cd.shift_x=sx;cd.shift_y=sy*(2.5 if A.portrait else 1)
KEYS=[ # position, target, lens, shift x, shift y
 (0.00,(9.5,2.3,25.5),(-.6,2.6,0),25,-.13,.03),
 (0.13,(8.5,6.6,19.5),(-.6,.6,0),25,-.13,.05),
 (0.30,(-8.5,3.2,22),(-.8,3.6,0),25,-.13,.03),
 (0.46,(-7.5,4.4,17.5),(-.6,3.9,.5),25,-.13,.02),
 (0.62,(6.5,9.8,21),(-.4,3.5,-.5),25,-.13,.02),
 (0.80,(10.5,2.2,18.5),(-.6,3.7,.8),25,-.13,.03),
 (1.00,(4.2,1.7,24.6),(.1,2.35,0),25.5,-.14,.07),
 (1.08,(3.9,1.7,23.6),(.1,2.35,0),25.5,-.13,.065),
 (1.38,(1.6,1.8,14),(.7,2.0,0),25,-.03,.02),
 (1.62,(.56,1.95,6.6),(.55,1.85,0),24,0,0),
 (1.80,(.56,2.0,2.6),(.5,1.75,-3),20,0,0),
 (2.00,(1.7,1.95,1.5),(.1,1.35,-3.8),19,0,0)]
def shot(p):
    if p>2.5:
        a=(p-3.5)*2*.075;L=24.6;x,y,z=4.2,1.7,24.6;ca,sa=math.cos(a),math.sin(a);K=(x*ca+z*sa,y+.25*(p-3.5)**2*4,z*ca-x*sa);return look(K,(.1,2.35,0),25.5,0 if A.portrait else -.14,.095 if A.portrait else .07) or (setattr(cd,'lens',25.5*1.3) if A.portrait else None)
    n=len(KEYS);i=0
    while i<n-2 and p>KEYS[i+1][0]:i+=1
    fl=lambda r:[*r[1],*r[2],r[3],r[4],r[5]];g=[fl(KEYS[max(0,min(n-1,j))]) for j in(i-1,i,i+1,i+2)];t=[KEYS[max(0,min(n-1,j))][0] for j in(i-1,i,i+1,i+2)]
    h=t[2]-t[1];k=clamp((p-t[1])/h);v=[]
    for j in range(9):   # smooth path that never overshoots
        d=(g[2][j]-g[1][j])/h;d0=(g[1][j]-g[0][j])/(t[1]-t[0]) if t[1]>t[0] else 0;d2=(g[3][j]-g[2][j])/(t[3]-t[2]) if t[3]>t[2] else 0
        m1=0 if d0*d<=0 else 2*d0*d/(d0+d);m2=0 if d*d2<=0 else 2*d*d2/(d+d2)
        v.append((2*k**3-3*k*k+1)*g[1][j]+(k**3-2*k*k+k)*h*m1+(3*k*k-2*k**3)*g[2][j]+(k**3-k*k)*h*m2)
    if A.portrait:
        look(v[:3],v[3:6],v[6],0,.02+.075*(1-smooth(span(p,1.1,1.6))))
        if p<1.2:cd.lens=v[6]*1.3
        else:cd.lens=v[6]*(1.3+.1*span(p,1.2,1.6))
    else:look(v[:3],v[3:6],v[6],v[7],v[8])
    cd.dof.use_dof=False;cd.dof.aperture_fstop=2.2;cd.dof.focus_distance=(C3(*v[:3])-C3(*v[3:6])).length if p<1.7 else 4.6
CAMS=dict(fixed=lambda:shot(1),film=lambda:shot(1),main=lambda:look((4.2,1.7,25.5),(.1,1.7,0),31,.0,.095),portrait=lambda:look((3.2,1.75,32.5),(.1,1.75,0),44,0,.32),
 living=lambda:look((3.0,1.75,1.85),(-.2,1.45,-3.6),21),door=lambda:look((.55,1.9,9.5),(.55,1.75,0),30))
CAMS[A.cam]()

# ---------------- render setup ----------------
W_,H_=map(int,A.res.split('x'));r=sc.render;r.engine='CYCLES';r.resolution_x=W_;r.resolution_y=H_;r.resolution_percentage=100;r.film_transparent=not A.opaque;r.use_persistent_data=True
pr=bpy.context.preferences.addons['cycles'].preferences;pr.compute_device_type='OPTIX';pr.get_devices()
for d in pr.devices:d.use=d.type=='OPTIX'
c=sc.cycles;c.device='GPU';c.samples=A.spp;c.use_adaptive_sampling=True;c.adaptive_threshold=A.at;c.use_denoising=True;c.denoiser=A.dn;c.denoising_use_gpu=True;c.max_bounces=A.mb;c.transparent_max_bounces=A.tb;c.sample_clamp_indirect=4;c.caustics_reflective=False;c.caustics_refractive=False;c.seed=3;c.use_light_tree=True;c.texture_limit_render='2048' if W_>1200 else '1024'
sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=.75
c.texture_limit_render=A.tl or c.texture_limit_render
r.image_settings.file_format='PNG';r.image_settings.color_mode='RGBA' if not A.opaque else 'RGB';r.image_settings.compression=30
if A.border:
    x0,y0,x1,y1=map(float,A.border.split(','));r.use_border=True;r.use_crop_to_border=False;r.border_min_x=x0;r.border_max_x=x1;r.border_min_y=1-y1;r.border_max_y=1-y0

def setvis(o,v):
    if o.hide_render==v:o.hide_render=not v
SITE=[light('POINT',x,y,z,1,0xffb060,.12) for x,y,z in((-3.5,3.0,1),(1.5,2.9,.5),(4.6,2.9,-1.5),(-2,6.0,0),(3.6,6.0,-1.5))];del LT[-5:]
DOORB=[]
SUN=light('SUN',0,20,0,1,0xffb87a,.03,rot=(math.radians(66),0,math.radians(-52)));del LT[-1]
for q,e,obs in P:
    v=[C3(*q['pos'])+x.co for o,_ in obs for x in o.data.vertices];x0=min(a.x for a in v);x1=max(a.x for a in v);z0=min(-a.y for a in v)
    if q['t0']==.83 and x0>-.11 and x1<1.21 and 2.2<z0<2.3 and obs[0][1] in('door','dark'):DOORB.append(e)
print('door parts',len(DOORB))
def update(p_):
    p=min(p_,1.);inside=p_ if p_<=2 else 1.
    if A.cam=='film':shot(p_)
    if p_>.9:
        an=-1.75*smooth(span(inside,1.4,1.72));piv=C3(-.1,0,2.3)
    day=1-smooth(span(p,.25,.95));bg.inputs[1].default_value=(.36+.44*day);gm.inputs[7].default_value=(.92+.26*day,.84+.14*day,1.06-.18*day,1)
    smx.inputs[0].default_value=1-day;mp.inputs['Rotation'].default_value=(0,0,math.radians(A.rot+16*p));mp2.inputs['Rotation'].default_value=(0,0,math.radians(A.rot2-12*(1-p)))
    SUN.data.energy=2.6*day**1.5;setvis(SUN,day>.01);sc.view_settings.exposure=.98-.95*smooth(span(inside,1.5,1.78))
    sl=(1-smooth(span(p,.80,.9)))*smooth(span(p,.3,.45))
    for i,e in enumerate(SWAY):
        w=p_*38 if p_<=2 else (p_-3)*9.42
        e.rotation_euler.x=.011*math.sin(w+i*1.7);e.rotation_euler.y=.014*math.sin(w*.8+i*2.3)
    for o in SITE:o.data.energy=190*sl;setvis(o,sl>.01 and (o.location.z<4 or p>.5))
    lit=A.light if A.light>=0 else smooth(span(p,.85,.95))
    for q,e,obs in P:
        k=span(p,q['t0'],q['t1']);ou=0 if q['t2'] is None else span(p,q['t2'],q['t3']);vis=k>0 and ou<1
        for o,_ in obs:setvis(o,vis)
        if not vis:continue
        E_=1-(1-k)**3;s=max(.002,E_*(1-ou));x,y,z=q['pos'];sx=sy=sz=1;kd=q['kind']
        if kd=='grow':sy=s
        elif kd=='growx':sx=s
        elif kd=='growz':sz=s
        elif kd=='pop':sx=sy=sz=s
        elif kd=='drop':y+=(1-E_)*3.2;sx=sy=sz=max(.002,min(1,k*5)*(1-ou))
        elif kd=='slide':z+=(1-E_)*7
        e.location=C3(x,y,z);e.scale=(sx,sz,sy)
        for o,m_ in obs:
            if m_=='slab':
                w_=MAT['slabW'] if p>.765 else MAT['slab']
                if o.data.materials[0]!=w_:o.data.materials[0]=w_
    for b_,o in BR:
        k=span(p,b_['t'],b_['t']+.02);v=k>0 and p<.83;setvis(o,v)
        if v:
            ez=1-(1-k)**3;o.matrix_world=Matrix.Translation(C3(b_['x'],b_['y']+(1-ez)*.12,b_['z']))@Matrix.Rotation(b_['rot'],4,'Z')@Matrix.Diagonal((b_['w']+.004,1,1,1))
    for o,s,t_ in LV:
        k=smooth(span(p,t_,t_+.05));setvis(o,k>0);o.scale=(max(.001,s*k),)*3
    for o,t_ in PV:
        k=span(p,t_,t_+.025);setvis(o,k>0);o.location.z=-.02-.12*(1-k)
    for e_,t_ in GARD+INT:
        k=smooth(span(p,t_,t_+.04));b0=e_.get('s0') or e_.scale[0]
        if 's0' not in e_:e_['s0']=b0
        e_.scale=(max(.001,b0*k),)*3
        for c_ in e_.children:setvis(c_,k>0)
    soilK.outputs[0].default_value=min(span(p,.015,.1),1-span(p,.85,.93));setvis(SOIL,.015<p<.93)
    for o,a_,b_ in SITEKIT:setvis(o,a_<p<b_)
    for g,ks in((GB,1-span(p,.015,.09)),(GL,span(p,.87,.95))):
        for q in g:
            for c_ in q.children:
                setvis(c_,ks>0)
                if 'mb' not in c_:c_['mb']=[x for r_ in c_.matrix_basis for x in r_]
                M_=c_['mb'];B=Matrix([M_[i*4:i*4+4] for i in range(4)]);c_.matrix_basis=Matrix.Diagonal((1,1,max(.01,smooth(ks)),1))@B
    for o,d,pw in LT:d.energy=pw*lit*2.2;setvis(o,lit>.003)
    lampe.inputs[1].default_value=.25+14*lit;lede.inputs[1].default_value=11*lit
    if p_>.9:
        for e in DOORB:e.matrix_world=Matrix.Translation(piv)@Matrix.Rotation(-an,4,'Z')@Matrix.Translation(-piv)@Matrix.Translation(e.location)
    for o in LED+CUR+[SHELF,PIC]+ART:setvis(o,p>.88)
bpy.context.view_layer.update();print('scene built',round(time.time()-T0),flush=True)
for i,ps in enumerate(A.p.split(',')):
    p=float(ps);f=f"{R}bl/out/{A.out}_{int(round(p*1000)):04d}.png"
    if os.path.exists(f) and not A.out.startswith('t'):continue
    t1=time.time();update(p)
    if A.normal:   # surface directions only, for the ink drawing
        mm=bpy.data.materials.new('nm');mm.use_nodes=True;t=mm.node_tree;t.nodes.clear();g=N(t,'ShaderNodeNewGeometry');cdn=N(t,'ShaderNodeCameraData')
        a=N(t,'ShaderNodeVectorMath',operation='MULTIPLY_ADD');a.inputs[1].default_value=(.35,.35,.35);a.inputs[2].default_value=(.4,.4,.4);t.links.new(g.outputs['True Normal'],a.inputs[0])
        dv=N(t,'ShaderNodeMath',operation='MULTIPLY');dv.inputs[1].default_value=.35;t.links.new(cdn.outputs['View Z Depth'],dv.inputs[0]);fr=N(t,'ShaderNodeMath',operation='PINGPONG');fr.inputs[1].default_value=1;t.links.new(dv.outputs[0],fr.inputs[0]);sc_=N(t,'ShaderNodeVectorMath',operation='SCALE');sc_.inputs[0].default_value=(.25,.25,.25);t.links.new(fr.outputs[0],sc_.inputs['Scale'])
        ad=N(t,'ShaderNodeVectorMath',operation='ADD');t.links.new(a.outputs[0],ad.inputs[0]);t.links.new(sc_.outputs[0],ad.inputs[1]);e_=N(t,'ShaderNodeEmission');t.links.new(ad.outputs[0],e_.inputs[0]);o_=N(t,'ShaderNodeOutputMaterial');t.links.new(e_.outputs[0],o_.inputs[0])
        bpy.context.view_layer.material_override=mm
        for o in sc.objects:
            if o.type=='MESH' and not o.name.startswith(('p_','x')):o.hide_render=True
            if o.name.startswith(('p_glass',)):o.hide_render=True
        bg.inputs[1].default_value=0;sc.view_settings.view_transform='Raw';sc.view_settings.look='None';sc.view_settings.exposure=0;c.use_denoising=False
    r.filepath=f;
    try:bpy.ops.render.render(write_still=True)
    except RuntimeError as ex:
        print('GPUFAIL',ps,flush=True)
        if os.path.exists(f):os.remove(f)
        os._exit(3)
    print('FRAME',ps,round(time.time()-t1,1),flush=True)
