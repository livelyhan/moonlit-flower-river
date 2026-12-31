// 所有着色器。世界坐标: x 右, y 上, 沿河向前为 -z。
export const COMMON = /* glsl */`
uniform float uT; uniform vec3 uMoon; uniform float uClip; uniform sampler2D tNoise;
float caveAt(float ry){ return max(1.-smoothstep(13.,21.,ry), smoothstep(131.,137.,ry)*(1.-smoothstep(157.,164.,ry))); }
vec3 skyBase(vec3 d){
  float m=max(dot(normalize(d*vec3(1.,.55,1.)),normalize(uMoon*vec3(1.,.55,1.))),0.); float h=clamp(d.y,0.,1.);
  vec3 c=mix(vec3(.47,.55,.80),vec3(.13,.19,.40),smoothstep(0.,.62,h));
  c=mix(c*vec3(.26,.32,.50),c,.12+.88*pow(m,2.6)); return c; }
vec3 fog(vec3 c, vec3 wp){
  vec3 v=wp-cameraPosition; float d=length(v); v/=d; float cv=caveAt(-wp.z);
  float n=texture2D(tNoise,wp.xz*.022+vec2(uT*.006,uT*.004)).r;
  float a=1.-exp(-max(d-6.,0.)*.0125); a+= (1.-exp(-d*.05))*exp(-max(wp.y,0.)*.55)*(.12+.5*n*n); a=min(a,.94)*(1.-.93*cv);
  return mix(c,skyBase(vec3(v.x,abs(v.y)*.6+.02,v.z))*(.72+.35*n),a); }
`;
export const ROCK = {
 vs:/* glsl */`
 attribute vec3 color; varying vec3 vP,vN,vL;
 void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vL=color; gl_Position=projectionMatrix*viewMatrix*w; }`,
 fs:/* glsl */`
 varying vec3 vP,vN,vL; uniform sampler2D tRN,tRM;
 vec3 tri(sampler2D t,vec3 p,vec3 w){ return texture2D(t,p.zy).rgb*w.x+texture2D(t,p.xz).rgb*w.y+texture2D(t,p.xy).rgb*w.z; }
 vec3 triN(vec3 p,vec3 n,vec3 w,float s){
   vec2 a=texture2D(tRN,p.zy).xy*2.-1.,b=texture2D(tRN,p.xz).xy*2.-1.,c=texture2D(tRN,p.xy).xy*2.-1.;
   return vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z; }
 void main(){
  if(uClip>.5&&vP.y<-.03) discard;
  vec3 n=normalize(vN); vec3 w=pow(abs(n),vec3(5.)); w/=w.x+w.y+w.z;
  float dist=length(vP-cameraPosition); vec3 V=(cameraPosition-vP)/dist;
  vec3 p1=vP*.27,p2=vP*.93+.37; float near=1.-smoothstep(6.,26.,dist);
  vec3 a1=tri(tRN,p1,w),a2=tri(tRN,p2,w); vec3 m=tri(tRM,vP*.11,w),m2=tri(tRM,vP*.6,w);
  vec3 N=normalize(n+triN(p1,n,w,1.)*1.05+triN(p2,n,w,1.)*(.25+.45*near));
  float h=a1.z*.65+a2.z*.35; float ao=pow(vL.b,1.25)*smoothstep(.02,.62,h)*1.05; float sun=vL.r, fil=vL.g*vL.g*1.6; fil=fil/(1.+fil*.75);
  // 群青岩体 + 紫褐矿脉 + 银白棱线
  vec3 alb=mix(vec3(.022,.048,.115),vec3(.150,.265,.46),smoothstep(.25,.85,h*.75+m.x*.38));
  float vein=smoothstep(.50,.80,m.y*.6+m2.x*.25+h*.25); alb=mix(alb,vec3(.40,.335,.385),vein*.60);
  float edge=smoothstep(.66,.97,h)*(.25+.75*m2.z); alb=mix(alb,vec3(.60,.62,.80),edge*.55);
  float moss=smoothstep(.25,.8,n.y)*smoothstep(.45,.75,m.z)*smoothstep(3.2,.2,vP.y); alb=mix(alb,vec3(.045,.16,.12),moss*.65);
  float wet=1.-smoothstep(.02,.42+.25*m.x,vP.y); alb*=1.-.55*wet;
  vec3 Lf=normalize(vec3(.42,.72,.62)); float nm=max(dot(N,uMoon),0.), nf=max(dot(N,Lf)*.72+.28,0.);
  vec3 moonC=vec3(1.00,1.05,1.32)*2.5, fillC=vec3(.86,.98,1.18)*2.75;
  vec3 c=alb*(moonC*sun*(nm*1.15+.10)+fillC*fil*nf*nf*1.5+vec3(.10,.15,.25)*.5)*ao;
  // 月窗洞口: 从窗外漫进来的银白色边光
  vec3 Lw=vec3(.6,5.6,-19.)-vP; float lw=length(Lw); Lw/=lw; float wk=step(vP.z,0.)*step(-19.5,vP.z)*smoothstep(15.,3.5,lw);
  c+=mix(alb*2.2,vec3(.62,.55,.62),.25+.6*vein)*wk*pow(max(dot(N,Lw)*.85+.15,0.),1.6)*(.35+1.1*smoothstep(.35,.8,h))*vL.b*1.25;
  float gl=mix(26.,90.,wet); vec3 H1=normalize(V+uMoon),H2=normalize(V+Lf); float sp=.16+.5*edge+.75*wet;
  c+=moonC*sun*pow(max(dot(N,H1),0.),gl)*sp*ao*.55+fillC*fil*pow(max(dot(N,H2),0.),gl)*sp*ao*.26;
  float fr=pow(1.-max(dot(N,V),0.),4.); c+=vec3(.36,.45,.70)*fr*ao*(fil*.45+sun*.6);
  gl_FragColor=vec4(fog(c,vP),1.);
 }`};
