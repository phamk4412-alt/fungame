# Dựng mô hình cô gái tóc dài cho Đèn Khuya từ bản xuất OBJ của Hyper3D Rodin:
# rút gọn còn ~30k tam giác, tô màu theo đỉnh (da / tóc / váy, hốc mắt, vệt nước mắt, lõm tối),
# ghi ra tệp nhị phân gọn: [n, nf] uint32, vị trí float32, màu uint8, chỉ số uint16.
#   pip install numpy fast-simplification
#   python3 tools/cadem-ghost-model.py base.obj public/cadem/models/co-gai-toc-dai.bin
import sys
import numpy as np, fast_simplification
src, dst = sys.argv[1], sys.argv[2]
V=[];F=[]
for l in open(src):
    if l.startswith('v '): V.append(l.split()[1:4])
    elif l.startswith('f '):
        idx=[int(p.split('/')[0]) for p in l.split()[1:]]
        for i in range(1,len(idx)-1): F.append((idx[0],idx[i],idx[i+1]))
V=np.array(V,np.float32); F=np.array(F,np.int64)-1
V,F=fast_simplification.simplify(V,F.astype(np.int32),target_reduction=1-30000/len(F))
V=V.astype(np.float32); F=F.astype(np.int64)
n=len(V)
# vertex normals
fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])
N=np.zeros_like(V); 
for k in range(3): np.add.at(N,F[:,k],fn)
N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
# neighbour mean (umbrella)
edges=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); edges=np.concatenate([edges,edges[:,::-1]])
deg=np.bincount(edges[:,0],minlength=n).astype(np.float32)
def nmean(X):
    S=np.zeros_like(X); np.add.at(S,edges[:,0],X[edges[:,1]]); return S/deg[:,None]
M=V.copy()
for _ in range(4): M=nmean(M)
cav=np.einsum('ij,ij->i',M-V,N)   # >0: lõm
for _ in range(2): cav=nmean(cav[:,None])[:,0]
cav=np.clip(cav/np.percentile(np.abs(cav),95),-1,1)
y=V[:,1]; x=V[:,0]; z=V[:,2]
face=((x/0.215)**2+((y-1.38)/0.31)**2<1)&(z>0.02)&(N[:,2]>-0.3)
neck=(np.abs(x)<0.14)&(y>0.92)&(y<1.2)&(z>-0.05)
body=(y<1.02)
strand=(np.abs(x)>0.26)&(np.abs(x)<0.52)&(y>0.72)&(y<1.12)&(z>0.04)
hair=((~face)&(~neck)&(~body))|strand
skin=np.array([0.70,0.72,0.66]); hc=np.array([0.03,0.03,0.035])
gown=np.array([0.62,0.61,0.56])
C=np.where(hair[:,None],hc,np.where(body[:,None]&~neck[:,None],gown,skin))*(1-0.85*np.clip(cav,0,1))[:,None]
# hốc mắt và miệng tối hơn
for sx in (-1,1):
    d2=(x-sx*0.085)**2+((y-1.455)/0.9)**2
    k=np.exp(-d2/(2*0.042**2))*(z>0.1)
    C=C*(1-np.clip(1.4*k,0,0.98))[:,None]
    # vệt nước mắt đen chảy xuống má
    t=np.exp(-((x-sx*0.09)**2)/(2*0.008**2))*((y<1.45)&(y>1.25))*(z>0.1)*(1-(1.45-y)/0.2)
    C=C*(1-0.8*np.clip(t,0,1))[:,None]
C=np.clip(C,0,1)*np.clip(y/0.55,0,1)[:,None]**1.5
print('hair frac',hair.mean())
# write binary: header json-ish
import struct
Vq=V.astype(np.float32); Ci=(C*255).astype(np.uint8); Fi=F.astype(np.uint16) if n<65536 else F.astype(np.uint32)
with open(dst,'wb') as o:
    o.write(struct.pack('<II',n,len(F))); o.write(Vq.tobytes()); o.write(Ci.tobytes()); o.write(Fi.tobytes())
import os; print(os.path.getsize(dst))
