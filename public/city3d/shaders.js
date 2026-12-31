// GLSL for the city. One program per look (L) and kind of geometry (K); the look is a compile-time constant.
const LOOKS = ['SCAN', 'BLOCK', 'DAY', 'RAIN', 'SUNSET', 'NIGHT', 'DATA', 'GOM', 'SONMAI', 'ANIME'];
const nrm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const az = (a, e) => { a = (a - 38.7) * Math.PI / 180; e *= Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)]; };
const mul = (v, k) => v.map(x => x * k), SUN_A = nrm([-.55, -.42, .72]);
// light, sky, haze and exposure of each look (same numbers as the film)
const LK = [
  { sun: SUN_A, E: 0, C: [1, 1, 1], zen: [0, 0, 0], hor: [0, 0, 0], horS: [0, 0, 0], gnd: [0, 0, 0], hz: [.004, .010, .016], hzS: [.004, .010, .016], hl: 5200, ex: 1, sa: 1, tm: 0 },
  { sun: SUN_A, E: 1.75, C: [1, .965, .92], zen: [.80, .83, .92], hor: [.98, .97, .96], horS: [.98, .97, .96], gnd: [.58, .56, .56], hz: [1.38, 1.44, 1.48], hzS: [1.38, 1.44, 1.48], hl: 13000, ex: .60, sa: 1, tm: 0 },
  { sun: az(112, 34), E: 4.3, C: [1, .90, .74], zen: mul([.17, .36, .78], 1.05), hor: mul([.62, .78, .98], 1.1), horS: mul([1.05, .98, .88], 1.25), gnd: [.30, .29, .27], hz: mul([.50, .67, .93], 1.02), hzS: [.86, .85, .86], hl: 12500, ex: .68, sa: 1.14, tm: 1 },
  { sun: nrm([.2, .3, .9]), E: 0, C: [1, 1, 1], zen: [.205, .240, .290], hor: [.330, .385, .440], horS: [.330, .385, .440], gnd: [.085, .09, .10], hz: [.225, .275, .325], hzS: [.225, .275, .325], hl: 3600, ex: 1.22, sa: 1.05, tm: 1 },
  { sun: az(284, 10.5), E: 6.6, C: [1, .46, .16], zen: mul([.17, .20, .46], .95), hor: mul([.72, .42, .50], .95), horS: mul([1.9, .78, .28], 1.2), gnd: [.22, .13, .13], hz: mul([.70, .40, .52], .95), hzS: [1.8, .82, .36], hl: 14000, ex: .86, sa: 1.12, tm: 1 },
  { sun: nrm([.4, .5, .75]), E: 0, C: [1, 1, 1], zen: [.034, .066, .165], hor: [.078, .115, .235], horS: [.078, .115, .235], gnd: [.13, .095, .070], hz: [.036, .050, .102], hzS: [.034, .050, .110], hl: 9000, ex: 1.45, sa: 1.04, tm: 1 },
  { sun: SUN_A, E: 1.95, C: [1, .97, .93], zen: [.82, .84, .93], hor: [1, .99, .98], horS: [1, .99, .98], gnd: [.62, .60, .60], hz: [1.44, 1.46, 1.49], hzS: [1.44, 1.46, 1.49], hl: 14000, ex: .62, sa: 1, tm: 0 },
  { sun: SUN_A, E: 2.1, C: [1, .97, .93], zen: [.78, .84, .97], hor: [1, 1, 1], horS: [1, 1, 1], gnd: [.62, .64, .70], hz: [1.46, 1.51, 1.58], hzS: [1.46, 1.51, 1.58], hl: 12500, ex: .60, sa: 1, tm: 0 },
  { sun: nrm([-.50, .42, .62]), E: 3.2, C: [1, .86, .66], zen: [.30, .24, .19], hor: [.46, .31, .18], horS: [.46, .31, .18], gnd: [.12, .05, .03], hz: [.10, .030, .016], hzS: [.22, .075, .03], hl: 5200, ex: .80, sa: 1.08, tm: 1 },
  { sun: SUN_A, E: 1, C: [1, .97, .93], zen: [.10, .42, .88], hor: [.55, .88, .98], horS: [.55, .88, .98], gnd: [.6, .6, .7], hz: [.66, .89, 1], hzS: [.66, .89, 1], hl: 9500, ex: 1, sa: 1, tm: 0 }
];
const f1 = x => { const s = String(+x.toFixed(6)); return /[.e]/.test(s) ? s : s + '.'; }, v3 = v => `vec3(${v.map(f1).join(',')})`;

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp usampler2D; precision highp sampler2DShadow;
#define sat(x) clamp(x,0.,1.)
#define SCAN 0
#define BLOCK 1
#define DAY 2
#define RAIN 3
#define SUNSET 4
#define NIGHT 5
#define DATA 6
#define GOM 7
#define SONMAI 8
#define ANIME 9
#define K_WALL 0
#define K_QUAD 1
#define K_LM 2
#define K_GROUND 3
#define K_ROAD 4
#define K_TREE 5
#define K_CAR 6
#define K_PROP 7
const float Q=.15,PI=3.14159265; const vec2 DOM=vec2(9600.,9800.);
uint hs(uint x){x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;return x;}
float hf(uint x){return float(hs(x)>>8)*(1./16777216.);}
float hf2(int a,int b,uint s){return hf(uint(a)*73856093u^uint(b)*19349663u^s*83492791u);}
uniform vec3 uCam; uniform vec2 uF; uniform float uK,uT,uPix; uniform vec4 uWave,uWav2;
`;

// ------------------------------------------------------------------ vertex shaders
const VS_COMMON = `
uniform mat4 uVP; uniform usampler2D uInfo;
out vec3 vP,vD; out vec2 vUV; out vec4 vE; flat out vec3 vN; flat out uvec4 vI; flat out vec4 vS; flat out float vG; out vec3 vM;
// the ground rolls up ahead of the camera: a cylinder of curvature uK along the view direction
vec3 bend(vec3 p,out vec3 D){vec2 d=p.xy-uCam.xy;vec2 R=vec2(uF.y,-uF.x);float a=dot(d,uF),l=dot(d,R),t=a*uK,s=sin(t),c=cos(t),h=sin(t*.5),w,u;
  if(uK>1e-7){w=s/uK-p.z*s;u=2.*h*h/uK+p.z*c;}else{w=a;u=p.z;}u-=uCam.z;D=vec3(R*l+uF*(w*c+u*s),u*c-w*s);return vec3(l,w,u);}
