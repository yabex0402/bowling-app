/* analyze.js の重い計算だけを速くする部品（WebAssembly）。同じ計算が analyze.js にもあり、使えない端末ではそちらが動く
   作り方：clang --target=wasm32 -O3 -msimd128 -nostdlib -Wl,--no-entry -Wl,--export-dynamic -Wl,--initial-memory=33554432 -Wl,-z,stack-size=65536 -o calc.wasm calc.c */
#include <wasm_simd128.h>
typedef unsigned char u8;
void*memcpy(void*d,const void*s,unsigned long n){u8*a=d;const u8*b=s;while(n--)*a++=*b++;return d;}
#define EX __attribute__((visibility("default")))
extern u8 __heap_base;
EX int base(void){return (int)&__heap_base;}
static inline double cl(double v,double a,double b){return v<a?a:v>b?b:v;}
/* 色 → 明るさと色味 */
EX void conv(const u8*q,int w,int h,u8*Y,u8*C){
  int n=w*h;for(int i=0;i<n;i++)Y[i]=(q[i*4]*77+q[i*4+1]*150+q[i*4+2]*29)>>8;
  int cw=w>>1,ch=h>>1,k=0;for(int y=0;y<ch;y++)for(int x=0;x<cw;x++,k+=2){const u8*a=q+(y*2*w+x*2)*4,*b=a+w*4;int r=a[0]+a[4]+b[0]+b[4],g=a[1]+a[5]+b[1]+b[5],l=a[2]+a[6]+b[2]+b[6],yy=(r*77+g*150+l*29)>>8;
    C[k]=(u8)(int)cl(128+(l-yy)*.141,0,255);C[k+1]=(u8)(int)cl(128+(r-yy)*.178,0,255);}
}
/* n枚の、画素ごとの真ん中の値（元と同じく n/2 番目） */
EX void med(u8*S,int n,int len,u8*o){
  for(int p=0;p<len;p+=16){v128_t v[32];for(int k=0;k<n;k++)v[k]=wasm_v128_load(S+k*len+p);
    /* 必要な所（真ん中）まで、小さい順に並べる */
    int m=n>>1;for(int i=0;i<=m;i++)for(int j=n-1;j>i;j--){v128_t a=v[j-1],b=v[j];v[j-1]=wasm_u8x16_min(a,b);v[j]=wasm_u8x16_max(a,b);}
    int left=len-p;if(left>=16)wasm_v128_store(o+p,v[m]);else{u8 t[16];wasm_v128_store(t,v[m]);for(int i=0;i<left;i++)o[p+i]=t[i];}}
}
/* 背景との差と明るさの、足し込み表 */
EX void diff(int w,int h,const u8*Y,const u8*C,const u8*yl,const u8*yh,const u8*cL,const u8*cH,const u8*T,const float*G,double*I,double*L){
  int cw=w>>1,ch=h>>1,W1=w+1;for(int i=0;i<W1;i++)I[i]=L[i]=0;
  for(int y=0;y<h;y++){double a=0,b=0;int cy=((y>>1)<ch-1?(y>>1):ch-1)*cw;I[(y+1)*W1]=L[(y+1)*W1]=0;
    for(int x=0;x<w;x++){int p=y*w+x,v=Y[p],cx=(x>>1)<cw-1?(x>>1):cw-1,q=(cy+cx)*2,lo=T[yl[p]],hi=T[yh[p]];double g=G[yh[p]],d=1.5*(v>hi?v-hi:v<lo?lo-v:0);
      for(int k=0;k<2;k++){double u=C[q+k],a0=(cL[q+k]-128)*g+128,a1=(cH[q+k]-128)*g+128;d+=1.5*(u>a1?u-a1:u<a0?a0-u:0);}
      a+=d>36?1:d/36;b+=v;int o=(y+1)*W1+x+1;I[o]=I[o-W1]+a;L[o]=L[o-W1]+b;}}
}
static inline double rnd(double x){return __builtin_floor(x+.5);}
static int GW,GH;
static inline double box(const double*S,double x0,double y0,double x1,double y1){
  int a=(int)cl(rnd(x0),0,GW-1),b=(int)cl(rnd(x1),a+1,GW),c=(int)cl(rnd(y0),0,GH-1),d=(int)cl(rnd(y1),c+1,GH),W1=GW+1;
  return(S[d*W1+b]-S[c*W1+b]-S[d*W1+a]+S[c*W1+a])/((double)(b-a)*(d-c));}
