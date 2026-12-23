// Generates public/assets/robot.bin: evenly spread points on the Code Wise robot (a signed distance field).
// gcc -O3 -march=native -ffast-math tools/robot.c -lm -o /tmp/robot && /tmp/robot public/assets/robot.bin
// 12 bytes per point: int16 position x3 (/32767*2.4), int8 normal x3, int8 random, uint8 shade, uint8 light
// light: 0 body, 85 eyes, 170 cursor, 255 antenna and chest mark
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <stdint.h>
#include <string.h>
typedef struct{float x,y,z;}V;
#define F static inline float
static inline V v(float x,float y,float z){return (V){x,y,z};}
static inline V sub(V a,V b){return v(a.x-b.x,a.y-b.y,a.z-b.z);}
F dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
F len(V a){return sqrtf(dot(a,a));}
F cl(float x,float a,float b){return x<a?a:x>b?b:x;}
F ss(float a,float b,float x){x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x);}
F mx(float a,float b){return a>b?a:b;}
F mn(float a,float b){return a<b?a:b;}
F un(float a,float b,float k){float h=cl(.5f+.5f*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h);}
F box(V p,V b,float r){V q=v(fabsf(p.x)-b.x+r,fabsf(p.y)-b.y+r,fabsf(p.z)-b.z+r);return len(v(mx(q.x,0),mx(q.y,0),mx(q.z,0)))+mn(mx(q.x,mx(q.y,q.z)),0)-r;}
F rr(float x,float y,float bx,float by,float r){x=fabsf(x)-bx+r;y=fabsf(y)-by+r;return hypotf(mx(x,0),mx(y,0))+mn(mx(x,y),0)-r;}
F cap(V p,V a,V b,float r){V pa=sub(p,a),ba=sub(b,a);float h=cl(dot(pa,ba)/dot(ba,ba),0,1);return len(v(pa.x-ba.x*h,pa.y-ba.y*h,pa.z-ba.z*h))-r;}
F cyl(float rad,float ax,float r,float h,float e){float a=rad-r+e,b=fabsf(ax)-h+e;return hypotf(mx(a,0),mx(b,0))+mn(mx(a,b),0)-e;}
F groove(float d,float w){return ss(w,w*.35f,fabsf(d));}
F seg(float x,float y,float ax,float ay,float bx,float by){float px=x-ax,py=y-ay,dx=bx-ax,dy=by-ay,h=cl((px*dx+py*dy)/(dx*dx+dy*dy),0,1);return hypotf(px-dx*h,py-dy*h);}
#define VY .17f
F visor(V p){return p.z>0?rr(p.x,p.y-VY,.505f,.315f,.235f):1;}
F eye(V p){return p.z>0?rr(fabsf(p.x)-.215f,p.y-.215f,.078f,.125f,.074f):1;}
F cursor(V p){return p.z>0?rr(p.x,p.y+.035f,.075f,.018f,.012f):1;}
F mark(V p){ // </> on the chest
  if(p.z<0)return 1;float y=p.y+1.235f,a=fabsf(p.x);
  return mn(mn(seg(a,y,.115f,.085f,.20f,0),seg(a,y,.115f,-.085f,.20f,0)),seg(p.x,y,-.035f,-.10f,.035f,.10f))-.018f;}