export const FLORA = {
 vs:/* glsl */`
 attribute vec2 uv1; attribute vec4 aI; attribute vec3 color; uniform float uPx; uniform vec3 uEye;
 varying vec3 vP,vN,vAO; varying vec2 vU; varying float vPart,vPal,vSeed,vFx; varying vec2 vLf;
 void main(){
  float part=floor(uv1.x*16.+.5), fx=max(1.-uv1.y,0.); vU=vec2(uv.x,1.-uv.y); vPart=part; vPal=aI.x; vSeed=aI.y; vFx=fx; vAO=color; vLf=vec2(cos(uv.x*6.28318),sin(uv.x*6.28318))*(1.-uv.y);
  mat4 M=modelMatrix*instanceMatrix; vec3 o=M[3].xyz; float sc=length(M[0].xyz); vec3 p=position;
  if(part==2.){ float d=length((M*vec4(p,1.)).xyz-cameraPosition); p+=normal*max(0.,d*uPx*.46/sc-.0042); }
  vec4 w=M*vec4(p,1.); vec3 n=normalize(mat3(M)*normal);
  // 风: 整株缓摆 + 阵风 + 花丝细颤
  float t=uT, s=aI.y*6.283; float gust=texture2D(tNoise,o.xz*.018-vec2(t*.021,t*.009)).r; float A=fx*(.045+.17*gust)*(part==7.?.55:1.)*sc;
  w.x+=A*(sin(t*.85+s+o.x*.4)+.35*sin(t*2.1+s*2.)); w.z+=A*.7*cos(t*.68+s*1.7);
  w.y-=A*.12*(1.+sin(t*.85+s));
  if(part==1.) w.xyz+=vec3(sin(t*1.3+p.x*5.+s),sin(t*1.5+p.z*5.+s*2.),cos(t*1.2+p.y*5.))*.013*vU.y*vU.y*sc;
  if(part==2.||part==3.){ float k=max(fx-1.,0.); w.xyz+=vec3(sin(t*1.9+p.x*7.+s),.8*sin(t*1.5+p.z*6.+s),cos(t*1.7+p.y*8.))*.030*k*sc*(.5+gust); }
  if(part==7.) w.y+=sin(t*1.1+s+vU.x*12.566)*.008*vU.y*sc;
  if(fx<.01) w.y+=sin(t*.9+s+o.x)*.008;
  // 靠近时花茎向两侧让开
  vec2 q=o.xz-uEye.xz; float l=length(q)+1e-3; w.xz+=q/l*fx*.55*sc*exp(-l*l*.9);
  vP=w.xyz; vN=n; gl_Position=projectionMatrix*viewMatrix*w;
 }`,
 fs:/* glsl */`
 varying vec3 vP,vN,vAO; varying vec2 vU; varying float vPart,vPal,vSeed,vFx; varying vec2 vLf; uniform float uGhost;
 vec3 pick(vec3 a,vec3 b,vec3 c,vec3 d,vec3 e){ return vPal<.5?a:vPal<1.5?b:vPal<2.5?c:vPal<3.5?d:e; }
 vec3 film(float x){ return .5+.5*cos(6.28318*(x+vec3(0.,.36,.62))); }              // 薄膜虹彩
 float line(float x,float w){ float f=fwidth(x)*1.2; float d=abs(fract(x-.5)-.5); return (1.-smoothstep(w,w+f,d))*clamp(1.4-f*3.,0.,1.); }
 void main(){
  if(uClip>.5&&vP.y<.0) discard;
  float part=floor(vPart+.5); vec3 N=normalize(vN); bool fr=gl_FrontFacing; if(!fr) N=-N; float ao=fr?vAO.r:vAO.g, topV=vAO.b;
  float dist=length(vP-cameraPosition); vec3 V=(cameraPosition-vP)/dist; float t=vU.y,u=vU.x,x=u*2.-1.,ndv=abs(dot(N,V));
  float cv=caveAt(-vP.z), ms=mix(1.,.42,cv); vec3 Lf=normalize(vec3(-.34,.66,.66)), Lb=normalize(vec3(.75,.05,.55));
  vec3 moonC=vec3(.92,1.,1.24); float nf=dot(N,Lf), nm=dot(N,uMoon), nb=dot(N,Lb); vec3 H=normalize(V+Lf),Hm=normalize(V+uMoon); vec3 c;
  if(part==1.){
    // —— 花瓣: 珠白瓷质, 珊瑚橙从花心沿中脉晕开, 阴影偏丁香紫 ——
    vec3 core=pick(vec3(1.,.36,.13),vec3(.34,.36,.88),vec3(.86,.44,.66),vec3(.92,.12,.24),vec3(.08,.28,.80));
    vec3 blush=pick(vec3(1.,.66,.54),vec3(.60,.63,.98),vec3(.97,.74,.88),vec3(1.,.46,.58),vec3(.45,.68,1.));
    vec3 pearl=pick(vec3(.985,.93,.925),vec3(.86,.89,1.),vec3(.97,.94,1.),vec3(1.,.80,.86),vec3(.82,.92,1.));
    vec3 shade=pick(vec3(.58,.58,.84),vec3(.42,.45,.84),vec3(.60,.50,.80),vec3(.60,.20,.50),vec3(.18,.32,.74));
    float nz=texture2D(tNoise,vec2(u*.16+vSeed*3.,t*.35+vSeed*7.+vP.y*.05)).r-.5;
    float mid=exp(-x*x*5.5), run=1.-smoothstep(.08,.74,t+nz*.22); 
    float k=clamp(run*(.42+.72*mid)+.30*mid*(1.-smoothstep(.45,.95,t)),0.,1.); float tip=smoothstep(.86,1.,t);
    vec3 a=mix(pearl,blush,smoothstep(.02,.50,k)); a=mix(a,core,smoothstep(.40,.98,k)*.95); a=mix(a,mix(blush,core,.35),tip*.72);
    a=mix(a,pearl*1.03,smoothstep(.66,1.,abs(x))*.55*(1.-tip));                      // 亮边
    a*=1.-.07*(line(u*9.,.10))*(1.-abs(x))*(1.-smoothstep(3.,9.,dist));                                 // 极淡的脉纹
    float key=smoothstep(-.55,.95,nf), form=key*mix(.45,1.,topV); float occ=smoothstep(.10,.88,ao);
    vec3 lit=mix(shade*.98,vec3(.955,.94,.95),smoothstep(.10,1.02,form)); lit=mix(lit,lit*vec3(1.,.80,.76),k*.35);   // 暗部紫, 橙区保暖
    c=a*lit; c*=mix(mix(vec3(.56,.46,.70),vec3(.95,.54,.44),k),vec3(1.),occ);                            // 花瓣间遮蔽, 带反弹色
    c+=a*vec3(1.,.70,.58)*pow(max(dot(-V,uMoon),0.),2.)*max(-nf*.35+.65,0.)*.20*ms*(.4+.6*occ);         // 背光透射
    c+=vec3(.42,.55,.95)*pow(max(nb,0.),2.)*.14*occ;                                                    // 冷色侧补光
    c+=vec3(1.,.98,1.)*(pow(max(dot(N,H),0.),14.)*.10+pow(max(dot(N,H),0.),70.)*.26)*occ;
    c+=mix(vec3(.72,.84,1.1),film(ndv*1.1+t*.6+vSeed),.45)*pow(1.-ndv,2.6)*.24*occ;
  } else if(part==7.){
    // —— 荷叶: 大面积柔和渐变 + 珠光虹彩 + 细亮边 ——
    vec2 q=vLf*.33+vSeed*vec2(7.3,3.1); float n1=texture2D(tNoise,q).r, n2=texture2D(tNoise,q*1.9+.4).g; bool pad=vFx<.01; float g=smoothstep(.18,.85,t*.55+n1*.62);
    vec3 a; if(vPal<.5){ a=mix(vec3(.30,.50,.27),vec3(.11,.38,.33),g); a=mix(a,vec3(.15,.25,.50),smoothstep(.42,.72,n2)*smoothstep(.30,1.,t)*(pad?.35:.75)); if(pad) a=mix(a,vec3(.48,.70,.44),.60*(1.-g*.55)); }
    else if(vPal<1.5){ a=mix(vec3(.09,.31,.43),vec3(.115,.225,.46),g); a=mix(a,vec3(.13,.15,.38),smoothstep(.45,.78,n2)*.7); a=mix(a,vec3(.13,.42,.38),smoothstep(.55,.80,n1)*(pad?.8:.45)); }
    else { a=mix(vec3(.62,.62,.42),vec3(.72,.56,.60),g); a=mix(a,vec3(.40,.50,.62),smoothstep(.5,.8,n2)*.6); }
    if(!fr) a=mix(a*vec3(.80,.92,1.),vec3(.10,.30,.48),.35);
    float far=1.-smoothstep(5.,16.,dist); float r1=line(u*22.,.018+.030*(1.-t))*smoothstep(.05,.18,t)*(1.-smoothstep(.72,.98,t)); float fork=line(u*44.+.5+.12*sin(t*9.),.030)*smoothstep(.50,.66,t)*(1.-smoothstep(.86,.99,t));
    a=mix(a,a*1.30+vec3(.02,.05,.045),(r1*.42+fork*.16)*far);
    float wr=(texture2D(tNoise,vec2(u*5.,t*.55+vSeed)).g-.5)*far; N=normalize(N+vec3(vLf.y,0.,vLf.x)*wr*.07); nf=dot(N,Lf); H=normalize(V+Lf);
    float key=smoothstep(-.35,1.,nf), occ=smoothstep(.05,.9,ao); 
    c=a*mix(vec3(.34,.42,.62),vec3(1.22,1.22,1.16),key)*mix(.42,1.,occ)*mix(.62,1.,topV);
    c+=a*vec3(.55,1.,.62)*max(-nf,0.)*.35+a*vec3(.6,.95,.8)*pow(max(dot(-V,uMoon),0.),2.)*.30*ms;          // 透光
    vec3 ir=film(ndv*.9+n1*.8+t*.35); float broad=pow(max(dot(N,H),0.),7.),sharp=pow(max(dot(N,H),0.),46.),mo=pow(max(dot(N,Hm),0.),30.);
    c+=mix(vec3(.42,.72,.86),ir*vec3(.95,.62,1.),.55)*broad*.20*occ+vec3(.84,.80,1.06)*sharp*.38*occ+moonC*mo*.34*ms;
    c+=mix(vec3(.30,.42,.95),ir*vec3(.9,.6,1.),.5)*pow(1.-ndv,2.6)*(.12+.34*smoothstep(.6,1.,t))*occ;      // 叶缘的粉紫光泽
    float rim=smoothstep(.972-.02*(1.-far),.995,t); c=mix(c,(vPal<.5?vec3(.62,.86,.50):vPal<1.5?vec3(.22,.66,.60):vec3(.86,.74,.66))*(.55+.55*key),rim*.70);
  } else {
    vec3 a=vec3(.5),tr=vec3(0.),sh=vec3(.42,.46,.74); float gloss=.2,em=0.;
    if(part==2.){ vec3 b=pick(vec3(1.,.60,.60),vec3(.46,.44,.92),vec3(.88,.70,.92),vec3(.95,.34,.52),vec3(.38,.62,1.)); a=mix(b,vec3(.90,.76,.95),smoothstep(.1,.9,t)); em=.10; sh=vec3(.62,.48,.78); }
    else if(part==3.){ a=vec3(.62,.93,.42); em=.12; gloss=.5; sh=vec3(.30,.62,.36); }
    else if(part==4.){ a=vec3(.34,.88,.34); em=.06; tr=a*.4; gloss=.45; sh=vec3(.18,.55,.42); }
    else if(part==0.){ a=mix(vec3(.24,.56,.53),vec3(.50,.76,.58),smoothstep(.0,.30,vFx)); tr=a*.25; gloss=.22; sh=vec3(.36,.52,.72); }
    else if(part==5.){
      if(vPal>2.5){ a=mix(vec3(.30,.66,.56),vec3(.98,.46,.68),smoothstep(.25,.95,t+(1.-abs(x))*.15)); a=mix(a,vec3(.45,.42,.85),smoothstep(.5,1.,abs(x))*.35); }
      else { vec3 b=vPal>1.5?vec3(.90,.22,.58):vPal>.5?vec3(.36,.32,.92):vec3(.36,.36,.94), e=vPal>1.5?vec3(1.,.62,.84):vec3(.97,.97,1.); a=mix(b,e,smoothstep(.05,.80,t+(1.-abs(x))*.10)); a=mix(a,b,smoothstep(.86,1.,t)*.35); }
      tr=a*.4; gloss=.30; em=.06; sh=vec3(.44,.44,.94); }
    else if(part==6.){ a=vec3(1.,.80,.48); em=.35; }
    else if(part==8.){ a=mix(vec3(.62,.34,.60),vec3(.93,.78,.90),t); if(vPal>.5) a*=vec3(.84,.86,1.08); em=.10; tr=a*.3; }
    else { a=mix(vec3(.10,.32,.16),vec3(.58,.80,.34),t*.65+vSeed*.3); if(vPal>.5) a*=vec3(.52,.74,1.05); tr=a*.5; em=.03; }
    float key=smoothstep(-.6,.95,nf), occ=smoothstep(.05,.9,ao);
    c=a*mix(sh,vec3(1.0),key)*(part==2.?1.12:1.)*mix(part==2.?vec3(.80,.72,.86):mix(vec3(.36,.36,.62),a,.3),vec3(1.),occ)*mix(.72,1.,topV)+a*em;
    c+=tr*(moonC*ms*pow(max(dot(-V,uMoon),0.),3.)*.5+max(-nf,0.)*.3); c+=gloss*(vec3(.9,.95,1.1)*pow(max(dot(N,H),0.),36.)*.6+moonC*ms*pow(max(dot(N,Hm),0.),50.)*.5)*occ;
    if(part!=2.) c+=vec3(.45,.55,.95)*pow(1.-ndv,3.5)*.14*occ;
  }
  c*=mix(.74,1.,smoothstep(0.,.8,vP.y+(part==7.||part==5.?.6:0.)));
  if(uGhost>.5) c*=1.12;
  gl_FragColor=vec4(fog(c,vP),1.);
 }`};
