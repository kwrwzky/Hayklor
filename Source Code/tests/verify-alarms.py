"""Check the installed-format alarm bytecode using an in-memory Android API model.
This exercises the actual packaged methods. It is not a device test or an ART verifier.
Usage: python tests/verify-alarms.py path/to/Hayklor-2.3.0.apk
"""
import sys,zipfile,struct,zlib,hashlib
def u(d,i):return struct.unpack_from('<I',d,i)[0]
def h(d,i):return struct.unpack_from('<H',d,i)[0]
def leb(d,i):
 n=0
 for r in range(5):
  b=d[i];i+=1;n|=(b&127)<<(7*r)
  if b<128:return n,i
 raise ValueError('uleb')
def name(d,i):
 _,i=leb(d,i);return d[i:d.index(0,i)].decode(errors='replace')
class Reader:
 def __init__(self,d):
  assert d[:8]==b'dex\n035\0' and u(d,32)==len(d)
  assert d[12:32]==hashlib.sha1(d[32:]).digest() and u(d,8)==zlib.adler32(d[12:])
  self.strings=[name(d,u(d,u(d,60)+k*4)) for k in range(u(d,56))]
  self.types=[self.strings[u(d,u(d,68)+k*4)] for k in range(u(d,64))]
  self.methods=[];self.code={};self.classes=[]
  for k in range(u(d,88)):
   t,p,n=struct.unpack_from('<HHI',d,u(d,92)+k*8)
   sig=u(d,76)+12*p;arg=u(d,sig+8)
   args=[self.types[h(d,arg+4+j*2)] for j in range(u(d,arg))] if arg else []
   self.methods.append((self.types[t],self.strings[n],self.types[u(d,sig+4)],tuple(args)))
  for k in range(u(d,96)):
   j=u(d,100)+32*k
   cl=self.types[u(d,j)];self.classes.append(cl)
   a,b,c,e=0,0,0,0
   i=u(d,j+24)
   if not i:continue
   a,i=leb(d,i);b,i=leb(d,i);c,i=leb(d,i);e,i=leb(d,i)
   for _ in range(a+b):
    _,i=leb(d,i);_,i=leb(d,i)
   for count in (c,e):
    m=0
    for _ in range(count):
     diff,i=leb(d,i);m+=diff;flags,i=leb(d,i);off,i=leb(d,i)
     assert self.methods[m][0]==cl
     if not off:continue
     n,ins,outs,tries,debug,size=struct.unpack_from('<4H2I',d,off)
     assert ins==sum(2 if arg in ['J','D'] else 1 for arg in self.methods[m][3])+int(not(flags&8))
     self.code[self.methods[m]]=(n,ins,outs,struct.unpack_from('<%dH'%size,d,off+16))
apk=zipfile.ZipFile(sys.argv[1]);a=Reader(apk.read('classes.dex'));b=Reader(apk.read('classes2.dex'))
receiver='Lcom/hayclor/os/ReminderReceiver;'
assert not set(a.classes)&set(b.classes)
assert all(m in b.code for m in a.methods if m[0]==receiver and m[1] in ('schedule','cancel'))
assert len(b.code)==10 and b.classes==[receiver]
assert b.strings==sorted(set(b.strings)) and b.types==sorted(set(b.types)) and b.methods==sorted(set(b.methods))
print('PASS DEX checksums, class links, alarm method descriptors and input widths')
ax=apk.read('AndroidManifest.xml')
pool=u(ax,28)+8
def xmlstr(idx):
 i=pool+u(ax,36+idx*4);return ax[i+2:i+2+h(ax,i)*2].decode('utf-16-le')
i=8+u(ax,12);stack=[];boot=set();perms=set()
while i<len(ax):
 t=h(ax,i);sz=u(ax,i+4)
 if t==258:
  stack.append(xmlstr(u(ax,i+20)));attrs={xmlstr(u(ax,k+4)):u(ax,k+16) for k in range(i+36,i+sz,20)}
  if stack[-1]=='manifest':assert xmlstr(attrs['package'])=='com.hayclor.os.preview' and xmlstr(attrs['versionName'])=='2.3.0' and attrs['versionCode']==9
  if stack[-1]=='uses-permission':perms.add(xmlstr(attrs['name']))
  if stack[-1]=='receiver':assert attrs['exported']==0 and xmlstr(attrs['name'])=='com.hayclor.os.ReminderReceiver'
  if stack[-3:]==['receiver','intent-filter','action']:boot.add(xmlstr(attrs['name']))
 if t==259:assert stack.pop()==xmlstr(u(ax,i+20))
 i+=sz
assert not stack and i==len(ax) and 'android.permission.RECEIVE_BOOT_COMPLETED' in perms
assert boot=={'android.intent.action.BOOT_COMPLETED','android.intent.action.MY_PACKAGE_REPLACED'}
print('PASS manifest version, private receiver and reboot/update intent filters')
prefs={};alarms={};sent=[];now=10**12;sdk=34
def api(m,r):
 cl,n,t,args=m
 if cl==receiver:return run(m,r)
 if n=='<init>':return
 if n=='currentTimeMillis':return now
 if n=='valueOf':return str(r[0])
 if n=='concat':return r[0]+r[1]
 if n=='split':return r[0].split(r[1])
 if n=='length':return len(r[0])
 if n=='charAt':return ord(r[0][r[1]])
 if n=='getSharedPreferences':return prefs.setdefault(r[1],{})
 if n in ('getLong','getString','getIntExtra'):return r[0].get(r[1],r[2])
 if n=='edit':return r[0]
 if n in ('putLong','putString','putExtra'):r[0][r[1]]=r[2];return r[0]
 if n=='clear':r[0].clear();return r[0]
 if n=='apply':return
 if n=='getSystemService':return r[1]
 if n in ('setFlags','setAction','setSmallIcon','setContentTitle','setContentText','setColor','setAutoCancel','setContentIntent','setStyle','bigText','setPriority','setDefaults'):
  r[0][n]=r[1];return r[0]
 if n=='getBroadcast':
  assert r[2]['id']==r[1] and r[2]['setAction']=='com.hayclor.os.REMINDER.'+str(r[1]) and r[3]==0x0c000000
  return r[1]
 if n=='getActivity':return r[1]
 if n=='setAndAllowWhileIdle':assert r[1]==0;alarms[r[4]]=r[2];return
 if n=='cancel':alarms.pop(r[1],None);return
 if n=='createNotificationChannel':return
 if n=='build':return r[0]
 if n=='notify':
  assert r[2]['setSmallIcon']==0x7f020000 and any(k.startswith('res/drawable') and k.endswith('/ic_stat.png') for k in apk.namelist())
  sent.append((r[1],r[2]['setContentTitle'],r[2]['setContentText']));return
 raise AssertionError(m)
