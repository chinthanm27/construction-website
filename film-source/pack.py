# frames -> sharpened -> H.264 groups -> one streamable file
import sys,os,glob,json,struct,subprocess,shutil
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageFilter
S=sys.argv[1];name,out,crf=sys.argv[2],sys.argv[3],sys.argv[4];A5=sys.argv[5] if len(sys.argv)>5 else '';files=(open(A5[1:]).read() if A5[:1]=='@' else A5).split(',') if A5 else None
FF=glob.glob(S+'/bl/venv/Lib/site-packages/imageio_ffmpeg/binaries/ffmpeg*.exe')[0]
T=f'{S}/pk_{name}';shutil.rmtree(T,ignore_errors=True);os.makedirs(T+'/a');os.makedirs(T+'/b')
src=files or sorted(glob.glob(f'{S}/bl/out/{name}_*.png'))
def prep(x):Image.open(x[1]).convert('RGB').filter(ImageFilter.UnsharpMask(1.1,50,1)).save(f'{T}/a/{x[0]:08d}.png',compress_level=1)
with ThreadPoolExecutor(6) as e:list(e.map(prep,enumerate(src)))
n=len(src);use=T+'/a/%08d.png';per=1;start=0
if '--per' in sys.argv:per=float(sys.argv[sys.argv.index('--per')+1])
gop=12
raw=T+'/v.h264'
subprocess.run([FF,'-y','-loglevel','error','-start_number',str(start),'-framerate','60','-i',use,'-frames:v',str(n),'-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-preset','slow',*os.environ.get('XTRA','').split(),'-crf',crf,'-profile:v','high','-bf','0','-refs','2','-x264-params',f'keyint={gop}:min-keyint={gop}:scenecut=0:aud=1:repeat-headers=1:colorprim=bt709:transfer=bt709:colormatrix=bt709:rc-lookahead=12'+os.environ.get('XP',''),'-f','h264',raw],check=True)
b=open(raw,'rb').read();pos=[];i=0
while True:                        # an access-unit delimiter starts every picture
    i=b.find(b'\x00\x00\x00\x01\x09',i)
    if i<0:break
    pos.append(i);i+=5
sizes=[y-x for x,y in zip(pos,pos[1:]+[len(b)])];assert len(sizes)==n,(len(sizes),n)
sps=b.find(b'\x00\x00\x00\x01\x67')+5;codec='avc1.'+b[sps:sps+3].hex()
import cv2,numpy as np
def feat(x):
    g=cv2.imread(x,0);g=cv2.resize(g,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA);return g
G=[feat(f'{T}/a/{i:08d}.png') for i in range(n)]
def mot(i):
    a,b_=G[i],G[i+1];H,W=a.shape;p=cv2.goodFeaturesToTrack(a,900,.01,9)
    q,st,_=cv2.calcOpticalFlowPyrLK(a,b_,p,None,winSize=(31,31),maxLevel=4);back,s2,_=cv2.calcOpticalFlowPyrLK(b_,a,q,None,winSize=(31,31),maxLevel=4)
    ok=(st[:,0]==1)&(s2[:,0]==1)&(np.abs(back-p).max(axis=(1,2))<.7);p,q=p[ok][:,0],q[ok][:,0]
    if len(p)<20:return [1,0,0]
    c=np.array([W/2,H/2]);M,inl=cv2.estimateAffinePartial2D(p-c,q-c,ransacReprojThreshold=2.5)
    if M is None or inl.sum()<15:return [1,0,0]
    s=float(np.hypot(M[0,0],M[1,0]));tx,ty=M[0,2]/W,M[1,2]/H
    return [round(s,5),round(float(tx),5),round(float(ty),5)] if .85<s<1.18 and abs(tx)<.12 and abs(ty)<.12 else [1,0,0]
with ThreadPoolExecutor(4) as e:mv=list(e.map(mot,range(n-1)))+[[1,0,0]]
print('typical shift px',round(float(np.median([abs(m[1]) for m in mv]))*1920,1),'max',round(max(abs(m[1]) for m in mv)*1920),'no motion found',sum(m==[1,0,0] for m in mv)-1)
w,h=Image.open(src[0]).size;hd=json.dumps(dict(codec=codec,w=w,h=h,gop=gop,per=per,sizes=sizes,mv=mv)).encode();hd+=b' '*(-len(hd)%4)
os.makedirs(os.path.dirname(out),exist_ok=True);open(out,'wb').write(struct.pack('<I',len(hd))+hd+b);print(out.split('/')[-2:],n,'frames',codec,round(len(b)/1e6,1),'MB',round(len(b)/n/1024),'KB each',flush=True)
