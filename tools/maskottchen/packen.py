import os,glob
from PIL import Image
Z='../../public/assets/img/maskottchen/'
for w,ts in (('x',{'jonglage':24,'welle':16,'twist':16}),('l',{'surf':16,'floss':16,'huepfen':16})):
    for t,n in ts.items():
        for k in ('pur','strasse','silvester','nord','bau'):
            f=[f'/tmp/duo/{w}-{t}_{k}_{i:02d}.png' for i in range(n)]
            if not all(map(os.path.exists,f)) or os.path.exists(Z+f'{w}-{t}-{k}.webp'): continue
            s=6 if n==24 else 4; b=Image.new('RGBA',(600*s,600*(n//s)))
            for i,x in enumerate(f): b.paste(Image.open(x).convert('RGBA'),(i%s*600,i//s*600))
            b.save(Z+f'{w}-{t}-{k}.webp',quality=80,alpha_quality=90,method=6)
print(sum(os.path.getsize(x) for x in glob.glob(Z+'*.webp'))//1024,'KB',len(glob.glob(Z+'*.webp')))