def run(m,rr):
 n,ins,outs,words=b.code[m];assert len(rr)==ins
 r=[None]*(n-ins)+rr;i=0;result=None
 def signed(x,k=16):return x-(1<<k) if x&(1<<(k-1)) else x
 for _ in range(2500):
  w=words[i];op=w&255;x=w>>8;y=x&15;z=x>>4;k=words[i+1] if i+1<len(words) else 0
  if op==0x0e:return
  if op==0x11:return r[x]
  if op in (1,4,7):r[y]=r[z];i+=1
  elif op in (0x0a,0x0b,0x0c):r[x]=result;i+=1
  elif op in (0x13,0x16):r[x]=signed(k);i+=2
  elif op in (0x14,0x17):r[x]=signed(k+words[i+2]*65536,32);i+=3
  elif op==0x1a:r[x]=b.strings[k];i+=2
  elif op==0x1c:r[x]=b.types[k];i+=2
  elif op==0x1f:i+=2
  elif op==0x21:r[y]=len(r[z]);i+=1
  elif op==0x22:r[x]={};i+=2
  elif op==0x29:i+=signed(k)
  elif op==0x60:r[x]=sdk;i+=2
  elif op in (0x81,0x84):r[y]=int(r[z]);i+=1
  elif op in (0x31,0x46,0x9b,0x9c,0x9e,0x9f,0xd8):
   left=r[k&255];right=k>>8 if op==0xd8 else r[k>>8]
   if op==0x31:r[x]=(left>right)-(left<right)
   elif op==0x46:r[x]=left[right]
   elif op in (0x9b,0xd8):r[x]=left+right
   elif op==0x9c:r[x]=left-right
   elif op==0x9f:r[x]=left%right
   else:r[x]=left//right
   i+=2
  elif 0x32<=op<=0x3d:
   left,right=(r[y],r[z]) if op<0x38 else (r[x],0)
   if op in (0x38,0x39):left=int(bool(left))
   take={0x32:left==right,0x33:left!=right,0x34:left<right,0x35:left>=right,0x38:left==0,0x3b:left>=0,0x3d:left<=0}[op]
   i+=signed(k) if take else 2
  elif op in (0x6e,0x70,0x71,0x72):
   reg=words[i+2];indices=([(reg>>(4*j))&15 for j in range(4)]+[y])[:z]
   callee=b.methods[k];assert len(indices)<=outs and z==int(op!=0x71)+sum(2 if v in ('J','D') else 1 for v in callee[3])
   result=api(callee,[r[j] for j in indices]);i+=3
  else:raise AssertionError((m,i,hex(op)))
 raise AssertionError('runaway')
def execute(n,*args):return run(next(m for m in b.code if m[1]==n),list(args))
def schedule(id,due,msg='test'):execute('schedule',{},id,due,None,'Title',msg)
def boot():execute('onReceive',{},{},{})
def deliver(id):
 alarms.pop(id,None);execute('onReceive',{},{},{'id':id})
day=86400000
for k in (4801,4802,4803,4901,4902,4903):schedule(k,now+100,k==4901 and 'cycle\n10\n100' or 'test')
saved=dict(alarms);alarms.clear();boot();assert alarms==saved
now+=101
for k in list(alarms):deliver(k)
assert len(sent)==6 and sent[3]==(4901,'Title','cycle') and len(alarms)==3
assert alarms[4902]==now-1+day and alarms[4901]==now-1+2*day and alarms[4903]==alarms[4901]
print('PASS all six slots, reboot restore, one-shot expiration, repeat anchors and translated content')
sdk=23;now+=day;deliver(4902);assert sent[-1][0]==4902 and len(sent)==7
now+=day;deliver(4901);assert len(sent)==7 and alarms[4901]==now-1+2*day
now+=2*day;deliver(4901);assert len(sent)==8 and sent[-1]==(4901,'Title','cycle')
now+=2*day;deliver(4901);assert len(sent)==9
print('PASS pre-channel and channel paths, overlapping rotation masks, all-rest suppression')
execute('cancel',{},4902);schedule(4801,now-20000000);now+=17*day;alarms.clear();boot()
assert len(sent)==9 and set(alarms)=={4901,4903} and min(alarms.values())>now
when=alarms[4901];deliver(4901);assert len(sent)==9 and alarms[4901]==when
schedule(4903,now+5000,'한국어');now+=5100;deliver(4903);assert sent[-1][2]=='한국어'
before=len(sent);now+=7*day;deliver(4903);assert len(sent)==before and alarms[4903]>now
print('PASS cancellation, delayed alarms, reboot after 17 days, stale event, reschedule and language updates')