#define HS 1.12f  // head scale
#define UP .15f   // how far the body tucks up under the head
static float sdf(V q){
  V q0=q;q=v(q.x/HS,q.y/HS,q.z/HS);V p=v(fabsf(q.x),q.y,q.z);
  // head
  float wide=1+.07f*(p.y-.17f);
  float d=box(v(p.x/wide,p.y-.17f,p.z/wide),v(.655f,.525f,.56f),.40f);
  float vi=visor(p);
  d+=.050f*ss(.004f,-.028f,vi)-.024f*ss(.058f,.040f,vi)*ss(-.004f,.012f,vi);
  float side=(p.z<.42f||p.y>.55f)?1:0;
  d-=.020f*ss(.128f,.112f,p.x)*(p.y>.38f)*ss(.49f,.53f,p.y+mx(0,-p.z)*.2f);     // crown plate
  d+=.016f*groove(p.z+.02f,.013f)*ss(.12f,.15f,p.x)*side;                          // head seam
  if(p.z>0)d+=.028f*ss(.012f,.006f,rr(p.x,fabsf(p.y+.262f)-.0f,.10f,.010f,.010f)); // chin slot
  if(p.z<0)for(int i=0;i<4;i++)d+=.03f*ss(.008f,-.004f,rr(p.x,p.y-.02f-i*.085f,.24f,.016f,.016f)); // vents behind
  // ear dials
  V e=sub(p,v(.665f,.17f,-.02f));float er=hypotf(e.y,e.z);
  float ear=cyl(er,e.x,.245f,.095f,.035f)+.018f*groove(er-.175f,.014f)*(e.x>0);
  ear=mn(ear,cyl(er,e.x-.085f,.105f,.045f,.022f));
  float an=atan2f(e.y,e.z);ear+=.010f*ss(.2f,.8f,cosf(an*28))*ss(.225f,.24f,er);
  d=un(d,ear,.018f);
  if(q.x>0){d=mn(d,un(cap(q,v(.70f,.36f,-.02f),v(.735f,.90f,-.10f),.017f),cap(q,v(.70f,.34f,-.02f),v(.705f,.46f,-.03f),.036f),.03f));d=mn(d,len(sub(q,v(.737f,.945f,-.106f)))-.052f);}
  d*=HS;
  // neck
  q=v(q0.x,q0.y-UP,q0.z);p=v(fabsf(q.x),q.y,q.z);
  float nr=hypotf(p.x,p.z+.03f);
  float b=cyl(nr,p.y+.56f,.255f,.26f,.02f)+.020f*(.5f+.5f*cosf(p.y*62));
  b=mn(b,cap(p,v(.235f,-.36f,.17f),v(.33f,-.80f,.20f),.030f));b=mn(b,cap(p,v(.235f,-.58f,.17f+.015f),v(.33f,-.80f,.20f),.046f));
  float ct=hypotf(hypotf(p.x,p.z+.03f)-.405f,(p.y+.80f))-.082f;ct+=.010f*groove(p.y+.80f,.014f);b=mn(b,ct);
  // chest and shoulders
  float drop=.24f*p.x*p.x;
  float c=box(v(p.x,p.y+1.40f+drop*.5f,p.z+.03f),v(.79f,.56f,.44f),.36f);
  float pl=rr(p.x,p.y+1.24f,.40f,.235f,.10f);
  if(p.z>0){c-=.026f*ss(.012f,-.012f,pl);c+=.012f*groove(pl+.045f,.010f);c+=.020f*ss(.010f,-.006f,mark(q));}
  c+=.016f*groove(p.x-.55f,.012f);
  V s=sub(p,v(.86f,-1.16f,-.03f));float sh=len(v(s.x/1.0f,s.y/1.08f,s.z/1.05f))-.315f;
  float ring=s.x*.80f+s.y*.60f;sh+=.016f*groove(ring-.13f,.013f)+.016f*groove(ring-.19f,.010f);
  c=mn(un(c,1e3f,.01f),sh);
  c=mn(c,cap(p,v(.93f,-1.36f,-.03f),v(.98f,-2.0f,-.03f),.185f)+.014f*ss(-.2f,.6f,cosf(p.y*40)));
  return mn(d,mn(b,c));
}
static V grad(V p){float h=.0025f;V g=v(sdf(v(p.x+h,p.y,p.z))-sdf(v(p.x-h,p.y,p.z)),sdf(v(p.x,p.y+h,p.z))-sdf(v(p.x,p.y-h,p.z)),sdf(v(p.x,p.y,p.z+h))-sdf(v(p.x,p.y,p.z-h)));float l=len(g)+1e-9f;return v(g.x/l,g.y/l,g.z/l);}
static uint64_t S=88172645463325252ull;static float rnd(){S^=S<<13;S^=S>>7;S^=S<<17;return (S>>40)/16777216.f;}
#define G 100
#define MAX 80000
static int cell[G][G][G];
int main(int c,char**a){
  V*P=malloc(MAX*12),*N=malloc(MAX*12);int*nx=malloc(MAX*4),n=0;char*glass=calloc(MAX,1);memset(cell,-1,sizeof cell);
  // coarse map of cells the surface passes through, so candidates are not wasted on empty space
  enum{C=90};static V near[C*C*C];int nn=0;float w=3.1f/C;
  for(int i=0;i<C;i++)for(int j=0;j<C;j++)for(int k=0;k<C;k++){V p=v(-1.5f+(i+.5f)*w,-1.9f+(j+.5f)*w,-1.5f+(k+.5f)*w);if(p.y<1.2f&&fabsf(sdf(p))<w*1.1f)near[nn++]=p;}
  for(long t=0;t<9000000&&n<MAX;t++){
    V p=near[(int)(rnd()*nn)];p.x+=(rnd()-.5f)*w;p.y+=(rnd()-.5f)*w;p.z+=(rnd()-.5f)*w;
    float d=sdf(p);if(fabsf(d)>.03f)continue;V g;for(int k=0;k<4;k++){g=grad(p);d=sdf(p);p=v(p.x-g.x*d*.9f,p.y-g.y*d*.9f,p.z-g.z*d*.9f);}
    if(fabsf(sdf(p))>.0015f)continue;
    V h=v(p.x/HS,p.y/HS,p.z/HS),b0=v(p.x,p.y-UP,p.z);float m=.0128f;if(visor(h)<.06f&&p.z>0)m=.0112f;if(mn(eye(h),cursor(h))<.01f)m=.0088f;if(mark(b0)<.02f&&p.y<-.9f&&p.z>0)m=.0088f;if(p.z<-.2f)m*=1.25f;
    float fall=ss(-1.05f,-1.72f,p.y+.12f*p.x*p.x+.10f*sinf(p.x*7)*sinf(p.z*9+p.x*3));m*=1+4.5f*fall*fall; // the lower edge thins out into dust
    if(m>.03f)m=.03f;if(rnd()<fall*fall*.9f&&rnd()<.9995f)continue;
    int x=(p.x+1.5f)/3*G,y=(p.y+1.9f)/3.2f*G,z=(p.z+1.5f)/3*G;if(x<1||y<1||z<1||x>G-2||y>G-2||z>G-2)continue;
    int ok=1;for(int i=-1;i<2&&ok;i++)for(int j=-1;j<2&&ok;j++)for(int k=-1;k<2&&ok;k++)for(int b=cell[x+i][y+j][z+k];b>=0;b=nx[b]){V e=sub(P[b],p);if(dot(e,e)<m*m){ok=0;break;}}
    if(!ok)continue;P[n]=p;N[n]=grad(p);nx[n]=cell[x][y][z];cell[x][y][z]=n++;
  }
  // glass behind the eyes and mouth too, so nothing is missing when they move
  for(int i=0,m=n;i<m&&n<MAX;i++){V h=v(P[i].x/HS,P[i].y/HS,P[i].z/HS);if(h.z>.3f&&mn(eye(h),cursor(h))<0&&rnd()<.62f){P[n]=P[i];N[n]=N[i];glass[n++]=1;}}
  for(int i=n-1;i>0;i--){int j=rnd()*(i+1);char t=glass[i];glass[i]=glass[j];glass[j]=t;V q=P[i];P[i]=P[j];P[j]=q;q=N[i];N[i]=N[j];N[j]=q;}
  FILE*f=fopen(a[1],"wb");
  for(int i=0;i<n;i++){V p=P[i],m=N[i];
    float o=0;for(int k=0;k<48;k++){ // soft shadow: walk 48 directions and see how open each one is
      float u=1-2*(k+.5f)/48,r=sqrtf(1-u*u),h=k*2.39996f;V l=v(cosf(h)*r+m.x*1.05f,u+m.y*1.05f,sinf(h)*r+m.z*1.05f);float q=len(l)+1e-6f;l=v(l.x/q,l.y/q,l.z/q);
      float t=.02f,open=1;for(int s=0;s<14&&t<.9f;s++){float d=sdf(v(p.x+l.x*t,p.y+l.y*t,p.z+l.z*t));open=mn(open,cl(6*d/t,0,1));if(open<.02f)break;t+=cl(d,.02f,.15f);}o+=open/48;}
    float sh=.12f+.88f*powf(o,1.1f);int light=0;V h=v(p.x/HS,p.y/HS,p.z/HS),b0=v(p.x,p.y-UP,p.z);float vi=visor(h);
    if(vi<-.012f&&p.z>.3f){sh*=.17f;float g=h.x+h.y*.55f;sh+=.13f*ss(.36f,.375f,g)*ss(.47f,.455f,g)+.10f*ss(.495f,.505f,g)*ss(.535f,.525f,g);}
    if(glass[i]){}else if(eye(h)<0&&p.z>.3f){light=85;sh=1;}else if(cursor(h)<0&&p.z>.3f){light=170;sh=1;}
    else if((mark(b0)<0&&p.y<-.9f&&p.z>0)||len(sub(h,v(.737f,.945f,-.106f)))<.0535f){light=255;sh=1;}
    int16_t q[3]={p.x/2.4f*32767,p.y/2.4f*32767,p.z/2.4f*32767};int8_t e[4]={m.x*127,m.y*127,m.z*127,(int8_t)(rnd()*254-127)};uint8_t b[2]={cl(sh,0,1)*255,light};
    fwrite(q,2,3,f);fwrite(e,1,4,f);fwrite(b,1,2,f);}
  fclose(f);printf("%d points\n",n);
}