// blocks rise when the building wave passes: uWave = centre, clock, duration
float grow(vec2 c,uint id,out float fresh){fresh=0.;if(uWave.z<0.)return 1.;float ts=uWave.w*pow(max(0.,length(c-uWave.xy)-uWav2.z)/uWav2.x,uWav2.y)+hf(id*3u+1u)*.55;float a=uWave.z-ts,u=sat(a/.85);if(a<=0.)return 0.;fresh=1.-smoothstep(1.1,2.3,a);return 1.-(1.-u)*(1.-u)*(1.-u)+.05*sin(u*PI)*step(u,.999);}
uvec4 info(uint b){return texelFetch(uInfo,ivec2(int(b)&511,int(b)>>9),0);}
vec2 ctr(uvec4 I){return vec2(float(I.x&65535u),float(I.x>>16))*Q;}
void seeds(uvec4 I,float L){vS=vec4(float(I.w&65535u)/65535.,float(I.w>>16)/65535.,float(I.y)*.1,L);}
`;
const VS = {
0: `layout(location=0) in uvec4 a0; layout(location=1) in uint a1;
void main(){uint b=a1&0x3ffffu;uvec4 I=info(b);vec2 p=vec2(a0.xy)*Q,q=vec2(a0.zw)*Q;float L=max(distance(p,q),.05),H=float(I.y)*.1;float e=float(gl_VertexID&1),t=float(gl_VertexID>>1);
  float g=grow(ctr(I),b,vG);vec3 P=vec3(mix(p,q,e),H*t*g);vec2 d=(q-p)/L;vN=vec3(d.y,-d.x,0.);vP=P;vUV=vec2(L*e,H*t);vE=vec4((a1>>18&1u)>0u?1e3:L*e,(a1>>19&1u)>0u?1e3:L*(1.-e),H*(1.-t)*g,H*t*g+1e2*(1.-g));vI=uvec4(b,(a1>>26&1u),I.z&255u,a1>>20&63u);seeds(I,L);gl_Position=uVP*vec4(bend(P,vD),1.);if(g<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
1: `layout(location=0) in uvec4 a0; layout(location=1) in uvec4 a1; layout(location=2) in uvec4 a2; layout(location=3) in uint a3;
void main(){uint b=a3&0x3ffffu;int m=int(a3>>18&31u);uint f=a3>>23&15u;vec2 p[4]=vec2[4](vec2(a0.xy)*Q,vec2(a0.zw)*Q,vec2(a1.xy)*Q,vec2(a1.zw)*Q);float z[4]=float[4](float(a2.x)*.1,float(a2.y)*.1,float(a2.z)*.1,float(a2.w)*.1);
  uvec4 I=uvec4(0u,0u,99u,b);float g=1.,H=0.;vG=0.;if(b!=0x3ffffu){I=info(b);g=grow(ctr(I),b,vG);H=float(I.y)*.1;}else{vec2 c=(p[0]+p[2])*.5;g=grow(c,7u,vG);vG=0.;}
  int k=gl_VertexID==2?3:gl_VertexID==3?2:gl_VertexID;vec3 P=vec3(p[k],(H+z[k])*g);vec3 A=vec3(p[0],z[0]),B=vec3(p[1],z[1]),C=vec3(p[2],z[2]);vec3 n=cross(B-A,C-A);vN=n/max(length(n),1e-6);vP=P;
  vec3 X=normalize(B-A+vec3(1e-6)),Y=cross(vN,X),W=vec3(p[k],z[k])-A;vUV=vec2(dot(W,X),dot(W,Y));
  for(int i=0;i<4;i++){int j=(i+1)&3;vec3 a=vec3(p[i],z[i]),c=vec3(p[j],z[j])-a;float l=length(c);vE[i]=(f>>uint(i)&1u)==0u||l<.05?1e3:length(cross(vec3(p[k],z[k])-a,c/l));}
  vI=uvec4(b,uint(m),I.z&255u,f);seeds(I,length(B-A));gl_Position=uVP*vec4(bend(P,vD),1.);if(g<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
2: `layout(location=0) in ivec3 a0; layout(location=1) in ivec3 a1; layout(location=2) in ivec3 a2; layout(location=3) in ivec3 a3; layout(location=4) in uvec2 a4; layout(location=5) in uvec3 a5; uniform vec2 uOrg[15]; uniform int uFirst;
void main(){int j=int(a5.y);uint b=uint(uFirst+j);uvec4 I=info(b);vec3 p[4]=vec3[4](vec3(a0)*.02,vec3(a1)*.02,vec3(a2)*.02,vec3(a3)*.02);float g=grow(ctr(I),b,vG);
  int k=gl_VertexID==2?3:gl_VertexID==3?2:gl_VertexID;vec3 n=cross(p[1]-p[0],p[2]-p[0]);if(dot(n,n)<1e-8)n=cross(p[2]-p[0],p[3]-p[0]);vN=n/max(length(n),1e-8);vec3 P=p[k]+vec3(uOrg[j],0.);P.z*=g;vP=P;
  float u0=float(a4.x)*.05,u1=float(a4.y)*.05;float e=(k==1||k==2)?1.:0.;vUV=vec2(mix(u0,u1,e),p[k].z);
  for(int i=0;i<4;i++){int q=(i+1)&3;vec3 c=p[q]-p[i];float l=length(c);vE[i]=l<.05||(a5.z>>uint(i)&1u)>0u?1e3:length(cross(p[k]-p[i],c/l));}
  vI=uvec4(b,uint(a5.x),I.z&255u,0u);seeds(I,u1-u0);gl_Position=uVP*vec4(bend(P,vD),1.);if(g<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
3: `void main(){const int NX=96,NY=98;int c=gl_VertexID/6,v=gl_VertexID%6;ivec2 o=v==0?ivec2(0):v==1||v==3?ivec2(1,0):v==2||v==5?ivec2(0,1):ivec2(1);vec2 p=(vec2(c%NX,c/NX)+vec2(o))*100.;p=mix(p,p+sign(p-DOM*.5)*7000.,vec2(p.x<=0.||p.x>=DOM.x,p.y<=0.||p.y>=DOM.y));vec3 P=vec3(p,0.);vP=P;vN=vec3(0.,0.,1.);vUV=p;vE=vec4(1e3);vI=uvec4(0u,9u,99u,0u);vS=vec4(0.);vG=0.;gl_Position=uVP*vec4(bend(P,vD),1.);}`,
4: `layout(location=0) in uvec4 a0; layout(location=1) in uvec4 a1; layout(location=2) in uvec4 a2; layout(location=3) in uvec3 a3;
void main(){vec2 p[4]=vec2[4](vec2(a0.xy)*Q,vec2(a0.zw)*Q,vec2(a1.xy)*Q,vec2(a1.zw)*Q);int k=gl_VertexID==2?3:gl_VertexID==3?2:gl_VertexID;float e=(k==1||k==2)?1.:0.,h=float(a2.z)*.1;uint o=a2.w&15u;float z=mix(float(a2.x),float(a2.y),e)*.1;
  vec3 P=vec3(p[k],z+.08+.03*float(o));float u=float(a3.x)*.25+e*float(a3.y)*.01;vP=P;vN=vec3(0.,0.,1.);vUV=vec2(u,k<2?-h:h);vE=vec4(1e3);vI=uvec4(0u,7u,o,a2.w>>4);vS=vec4(h,float(a3.z)*.25,z,0.);vG=0.;gl_Position=uVP*vec4(bend(P,vD),1.);}`,
5: `layout(location=0) in vec3 aV; layout(location=1) in uvec2 a0; layout(location=2) in uvec2 a1; layout(location=3) in uint a2;
void main(){vec2 c=vec2(a0)*Q;float r=float(a1.x)*.1,h=float(a1.y)*.1,f;float g=grow(c,a2+11u,f);float an=float(a2&255u)*.0246;mat2 R=mat2(cos(an),sin(an),-sin(an),cos(an));vec3 v=vec3(R*aV.xy,aV.z);
  float w=.86+.28*hf(a2+uint(int(dot(floor(aV*19.+40.),vec3(1.,83.,6889.)))));vec3 P=vec3(c+v.xy*r*w*g,(h*.58+v.z*h*.42*w)*g);vP=P;vM=normalize(vec3(v.xy,v.z*1.2+.15));vN=vM;vUV=v.xy;vE=vec4(1e3);vI=uvec4(a2,12u,99u,0u);vS=vec4(hf(a2*7u+1u),hf(a2*7u+2u),h,0.);vG=0.;gl_Position=uVP*vec4(bend(P,vD),1.);if(g<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
6: `layout(location=0) in uvec4 a0; layout(location=1) in uvec2 a1; layout(location=2) in ivec2 a2; layout(location=3) in uint a3;
const vec3 FN[5]=vec3[5](vec3(0.,0.,1.),vec3(0.,1.,0.),vec3(0.,-1.,0.),vec3(1.,0.,0.),vec3(-1.,0.,0.));
void main(){vec2 p=vec2(a0.xy)*Q,q=vec2(a0.zw)*Q;float L=distance(p,q);vec2 d=(q-p)/max(L,.1),n=vec2(d.y,-d.x);int ty=a2.y;float r=hf(a3+5u),sp=ty==0?6.+4.*r:5.5+3.5*r;float s=mod(hf(a3+9u)*L+uT*sp,L);
  float k=sat(min(s,L-s)/3.);vec3 S=ty==0?vec3(.36,.95,1.45):ty==1?vec3(.9,2.2,1.45):vec3(1.25,5.4,3.);int f=gl_VertexID/6,v=gl_VertexID%6;vec2 o=v==0?vec2(-1.,-1.):v==1||v==3?vec2(1.,-1.):v==2||v==5?vec2(-1.,1.):vec2(1.,1.);vec3 N=FN[f],T=f==0?vec3(1.,0.,0.):normalize(cross(vec3(0.,0.,1.),N)),B=cross(N,T);vec3 l=(N+T*o.x+B*o.y);
  if(ty==1&&f==0)l.xy*=.86;vec3 P=vec3(mix(p,q,s/L)+n*float(a2.x)*.1,mix(float(a1.x),float(a1.y),s/L)*.1+.15);P.xy+=(n*l.x*S.x+d*l.y*S.y)*k;P.z+=(l.z*.5+.5)*S.z*k+.15;vP=P;vN=vec3(n*N.x+d*N.y,N.z);vUV=o;vE=vec4(1e3);vI=uvec4(a3,24u,uint(ty),uint(f));vS=vec4(hf(a3+1u),hf(a3+2u),l.z*.5+.5,0.);vG=0.;float g=grow(p,3u,vG);vG=0.;gl_Position=uVP*vec4(bend(P,vD),1.);if(g<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
7: `layout(location=0) in uvec4 a0; layout(location=1) in uvec4 a1; layout(location=2) in uint a2;
const vec3 FN[5]=vec3[5](vec3(0.,0.,1.),vec3(0.,1.,0.),vec3(0.,-1.,0.),vec3(1.,0.,0.),vec3(-1.,0.,0.));
void main(){uvec4 I=info(a2);float g=grow(ctr(I),a2,vG);vec2 c=vec2(a0.xy)*Q;float z=float(a0.z)*.1,an=float(a0.w)/65535.*2.*PI;vec3 S=vec3(float(a1.x)*.2,float(a1.y)*.2,float(a1.z)*.1);int m=int(a1.w);vec2 X=vec2(cos(an),sin(an)),Y=vec2(-X.y,X.x);
  int f=gl_VertexID/6,v=gl_VertexID%6;vec2 o=v==0?vec2(-1.,-1.):v==1||v==3?vec2(1.,-1.):v==2||v==5?vec2(-1.,1.):vec2(1.,1.);vec3 N=FN[f],T=f==0?vec3(1.,0.,0.):normalize(cross(vec3(0.,0.,1.),N)),B=cross(N,T),l=N+T*o.x+B*o.y;
  vec3 P=vec3(c+(X*l.x*S.x+Y*l.y*S.y)*.5,(z+(l.z*.5+.5)*S.z)*g);vP=P;vN=vec3(X*N.x+Y*N.y,N.z);float w=f==0?S.x:f<3?S.x:S.y,h=f==0?S.y:S.z;vUV=(o*.5+.5)*vec2(w,h);vE=vec4(vUV.x,w-vUV.x,vUV.y,h-vUV.y);vI=uvec4(a2,uint(m),I.z&255u,uint(f));seeds(I,w);gl_Position=uVP*vec4(bend(P,vD),1.);if(g<=0.)gl_Position=vec4(2.,2.,2.,1.);}`
};

// ------------------------------------------------------------------ fragment shader
const FS_LIB = `
in vec3 vP,vD; in vec2 vUV; in vec4 vE; flat in vec3 vN; flat in uvec4 vI; flat in vec4 vS; flat in float vG; in vec3 vM; out vec4 oC;
uniform sampler2D uNoise,uGround,uCity; uniform sampler2DShadow uS0,uS1; uniform mat4 uL0,uL1; uniform vec4 uScan,uBand; uniform float uFlash,uLine; uniform vec2 uRes;
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));} vec3 satur(vec3 c,float s){return mix(vec3(lum(c)),c,s);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(uNoise,(i+f+.5)/256.,0.).r;}
float vn(float x,float y,float s){return vn(vec2(x+s*17.3,y+s*31.7));}
float fbm(vec2 p,float s){p+=s*13.7;return (vn(p)*.5+vn(p*2.03+11.3)*.25+vn(p*4.12+31.)*.125+vn(p*8.4+47.)*.0625)/.9375;}
float pI(float t,float p,float a,float b){float k=floor(t/p);return k*(b-a)+clamp(t-k*p-a,0.,b-a);}
float pulse(float x,float p,float a,float b,float w){w=max(w,1e-3);return (pI(x+.5*w,p,a,b)-pI(x-.5*w,p,a,b))/w;}
float lineAA(float d,float h,float w){w=max(w,1e-4);return sat((h-abs(d))/w+.5)*min(1.,2.*h/w);}
vec3 skyBase(vec3 d){float h=max(d.z,0.),t=pow(1.-h,L==SUNSET?3.2:4.);float g=.5+.5*dot(normalize(d.xy+1e-5),normalize(SUN.xy));g=g*g*g;vec3 hor=mix(HOR,HORS,g),s=mix(ZEN,hor,t);if(d.z<0.)s=mix(hor,GND,sat(-d.z*6.));return s;}
vec3 soft(vec3 d){return vec3(1.,.86,.62)*(smoothstep(.80,.93,dot(d,normalize(vec3(-.45,.35,.62))))*4.5+smoothstep(.86,.95,dot(d,normalize(vec3(.75,.1,.35))))*2.6+smoothstep(.86,.95,dot(d,normalize(vec3(.1,-.8,.4))))*2.4);}
vec3 skyFull(vec3 d){vec3 s=skyBase(d);
#if L==DAY||L==SUNSET||L==NIGHT||L==RAIN
  if(d.z>.015){float q=1./(d.z+.12);vec2 p=d.xy*q*1.5+vec2(uT*.01,0.);float n=fbm(p*1.1,3.),c=smoothstep(.50,.78,n)*sat(d.z*7.);
#if L==DAY
  vec3 cc=vec3(1.25,1.2,1.15);
#elif L==SUNSET
  vec3 cc=mix(vec3(.75,.34,.36),vec3(2.1,.92,.36),smoothstep(.55,.85,n));
#elif L==NIGHT
  vec3 cc=vec3(.10,.085,.10);
#else
  vec3 cc=vec3(.27,.30,.34);
#endif
  s=mix(s,cc,c*(L==RAIN?.75:.6));}
  float c=max(0.,dot(d,SUN));s+=SUNC*(SUNE*(.10*pow(c,24.)+.35*pow(c,300.)));
#endif
#if L==GOM
  s+=smoothstep(.90,.97,dot(d,normalize(vec3(-.5,.45,.62))))*5.;
#endif
  return s;}
vec3 finish(vec3 c){c*=EXPO*(1.+uFlash);
#if TM==1
  c=max(c,0.);c=sat((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14));
#endif
  c=sat(satur(sat(c),SATU));c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));vec2 q=gl_FragCoord.xy*uRes-.5;return c*(1.-VIG*pow(dot(q*q,vec2(1.05,1.25)),1.1));}
float shadow(vec3 p,vec3 n){
#if SHADOWS
  vec3 q=p+n*.5;vec3 a=(uL1*vec4(q,1.)).xyz;vec3 m=abs(a-.5);float r=0.;
  if(max(m.x,m.y)<.485){float k=1./float(textureSize(uS1,0).x);
#if TAPS>1
    for(int i=0;i<4;i++){vec2 o=(vec2(float(i&1),float(i>>1))-.5)*1.6*k;r+=texture(uS1,vec3(a.xy+o,a.z));}return r*.25;
#else
    return texture(uS1,a);
#endif
  }
  a=(uL0*vec4(p+n*2.2,1.)).xyz;m=abs(a-.5);if(max(m.x,m.y)>.499)return 1.;
#if TAPS>1
  {float k=1./float(textureSize(uS0,0).x);for(int i=0;i<4;i++){vec2 o=(vec2(float(i&1),float(i>>1))-.5)*1.4*k;r+=texture(uS0,vec3(a.xy+o,a.z));}return r*.25;}
#else
  return texture(uS0,a);
#endif
#else
  return 1.;
#endif
}
// open sky seen from a point: baked for the ground and the roofs, walls darken towards the street
float openSky(vec3 p,vec3 n){vec4 c=texture(uCity,(p.xy+n.xy*5.)/DOM);if(n.z>.6)return p.z<1.5?c.r:c.g;float mh=c.a*c.a*500.;float top=c.b*c.b*500.;float g=mix(c.r,1.,sat(p.z/(mh*1.25+4.)));return top>p.z+1.?min(g,.55):g;}
vec3 ambient(vec3 n,float ao){vec3 hz=mix(HOR,HORS,pow(.5+.5*dot(normalize(n.xy+1e-4),normalize(SUN.xy)),2.)*.55*step(.001,SUNE));vec3 up=mix(ZEN,hz,mix(.34,.07,sat(n.z)));vec3 lo=GND*.42;return mix(lo,mix(lo,up,.5+.5*n.z),ao);}
vec3 street(vec3 P,vec3 N){vec2 q=P.xy+N.xy*5.;float l=texture(uGround,q/DOM).a;l=min(1.,l*1.25);float nz=N.z>.5?(P.z<2.?1.:.5):1.;vec3 w=mix(vec3(1.,.44,.12),vec3(1.,.66,.34),smoothstep(.35,.75,vn(q*.004)));vec3 e=w*(l*l*4.4*exp(-max(P.z,0.)/13.)*nz);ivec2 k=ivec2(floor(q/16.));float h=hf2(k.x,k.y,33u);vec3 ne=h<.36?vec3(1.,.30,.38):h<.5?vec3(.35,.65,1.):h<.62?vec3(.5,1.,.72):vec3(1.,.80,.45);return e+ne*(max(0.,l-.35)*l*.8*exp(-max(P.z,0.)/8.)*nz);}
vec3 waterN(vec3 P,float fw,float amp){float a=0.,b=0.,k=1.,f=.40;for(int i=0;i<3;i++){float w=1.-smoothstep(.22,.8,fw*f);if(w<=0.)break;a+=k*w*(vn(P.x*f+uT*.55,P.y*f*1.2-uT*.32,float(i)+1.)-.5);b+=k*w*(vn(P.x*f*1.1-uT*.42,P.y*f+uT*.48,float(i)+5.)-.5);k*=.72;f*=2.1;}float s=.02*(vn(P.x*.021+uT*.05,P.y*.034,9.)-.5);return normalize(vec3(a*amp+s,b*amp+s,1.));}
vec3 litCol(float r){return r<.62?vec3(1.,.54,.19):r<.86?vec3(1.,.70,.36):r<.95?vec3(1.,.90,.74):vec3(.62,.86,1.);}
float litCell(int iu,int iv,uint sd,float p,float fw,float cell,out float tn){float r=hf2(iu,iv,sd);tn=hf2(iu,iv,sd+91u);float on=r<p?.55+.9*hf2(iu,iv,sd+7u):0.;return mix(on,p*.98,smoothstep(.45,1.3,fw/cell));}
// what a reflected ray meets: a march over the height map of the city
vec3 mirror(vec3 p,vec3 r){float t=7.;for(int i=0;i<MARCH;i++){vec3 q=p+r*t;vec4 c=textureLod(uCity,q.xy/DOM,min(4.,log2(1.+t*.012)));float h=c.b*c.b*500.;if(h>q.z&&h>2.5){float s=hf2(int(q.x*.11),int(q.y*.11),3u);
#if L==NIGHT
  float w=step(.62,hf2(int(floor(q.x*.25)),int(floor(q.z*.28)),5u));vec3 e=vec3(1.,.62,.28)*(w*.5+.10)+street(vec3(q.xy,2.),vec3(0.,0.,1.))*.10;return mix(HAZC,e,exp(-t/HAZL*1.6));
#elif L==SUNSET
  return mix(vec3(.30,.17,.19),vec3(1.5,.72,.36),step(dot(normalize(-r.xy),SUN.xy),1.)*sat(.2+.8*dot(normalize(-r.xy+1e-4),normalize(SUN.xy)))*(.5+.5*s));
#elif L==RAIN
  return mix(HAZC,vec3(.17,.19,.21)*(.7+.6*s),exp(-t/HAZL));
#elif L==ANIME
  return vec3(.62,.66,.78);
#else
  return vec3(.40,.41,.42)*(.65+.6*s);
#endif
  }t*=1.62;}return skyFull(r);}
const vec3 PAINT[14]=vec3[14](vec3(.68,.65,.57),vec3(.70,.69,.65),vec3(.66,.58,.42),vec3(.74,.70,.58),vec3(.54,.55,.56),vec3(.66,.59,.48),vec3(.64,.48,.26),vec3(.72,.56,.28),vec3(.42,.56,.60),vec3(.46,.60,.50),vec3(.66,.44,.36),vec3(.46,.45,.43),vec3(.36,.48,.62),vec3(.76,.75,.72));
const vec3 ROOFC[10]=vec3[10](vec3(.44,.17,.10),vec3(.50,.22,.13),vec3(.40,.15,.10),vec3(.55,.29,.18),vec3(.58,.60,.62),vec3(.52,.54,.56),vec3(.66,.67,.67),vec3(.18,.31,.46),vec3(.20,.38,.32),vec3(.36,.30,.27));
const vec3 AG[6]=vec3[6](vec3(.93,.36,.55),vec3(.55,.43,.88),vec3(.93,.56,.22),vec3(.26,.66,.62),vec3(.38,.66,.33),vec3(.30,.52,.90));
vec3 agentCol(float H){if(int(vI.z)>=20)return vec3(.80,.38,.80);if(H>=60.)return AG[0];ivec2 c=ivec2(floor(vP.xy/vec2(210.,230.)));return AG[1+int(hf2(c.x,c.y,5u)*4.99)];}
vec3 heightCol(float h){vec3 c=mix(vec3(.60,.70,.97),vec3(.46,.62,.96),sat(h/8.));c=mix(c,vec3(.30,.74,.80),sat((h-8.)/7.));c=mix(c,vec3(.44,.80,.42),sat((h-15.)/15.));c=mix(c,vec3(1.,.80,.24),sat((h-30.)/30.));c=mix(c,vec3(1.,.46,.22),sat((h-60.)/60.));return mix(c,vec3(.93,.20,.40),sat((h-120.)/100.));}
struct Mat{vec3 alb,emis,N,gt;float gl,f0,metal,trans;int kind;};
`;

const FS_REAL = `
// ---------------------------------------------------------------- plausible materials: day, rain, sunset, night (and the paint under the anime look)
#define LITK (L==NIGHT?1.:L==RAIN?.44:L==SUNSET?.16:0.)
void facade(inout Mat m,int M,int ty,float u,float v,float Ln,float H,uint sd,float s1,float s2,vec3 P){
  float fu=max(fwidth(u),1e-3),fv=max(fwidth(v),1e-3);vec3 wall=PAINT[int(s1*13.99)];wall*=mix(1.,.80+.28*vn(u*.35+float(sd%97u),v*.06+3.,0.),.75)*(1.-.10*sat(1.-v*.12));
  if(ty==0){float fh=3.45;int fl=int(floor(v/fh));
    if(M==1){vec3 cem=mix(vec3(.50,.48,.45),wall,.35+.5*s2);m.alb=cem*(.86+.2*vn(u*.8,v*.25,5.));float w=pulse(u+s1*3.,4.4,1.6,2.3,fu)*pulse(v,fh,1.2,2.3,fv)*(hf2(int(floor((u+s1*3.)/4.4)),fl,sd)<.35?1.:0.);m.alb=mix(m.alb,vec3(.10,.11,.12),w*.8);m.emis=vec3(1.,.72,.4)*(w*LITK*.9*(hf2(fl,3,sd)<.4?1.:0.));return;}
    float mrg=Ln*.11,in_=sat((u-mrg)/fu+.5)*sat((Ln-mrg-u)/fu+.5);float nw=Ln>5.4?2.:1.,cw=(Ln-2.*mrg)/nw,wu=pulse(u-mrg,cw,cw*.08,cw*.92,fu)*in_,op=pulse(v,fh,.95,2.75,fv)*wu,slab=pulse(v,fh,0.,.18,fv)+pulse(v,fh,.82,.95,fv)*.6;vec3 c=mix(wall,wall*1.12+.04,sat(slab)*.6),gl=vec3(.075,.085,.09)+vec3(.10,.07,.04)*hf2(fl,1,sd);
    if(v<fh*1.05){float r=hf2(1,0,sd);op=sat((v-.1)/fv+.5)*sat((3.-v)/fv+.5)*in_;gl=r<.25?vec3(.52,.55,.56):r<.45?vec3(.22,.30,.42):vec3(.13,.12,.11);}
    float sg=sat((v-3.05)/fv+.5)*sat((4.-v)/fv+.5)*in_*(hf2(2,0,sd)<.55?1.:0.),rh=hf2(3,0,sd);vec3 sc=rh<.22?vec3(.62,.07,.06):rh<.42?vec3(.08,.22,.52):rh<.58?vec3(.72,.48,.06):rh<.74?vec3(.08,.40,.24):rh<.88?vec3(.75,.74,.72):vec3(.52,.12,.35);
    m.alb=mix(mix(c,gl,op*.88),sc,sg);m.gl=op*(v>fh?.55:.2);m.gt=gl;
#if L==NIGHT||L==RAIN||L==SUNSET
    float tn,lit=litCell(0,fl,sd,v<fh?.62:.42,fv,fh,tn),poi=texture(uGround,P.xy/DOM).a;if(v<fh*1.05)lit*=.35+1.2*poi;m.emis=(litCol(tn)*(lit*op*.95)+sc*(sg*(.25+1.6*poi)))*LITK;
#endif
    return;}
  float mod_=3.1,ww=1.7,z0=.95,z1=2.55,p=.26,fh=3.5;vec3 gc=vec3(.115,.14,.16);
  if(ty==3)wall=(s1<.62?vec3(.80,.66,.36):s1<.8?vec3(.80,.78,.72):vec3(.74,.56,.40));
  else if(ty==4){mod_=3.3;ww=s2<.35?3.25:2.2;z0=.8;z1=2.75;p=.30;wall=mix(wall,vec3(.80,.79,.77),.5);}
  else if(ty==5){mod_=3.7;ww=2.5;z0=.55;z1=2.85;p=.30;fh=3.25;wall=s1<.55?vec3(.80,.79,.77):s1<.75?vec3(.72,.67,.60):vec3(.66,.68,.70);}
  else if(ty==6){mod_=1.5;ww=1.40;z0=.95;z1=3.9;p=.30;fh=3.9;}
  int iu=int(floor(u/mod_)),iv=int(floor(v/fh));float wu=pulse(u,mod_,(mod_-ww)*.5,(mod_+ww)*.5,fu),wv=pulse(v,fh,z0,z1,fv),win=wu*wv*sat((u-.5)/fu+.5)*sat((Ln-.5-u)/fu+.5),tb=sat((H-1.6-v)/fv+.5);win*=tb;vec3 c=wall;
  if(ty==5){int col=((iu%4)+4)%4;float bal=(col==1||col==2)?1.:0.,kb=smoothstep(.6,1.6,fu/mod_);bal=mix(bal,.5,kb);win=mix(win,wu*pulse(v,fh,.95,2.95,fv),bal)*tb;c=mix(c,c*.70,bal*.35);c=mix(c,vec3(.84),pulse(v,fh,0.,.22,fv)*.55);float ac=(((iu%8)+8)%8)==0?1.:0.;c=mix(c,s2<.5?vec3(.34,.26,.21):vec3(.40,.42,.44),mix(ac,.125,kb)*.85);gc=mix(vec3(.13,.155,.175),vec3(.145,.14,.13),bal);}
  if(ty==6){vec3 t=s1<.28?vec3(.060,.120,.135):s1<.5?vec3(.055,.085,.125):s1<.66?vec3(.085,.105,.110):s1<.82?vec3(.050,.110,.085):vec3(.105,.090,.070);gc=t;c=mix(mix(t*1.8,vec3(.45,.46,.47),s2*.75),vec3(.63),(1.-wu)*.35*sat(1.4-fu/mod_));float st=s2>.72?pulse(u,9.,0.,1.7,fu):0.;c=mix(c,vec3(.66,.63,.58),st);win*=1.-st;}
  float k0=1.-smoothstep(.7,1.8,max(fu/mod_,fv/fh)),r0=hf2(iu,iv,sd+41u);gc*=mix(1.,.55+.9*r0,k0);if(r0>.80&&ty!=6)gc=mix(gc,vec3(.52,.49,.43),.55*k0);
  m.alb=mix(c,gc,win);m.gl=win;m.gt=gc;m.f0=ty==6?.12:.06;
#if L==NIGHT||L==RAIN||L==SUNSET
  float tn,lit=litCell(iu,iv,sd,p,max(fu,fv),min(mod_,fh),tn);if(ty==6){float fl=hf2(iv,5,sd)<.42?1.:.12;fl=mix(fl,.46,smoothstep(.5,1.3,fv/fh));lit=litCell(int(floor(u/9.)),iv,sd,.60,max(fu*.3,fv),fh,tn)*fl;tn=.25+.62*hf2(iv,17,sd);}
  m.emis=litCol(tn)*(lit*win*LITK*(ty==6?.62:.44));if(v<5.&&ty!=2){float poi=texture(uGround,P.xy/DOM).a;m.emis+=vec3(1.,.74,.46)*(LITK*(.18+.9*poi)*sat(1.2-v*.2)*wu);}
#endif
}
void glassTower(inout Mat m,int ty,float u,float v,float H,uint sd){float fu=max(fwidth(u),1e-3),fv=max(fwidth(v),1e-3),fh=ty>=20&&ty<=25?4.:3.6;vec3 t=vec3(.06,.10,.13),fr=vec3(.40,.43,.46);float mu=1.5,w=.09,sp=.7,p=.4;
  if(ty==20){t=vec3(.055,.100,.150);fr=vec3(.36,.42,.48);sp=.55;p=.42;}else if(ty==21){t=vec3(.060,.118,.135);fr=vec3(.56,.61,.62);sp=.62;mu=1.6;p=.55;}else if(ty==22){t=vec3(.080,.115,.130);fr=vec3(.62,.64,.64);p=.35;}else if(ty==23){t=vec3(.075,.105,.125);fr=vec3(.70,.70,.69);mu=3.;w=.35;p=.55;}else if(ty==24){t=vec3(.055,.085,.115);p=.3;}else if(ty==25){t=vec3(.075,.075,.080);fr=vec3(.66,.60,.50);p=.6;}else if(ty==26){t=vec3(.085,.105,.110);fr=vec3(.74,.73,.70);mu=1.2;w=.22;p=.5;}
  float ml=1.-pulse(u,mu,0.,mu-w,fu),sn=pulse(v,fh,0.,sp,fv),bd=ty==20?pulse(v,76.,66.,71.,fv):0.,g=(1.-ml)*(1.-sn*.85)*(1.-bd);int iv=int(floor(v/fh));
  m.alb=mix(mix(t*1.6,fr,sat(sn*.55+ml*.8)),vec3(.045,.05,.055),bd*.85);m.alb=mix(m.alb,t,g*.92);m.gl=sat(g+sn*.35*(1.-bd));m.gt=t;m.f0=.13;
#if L==NIGHT||L==RAIN||L==SUNSET
  float tn,lit=litCell(int(floor(u/4.5)),iv,sd+3u,p,max(fu*.5,fv),fh,tn);int zn=int(floor(u/22.));float fl=mix(hf2(iv+zn*31,9,sd)<.42?1.:.13,.50,smoothstep(.5,1.3,fv/fh));tn=.10+.62*hf2(iv+zn*31,21,sd);m.emis=litCol(tn)*(lit*fl*g*LITK*.60);
  if(ty==20){float led=pulse(u,11.,0.,.5,fu)*.9,up=sat((v-150.)/250.);m.emis+=mix(vec3(.75,.88,1.),vec3(1.,.86,.62),.5+.5*sin(uT*1.3-v*.018))*(led*LITK*(.35+1.3*up)+sn*LITK*.22*up);}
  if(ty==21){float sw=.5+.5*sin(v*.05-uT*2.2);m.emis+=mix(vec3(.20,.55,1.),vec3(.55,.95,1.),sw)*(sn*LITK*(.35+.65*sw)*sat((v-20.)/60.));}
  if(ty==22||ty==26||ty==23)m.emis+=vec3(1.,.95,.85)*(LITK*1.8*sat((v-(H-11.))/3.)*sn);if(ty==25)m.emis+=vec3(1.,.78,.42)*(LITK*1.6*sat((v-(H-9.))/2.)+LITK*.4*sn);
#endif
}
void real(inout Mat m,int M,int ty,vec3 P,float fw){
  uint sd=vI.x*2654435761u;float s1=vS.x,s2=vS.y,H=vS.z,z=P.z;
#if K==K_WALL
  facade(m,M,ty,vUV.x,vUV.y,vS.w,H,sd,s1,s2,P);
#elif K==K_GROUND
  vec4 g=texture(uGround,P.xy/DOM);float d=g.b,n=fbm(P.xy*.03,2.),n2=vn(P.x*.5,P.y*.5,3.);vec3 gr=mix(vec3(.115,.175,.050),vec3(.20,.225,.085),n)*(.75+.4*n2),ur=mix(vec3(.36,.345,.32),vec3(.27,.255,.24),n)*(.8+.3*n2),di=mix(vec3(.40,.31,.22),vec3(.30,.245,.17),n)*(.8+.3*n2),wi=mix(mix(vec3(.095,.150,.045),vec3(.175,.20,.075),smoothstep(.35,.65,n)),di,smoothstep(.60,.74,fbm(P.xy*.011,6.)));m.alb=mix(mix(wi,ur,smoothstep(.05,.22,d)),gr,smoothstep(.35,.65,g.g));m.kind=1;
#elif K==K_ROAD
  {float y=vUV.y,x=vUV.x,h=vS.x,Lr=vS.y,w=max(fwidth(y),1e-3),wx=max(fwidth(x),1e-3),n=vn(P.xy*.35),n2=vn(P.xy*.05);int o=int(vI.z);vec3 c=o<=2?vec3(.23,.225,.215)*(.72+.35*n+.25*n2):vec3(.125,.125,.130)*(.78+.3*n+.3*n2);float e=min(x,Lr-x);
  if(o>=4){float mk=lineAA(h-abs(y)-.45,.09,w)*.7;if(e>9.){if((vI.w&1u)>0u){float nl=max(1.,floor(2.*h/3.4)),lw=2.*h/nl,q=y+h,dd=q-floor(q/lw+.5)*lw;if(q>1.5&&q<2.*h-1.5)mk=max(mk,lineAA(dd,.08,w)*pulse(x,9.,0.,3.,wx));}else{mk=max(mk,lineAA(abs(y)-.16,.07,w));mk=max(mk,lineAA(abs(y)-h*.5,.07,w)*pulse(x,9.,0.,3.,wx));}}else if(e>2.&&e<6.&&Lr>30.&&vS.z<.5)mk=max(mk,pulse(y,1.,0.,.48,w));c=mix(c,vec3(.66,.65,.60),sat(mk)*.72);}m.alb=c;m.kind=1;}
#elif K==K_TREE
  {float r=vS.x,r2=vS.y;vec3 c=mix(vec3(.052,.100,.026),vec3(.105,.150,.040),r);if(r2<.022)c=vec3(.175,.165,.045);else if(r2<.026)c=vec3(.40,.09,.045);float n=vn(P.x*1.4+P.z*.9,P.y*1.4-P.z*.7,float(vI.x%61u));m.alb=c*(.62+.8*n);m.trans=.45;m.kind=3;}
#elif K==K_CAR
  {float r=vS.x;m.alb=r<.30?vec3(.62):r<.50?vec3(.07):r<.66?vec3(.30,.31,.33):r<.80?vec3(.50,.06,.05):r<.92?vec3(.07,.15,.36):vec3(.66,.50,.07);if(int(vI.z)==0)m.alb=mix(m.alb,vec3(.25,.23,.22),.5);else if(vI.w>0u&&vS.z>.55)m.alb=vec3(.07,.09,.10);m.f0=.06;m.kind=1;
#if L==NIGHT||L==RAIN
  if(vI.w==1u)m.emis=vec3(1.,.85,.6)*(L==NIGHT?1.4:.5)*step(vS.z,.6);if(vI.w==2u)m.emis=vec3(1.,.08,.04)*(L==NIGHT?1.1:.4)*step(vS.z,.6);
#endif
  }
#else
  if(M==0||M==1){float u=vUV.x,v=
#if K==K_LM
    vUV.y;
#else
    P.z;
#endif
    facade(m,M,ty,u,v,max(vS.w,1.),H,sd,s1,s2,P);}
  else if(M==13)glassTower(m,ty,vUV.x,vUV.y,H,sd);
  else if(M==2){float n=vn(P.x*.22,P.y*.22,float(sd%89u)),n2=vn(P.xy*1.3);vec3 c;if(ty==0)c=s2<.16?vec3(.46,.23,.15):s2<.24?vec3(.26,.42,.34):s2<.40?vec3(.66,.66,.64):vec3(.40,.385,.36)*(.72+.6*s1);else if(ty>=5)c=vec3(.43,.43,.42)*(.75+.4*s1);else c=s2<.13?vec3(.20,.36,.29):s2<.34?vec3(.42,.20,.13):s2<.40?vec3(.20,.30,.42):vec3(.41,.40,.385)*(.68+.55*s1);m.alb=c*(.72+.36*n+.14*n2);
#if K==K_QUAD
    float e=min(min(vE.x,vE.y),min(vE.z,vE.w)),w=max(fwidth(e),1e-3);m.alb=mix(m.alb,(ty==0?PAINT[int(s1*13.99)]:vec3(.72))*1.02,lineAA(e-.14,.15,w)*(1.-smoothstep(.3,1.2,w)));m.alb*=1.-.35*(1.-smoothstep(.3,1.3,e))*step(.3,e)*(1.-smoothstep(.4,1.4,w));
#endif
  }
  else if(M==3||M==15){float r=s1;int k=int(s1*9.99);vec3 c=ROOFC[k];if(ty==2)c=s1<.5?ROOFC[4+int(s2*2.99)]:s1<.72?ROOFC[7]:s1<.84?ROOFC[8]:ROOFC[int(s2*3.9)];if(ty==3||M==15)c=ROOFC[int(s2*3.99)];float per=((k>=4&&k<9)||ty==2)?.8:.35,f=pulse(vUV.x,per,0.,per*.45,fwidth(vUV.x)*1.2),ru=fbm(P.xy*.12,float(sd%71u));m.alb=c*(.80+.26*f)*(.72+.5*ru);m.alb=mix(m.alb,vec3(.33,.17,.10),smoothstep(.6,.8,ru)*.3);m.f0=.05;}
  else if(M==4)m.alb=(ty==0?PAINT[int(s1*13.99)]:vec3(.72,.71,.69))*(.88+.14*vn(P.xy));
  else if(M==5){m.alb=mix(vec3(.55,.54,.52),PAINT[int(s2*13.99)],.45)*(.85+.2*vn(P.x*.8,P.z*.8,1.));if(ty==40){m.alb=vec3(.66,.65,.63);m.emis=mix(vec3(.35,.6,1.),vec3(1.,.55,.75),.5+.5*sin(uT*1.1+z*.03))*(LITK*.55*sat(z/30.));}}
  else if(M==6||M==7){m.alb=vec3(.60,.62,.64);m.f0=.3;m.gl=.35;m.gt=m.alb;}
  else if(M==10){m.alb=vec3(.62,.64,.66);if(ty==20)m.emis=vec3(.85,.92,1.)*(LITK*1.1);if(ty==21)m.emis=vec3(.4,.8,1.)*(LITK*.6);}
  else if(M==18){m.alb=vec3(.85);m.emis=vec3(.6,.8,1.)*(LITK*.5);}
  else if(M==16){m.alb=vec3(.82,.82,.80);if(ty==41)m.emis=mix(vec3(.35,1.,.62),vec3(.9,1.,.7),.5+.5*sin(uT+P.y*.05))*(LITK*.8);else if(ty==20||ty==21)m.emis=vec3(1.,.2,.1)*(LITK*.3);else m.emis=vec3(1.,.86,.6)*(LITK*.16);}
  else if(M==11){float n=vn(P.x*.6+P.z*.2,P.y*.6+P.z*.5,7.);m.alb=vec3(.47,.20,.135)*(.82+.3*n);float w=pulse(vUV.x,5.2,1.7,3.3,fw*1.2)*pulse(z,9.2,2.4,6.8,fw*1.2);m.alb=mix(m.alb,vec3(.08,.075,.08),w*.75);m.emis=vec3(1.,.62,.30)*(LITK*(.20*sat(1.3-z*.02)+w*.35));}
  else if(M==14){float w=pulse(vUV.x,3.6,1.1,2.5,fw*1.2)*pulse(z,5.4,1.1,4.2,fw*1.2);m.alb=mix(ty==33?vec3(.80,.72,.52):vec3(.86,.79,.62),vec3(.20,.17,.13),w*.7);m.emis=vec3(1.,.76,.42)*(LITK*(.42*sat(1.35-z*.03)+w*.5));}
  else if(M==22){float w=pulse(vUV.x,3.2,.5,2.7,fw*1.5)*pulse(z,5.,.8,4.3,fw*1.5);m.alb=mix(vec3(.62,.59,.54),vec3(.06,.075,.085),w*.85);m.gl=w;m.f0=.12;float tn,lit=litCell(int(floor(vUV.x/3.2)),int(floor(z/5.)),sd,.7,fw*1.5,3.,tn);m.emis=litCol(tn)*(lit*w*LITK*1.2);}
  else if(M==23)m.alb=vec3(.13,.135,.145);
  else if(M==17){m.alb=vec3(.60,.59,.57)*(.85+.2*vn(P.x*.4,P.y*.4+z,2.));m.emis=vec3(1.,.66,.32)*(LITK*.03);}
  else if(M==19){float a=abs(abs(vUV.y-4.6)-2.1);m.alb=mix(vec3(.40,.39,.38),vec3(.22,.18,.16),lineAA(a-.72,.09,fw)*.9);}
  else m.alb=vec3(.5);
#endif
}
`;

const FS_STYLE = `
// ---------------------------------------------------------------- drawn materials: block, height, blue-and-white, lacquer
void vor(vec2 p,out float d1,out float d2,out uint id){ivec2 i=ivec2(floor(p));d1=9.;d2=9.;id=0u;for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){ivec2 c=i+ivec2(a,b);vec2 q=vec2(c)+vec2(hf2(c.x,c.y,5u),hf2(c.x,c.y,6u))-p;float d=dot(q,q);if(d<d1){d2=d1;d1=d;id=hs(uint(c.x)*7919u^uint(c.y)*104729u);}else if(d<d2)d2=d;}d1=sqrt(d1);d2=sqrt(d2);}
float scallop(vec2 p,float W){float h=W*.25;int j0=int(floor(p.y/h));for(int j=j0-2;j<=j0;j++){float ox=(j&1)==1?.5:0.;float k=floor(p.x/W-ox+.5);float d=length(p-vec2((k+ox)*W,float(j)*h));if(d<W*.5)return d/(W*.5);}return 1.;}
void style(inout Mat m,int M,int ty,vec3 P,float fw){
  bool bl=K==K_WALL||K==K_LM||K==K_PROP||(K==K_QUAD&&ty!=99);uint sd=vI.x*2654435761u;float H=vS.z,x=P.x,s=P.y,z=P.z;bool wallish=M==0||M==1||M==13||M==22||M==14||M==11,roofish=M==2||M==3||M==15;float fh=ty==6?3.9:ty==5?3.25:3.5;
  int ro=0;vec4 g=vec4(0.);bool green=false;
#if K==K_ROAD
  ro=int(vI.z);
#endif
#if K==K_GROUND
  g=texture(uGround,P.xy/DOM);green=g.g>.5||g.b<.09;
#endif
#if L==BLOCK
  m.alb=ty>=20&&bl?vec3(.86,.85,.845):vec3(.800,.786,.782);
#if K==K_GROUND
  m.alb=mix(vec3(.765,.835,.660),vec3(.765,.752,.748),smoothstep(.06,.16,g.b));m.alb=mix(m.alb,vec3(.66,.78,.54),smoothstep(.35,.65,g.g));m.kind=1;
#elif K==K_ROAD
  m.alb=ro>=5?vec3(.90,.79,.46):ro>=4?vec3(.82,.77,.64):vec3(.71,.70,.70);m.kind=1;
#elif K==K_TREE
  m.alb=mix(vec3(.50,.68,.40),vec3(.62,.76,.46),vS.x);m.kind=3;
#elif K==K_CAR
  m.alb=mix(vec3(.35,.34,.38),vec3(.8,.35,.3),step(.8,vS.x));
#else
  if(bl&&vG>0.){vec3 c=agentCol(H);m.alb=mix(m.alb,c,vG*.86);m.emis=c*(vG*.10);}
#endif
#elif L==DATA
  m.alb=vec3(.93,.92,.90);
#if K==K_GROUND
  m.alb=mix(vec3(.86,.88,.80),vec3(.885,.875,.865),smoothstep(.05,.16,g.b));m.alb=mix(m.alb,vec3(.74,.83,.66),smoothstep(.35,.65,g.g));m.kind=1;
#elif K==K_ROAD
  m.alb=ro>=5?vec3(.99,.94,.80):vec3(.965,.955,.94);m.kind=1;
#elif K==K_TREE
  m.alb=vec3(.58,.73,.48)*(.92+.16*vS.x);m.kind=3;
#elif K==K_CAR
  m.alb=vec3(.45,.45,.5);
#else
  if(bl){vec3 c=heightCol(H);m.alb=c*(roofish?1.04:1.)+(roofish?.03:0.);if(M==6||M==5||M==7)m.alb=mix(c,vec3(.95),.35);if(M==10||M==16||M==18)m.alb=mix(c,vec3(1.),.5);if(wallish&&H>20.)m.alb*=1.-.16*pulse(z,fh*(H>60.?5.:3.),0.,.35,max(fwidth(z),1e-3));}
#endif
#elif L==GOM
  {vec3 W=vec3(.905,.910,.900),Bc=vec3(.045,.115,.420);float br=.72+.5*vn(x*.7+z*.5,s*.7+z*.3,3.);vec3 B2=mix(Bc*1.9+vec3(.04,.05,.06),Bc,sat(br));m.alb=W;m.f0=.05;m.kind=4;
#if K==K_GROUND
  float n=fbm(P.xy*.05,4.);m.alb=mix(vec3(.86,.88,.88),vec3(.80,.84,.87),n);if(green){float t=pulse(x*.7+s*.7+6.*n,5.,0.,1.3,fw*1.5);m.alb=mix(vec3(.80,.85,.88),B2*1.4,t*.38);}m.f0=.03;
#elif K==K_ROAD
  m.alb=ro>=4?mix(B2*1.1,W,pulse(vUV.y+vS.x,2.*vS.x,vS.x*.36,vS.x*1.64,fwidth(vUV.y))*.92):vec3(.74,.80,.87);m.f0=.03;
#elif K==K_TREE
  float n=vn(x*1.1+z,s*1.1-z,float(vI.x%31u));m.alb=mix(B2*1.25,vec3(.55,.68,.86),sat(n*1.25-.1));m.kind=3;m.f0=0.;
#elif K==K_CAR
  m.alb=B2;
#else
  if(wallish){float u=vUV.x,fu=max(fwidth(u),1e-3),fv=max(fwidth(z),1e-3),md=ty==0?3.2:ty>=6?4.5:3.6,f2=H>60.?fh*2.:fh,w=pulse(u,md,md*.26,md*.74,fu)*pulse(z,f2,f2*.28,f2*.80,fv);if(M==1)w*=.15;float ba=sat((1.1-z)/fv+.5),tp=sat((z-(H-1.3))/fv+.5)*step(z,H+.1),bd=H>40.?pulse(z,fh*9.,0.,1.6,fv):0.;m.alb=mix(W,B2,sat(w*.86+ba*.8+tp*.9+bd*.95));}
  else if(roofish){float e=M==2?0.:pulse(vUV.x,1.3,0.,.42,fwidth(vUV.x)*1.3)*.75;m.alb=hf(sd+3u)<.24?mix(B2*1.15,W,e*.35):mix(W*.985,B2,e*.55);}
  else if(M==4)m.alb=mix(W,B2,.75);else if(M==10||M==18||M==23)m.alb=B2;else if(M==17||M==19)m.alb=mix(W,B2,.25);
#endif
  }
#elif L==SONMAI
  {vec3 gold=vec3(1.,.66,.22),silver=vec3(.80,.77,.70),red=vec3(.52,.035,.012),th=vec3(.016,.007,.005),gi=vec3(.17,.045,.018);m.kind=5;m.f0=.05;float n=fbm(vec2(x*.045+z*.02,s*.045+z*.03),11.);
#if K==K_GROUND
  m.alb=mix(th,gi*.55,sat(n*1.3-.3));if(green){ivec2 c=ivec2(floor(P.xy/1.4));m.alb=mix(vec3(.030,.034,.012),vec3(.075,.062,.018),n)+gold*((hf2(c.x,c.y,3u)<.045?.5:0.)*sat(1.3-fw/1.4)+.012);}
#elif K==K_ROAD
  m.alb=ro>=5?mix(red*1.15,gold,.90*(1.-pulse(vUV.y+vS.x,2.*vS.x,vS.x*.30,vS.x*1.70,fwidth(vUV.y)))):ro>=4?red*.8:th*1.6;if(ro>=5)m.metal=.2;
#elif K==K_TREE
  float q=vn(x*1.3+z,s*1.3-z,float(vI.x%31u));m.alb=mix(vec3(.018,.035,.012),vec3(.16,.125,.028),smoothstep(.45,.85,q));m.kind=3;m.f0=.02;
#elif K==K_CAR
  m.alb=gold;m.metal=.5;
#else
  if(bl){float a=vUV.x,c=z;if(roofish||M==6||M==5||M==7||M==20){a=x;c=s;}float sq=H>60.?6.:3.2;ivec2 iq=ivec2(floor(vec2(a,c)/sq));float lf=smoothstep(.5,1.5,fw*1.5/sq),leaf=mix(hf2(iq.x,iq.y,sd),.5,lf),seam=pulse(a,sq,0.,.10,fw*1.5)+pulse(c,sq,0.,.10,fw*1.5),worn=smoothstep(.60,.80,fbm(vec2(a*.33+float(sd%53u),c*.33),4.)+(leaf-.5)*.22);
    if(H>=32.||ty>=20){vec3 gg=mix(gold*(.72+.5*leaf),vec3(1.,.80,.40),.25*leaf);if(ty<20&&hf(sd+5u)<.30)gg=silver*(.7+.45*leaf);m.alb=mix(gg,red,sat(worn*.75+seam*.55));m.metal=(1.-worn*.8)*.95;if(wallish)m.alb=mix(m.alb,gi,pulse(z,fh*2.,0.,.8,max(fwidth(z),1e-3))*.42);}
    else if(H>=15.){bool me=hf(sd+5u)<.42;m.alb=mix(me?silver*(.55+.4*leaf):red*(1.05+.5*leaf),gi,worn*.6);m.metal=me?.85*(1.-worn):0.;if(roofish&&!me)m.alb=red*1.25;}
    else{float q=hf(sd+9u);vec3 c0=roofish?(q<.40?red*(1.+.55*leaf):q<.62?vec3(.34,.085,.022):q<.72?gold*.62:q<.80?vec3(.78,.72,.60)*.82:gi*1.05):gi*.62;m.alb=c0*(.80+.45*n);m.metal=(roofish&&q>=.62&&q<.72)?.85:0.;}
    if(m.metal>.3)m.N=normalize(m.N+(vec3(hf2(iq.x,iq.y,sd+1u),hf2(iq.x,iq.y,sd+2u),hf2(iq.x,iq.y,sd+4u))-.5)*.34*(1.-lf));if(M==10||M==18||M==16){m.alb=gold;m.metal=.9;}}
  else if(M==17||M==19){m.alb=silver*.8;m.metal=.6;}
#endif
  }
#endif
}
void styleWater(inout Mat m,vec3 P,float fw){
#if L==BLOCK
  m.alb=vec3(.585,.745,.830);m.kind=1;
#elif L==DATA
  m.alb=vec3(.66,.795,.875);m.kind=1;
#elif L==GOM
  float W0=64.,q=scallop(P.xy,W0),f=fw*1.6/(W0*.5),ln=0.;for(int i=1;i<=4;i++){float c=float(i)*.25;ln+=lineAA(q-c+.02,i==4?.045:.028,f);}float fa=smoothstep(.10,.30,f),g=.22+.5*q;vec3 dk=mix(vec3(.030,.085,.36),vec3(.11,.24,.60),g*(.7+.5*vn(P.xy*.03)));m.alb=mix(dk,vec3(.86,.90,.93),mix(sat(ln)*.80,.30,fa));m.kind=4;m.f0=.05;
#elif L==SONMAI
  float d1,d2,cs=7.5;uint id;vor(P.xy/cs,d1,d2,id);float cr=sat(((d2-d1)-.055)/max(fw*1.3/cs,.03)),fa=smoothstep(.25,.75,fw/cs),t=.78+.24*hf(id+1u);vec3 sh=mix(vec3(.86,.80,.68),vec3(.80,.71,.56),hf(id+2u))*t,gi=vec3(.17,.045,.018),gold=vec3(1.,.66,.22);float pa=smoothstep(.50,.60,fbm(vec2(P.x*.006,P.y*.012),21.));vec3 e=mix(vec3(.05,.018,.010),sh,mix(cr,.80,fa));m.alb=mix(e,mix(vec3(.016,.007,.005),gi,.35)+gold*(.35*(hf(id+4u)<.10?1.:0.)*(1.-fa)),pa*.80);m.kind=5;m.f0=.05;
#endif
}
`;

const FS_SCAN = `
vec3 scanCol(int M,int ty,vec3 P,vec3 n,float fw,float dist){float H=vS.z,a,c;if(abs(n.z)>.6){a=P.x;c=P.y;}else{a=abs(n.x)>abs(n.y)?P.y:P.x;c=P.z;}
  float px=fw*1.05,lv=log2(max(px*3.0,.25)),l0=floor(lv),f=lv-l0,gs=exp2(l0);ivec2 i0=ivec2(floor(vec2(a,c)/gs));float T=0.,keep=mix(1.,.25,f),rad=max(px*.62,.10);
  for(int di=-1;di<=1;di++)for(int dj=-1;dj<=1;dj++){ivec2 q=i0+ivec2(di,dj);uint h=hs(uint(q.x)*73856093u^uint(q.y)*19349663u^vI.x*83492791u^uint(M)*7u);if(hf(h+2u)>keep)continue;vec2 p=(vec2(q)+.15+.7*vec2(hf(h),hf(h+1u)))*gs;T=max(T,sat((rad-length(vec2(a,c)-p))/(px*.9)+.5)*(.55+.6*hf(h+3u)));}
  vec3 col=vec3(.30,.45,.55);float g=1.;
#if K==K_GROUND
  float w=(texture(uGround,P.xy/DOM).r*255.-128.)/3.;col=vec3(.07,.15,.21);if(w>0.){col=vec3(.03,.16,.34);T*=.55;}else if(texture(uGround,P.xy/DOM).g>.5)col=vec3(.10,.30,.16);
#elif K==K_ROAD
  int o=int(vI.z);col=o>=5?vec3(1.,.36,.16):o>=4?vec3(.63,.28,.17):vec3(.165,.23,.29);g=o>=5?1.5:1.;if(o>=5)T=max(T,.16);
#elif K==K_TREE
  col=vec3(.22,.78,.30);g=.75;
#elif K==K_CAR
  col=vec3(1.,.8,.5);g=1.6;T=max(T,.5);
#else
  if(ty!=99){col=mix(mix(vec3(.05,.30,.62),vec3(.12,.80,.86),smoothstep(3.,22.,P.z)),mix(vec3(.55,.95,.62),vec3(1.,.70,.20),smoothstep(60.,190.,H)),smoothstep(28.,85.,P.z)*step(26.,H));g=1.25;if(M==2||M==3||M==4)g=1.55;if(M==10||M==18||M==16||M==5)col=vec3(1.,.85,.55);}
#endif
  vec3 e=col*(T*g)+col*.030;
  if(uScan.z>=0.){float d=uScan.z-length(P.xy-uScan.xy);float vis=sat(d/6.),hot=d>0.?exp(-d/26.):0.,h2=d>0.?exp(-d/150.):0.;e=e*vis*(.95+1.5*h2)+col*(hot*.85*vis);if(d>-3.&&d<5.)e+=vec3(.35,.9,1.)*.9;}
  return e*exp(-dist/5200.);}
`;

const FS_MAIN = `
#if L==SONMAI||L==DAY||L==SUNSET||L==RAIN||L==NIGHT
vec3 below(vec3 p,vec3 r,float dist){float t=min(p.z/max(-r.z,.03),700.);vec2 q=p.xy+r.xy*t;vec4 g=texture(uGround,q/DOM);float w=(g.r*255.-128.)/3.;ivec2 k=ivec2(floor(q/vec2(17.,14.)));float h=hf2(k.x,k.y,3u),h2=hf2(k.x,k.y,9u),px=(dist+t)*uPix*4.;h=mix(h,.5,smoothstep(3.,12.,px));vec3 up=SUNC*(SUNE*max(SUN.z,0.)*.75)+skyBase(vec3(0.,0.,1.))*.8,c;
#if L==SONMAI
  if(w>0.){float d1,d2;uint id;vor(q/7.5,d1,d2,id);float cr=sat(((d2-d1)-.055)/max(px*.10,.03));c=mix(vec3(.05,.018,.010),mix(vec3(.86,.80,.68),vec3(.80,.71,.56),hf(id+2u)),mix(cr,.8,smoothstep(2.,6.,px)));}
  else c=g.b<.09||g.g>.5?vec3(.07,.055,.016):mix(vec3(.26,.050,.016),vec3(.62,.36,.11),smoothstep(.35,.75,fbm(q*.012,8.))*.75+.25*h);
#else
  c=w>0.?vec3(.17,.155,.105):g.g>.5||g.b<.09?vec3(.09,.15,.045)*(.7+.6*h):mix(vec3(.17,.17,.165),vec3(.40,.39,.37),h)*(h2<.2?vec3(1.,.60,.46):vec3(1.));c=mix(c,vec3(lum(c))*vec3(.80,.97,1.12),.55)*.80;
#endif
  c*=up;
#if L==NIGHT||L==RAIN
  c+=vec3(1.,.60,.28)*(g.a*g.a*LITK*(.25+.9*step(.7,h2)));
#endif
  return mix(HAZC,c,exp(-t/HAZL*1.5));}
#endif
float inkLine(float px){vec4 w=max(fwidth(vE),1e-4);vec4 q=vE/w;float e=min(min(q.x,q.y),min(q.z,q.w));return 1.-smoothstep(px*.5-.5,px*.5+.5,e);}
void main(){
#if BAND
  float bd=length(vP.xy-uBand.xy);if(bd<uBand.z||bd>=uBand.w)discard;
#endif
  float dist=length(vD),fw=dist*uPix;vec3 D=vD/dist,P=vP;int M=int(vI.y),ty=int(vI.z);
  Mat m;m.alb=vec3(.5);m.emis=vec3(0.);m.N=vN;m.gt=vec3(.05,.07,.08);m.gl=0.;m.f0=.04;m.metal=0.;m.trans=0.;m.kind=0;
#if K==K_TREE
  m.N=normalize(vM);
#endif
#if K==K_LM
  if(dot(m.N,D)>0.)m.N=-m.N;
#endif
#if K==K_WALL
  M=int(vI.y);
#endif
#if L==SCAN
  {vec3 e=scanCol(M,ty,P,m.N,fw,dist);oC=vec4(finish(e),sat(lum(e)*.12));}return;
#else
  bool water=false;float wd=-9.;
#if K==K_GROUND
  wd=(texture(uGround,P.xy/DOM).r*255.-128.)/3.;water=wd>0.;
#endif
#if L==DAY||L==RAIN||L==SUNSET||L==NIGHT
  if(water){m.kind=2;m.alb=L==RAIN?vec3(.150,.150,.125):vec3(.165,.150,.098);m.N=waterN(P,fw,L==RAIN?.20:L==NIGHT?.10:.085);}else real(m,M,ty,P,fw);
#elif L==ANIME
  if(water){m.alb=vec3(.10,.60,.66);m.kind=6;m.N=waterN(P,fw,.5);}
  else{real(m,M,ty,P,fw);vec3 c=m.alb;if(M==0||M==1||M==13||M==14||M==22||M==11)c=mix(c,m.gt*2.2+vec3(.10,.20,.30),m.gl*.55);m.alb=pow(max(satur(c,1.7),0.),vec3(.66))*1.06;if(M==13)m.alb=mix(m.alb,vec3(.42,.70,.86),.55*m.gl);
#if K==K_TREE
   {vec3 a=mix(vec3(.20,.62,.16),vec3(.44,.76,.20),vS.x);float n=vn(P.x*.9+P.z*.6,P.y*.9-P.z*.5,float(vI.x%61u));m.alb=a*(n>.55?1.12:n>.33?.92:.72);}
#elif K==K_GROUND
   {vec4 g=texture(uGround,P.xy/DOM);bool gn=g.g>.5||g.b<.09;m.alb=gn?mix(vec3(.36,.72,.24),vec3(.52,.80,.32),vn(P.xy*.04)>.5?1.:.35):vec3(.70,.68,.70);}
#elif K==K_ROAD
   m.alb=mix(vec3(.50,.50,.58),vec3(.92,.90,.84),sat((lum(c)-.2)*3.));
#endif
  }
#else
  if(water)styleWater(m,P,fw);else style(m,M,ty,P,fw);
#endif
#if L==RAIN
  if(m.N.z>.6&&m.kind<2){float pu=smoothstep(.34,.66,vn(P.xy*.05)*.6+vn(P.xy*.4)*.4);m.alb*=mix(.72,.50,pu);m.f0=.03;m.gl=max(m.gl,mix(.35,1.,pu));}
#endif
  float ao=openSky(P,m.kind==2||m.kind==6?vec3(0.,0.,1.):vN),nl=dot(m.kind==3?normalize(m.N+vec3(0.,0.,.35)):m.N,SUN);if(m.kind==3)nl=nl*(1.-m.trans)+m.trans*(.5+.5*nl)*.9;nl=max(0.,nl);
  float sh=SUNE>0.?((nl>0.||water)?shadow(P,vN):0.):0.;vec3 E=SUNC*(SUNE*nl*sh)+ambient(m.N,ao),col;
  float co=abs(dot(m.N,D)),F=m.f0+(1.-m.f0)*pow(1.-min(1.,co),5.);vec3 R=reflect(D,m.N);
#if L==ANIME
  float li=smoothstep(.10,.16,nl*sh);col=mix(m.alb*vec3(.60,.60,.90)+vec3(.02,.02,.05),m.alb*vec3(1.16,1.09,.97),li)*mix(.80,1.,smoothstep(.15,.55,ao));
  if(water){float g2=m.N.x*.8+m.N.y*.6;col=mix(vec3(.06,.52,.62),vec3(.16,.70,.72),smoothstep(-.05,.12,g2));R.z=max(R.z,.02);col=mix(col,mirror(P,normalize(R)),.20);col=mix(col,vec3(.95,1.,1.),smoothstep(.17,.185,g2)*(1.-smoothstep(.4,1.,fw))*.8);col=mix(col,vec3(.93,1.,1.),(1.-smoothstep(1.2,2.2,wd+1.2*sin(P.x*.11+P.y*.07+uT)))*.75);}
  else if(m.gl>.02){float bd=smoothstep(.45,.5,vn((P.x+P.y)*.02+P.z*.045,P.z*.012,3.));col=mix(col,mix(vec3(.42,.74,.95),vec3(.92,.98,1.),bd)*mix(.72,1.,li),.42*m.gl);}
#else
#if L==DAY||L==RAIN||L==SUNSET||L==NIGHT
  if(water){F=min(1.,.025+.975*pow(1.-min(1.,co),4.2));R.z=max(R.z,.01);vec3 rf=mirror(P,normalize(R)),up=skyBase(vec3(0.,0.,1.)),body=m.alb*(SUNC*(SUNE*max(0.,SUN.z)*(.35+.65*sh)*.55)+up*.55);if(L==NIGHT)body*=.5;col=body*(1.-F)+rf*F;
#if L==NIGHT||L==RAIN
    {vec2 h=normalize(vD.xy);vec3 st=vec3(0.);float t=18.;for(int i=0;i<6;i++){vec2 q=P.xy+h*t+m.N.xy*t*1.4;float l=texture(uGround,q/DOM).a;float w=(texture(uGround,q/DOM).r*255.-128.)/3.;if(w<0.)st+=mix(vec3(1.,.48,.16),vec3(1.,.72,.42),hf2(int(q.x*.06),int(q.y*.06),4u))*l*l*exp(-t/260.);t*=1.7;}col+=st*(L==NIGHT?.55:.16)*mix(.25,1.,F);}
#endif
    if(SUNE>0.){vec3 hv=normalize(SUN-D);float nh=max(0.,dot(m.N,hv)),a=.045+.10*smoothstep(.2,2.,fw),a2=a*a,dn=nh*nh*(a2*a2-1.)+1.;col+=SUNC*(SUNE*min(a2*a2/(PI*dn*dn)*.045,6.)*sh);}
    float hy=fbm(vec2(P.x*.030+uT*.004,P.y*.013-uT*.006),51.),hp=smoothstep(.690,.715,hy)*sat(wd/6.);col=mix(col,vec3(.070,.115,.036)*(.5+.9*vn(P.xy*.7))*(SUNC*(SUNE*max(0.,SUN.z)*sh)+up),hp*.9);}
  else
#endif
  {
#if L==NIGHT
    E+=street(P,m.N);
#elif L==GOM
    E*=mix(vec3(1.),vec3(.70,.84,1.22),sat((1.-sat(lum(E)/1.35))*1.3));
#endif
    col=m.alb*E*(1.-m.metal*.85)+m.emis;
#if L==SONMAI
    vec3 Rs=reflect(D,normalize(mix(vN,m.N,.22)));if(dot(vN,D)>0.)Rs=R;bool dn=Rs.z<0.;vec3 rf=dn?below(P,Rs,dist):(skyBase(vec3(R.xy,max(R.z,.02)))+soft(R)*(m.N.z>.7?.10:1.))*mix(.45,1.,ao);if(m.metal>.3)col+=m.alb*rf*(m.metal*.85);else if(m.kind==5)col+=rf*F*.8;
#elif L==GOM
    if(m.kind==4)col+=skyFull(R)*F;
#elif L==DAY||L==SUNSET||L==NIGHT||L==RAIN
    if(m.gl>.03){vec3 rf;
#if K==K_WALL||K==K_LM
      {ivec2 q=ivec2(floor(vec2(vUV.x/1.5,P.z/3.9)));float k=1.-smoothstep(1.,3.,fw/1.5);R=normalize(R+vec3(hf2(q.x,q.y,vI.x)-.5,hf2(q.x,q.y,vI.x+3u)-.5,hf2(q.x,q.y,vI.x+5u)-.5)*.05*k);rf=R.z<.03?below(P,R,dist):skyFull(R);float hz=texture(uCity,(P.xy+R.xy*55.)/DOM).b;hz=hz*hz*500.;rf=mix(rf,GND*1.1+HAZC*.12,sat((hz-(P.z+R.z*55.))*.05)*.8);}
#else
      R.z=max(R.z,.02);rf=skyFull(normalize(R));
#endif
#if L==RAIN
      if(m.N.z>.6){vec2 h=normalize(vD.xy);float l=texture(uGround,(P.xy+h*22.)/DOM).a;rf+=vec3(1.,.55,.25)*l*l*1.2;col+=rf*m.gl*mix(.10,1.,F)*.8;}else
#endif
      col+=rf*m.gl*F;}
    if(m.kind==3&&SUNE>0.)col+=m.alb*vec3(1.2,1.5,.5)*SUNC*(SUNE*.35*pow(sat(dot(D,SUN)),3.)*sh);
#endif
  }
#endif
  // haze, then the edge of the data dissolves into it
#if L==RAIN
  float T=exp(-dist/HAZL);
#else
  float T=exp(-pow(dist/HAZL,1.25));
#endif
  float g2=SUNE>0.?pow(sat(.5+.5*dot(normalize(D.xy+1e-5),normalize(SUN.xy))),2.5):0.;vec3 hz=mix(HAZC,HAZS,g2);vec2 ed=min(P.xy,DOM-P.xy);float fd=1.-smoothstep(0.,520.,min(ed.x,ed.y));
  col=mix(hz,col,T*(1.-fd));col=finish(col);
#if L==ANIME||L==GOM||L==SONMAI||L==BLOCK||L==DATA
#if K==K_WALL||K==K_QUAD||K==K_LM||K==K_PROP
  {float sz=K==K_WALL?min(vS.w,vS.z)/fw:8.,e=inkLine(uLine)*sat((sz-1.5)/4.)*(1.-fd);
#if L==ANIME
  col=mix(col,vec3(.13,.10,.25),e*.85*clamp(1000./(dist+300.),.05,1.));
#elif L==GOM
  col=mix(col,vec3(.07,.17,.50),e*.74*clamp(1200./(dist+300.),.08,1.));
#elif L==SONMAI
  col=mix(col,vec3(.98,.76,.38),e*.62*clamp(1000./(dist+300.),.08,1.));
#else
  col*=1.-e*.20*clamp(1300./(dist+200.),.12,1.);
#endif
  }
#endif
#endif
#if L==NIGHT||L==RAIN||L==SUNSET
  oC=vec4(col,sat(lum(m.emis)*.40*EXPO)*T*(1.-fd));
#else
  oC=vec4(col,0.);
#endif
#endif
}`;

function lookDefs(l, o) {
  const k = LK[l];
  return `#define L ${l}\n#define TM ${k.tm}\n#define SHADOWS ${o.shadows ? 1 : 0}\n#define TAPS ${o.taps}\n#define MARCH ${o.march}\n#define BAND ${o.band ? 1 : 0}\n#define VIG ${[0, 2, 3, 4, 5, 8].includes(l) ? '.40' : '.07'}
const vec3 SUN=${v3(k.sun)},SUNC=${v3(k.C)},ZEN=${v3(k.zen)},HOR=${v3(k.hor)},HORS=${v3(k.horS)},GND=${v3(k.gnd)},HAZC=${v3(k.hz)},HAZS=${v3(k.hzS)};const float SUNE=${f1(k.E)},HAZL=${f1(k.hl)},EXPO=${f1(k.ex)},SATU=${f1(k.sa)};\n`;
}
function citySource(look, kind, o) {
  const real = [2, 3, 4, 5, 9].includes(look), sty = [1, 6, 7, 8].includes(look);
  return [HEAD + `#define K ${kind}\n` + VS_COMMON + VS[kind], HEAD + `#define K ${kind}\n` + lookDefs(look, o) + FS_LIB + (real ? FS_REAL : '') + (sty ? FS_STYLE : '') + (look === 0 ? FS_SCAN : '') + FS_MAIN];
}
// depth only (shadow maps), building numbers (picking) and roof heights share the same vertex shaders
const FS_DEPTH = '#version 300 es\nprecision lowp float; out vec4 o; void main(){o=vec4(1.);}';
const FS_PICK = '#version 300 es\nprecision highp float; precision highp int; flat in uvec4 vI; out vec4 o; void main(){uint b=vI.x+1u;o=vec4(float(b&255u),float(b>>8&255u),float(b>>16&255u),255.)/255.;}';
const FS_HEIGHT = '#version 300 es\nprecision highp float; in vec3 vP; out vec4 o; void main(){o=vec4(sqrt(clamp(vP.z,0.,500.)/500.),0.,0.,1.);}';
const VS_FULL = '#version 300 es\nout vec2 v; void main(){v=vec2(float(gl_VertexID==1)*2.,float(gl_VertexID==2)*2.);gl_Position=vec4(v*2.-1.,1.,1.);}';
// sky visibility for ground and roofs, roof height, mean height around
const FS_BAKE = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uH; uniform vec2 uTex;
float h(vec2 p,float l){float a=textureLod(uH,p,l).r;return a*a*500.;}
void main(){float z=h(v,0.),a=0.,b=0.,s=0.,n=0.;for(int i=0;i<10;i++){float t=6.2832*(float(i)+.5)/10.;vec2 d=vec2(cos(t),sin(t))/vec2(9600.,9800.);float m=0.,k=0.;for(int j=0;j<6;j++){float r=5.5*pow(1.75,float(j));float q=h(v+d*r,max(0.,log2(r*uTex.x/9600.*.35)));m=max(m,q/r);k=max(k,(q-z)/r);if(j<4){s+=q;n+=1.;}}a+=1./(1.+m*m);b+=1./(1.+max(0.,k)*max(0.,k));}a/=10.;b/=10.;if(z>2.5)a*=.45;o=vec4(a,b,sqrt(z/500.),sqrt(s/n/500.));}`;
const FS_COPY = '#version 300 es\nprecision highp float; in vec2 v; out vec4 o; uniform sampler2D uH; void main(){o=texture(uH,v);}';
// open sky behind everything
const skySource = (l, o) => [VS_FULL, HEAD + '#define K 99\n' + lookDefs(l, o) + FS_LIB.replace(/^in vec3[^\n]*/m, 'const vec3 vP=vec3(0.),vD=vec3(0.,1.,0.),vN=vec3(0.),vM=vec3(0.);const vec2 vUV=vec2(0.);const vec4 vE=vec4(0.),vS=vec4(0.);const uvec4 vI=uvec4(0u);const float vG=0.;in vec2 v;out vec4 oC;').replace('\nin vec3 vP', '\n') + `
uniform vec4 uRay; void main(){vec2 q=(v*2.-1.)*uRay.xy;float cp=cos(uRay.z),sp=sin(uRay.z);vec3 l=normalize(vec3(q.x,cp-q.y*sp,sp+q.y*cp));vec3 d=vec3(vec2(uF.y,-uF.x)*l.x+uF*l.y,max(l.z,0.));vec3 c;
#if L==SCAN
  c=HAZC;
#elif L==SONMAI
  ivec2 k=ivec2(floor(d.xz*420.));c=vec3(.050,.016,.009)+vec3(1.,.66,.24)*(hf2(k.x,k.y,7u)<.02?.55:.03*sat(1.-d.z*3.));
#elif L==BLOCK||L==DATA||L==GOM
  c=mix(HAZC,ZEN*1.55,smoothstep(.05,.7,d.z)*.35);
#elif L==ANIME
  c=mix(HAZC,vec3(.22,.60,.95),smoothstep(.0,.55,d.z));
#else
  c=mix(skyFull(normalize(vec3(d.xy,max(.02,d.z)))),HAZC,.25*(1.-smoothstep(.0,.35,d.z)));
#endif
  oC=vec4(finish(c),0.);}`];
// street lamps and headlights: additive points
const VS_LAMP = HEAD + `uniform mat4 uVP; uniform float uH; layout(location=0) in uvec4 a0; out vec3 c; out float vA;
vec3 bend(vec3 p){vec2 d=p.xy-uCam.xy;vec2 R=vec2(uF.y,-uF.x);float a=dot(d,uF),l=dot(d,R),t=a*uK,s=sin(t),k=cos(t),h=sin(t*.5),w,u;if(uK>1e-7){w=s/uK-p.z*s;u=2.*h*h/uK+p.z*k;}else{w=a;u=p.z;}return vec3(l,w,u-uCam.z);}
void main(){vec3 P=vec3(vec2(a0.xy)*Q,float(a0.z)*.1);vec3 b=bend(P);float d=length(b);gl_Position=uVP*vec4(b,1.);gl_PointSize=clamp(3.4*uH/d,2.,34.);float r=float(a0.w)/65535.;vA=exp(-d/4200.)*min(1.,.25+500./d);c=r<.7?vec3(1.,.55,.20):vec3(1.,.80,.52);}`;
const VS_BEAM = HEAD + `uniform mat4 uVP; uniform float uH; layout(location=0) in uvec4 a0; layout(location=1) in uvec2 a1; layout(location=2) in ivec2 a2; layout(location=3) in uint a3; out vec3 c; out float vA;
vec3 bend(vec3 p){vec2 d=p.xy-uCam.xy;vec2 R=vec2(uF.y,-uF.x);float a=dot(d,uF),l=dot(d,R),t=a*uK,s=sin(t),k=cos(t),h=sin(t*.5),w,u;if(uK>1e-7){w=s/uK-p.z*s;u=2.*h*h/uK+p.z*k;}else{w=a;u=p.z;}return vec3(l,w,u-uCam.z);}
void main(){vec2 p=vec2(a0.xy)*Q,q=vec2(a0.zw)*Q;float L=distance(p,q);vec2 d=(q-p)/max(L,.1),n=vec2(d.y,-d.x);float r=hf(a3+5u),sp=a2.y==0?6.+4.*r:5.5+3.5*r,s=mod(hf(a3+9u)*L+uT*sp,L);vec3 P=vec3(mix(p,q,s/L)+n*float(a2.x)*.1,mix(float(a1.x),float(a1.y),s/L)*.1+1.);vec3 b=bend(P);float D=length(b);gl_Position=uVP*vec4(b,1.);float f=dot(normalize(uCam.xy-P.xy),d);gl_PointSize=clamp((f>0.?2.6:1.9)*uH/D,1.6,26.);c=f>0.?vec3(1.,.84,.60):vec3(1.,.10,.05);vA=exp(-D/3600.)*min(1.,.3+420./D)*sat(min(s,L-s)/3.)*(f>0.?1.:.75);}`;
const FS_GLOW = '#version 300 es\nprecision highp float; in vec3 c; in float vA; out vec4 o; uniform float uGain; void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float g=(1.-r);float k=(g*g*g*.55+exp(-r*26.)*.9)*vA*uGain;o=vec4(c*k,k*.45);}';
// drawn clouds of the anime look
const VS_CLOUD = HEAD + `uniform mat4 uVP; out vec2 q; flat out float id; out float vD0;
vec3 bend(vec3 p){vec2 d=p.xy-uCam.xy;vec2 R=vec2(uF.y,-uF.x);float a=dot(d,uF),l=dot(d,R),t=a*uK,s=sin(t),k=cos(t),h=sin(t*.5),w,u;if(uK>1e-7){w=s/uK-p.z*s;u=2.*h*h/uK+p.z*k;}else{w=a;u=p.z;}return vec3(l,w,u-uCam.z);}
void main(){uint i=uint(gl_InstanceID);id=float(i);vec2 c=vec2(hf(i*5u+1u),hf(i*5u+2u))*DOM;c.x=mod(c.x+uT*5.,DOM.x);float z=450.+190.*hf(i*5u+3u),s=230.+230.*hf(i*5u+4u);vec2 o=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;q=o;vec3 b=bend(vec3(c,z));vD0=length(b);b.x+=o.x*s;b.z+=o.y*s*.5;gl_Position=uVP*vec4(b,1.);if(vD0<1500.||uCam.z>z*.82)gl_Position=vec4(2.,2.,2.,1.);}`;
const FS_CLOUD = HEAD + `in vec2 q; flat in float id; in float vD0; out vec4 o;
void main(){uint s=uint(id)*97u+5u;vec2 p=q*vec2(1.62,.81);float a=1e9,l=1e9;for(int i=0;i<13;i++){uint k=s+uint(i)*31u;float u=(float(i)+.5)/13.*2.-1.,e=pow(max(0.,1.-u*u),.6),h=hf(k+1u),r=.17+.21*e*(.6+.7*h);vec2 c=vec2(u*1.25+(hf(k)-.5)*.2,-.34+max(e*.44*h,r*.15)),d=p-c;a=min(a,length(d)-r);l=min(l,length(d+vec2(.34,-.46)*r)-.80*r);}
  float w=max(fwidth(p.x)*1.2,1e-3),bs=-.34-.05*sin(p.x*7.3+id)-.03*sin(p.x*15.+2.)+.09*p.x*p.x;float m=(1.-smoothstep(-w,w,a))*smoothstep(-w,w,p.y-bs);if(m<.01)discard;vec3 sh=mix(vec3(.66,.76,.96),vec3(.83,.90,1.),sat((p.y-bs)/.55)),c=mix(vec3(1.,.995,.975),sh,smoothstep(-w,w,l));o=vec4(mix(c,vec3(.80,.93,1.),1.-exp(-vD0/20000.)),m*.97);}`;
// rain streaks over the picture
const FS_RAINS = HEAD + `in vec2 v; out vec4 o; uniform vec2 uRes; void main(){float a=0.;vec2 p=v*vec2(uRes.x/uRes.y,1.);for(int i=0;i<3;i++){float k=1.+float(i)*.7;vec2 q=p*vec2(46.,1.6)*k;q.x+=q.y*.55;float c=floor(q.x);float sp=1.9+.8*hf(uint(int(c))*31u+uint(i));q.y+=uT*sp*2.2+hf(uint(int(c))*17u+uint(i)*3u)*7.;float r=hf(uint(int(c))*131u^uint(int(floor(q.y)))*911u);float f=fract(q.y);a+=step(.72,r)*smoothstep(0.,.1,f)*smoothstep(.42,.2,f)*(1.-smoothstep(.0,.09,abs(fract(q.x)-.5)))*(.17-.04*float(i));}o=vec4(vec3(.78,.86,.95)*a,1.);}`;
// outline and tint of the picked building
const FS_MARK = '#version 300 es\nprecision highp float; in vec4 vE; flat in vec3 vN; out vec4 o; uniform vec4 uCol; uniform vec2 uPx; void main(){vec4 w=max(fwidth(vE),1e-4),q=vE/w;float e=min(min(q.x,q.y),min(q.z,q.w)),a=max(uCol.a*(.7+.5*abs(vN.z)),(1.-smoothstep(uPx.x-.5,uPx.x+.5,e))*uPx.y);o=vec4(uCol.rgb*a,a);}';

// glow: the light that windows, lamps and points of the scan spread around them
const PF = '#version 300 es\nprecision highp float; in vec2 v; out vec4 o; uniform sampler2D uA,uB,uC; uniform vec2 uD; ';
const FS_BRIGHT = PF + 'void main(){vec3 s=vec3(0.);for(int i=0;i<4;i++){vec4 c=texture(uA,v+(vec2(float(i&1),float(i>>1))-.5)*uD);s+=pow(c.rgb,vec3(2.2))*(c.a*2.4);}o=vec4(s*.25,1.);}';
const FS_BLUR = PF + 'void main(){vec3 s=texture(uA,v).rgb*.227;s+=(texture(uA,v+uD*1.3846).rgb+texture(uA,v-uD*1.3846).rgb)*.3162;s+=(texture(uA,v+uD*3.2308).rgb+texture(uA,v-uD*3.2308).rgb)*.0703;o=vec4(s,1.);}';
const FS_MIX = PF + 'void main(){vec3 c=texture(uA,v).rgb,b=texture(uB,v).rgb*.55+texture(uC,v).rgb*.75;b=1.-exp(-b);vec3 l=pow(c,vec3(2.2));l+=b*(1.-l);vec2 p=floor(gl_FragCoord.xy);float n=fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))))-.5;o=vec4(mix(c,pow(l,vec3(1./2.2)),step(1e-4,dot(b,vec3(1.))))+n/255.,1.);}';
