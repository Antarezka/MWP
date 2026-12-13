from PIL import Image,ImageChops
for rm in ['no-preference','reduce']:
    for n,box in [('login',(0,0,393,330)),('login',(0,330,393,852)),('home',(0,40,393,300)),('gate',(0,0,393,470))]:
        a=Image.open(f'm-{rm}-{n}-a.png').convert('RGB').crop(box); b=Image.open(f'm-{rm}-{n}-b.png').convert('RGB').crop(box)
        h=ImageChops.difference(a,b).convert('L').histogram(); tot=sum(h)
        print(f'{rm:14} {n:6} y{box[1]}-{box[3]}  pixels changed >6: {100*sum(h[7:])/tot:5.1f}%')