export const SKY = {
 vs:`varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*400.,1.); gl_Position=p.xyww; }`,
 fs:/* glsl */`
 varying vec3 vD; uniform sampler2D tMoon;
 float cl(vec2 p){ return texture2D(tNoise,p).r*.55+texture2D(tNoise,p*2.3+.3).r*.28+texture2D(tNoise,p*5.1+.7).g*.17; }
 void main(){
  vec3 d=normalize(vD); vec3 c=skyBase(d); float md=dot(d,uMoon);
  vec2 q=vec2(atan(d.x,-d.z)*.30,d.y*.62); vec2 wv=vec2(texture2D(tNoise,q*.7+uT*.0012).g,texture2D(tNoise,q*.7-uT*.001+.5).g)*.16;
  float k=cl(q+wv+vec2(uT*.0022,0.)), k2=cl(q*1.7-wv+vec2(uT*.0038,.31));
  float glow=pow(max(md,0.),22.); vec3 lit=mix(vec3(.30,.38,.62),vec3(.60,.67,.92),glow);
  c=mix(c*.60,c*.42+lit*.56,smoothstep(.36,.68,k)*.9); c+=lit*.16*smoothstep(.5,.8,k2)*(.3+glow);
  c=mix(c,vec3(.70,.76,1.02)*(.35+.75*pow(max(md,0.),4.)),exp(-max(d.y,0.)*13.)*.65);
  // 月亮
  vec3 r=normalize(cross(uMoon,vec3(0.,1.,0.))),u=cross(r,uMoon); vec2 m=vec2(dot(d,r),dot(d,u))/.0495; float rr=length(m);
  float disc=(1.-smoothstep(.975,1.012,rr))*step(0.,md);
  if(disc>0.){ float z=sqrt(max(0.,1.-min(rr*rr,1.))); float lat=asin(clamp(m.y,-1.,1.)), lon=atan(m.x,z); vec3 t=textureLod(tMoon,vec2(.5+lon/6.28318,.5+lat/3.14159),1.6).rgb; float b=pow(t.r,1.45)*1.95; vec3 mc=vec3(.90,.95,1.14)*(b*(.78+.22*z)+.10); c=mix(c,mc*1.05,disc*(1.-.22*smoothstep(.5,.75,k2))); }
  c+=vec3(.55,.62,.95)*(exp(-max(rr-1.,0.)*2.2)*.30+exp(-max(rr-1.,0.)*.35)*.05)*(1.-disc)*step(0.,md);
  float st=pow(texture2D(tNoise,q*9.).b*texture2D(tNoise,q*13.+.4).g,9.)*26.; c+=st*(1.-smoothstep(.3,.5,k))*smoothstep(.25,.6,d.y)*.3;
  gl_FragColor=vec4(c,1.); }`};