static inline double mx(double a,double b){return a>b?a:b;}
/* 丸いものをさがす。P＝{fl,fr,bl,br の x,y, farW, nearY} */
EX int scan(int w,int h,const double*I,const double*L,const double*P,double*O,int cap){
  GW=w;GH=h;int n=0;double y0=P[5]<P[7]?P[5]:P[7];
  for(double y=y0-P[8]*.03;y<P[9];){double a=P[0]+(P[4]-P[0])*(y-P[1])/(P[5]-P[1]),b=P[2]+(P[6]-P[2])*(y-P[3])/(P[7]-P[3]),r=.1024*(b-a),st=mx(1,r/7),e=w-3<b?w-3:b;
    for(double x=mx(2,a);x<=e;x+=st){double c=y-r,q=r*.68;
      double inn=(box(I,x-q,c-q,x+q,c+q)*2+box(I,x-r*.93,c-r*.33,x+r*.93,c+r*.33)+box(I,x-r*.33,c-r*.93,x+r*.33,c+r*.93))/4;if(inn<.22)continue;
      double ring=mx(mx(box(I,x-r*1.55,c-r*.5,x-r*1.13,c+r*.4),box(I,x+r*1.13,c-r*.5,x+r*1.55,c+r*.4)),box(I,x-r*.45,c-r*1.55,x+r*.45,c-r*1.13));
      double dk=(box(L,x-r*.5,y+r*.05,x+r*.5,y+r*.4)-box(L,x-q,c-q,x+q,c+q))/255,s=inn-ring+.8*cl(dk,-.25,.6);
      if(s>.2){if(n>=cap)return n;O[n*4]=x;O[n*4+1]=y;O[n*4+2]=r;O[n*4+3]=s;n++;}}
    y+=mx(1,r/9);}
  return n;}
/* ほどいたコマ（YUV）から、向きを直して w×h の RGBA を作る。1画素につき4か所の平均。cs＝1画素おき（NV12は2） */
EX void yuv(const u8*Y,int sy,const u8*U,const u8*V,int sc,int cs,int fw,int fh,int rot,int full,int w,int h,u8*o){
  int up=rot%180?fh:fw,vp=rot%180?fw:fh;float kx=(float)up/w,ky=(float)vp/h;
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){int a=0,b=0,c=0;for(int k=0;k<4;k++){int i=(int)((x+.25f+.5f*(k&1))*kx),j=(int)((y+.25f+.5f*(k>>1))*ky),X,Z;if(rot==0){X=i;Z=j;}else if(rot==90){X=j;Z=fh-1-i;}else if(rot==180){X=fw-1-i;Z=fh-1-j;}else{X=fw-1-j;Z=i;}
      a+=Y[Z*sy+X];int q=(Z>>1)*sc+(X>>1)*cs;b+=U[q];c+=V[q];}
    float l=full?a*.25f:(a*.25f-16)*1.1644f,u=(b*.25f-128)*(full?1.f:1.1384f),v=(c*.25f-128)*(full?1.f:1.1384f),R=l+1.5748f*v,G=l-.1873f*u-.4681f*v,B=l+1.8556f*u;
    o[0]=R<0?0:R>255?255:(u8)R;o[1]=G<0?0:G>255?255:(u8)G;o[2]=B<0?0:B>255?255:(u8)B;o[3]=255;o+=4;}
}
