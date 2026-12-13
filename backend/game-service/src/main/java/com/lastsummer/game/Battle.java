package com.lastsummer.game;

import java.util.*;
import java.util.function.BiConsumer;

/** Authoritative single-worker match. No network, rendering, locks or I/O in a tick. */
public final class Battle {
 public static final int MAX_HUMANS=8,MAX_MONSTERS=18,MAX_BULLETS=64;
 public static final double TICK=.02;
 public static final int[] WAVE_TIME={55,118,192,270,345,420},WAVE_SIZE={4,6,8,10,12,15};
 public record Input(long seq,double mx,double mz,double ax,double ay,double az,double yaw,boolean aim,boolean sprint,boolean fire,boolean reload,int roll){}
 public record View(String id,String name,String kind,String variant,boolean bot,boolean alive,boolean evacuated,
  double x,double y,double z,double yaw,double vx,double vz,double ax,double ay,double az,double hp,int ammo,double stamina,
  double focus,double cd,double reload,double roll,int rollSide,double recover,boolean aim,boolean sprint,double smoke,int seat,
  double attack,long ack,int kills){}
 public record Snapshot(long tick,double clock,String phase,String winner,int escaped,List<View> actors){}
 public record Shot(long id,String owner,double x,double y,double z,double dx,double dy,double dz){}
 public record Impact(long id,String target,double x,double y,double z,double dx,double dy,double dz){}
 public record Death(String victim,String killer){}
 static final class Fighter {
  final String id,name,kind,variant;final boolean bot;final int slot;
  double x,y,z,yaw,vx,vz,hp=100,stamina=100,focus,cd,reload,roll,recover,regen,stagger,smoke=-1,attack,fireBuffer,rollYaw,aiAt,seenAt,disconnected=-1,deadAt=-1;
  double ax,ay,az,stuck,avoidUntil,avoidAngle,navX,navZ,navUntil;
  int ammo=6,seat=-1,rollSide,rollRequest,kills;
  long ack=-1; boolean alive=true,evacuated,aim,sprint,hitDone;
  Input input=new Input(-1,0,0,0,1,1,0,false,false,false,false,0);
  Fighter(String id,String name,String kind,String variant,boolean bot,int slot){this.id=id;this.name=name;this.kind=kind;this.variant=variant;this.bot=bot;this.slot=slot;}
  boolean monster(){return kind.equals("monster");}
  double height(){return switch(variant){case "myco"->.83;case "vael"->1.18;case "vaelkor"->2.45;default->1.78;};}
  double speed(){return switch(variant){case "myco"->3.55;case "vael"->1.9;case "vaelkor"->2.1;default->2.65;};}
  double damage(){return switch(variant){case "myco"->16;case "vael"->15;case "vaelkor"->34;default->21;};}
 }
 static final class Bullet {
  final long id;final Fighter owner;final double dx,dy,dz;double x,y,z,left=85;
  Bullet(long id,Fighter owner,double x,double y,double z,double dx,double dy,double dz){this.id=id;this.owner=owner;this.x=x;this.y=y;this.z=z;this.dx=dx;this.dy=dy;this.dz=dz;}
 }
 private final Arena map;private final boolean siege;private final int capacity;private final Random rng;
 private final BiConsumer<String,Object> event;
 private final LinkedHashMap<String,Fighter> fighters=new LinkedHashMap<>();
 private final ArrayList<Bullet> bullets=new ArrayList<>(MAX_BULLETS);
 private String phase="WAITING",winner="";private long tick,shotId;private double time;private int wave,monsterId,escaped,nextSlot,navBudget;
 public Battle(Arena map,boolean siege,int capacity,long seed,BiConsumer<String,Object> event){this.map=map;this.siege=siege;this.capacity=capacity;this.rng=new Random(seed);this.event=event;}
 public String phase(){return phase;} public double time(){return time;} public int humans(){return (int)fighters.values().stream().filter(a->!a.monster()).count();}
 private static double clamp(double v,double a,double b){return Math.max(a,Math.min(b,v));}
 private static double down(double v,double dt){return Math.max(0,v-dt);}
 private static double sq(double v){return v*v;}
 private static double distance(Fighter a,Fighter b){return Math.hypot(a.x-b.x,a.z-b.z);}
 private static boolean finite(double... values){for(double v:values)if(!Double.isFinite(v))return false;return true;}
 private boolean enemy(Fighter a,Fighter b){return a!=b&&b.alive&&(siege?a.monster()!=b.monster():true);}
 private boolean occupied(Fighter a,double x,double z,double r){for(Fighter b:fighters.values())if(a!=b&&b.alive&&sq(x-b.x)+sq(z-b.z)<sq(r+.29))return true;return false;}
 private boolean place(Fighter a,double x,double z){if(!map.free(x,z,.34)||occupied(a,x,z,.36))return false;a.x=x;a.z=z;a.y=map.height(x,z);a.ax=x;a.ay=a.y+1.1;a.az=z+10;return true;}
 private static double seatX(int i){return Math.sin(i*Math.PI/4+.16)*3.25;}
 private static double seatZ(int i){return -8+Math.cos(i*Math.PI/4+.16)*3.25;}
 private boolean availableSeat(Fighter a,int seat){for(Fighter b:fighters.values())if(b!=a&&b.alive&&b.seat==seat)return false;return true;}
 private boolean spawn(Fighter a){
  if(siege&&!a.monster()&&a.bot){for(int i=0;i<8;i++){int s=(a.slot+i)%8;if(availableSeat(a,s)&&place(a,seatX(s),seatZ(s))){a.seat=s;a.yaw=s*Math.PI/4+.16+Math.PI;return true;}}}
  for(int i=0;i<250;i++){
   double angle=rng.nextDouble()*Math.PI*2,dist,cx,cz;
   if(siege){cx=0;cz=-8;dist=a.monster()?30+rng.nextDouble()*24:7+rng.nextDouble()*7;}
   else {cx=0;cz=0;dist=4+rng.nextDouble()*Math.min(map.limit()*.70,34);}
   if(place(a,cx+Math.sin(angle)*dist,cz+Math.cos(angle)*dist)){a.yaw=angle;return true;}
  }
  for(int i=0;i<200;i++){double x=map.spawnX()+(rng.nextDouble()-.5)*18,z=map.spawnZ()+(rng.nextDouble()-.5)*18;if(place(a,x,z))return true;}
  return false;
 }
 public void join(String id,String name,boolean bot){
  Fighter known=fighters.get(id);if(known!=null){known.disconnected=-1;known.ack=-1;known.input=new Input(known.ack,0,0,known.ax,known.ay,known.az,known.yaw,false,false,false,false,0);return;}
  if(!phase.equals("WAITING")||humans()>=capacity)return;
  int slot=nextSlot++;Fighter a=new Fighter(id,name,"human",slot%2==0?"light":"heavy",bot,slot);
  if(spawn(a))fighters.put(id,a);
 }
 public void leave(String id,boolean disconnect){
  Fighter a=fighters.get(id);if(a==null)return;
  if(phase.equals("WAITING")){fighters.remove(id);return;}
  if(disconnect&&!a.bot){a.disconnected=time;neutral(a);}else if(a.alive)kill(a,null);
 }
 private void neutral(Fighter a){a.input=new Input(a.ack,0,0,a.ax,a.ay,a.az,a.yaw,false,false,false,false,0);a.fireBuffer=0;a.rollRequest=0;}
 public boolean start(){
  if(!phase.equals("WAITING")||humans()<(siege?1:2))return false;
  phase="RUNNING";time=0;for(Fighter a:fighters.values()){a.seenAt=0;a.aiAt=0;}
  event.accept("STARTED",Map.of());return true;
 }
 public void input(String id,Input value){
  Fighter a=fighters.get(id);
  if(a==null||a.bot||!a.alive||!phase.equals("RUNNING")||value==null||value.seq()<=a.ack||!finite(value.mx(),value.mz(),value.ax(),value.ay(),value.az(),value.yaw()))return;
  if(Math.abs(value.ax())>1000||Math.abs(value.ay())>1000||Math.abs(value.az())>1000||Math.abs(value.mx())>10||Math.abs(value.mz())>10)return;
  a.ack=value.seq();a.seenAt=time;a.input=value;
  if(value.fire())a.fireBuffer=.20;if(Math.abs(value.roll())==1)a.rollRequest=value.roll();
 }
 public void smoke(String id){
  Fighter a=fighters.get(id);if(a==null||!a.alive||a.monster()||!phase.equals("RUNNING")||a.roll>0||a.recover>0||a.reload>0||a.stagger>0)return;
  a.smoke=a.smoke>=0?-1:0;
 }
 public void interact(String id){
  Fighter a=fighters.get(id);if(!siege||a==null||!a.alive||a.monster()||!phase.equals("RUNNING"))return;
  if(time>=444&&time<474&&Math.hypot(a.x,a.z-4.7)<2.2){a.evacuated=true;a.alive=false;a.smoke=-1;escaped++;event.accept("BOARDED",Map.of("id",id));return;}
  if(a.seat>=0){a.seat=-1;return;}
  for(int i=0;i<8;i++)if(Math.hypot(a.x-seatX(i),a.z-seatZ(i))<1.65&&availableSeat(a,i)&&place(a,seatX(i),seatZ(i))){a.seat=i;a.yaw=i*Math.PI/4+.16+Math.PI;return;}
 }
 private boolean tryMove(Fighter a,double x,double z){
  double d=Math.hypot(x-a.x,z-a.z);if(d<1e-9)return false;
  if(!map.free(x,z,.32)||occupied(a,x,z,.30)||Math.abs(map.height(x,z)-a.y)>=d*1.7+.13)return false;
  a.x=x;a.z=z;a.y=map.height(x,z);return true;
 }
 private void move(Fighter a,double dx,double dz){tryMove(a,a.x+dx,a.z);tryMove(a,a.x,a.z+dz);}
 private double chest(Fighter a){return a.y+(a.monster()?a.height()*.52:1.15-(a.seat>=0?.36:0)-(a.aim?.10:0));}
 private boolean clear(Fighter a,Fighter b){double x=b.x-a.x,y=chest(b)-chest(a),z=b.z-a.z,d=Math.sqrt(x*x+y*y+z*z);return d<.15||map.ray(a.x,chest(a),a.z,x/d,y/d,z/d,d,.32)>=d-.15;}
 private Fighter nearest(Fighter a){Fighter best=null;double d=Double.POSITIVE_INFINITY;for(Fighter b:fighters.values())if(enemy(a,b)){double q=sq(a.x-b.x)+sq(a.z-b.z);if(q<d){d=q;best=b;}}return best;}
 private static final double[] STEER_OFFSETS={0,.45,-.45,.9,-.9,1.5,-1.5,2.3,-2.3,Math.PI},HIT_HEIGHTS={.43,.94,1.42};
 private double steer(Fighter a,double tx,double tz,double speed){
  if(a.stuck>.65&&time>=a.navUntil&&navBudget>0){
   navBudget--;double[] point=map.waypoint(a.x,a.z,tx,tz);a.navX=point[0];a.navZ=point[1];a.navUntil=time+1.1;a.avoidUntil=0;
  }
  if(time<a.navUntil&&Math.hypot(a.navX-a.x,a.navZ-a.z)>.6){tx=a.navX;tz=a.navZ;}
  double desired=Math.atan2(tx-a.x,tz-a.z);
  if(a.stuck>1.0&&time>=a.avoidUntil&&time>=a.navUntil){a.avoidAngle=(rng.nextBoolean()?1:-1)*(1.35+rng.nextDouble()*.9);a.avoidUntil=time+1.4;a.stuck=0;}
  if(time<a.avoidUntil)desired+=a.avoidAngle;
  for(double off:STEER_OFFSETS){
   double ang=desired+off,xx=a.x+Math.sin(ang)*1.05,zz=a.z+Math.cos(ang)*1.05;
   if(map.free(xx,zz,.4)&&!occupied(a,xx,zz,.33)&&Math.abs(map.height(xx,zz)-a.y)<1.6)return ang;
  }return desired;
 }
 private void bot(Fighter a){
  if(time<a.aiAt)return;a.aiAt=time+.16+rng.nextDouble()*.08;
  Fighter target=nearest(a);double tx=a.x,tz=a.z,speed=0,ax=a.ax,ay=a.ay,az=a.az;boolean aim=false,fire=false,reload=a.ammo<6;
  if(siege&&time>=444&&time<474){a.seat=-1;a.smoke=-1;tx=0;tz=4.7;speed=3.1;if(Math.hypot(a.x,a.z-4.7)<2.2){interact(a.id);return;}}
  else if(target!=null&&distance(a,target)<28&&clear(a,target)){
   a.seat=-1;a.smoke=-1;double d=distance(a,target);ax=target.x;ay=chest(target);az=target.z;aim=true;fire=d<23;reload=a.ammo==0;
   if(d>16){tx=target.x;tz=target.z;speed=1.12;}
   else if(d<4){tx=2*a.x-target.x;tz=2*a.z-target.z;speed=1.12;}
  }else if(siege){
   int s=a.slot%8;tx=seatX(s);tz=seatZ(s);
   if(Math.hypot(tx-a.x,tz-a.z)<.8&&availableSeat(a,s)){if(a.seat<0)interact(a.id);if(a.smoke<0&&(a.hp<98||rng.nextDouble()<.018))smoke(a.id);}
   else if(a.seat<0)speed=1.85;
  }else if(target!=null){tx=target.x;tz=target.z;speed=2.65;}
  double angle=speed>0?steer(a,tx,tz,speed):a.yaw;
  if(!aim){ax=a.x+Math.sin(angle)*10;ay=a.y+1.1;az=a.z+Math.cos(angle)*10;}
  a.input=new Input(a.ack,Math.sin(angle)*speed,Math.cos(angle)*speed,ax,ay,az,aim?Math.atan2(ax-a.x,az-a.z):angle,aim,speed>2.65,fire,reload&&a.smoke<0,0);
  if(fire)a.fireBuffer=.23;
 }
 private void armed(Fighter a,double dt){
  if(a.bot)bot(a);else if(time-a.seenAt>.30)neutral(a);
  if(!a.alive)return;
  if(a.disconnected>=0&&time-a.disconnected>12){kill(a,null);return;}
  Input in=a.input;double speed=Math.hypot(in.mx(),in.mz());boolean moving=speed>.12;
  a.cd=down(a.cd,dt);a.recover=down(a.recover,dt);a.stagger=down(a.stagger,dt);a.regen=down(a.regen,dt);a.fireBuffer=down(a.fireBuffer,dt);
  if(a.reload>0){a.reload=down(a.reload,dt);if(a.reload==0)a.ammo=6;}
  if(a.rollRequest!=0){if(a.roll<=0&&a.recover<=0&&a.stagger<=0&&a.cd<=.38&&a.stamina>=33){a.roll=.52;a.rollYaw=a.yaw;a.rollSide=a.rollRequest;a.stamina-=33;a.regen=1;a.reload=0;a.focus=0;}a.rollRequest=0;}
  if(in.aim()||in.sprint()||a.fireBuffer>0||in.reload()||a.roll>0||a.stagger>0){a.smoke=-1;a.seat=-1;}else if(moving)a.seat=-1;
  if(a.smoke>=0){a.hp=Math.min(100,a.hp+35*dt/15);a.smoke+=dt;if(a.smoke>=15)a.smoke=-1;}
  a.aim=in.aim()&&!in.sprint()&&a.roll<=0&&a.recover<=0&&a.smoke<0;
  a.sprint=in.sprint()&&!a.aim&&a.stamina>0&&a.roll<=0&&a.recover<=0&&a.smoke<0;
  a.ax=in.ax();a.ay=in.ay();a.az=in.az();
  if(a.roll<=0&&a.recover<=0){double turn=Math.IEEEremainder(in.yaw()-a.yaw,Math.PI*2);a.yaw+=clamp(turn,-8*dt,8*dt);}
  double max=a.smoke>=0?1.1:a.aim?1.12:a.sprint?4.7:2.65;
  if(a.cd>.47)max*=.52;if(a.stagger>0)max*=.3;if(a.seat>=0)max=0;
  double factor=speed>max?max/Math.max(.001,speed):1;
  double ox=a.x,oz=a.z;
  if(a.roll>0){
   double t0=1-a.roll/.52;a.roll=down(a.roll,dt);double t1=1-a.roll/.52,dist=(t1*t1*(3-2*t1)-t0*t0*(3-2*t0))*2.35;
   move(a,Math.sin(a.rollYaw-Math.PI/2)*a.rollSide*dist,Math.cos(a.rollYaw-Math.PI/2)*a.rollSide*dist);if(a.roll==0)a.recover=.25;a.vx=0;a.vz=0;
  }else if(a.recover>0){a.vx=0;a.vz=0;}else{
   double alpha=1-Math.exp(-dt*16);a.vx+=(in.mx()*factor-a.vx)*alpha;a.vz+=(in.mz()*factor-a.vz)*alpha;
   if(a.seat>=0){a.vx=0;a.vz=0;}move(a,a.vx*dt,a.vz*dt);
  }
  double actual=Math.hypot(a.x-ox,a.z-oz)/dt;if(speed>.1&&actual<.15)a.stuck+=dt;else a.stuck=down(a.stuck,dt*2);
  if(a.sprint&&actual>1){a.stamina=down(a.stamina,15*dt);a.regen=.7;}else if(a.regen<=0&&a.roll<=0)a.stamina=Math.min(100,a.stamina+23*dt);
  if(!a.aim)a.focus=0;else if(actual<1.25&&a.cd<=.05&&a.reload<=0&&a.stagger<=0)a.focus=Math.min(1,a.focus+dt/1.2*(actual>.25?.56:1));else a.focus=down(a.focus,dt*3);
  if(a.cd<=0&&a.roll<=0&&a.recover<=0&&a.stagger<=0&&a.reload<=0&&a.smoke<0){
   if(a.fireBuffer>0&&a.ammo>0){shoot(a);a.fireBuffer=0;}else if((in.reload()||a.fireBuffer>0&&a.ammo==0)&&a.ammo<6){a.reload=1.7;a.focus=0;}
  }
 }
 private void shoot(Fighter a){
  if(bullets.size()>=MAX_BULLETS)return;
  double sn=Math.sin(a.yaw),cs=Math.cos(a.yaw),sx=a.x-cs*.18,sy=a.y+1.39-(a.aim?.14:0),sz=a.z+sn*.18;
  double dx=a.ax-sx,dy=a.ay-sy,dz=a.az-sz,n=Math.sqrt(dx*dx+dy*dy+dz*dz);if(n<.1)return;dx/=n;dy/=n;dz/=n;
  // Reject backward shots while preserving the shoulder-camera aim cone.
  if(dx*sn+dz*cs<-.25)return;
  double reach=Math.min(.73,Math.max(0,n-.12)),x=sx+dx*reach,y=sy+dy*reach-.02,z=sz+dz*reach;
  a.ammo--;a.cd=.65;double spread=(a.aim?.004+.068*Math.pow(1-a.focus,1.8):.105)+Math.min(Math.hypot(a.vx,a.vz),5)*.007;a.focus=0;
  double theta=rng.nextDouble()*Math.PI*2,r=Math.sqrt(rng.nextDouble())*spread,h=Math.hypot(dx,dz);
  double sideX=h>.01?-dz/h:1,sideZ=h>.01?dx/h:0;
  dx+=sideX*Math.cos(theta)*r;dz+=sideZ*Math.cos(theta)*r;dy+=Math.sin(theta)*r;n=Math.sqrt(dx*dx+dy*dy+dz*dz);dx/=n;dy/=n;dz/=n;
  long id=++shotId;event.accept("SHOT",new Shot(id,a.id,x,y,z,dx,dy,dz));
  double mx=x-a.x,my=y-chest(a),mz=z-a.z,ml=Math.sqrt(mx*mx+my*my+mz*mz);
  if(ml>.1&&map.ray(a.x,chest(a),a.z,mx/ml,my/ml,mz/ml,ml,.065)<ml-.03){event.accept("IMPACT",new Impact(id,"",x,y,z,dx,dy,dz));return;}
  bullets.add(new Bullet(id,a,x,y,z,dx,dy,dz));
 }
 private static double sphere(Bullet b,double x,double y,double z,double r,double max){
  double a=b.x-x,c=b.y-y,d=b.z-z,k=a*b.dx+c*b.dy+d*b.dz,q=a*a+c*c+d*d-r*r;if(q<=0)return 0;double disc=k*k-q;if(disc<0)return Double.POSITIVE_INFINITY;double t=-k-Math.sqrt(disc);return t>=0&&t<=max?t:Double.POSITIVE_INFINITY;
 }
 private void projectiles(double dt){
  for(int i=bullets.size()-1;i>=0;i--){
   Bullet b=bullets.get(i);double dist=Math.min(b.left,82*dt),wall=map.ray(b.x,b.y,b.z,b.dx,b.dy,b.dz,dist,.075),best=wall;Fighter hit=null;
   for(Fighter a:fighters.values())if(enemy(b.owner,a)&&Math.abs(a.x-b.x)<dist+1&&Math.abs(a.z-b.z)<dist+1){
    double scale=a.monster()?a.height()/1.78:1,drop=a.seat>=0?.36:a.roll>0?.5:0;
    for(double y:HIT_HEIGHTS){double t=sphere(b,a.x,a.y+Math.max(.18,y*scale-drop),a.z,.31*Math.max(.65,scale),best);if(t<best){best=t;hit=a;}}
   }
   if(hit!=null||wall<dist-.0001){event.accept("IMPACT",new Impact(b.id,hit==null?"":hit.id,b.x+b.dx*best,b.y+b.dy*best,b.z+b.dz*best,b.dx,b.dy,b.dz));if(hit!=null)hurt(hit,b.owner,35);bullets.remove(i);continue;}
   b.x+=b.dx*dist;b.y+=b.dy*dist;b.z+=b.dz*dist;b.left-=dist;if(b.left<=0)bullets.remove(i);
  }
 }
 private void hurt(Fighter a,Fighter by,double damage){if(!a.alive)return;a.hp=Math.max(0,a.hp-damage);a.smoke=-1;a.seat=-1;a.reload=0;a.focus=0;a.stagger=.16;a.attack=0;if(a.hp<=0)kill(a,by);}
 private void kill(Fighter a,Fighter by){a.alive=false;a.hp=0;a.deadAt=time;a.smoke=-1;a.seat=-1;a.vx=a.vz=0;if(by!=null)by.kills++;event.accept("DEATH",new Death(a.id,by==null?"":by.id));}
 private void monster(Fighter a,double dt){
  a.stagger=down(a.stagger,dt);if(a.stagger>0){a.vx=a.vz=0;return;}
  Fighter target=nearest(a);if(target==null)return;double d=distance(a,target);
  if(a.attack>0){a.attack=down(a.attack,dt);a.vx=a.vz=0;if(a.attack<.43&&!a.hitDone){a.hitDone=true;if(d<1.9&&clear(a,target))hurt(target,a,a.damage());}return;}
  if(d<1.45&&clear(a,target)){a.attack=.91;a.hitDone=false;a.yaw=Math.atan2(target.x-a.x,target.z-a.z);return;}
  if(time>=a.aiAt){a.aiAt=time+.18+rng.nextDouble()*.08;double angle=steer(a,target.x,target.z,a.speed());a.yaw=angle;a.vx=Math.sin(angle)*a.speed();a.vz=Math.cos(angle)*a.speed();}
  double ox=a.x,oz=a.z;move(a,a.vx*dt,a.vz*dt);if(Math.hypot(a.x-ox,a.z-oz)<.008)a.stuck+=dt;else a.stuck=down(a.stuck,dt);
 }
 private void spawnWave(int n){
  int active=0;for(Fighter a:fighters.values())if(a.monster()&&a.alive)active++;
  String[] kinds={"wrapper","myco","vael","wrapper","vaelkor","myco"};
  for(int i=0;i<n&&active<MAX_MONSTERS;i++){
   int k=monsterId++;String variant=kinds[k%kinds.length];Fighter a=new Fighter("creature:"+k,variant,"monster",variant,true,k);
   a.hp=switch(variant){case "myco","vael"->65;case "vaelkor"->175;default->85;};if(spawn(a)){fighters.put(a.id,a);active++;}
  }
 }
 public void tick(double dt){
  tick++;if(!phase.equals("RUNNING"))return;dt=clamp(dt,0,.05);time+=dt;navBudget=2;
  if(siege){fighters.values().removeIf(a->a.monster()&&!a.alive&&time-a.deadAt>3);while(wave<WAVE_TIME.length&&time>=WAVE_TIME[wave])spawnWave(WAVE_SIZE[wave++]);}
  for(Fighter a:fighters.values())if(a.alive){if(a.monster())monster(a,dt);else armed(a,dt);}
  projectiles(dt);
  int alive=0;String last="";for(Fighter a:fighters.values())if(!a.monster()&&a.alive){alive++;last=a.id;}
  if(siege){if(time>=500||alive==0&&escaped==0)finish("");}
  else if(alive<=1||time>=900)finish(alive==1?last:"");
 }
 public void cancel(){if(!phase.equals("FINISHED"))finish("");}
 private void finish(String id){phase="FINISHED";winner=id;bullets.clear();event.accept("FINISHED",Map.of("winner",id,"escaped",escaped));}
 private static double q(double v){return Math.rint(v*1000)/1000;}
 public record WireSnapshot(long tick,double clock,String phase,String winner,int escaped,List<Object[]> actors){}
 /** The positional wire layout is versioned in network_tracks.js. Avoid sending
     thirty repeated property names for every actor on every snapshot. */
 public WireSnapshot wireSnapshot(){
  List<Object[]> out=new ArrayList<>(fighters.size());
  for(Fighter a:fighters.values())out.add(new Object[]{a.id,a.name,a.kind,a.variant,a.bot,a.alive,a.evacuated,q(a.x),q(a.y),q(a.z),q(a.yaw),q(a.vx),q(a.vz),q(a.ax),q(a.ay),q(a.az),q(a.hp),a.ammo,q(a.stamina),q(a.focus),q(a.cd),q(a.reload),q(a.roll),a.rollSide,q(a.recover),a.aim,a.sprint,q(a.smoke),a.seat,q(a.attack),a.ack,a.kills});
  return new WireSnapshot(tick,q(time),phase,winner,escaped,List.copyOf(out));
 }
 public Snapshot snapshot(){
  List<View> out=new ArrayList<>(fighters.size());
  for(Fighter a:fighters.values())out.add(new View(a.id,a.name,a.kind,a.variant,a.bot,a.alive,a.evacuated,q(a.x),q(a.y),q(a.z),q(a.yaw),q(a.vx),q(a.vz),q(a.ax),q(a.ay),q(a.az),q(a.hp),a.ammo,q(a.stamina),q(a.focus),q(a.cd),q(a.reload),q(a.roll),a.rollSide,q(a.recover),a.aim,a.sprint,q(a.smoke),a.seat,q(a.attack),a.ack,a.kills));
  return new Snapshot(tick,q(time),phase,winner,escaped,List.copyOf(out));
 }
}