export const WATER = {
 vs:`uniform mat4 uTM; varying vec3 vP; varying vec4 vR; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vR=uTM*w; gl_Position=projectionMatrix*viewMatrix*w; }`,
 fs:/* glsl */`
 varying vec3 vP; varying vec4 vR; uniform sampler2D tR,tW,tRiv; uniform vec4 uRip[16]; uniform vec4 uMap;
 vec2 W(vec2 p){ return texture2D(tW,p).xy*2.-1.; }
 void main(){
  vec2 rp=vec2(vP.x,-vP.z); vec2 ruv=(rp-uMap.xy)/uMap.zw; vec3 rv=texture2D(tRiv,ruv).rgb; bool in_=all(greaterThan(ruv,vec2(0.)))&&all(lessThan(ruv,vec2(1.)));
  float sd=in_?rv.r*8.-2.:6.; vec2 fl=in_?(rv.gb*2.-1.):vec2(0.,.2); fl.y=-fl.y; fl*=.9;
  vec3 v=cameraPosition-vP; float d=length(v); v/=d;
  float p0=fract(uT*.14),p1=fract(uT*.14+.5),k=abs(p0*2.-1.); vec2 q=vP.xz;
  vec2 n=mix(W(q*vec2(.13,.19)-fl*p0*.55),W(q*vec2(.13,.19)+.37-fl*p1*.55),k)*.9;
  n+=mix(W(q*vec2(.38,.60)-fl*p0*1.3+.2),W(q*vec2(.38,.60)-fl*p1*1.3+.6),k)*.6+W(q*.055+uT*.006)*.55;
  n+=W(q*1.5+vec2(-uT*.03,uT*.05))*.22*smoothstep(14.,2.,d);
  n*=.62+.55*texture2D(tNoise,q*.03+uT*.004).r;
  float cr=0.;
  for(int i=0;i<16;i++){ vec4 r=uRip[i]; float a=uT-r.z; if(a<0.||a>5.) continue; vec2 e=q-r.xy; float l=length(e)+1e-3,f=l-a*.95; float w=sin(f*13.)*exp(-f*f*5.)*exp(-a*.85)*r.w*smoothstep(0.,.25,a+.05); n+=e/l*w*2.6; cr+=max(w,0.); }
  n+=normalize(vec2(dFdx(sd)+1e-4,dFdy(sd)))*0.; float sh=exp(-max(sd,0.)*3.2); float ln=sin(sd*17.-uT*1.6+texture2D(tNoise,q*.2).r*7.); n.y+=ln*sh*.35;
  vec3 N=normalize(vec3(n.x*.075,1.,n.y*.075)); float c0=max(dot(N,v),0.);
  vec2 uv=vR.xy/vR.w; float ds=mix(1.,.30,smoothstep(3.,40.,d)); vec2 off=n*vec2(.0125,.036)*ds;
  vec3 r=texture2D(tR,uv+off).rgb*.5+texture2D(tR,uv+off*1.35+vec2(0.,.0018)).rgb*.25+texture2D(tR,uv+off*.7-vec2(0.,.0018)).rgb*.25;
  float F=.40+.60*pow(1.-c0,2.2);
  float cv=caveAt(-vP.z); vec3 deep=mix(vec3(.018,.040,.125),vec3(.010,.020,.070),cv); deep+=vec3(.015,.05,.09)*smoothstep(1.2,0.,sd)*.7;
  vec3 c=deep*(1.-F*.5)+r*F*vec3(.90,.98,1.04);
  c+=vec3(.30,.38,.70)*(max(n.y,0.)*max(n.y,0.)*.055+cr*.32+max(ln,0.)*sh*.045)*(1.-.45*cv);
  gl_FragColor=vec4(fog(c,vP+vec3(0.,.25,0.)),1.); }`};
