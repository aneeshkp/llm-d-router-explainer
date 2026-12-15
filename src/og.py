from PIL import Image, ImageDraw, ImageFont
W,H=1200,630
BG=(6,34,46);CARD=(11,50,66);LINE=(29,74,92);ICE=(223,241,247);SOFT=(159,195,208);PINK=(255,46,126)
im=Image.new('RGB',(W,H),BG);d=ImageDraw.Draw(im)
F='/usr/share/fonts/opentype/inter/'
fb=lambda s:ImageFont.truetype(F+'InterDisplay-Bold.otf',s)
fm=lambda s:ImageFont.truetype(F+'Inter-SemiBold.otf',s)
fr=lambda s:ImageFont.truetype(F+'Inter-Regular.otf',s)
d.text((64,58),'llm-d Router, explained',font=fb(70),fill=ICE)
d.text((66,150),'Gateway API, the Endpoint Picker, sidecars, plugins by workload,',font=fr(28),fill=SOFT)
d.text((66,188),'a live scorer ranking and flow control. Upstream and Open Data Hub.',font=fr(28),fill=SOFT)
def box(x,y,w,h,t,s=None,hot=False):
    d.rounded_rectangle((x,y,x+w,y+h),radius=16,fill=PINK if hot else CARD,outline=PINK if hot else LINE,width=2)
    d.text((x+18,y+16),t,font=fm(26),fill=(255,255,255) if hot else ICE)
    if s:d.text((x+18,y+52),s,font=fr(19),fill=(255,224,236) if hot else SOFT)
def arrow(x1,y1,x2,y2,c=SOFT,w=3):
    d.line((x1,y1,x2,y2),fill=c,width=w)
    import math;a=math.atan2(y2-y1,x2-x1)
    for s in (2.6,-2.6):d.line((x2,y2,x2+14*math.cos(a+s),y2+14*math.sin(a+s)),fill=c,width=w)
y=300
box(64,y+60,150,90,'Client','chat request')
box(250,y+60,182,90,'Proxy','Gateway / Envoy')
d.rounded_rectangle((470,y-10,880,y+250),radius=20,outline=PINK,width=2)
d.text((490,y+4),'ENDPOINT PICKER',font=fm(18),fill=PINK)
box(490,y+40,370,58,'Flow control',None,True)
box(490,y+110,175,58,'Filter')
box(685,y+110,175,58,'Score')
box(490,y+180,370,58,'Pick the best pod')
arrow(214,y+105,250,y+105);arrow(432,y+105,470,y+105)
pods=[('pod A','queue 6',False),('pod B','prompt cached',True),('pod C','KV 85%',False)]
for i,(t,s,h) in enumerate(pods):box(930,y-10+i*90,206,76,t,s,h)
arrow(880,y+209,930,y+128,PINK,4)
import pathlib;im.save(pathlib.Path(__file__).parent.parent/'og-image.png',optimize=True);print(im.size)
