// Generates public/assets/bust.bin: evenly spread points on a sculpted head (signed distance field).
// gcc -O3 -ffast-math tools/bust.c -lm -o /tmp/bust && /tmp/bust public/assets/bust.bin
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <stdint.h>
typedef struct{float x,y,z;}V;
static V v(float x,float y,float z){V a={x,y,z};return a;}
static V sub(V a,V b){return v(a.x-b.x,a.y-b.y,a.z-b.z);}
static float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static float len(V a){return sqrtf(dot(a,a));}
static float cl(float x,float a,float b){return x<a?a:x>b?b:x;}
static float el(V p,V c,V r){p=sub(p,c);float a=len(v(p.x/r.x,p.y/r.y,p.z/r.z)),b=len(v(p.x/r.x/r.x,p.y/r.y/r.y,p.z/r.z/r.z));return a*(a-1)/(b+1e-6f);}
static float cap(V p,V a,V b,float r1,float r2){V pa=sub(p,a),ba=sub(b,a);float h=cl(dot(pa,ba)/dot(ba,ba),0,1);return len(v(pa.x-ba.x*h,pa.y-ba.y*h,pa.z-ba.z*h))-(r1+(r2-r1)*h);}
static float un(float a,float b,float k){float h=cl(.5f+.5f*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h);}
static float cut(float a,float b,float k){return -un(-a,b,k);}
static float ss(float a,float b,float x){x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x);}
static float sdf(V q){
  V p=v(fabsf(q.x),q.y,q.z);
  float d=el(p,v(0,.38f,-.12f),v(.62f,.66f,.76f));
  d=un(d,el(p,v(0,-.12f,.16f),v(.47f,.68f,.50f)),.16f);
  d=un(d,cap(p,v(.36f,-.38f,.02f),v(.10f,-.68f,.44f),.10f,.11f),.16f);     // jaw
  d=un(d,el(p,v(0,-.69f,.48f),v(.15f,.12f,.13f)),.14f);                    // chin
  d=un(d,el(p,v(.30f,-.05f,.42f),v(.17f,.13f,.15f)),.20f);                 // cheekbone
  d=un(d,cap(p,v(.04f,.235f,.665f),v(.33f,.25f,.52f),.055f,.04f),.07f);    // brow
  d=cut(d,el(p,v(.20f,.10f,.74f),v(.13f,.085f,.13f)),.07f);                // eye socket
  d=un(d,el(p,v(.195f,.095f,.555f),v(.095f,.07f,.085f)),.02f);             // eye
  d=un(d,cap(p,v(.10f,.125f,.635f),v(.29f,.11f,.565f),.022f,.02f),.02f);   // upper lid
  d=un(d,cap(p,v(0,.24f,.635f),v(0,-.09f,.775f),.055f,.082f),.09f);          // nose
  d=un(d,el(p,v(.085f,-.125f,.69f),v(.052f,.05f,.08f)),.045f);             // nostril wing
  d=un(d,el(p,v(0,-.34f,.62f),v(.18f,.042f,.065f)),.05f);                // lips
  d=un(d,el(p,v(0,-.43f,.61f),v(.14f,.052f,.07f)),.05f);
  d=cut(d,cap(p,v(0,-.387f,.70f),v(.17f,-.38f,.62f),.013f,.01f),.02f);
  d=cut(d,el(p,v(0,-.54f,.70f),v(.12f,.035f,.07f)),.06f);
  float e=el(p,v(.60f,.06f,-.08f),v(.055f,.19f,.12f));                     // ear
  e=cut(e,el(p,v(.68f,.08f,-.05f),v(.06f,.12f,.065f)),.03f);
  d=un(d,e,.04f);
  // hair: carved curls over the skull above a hairline
  float line=.62f-.62f*ss(.30f,-.30f,p.z)*1.0f-.18f*ss(.34f,.56f,p.x)*ss(-.2f,.3f,p.z);
  if(p.z<-.25f) line-=.35f*ss(-.25f,-.6f,p.z);
  line+=.045f*sinf(q.x*13+1)+.03f*sinf(q.x*29);
  float hr=ss(line-.03f,line+.05f,p.y)*ss(-.62f,-.5f,p.y);
  if(p.z<.02f&&p.z>-.22f&&p.y<.27f) hr*=1-ss(.50f,.56f,p.x);
  float c=sinf(q.x*15+2.2f*sinf(q.y*7+q.z*3))*sinf(q.y*14+2*sinf(q.z*8))*sinf(q.z*15+2*sinf(q.x*7+1));
  d-=hr*(.06f+.055f*c);
  p.y-=.18f;
  float b=cap(p,v(0,-.45f,-.16f),v(0,-1.35f,-.22f),.30f,.34f);             // neck
  b=un(b,cap(p,v(.33f,-.25f,-.12f),v(.06f,-1.28f,.10f),.05f,.055f),.08f);
  b=un(b,el(p,v(0,-1.78f,-.22f),v(1.12f,.52f,.46f)),.22f);                  // shoulders
  b=un(b,cap(p,v(.10f,-1.33f,.12f),v(.52f,-1.42f,.10f),.04f,.03f),.09f); // collarbone
  b=cut(b,p.y+1.86f,.03f);
  // the shoulders end in a curved sculptor's cut
  b=cut(b,-(el(p,v(0,-1.15f,-.2f),v(1.0f,.95f,1.2f))),.03f);
  return un(d,b,.10f);
}
static float rnd(){return rand()/(float)RAND_MAX;}
#define G 96
static int head[G][G][G],*nx;
int main(int c,char**a){
  int max=42000,n=0;float md=.0142f,S=2.4f;V*P=malloc(max*sizeof(V)),*N=malloc(max*sizeof(V));nx=malloc(max*4);
  for(int i=0;i<G*G*G;i++)((int*)head)[i]=-1;srand(7);
  for(long t=0;t<22000000&&n<max;t++){
    V p=v(rnd()*2.4f-1.2f,rnd()*3.2f-2.05f,rnd()*2.0f-1.05f);float d=sdf(p);if(fabsf(d)>.012f)continue;V g;
    for(int k=0;k<3;k++){float h=.004f;d=sdf(p);g=v(sdf(v(p.x+h,p.y,p.z))-sdf(v(p.x-h,p.y,p.z)),sdf(v(p.x,p.y+h,p.z))-sdf(v(p.x,p.y-h,p.z)),sdf(v(p.x,p.y,p.z+h))-sdf(v(p.x,p.y,p.z-h)));float l=len(g)+1e-9f;g=v(g.x/l,g.y/l,g.z/l);p=v(p.x-g.x*d*.8f,p.y-g.y*d*.8f,p.z-g.z*d*.8f);}
    if(fabsf(sdf(p))>.002f||(p.y<.3f&&p.y>-.2f&&fabsf(p.x)>.67f))continue;
    float m=(p.z>.25f&&p.y>-.85f&&p.y<.6f)?md*.72f:md*1.12f;
    int gx=(p.x+1.4f)/2.8f*G,gy=(p.y+2.2f)/3.4f*G,gz=(p.z+1.3f)/2.6f*G,ok=gx>0&&gy>0&&gz>0&&gx<G-1&&gy<G-1&&gz<G-1;
    for(int i=-1;i<2&&ok;i++)for(int j=-1;j<2&&ok;j++)for(int k=-1;k<2&&ok;k++)for(int q=head[gx+i][gy+j][gz+k];q>=0;q=nx[q])if(len(sub(P[q],p))<m){ok=0;break;}
    if(!ok)continue;P[n]=p;N[n]=g;nx[n]=head[gx][gy][gz];head[gx][gy][gz]=n++;
  }
  FILE*f=fopen(a[1],"wb");
  for(int i=n-1;i>0;i--){int j=rand()%(i+1);V t=P[i];P[i]=P[j];P[j]=t;t=N[i];N[i]=N[j];N[j]=t;}
  for(int i=0;i<n;i++){int16_t s[3]={P[i].x/S*32767,P[i].y/S*32767,P[i].z/S*32767};int8_t m[4]={N[i].x*127,N[i].y*127,N[i].z*127,(int8_t)(rand()%255-127)};fwrite(s,2,3,f);fwrite(m,1,4,f);}
  // 10 bytes per point: int16 position /32767*2.4, int8 normal, int8 random seed
  fclose(f);printf("%d points\n",n);
}