export const MIST = {
 vs:/* glsl */`attribute vec4 aP; attribute vec4 aQ; varying vec2 vU; varying float vA,vS; varying vec3 vP;
 void main(){ vU=uv; vS=aQ.z; vec3 c=aP.xyz; c.x+=sin(uT*.05+aQ.z*20.)*1.6; c.z+=cos(uT*.04+aQ.z*31.)*1.2; vec3 f=cameraPosition-c; float d=length(f.xz); vec2 r=normalize(vec2(f.z,-f.x)); vec3 p=c+vec3(r.x,0.,r.y)*position.x*aQ.x+vec3(0.,(position.y+.42)*aQ.y,0.); vP=p; vA=smoothstep(2.5,9.,d)*aP.w; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
 fs:/* glsl */`varying vec2 vU; varying float vA,vS; varying vec3 vP; void main(){ vec2 e=vU*2.-1.; float m=smoothstep(1.,.1,length(e*vec2(1.,1.05))); float n=texture2D(tNoise,vU*vec2(.42,.2)+vS*9.+vec2(uT*.009,-uT*.004)).r*texture2D(tNoise,vU*vec2(.9,.5)-vS*5.-vec2(uT*.012,0.)).r; float a=m*m*smoothstep(.12,.55,n)*vA*smoothstep(-.05,.5,vP.y); vec3 v=normalize(vP-cameraPosition); float g=pow(max(dot(v,uMoon),0.),4.); gl_FragColor=vec4(mix(vec3(.20,.28,.60),vec3(.74,.80,1.12),g),1.)*a*.55; gl_FragColor.a=a*.42; }`};
export const SHAFT = {
 vs:/* glsl */`attribute vec4 aP; attribute vec4 aD; varying vec2 vU; varying float vS; varying vec3 vP; void main(){ vU=vec2(position.x+.5,position.y+.5); vS=aP.w; vec3 dir=normalize(aD.xyz); vec3 a=aP.xyz+dir*vU.y*aD.w; vec3 s=normalize(cross(dir,cameraPosition-a)); float w=(vS<0.?3.4:1.5)*(1.+vU.y*.55); vec3 p=a+s*position.x*w; vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
 fs:/* glsl */`varying vec2 vU; varying float vS; varying vec3 vP; void main(){ if(vP.y<0.) discard; float e=1.-abs(vU.x*2.-1.); float n=texture2D(tNoise,vec2(vU.x*.35+vS*3.1+uT*.004,uT*.008+vS)).r; float d=length(vP-cameraPosition); float a=e*e*smoothstep(.25,.75,n)*smoothstep(0.,.08,vU.y)*pow(1.-vU.y,1.3)*smoothstep(1.,5.,d); gl_FragColor=vec4(vec3(.52,.62,1.)*a*.032,0.); }`};
export const DUST = {
 vs:/* glsl */`attribute float aS; uniform float uH; varying float vA,vS; void main(){ vec3 p=position; p+=vec3(sin(uT*.21+aS*40.),sin(uT*.33+aS*70.)*.6,cos(uT*.18+aS*90.))*.8+vec3(uT*.06,uT*.03,uT*.05); vec3 b=vec3(26.,5.,26.); p=mod(p-cameraPosition*vec3(1.,0.,1.)+b*.5*vec3(1.,0.,1.),b)-b*.5*vec3(1.,0.,1.); p.xz+=cameraPosition.xz; p.y+=.15; vec4 v=viewMatrix*vec4(p,1.); float d=-v.z; vS=aS; vA=(.35+.65*pow(.5+.5*sin(uT*(.7+aS)+aS*50.),3.))*smoothstep(.6,2.,d)*smoothstep(15.,7.,d); gl_PointSize=clamp(uH*(.016+.030*fract(aS*17.))/max(d,.3),1.5,26.); gl_Position=projectionMatrix*v; }`,
 fs:/* glsl */`varying float vA,vS; void main(){ float r=length(gl_PointCoord*2.-1.); float a=exp(-r*r*5.)*vA; a*=1.-smoothstep(.85,1.,r); vec3 c=fract(vS*7.)<.3?vec3(.60,1.,.45):fract(vS*7.)<.55?vec3(1.,.66,.62):vec3(.78,.86,1.2); gl_FragColor=vec4(c*a*.95,0.); }`};
const FQ=`varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
export const POST = { vs:FQ,
 down:/* glsl */`varying vec2 vU; uniform sampler2D t; uniform vec2 px; uniform float first; vec3 S(vec2 o){ vec3 c=min(texture2D(t,vU+o*px).rgb,vec3(6.)); if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.34,1.05,l); } return c; } void main(){ gl_FragColor=vec4(S(vec2(0.))*.25+(S(vec2(1.,1.))+S(vec2(-1.,1.))+S(vec2(1.,-1.))+S(vec2(-1.,-1.)))*.125+(S(vec2(2.,0.))+S(vec2(-2.,0.))+S(vec2(0.,2.))+S(vec2(0.,-2.)))*.0625,1.); }`,
 up:/* glsl */`varying vec2 vU; uniform sampler2D t,b; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int i=-1;i<2;i++)for(int j=-1;j<2;j++) c+=texture2D(t,vU+vec2(i,j)*px).rgb*(i==0?2.:1.)*(j==0?2.:1.); gl_FragColor=vec4(texture2D(b,vU).rgb+c/16.*.92,1.); }`,
 out:/* glsl */`varying vec2 vU; uniform sampler2D t,b; uniform vec2 px; uniform float uT,fade; 
 vec3 tone(vec3 x){ return mix(x,.72+.28*(1.-exp(-(x-.72)/.28)),step(.72,x)); }
 void main(){ vec3 c=texture2D(t,vU).rgb; vec3 s=(texture2D(t,vU+vec2(px.x,0.)).rgb+texture2D(t,vU-vec2(px.x,0.)).rgb+texture2D(t,vU+vec2(0.,px.y)).rgb+texture2D(t,vU-vec2(0.,px.y)).rgb)*.25; c=max(c+clamp(c-s,-.12,.12)*.38,0.); c+=texture2D(b,vU).rgb*.085;
  c=tone(c); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.13); c+=vec3(-.004,.0,.012)*(1.-l); vec2 e=vU-.5; c*=1.-dot(e,e)*.62;
  c=max(c,0.); c+=(fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.016; gl_FragColor=vec4(c*fade,1.); }`};
