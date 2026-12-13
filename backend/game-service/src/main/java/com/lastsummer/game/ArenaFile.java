package com.lastsummer.game;

import java.io.*;
import java.nio.file.*;
import java.util.*;

/** Binary, immutable geometry export. Loaded once, shared by every room. */
public final class ArenaFile implements Arena {
 private static final int MAGIC=0x544c5332;
 private static final double CELL=4,NAV=2;
 private final double limit,half,step,spawnX,spawnZ;
 private final int side,gridSide,navSide;
 private final float[] heights;
 private final byte[] access,navEdges;
 private final boolean[] navFree;
 private final Shape[][] buckets;
 private final ThreadLocal<Search> search;
 public static ArenaFile load(Path path,String expectedId)throws IOException{
  try(DataInputStream in=new DataInputStream(new BufferedInputStream(Files.newInputStream(path)))){return new ArenaFile(in,expectedId);}
 }
 private ArenaFile(DataInputStream in,String id)throws IOException{
  if(in.readInt()!=MAGIC||!id.equals(in.readUTF()))throw new IOException("Invalid map export "+id);
  limit=in.readDouble();half=in.readDouble();step=in.readDouble();spawnX=in.readDouble();spawnZ=in.readDouble();side=in.readInt();
  if(!(limit>0&&half>=limit&&step>0&&side>1&&side<3000))throw new IOException("Invalid physical grid");
  heights=new float[side*side];access=new byte[side*side];
  for(int i=0;i<heights.length;i++){heights[i]=in.readFloat();if(!Float.isFinite(heights[i]))throw new IOException("Invalid height");}
  in.readFully(access);
  gridSide=(int)Math.ceil(2*half/CELL)+1;
  @SuppressWarnings("unchecked") ArrayList<Shape>[] build=new ArrayList[gridSide*gridSide];
  int count=in.readInt();if(count<0||count>200000)throw new IOException("Invalid collider count");
  for(int i=0;i<count;i++){
   Shape shape=new Shape(in,0);
   double x0=in.readDouble(),x1=in.readDouble(),z0=in.readDouble(),z1=in.readDouble();
   if(!(Double.isFinite(x0)&&Double.isFinite(x1)&&Double.isFinite(z0)&&Double.isFinite(z1)&&x0<=x1&&z0<=z1))throw new IOException("Invalid collider bounds");
   for(int z=cell(z0-1);z<=cell(z1+1);z++)for(int x=cell(x0-1);x<=cell(x1+1);x++){
    int k=z*gridSide+x;if(build[k]==null)build[k]=new ArrayList<>();build[k].add(shape);
   }
  }
  if(in.read()!=-1)throw new IOException("Unexpected map bytes");
  buckets=new Shape[build.length][];Shape[] empty=new Shape[0];
  for(int i=0;i<build.length;i++)buckets[i]=build[i]==null?empty:build[i].toArray(Shape[]::new);
  navSide=(int)Math.floor(2*limit/NAV)+1;navFree=new boolean[navSide*navSide];navEdges=new byte[navFree.length];
  for(int i=0;i<navFree.length;i++)navFree[i]=free(nx(i),nz(i),.46);
  for(int i=0;i<navFree.length;i++)if(navFree[i]){
   int cx=i%navSide,cz=i/navSide;
   for(int d=0;d<8;d++){
    int x=cx+DX[d],z=cz+DZ[d];if(x<0||x>=navSide||z<0||z>=navSide)continue;int j=z*navSide+x;
    if(!navFree[j]||DX[d]!=0&&DZ[d]!=0&&(!navFree[cz*navSide+x]||!navFree[z*navSide+cx]))continue;
    if(walkSegment(nx(i),nz(i),nx(j),nz(j)))navEdges[i]|=(byte)(1<<d);
   }
  }
  search=ThreadLocal.withInitial(()->new Search(navFree.length));
 }
 public double limit(){return limit;}public double spawnX(){return spawnX;}public double spawnZ(){return spawnZ;}
 private int cell(double v){return Math.max(0,Math.min(gridSide-1,(int)Math.floor((v+half)/CELL)));}
 private Shape[] at(double x,double z){return buckets[cell(z)*gridSide+cell(x)];}
 private double grid(double v){return Math.max(0,Math.min(side-1,(v+half)/step));}
 public double height(double x,double z){
  double u=grid(x),v=grid(z);int i=Math.min(side-2,(int)u),j=Math.min(side-2,(int)v),k=j*side+i;double a=u-i,b=v-j;
  double h00=heights[k],h10=heights[k+1],h01=heights[k+side],h11=heights[k+side+1];
  return a+b<=1?h00+(h10-h00)*a+(h01-h00)*b:h11+(h01-h11)*(1-a)+(h10-h11)*(1-b);
 }
 public boolean free(double x,double z,double r){
  if(Math.abs(x)>=limit-.35||Math.abs(z)>=limit-.35)return false;
  int i=(int)Math.round(grid(x)),j=(int)Math.round(grid(z));if(access[j*side+i]==0)return false;
  for(Shape c:at(x,z))if(c.hit(x,z,r))return false;return true;
 }
 public double ray(double x,double y,double z,double dx,double dy,double dz,double max,double step){
  if(max<=0)return 0;int n=Math.max(1,(int)Math.ceil(max/step));
  for(int i=1;i<=n;i++){
   double t=Math.min(max,i*step),px=x+dx*t,py=y+dy*t,pz=z+dz*t,h=height(px,pz);
   if(Math.abs(px)>half||Math.abs(pz)>half||py<h+.035)return t;
   for(Shape c:at(px,pz))if(c.rayHit(px,py,pz,h))return t;
  }return max;
 }
 private static final int[] DX={1,-1,0,0,1,1,-1,-1},DZ={0,0,1,-1,1,-1,1,-1};
 private double nx(int i){return -limit+i%navSide*NAV;}
 private double nz(int i){return -limit+i/navSide*NAV;}
 private boolean walkSegment(double x,double z,double tx,double tz){
  double d=Math.hypot(tx-x,tz-z),last=height(x,z);int n=Math.max(1,(int)Math.ceil(d/.4));
  for(int i=1;i<=n;i++){double px=x+(tx-x)*i/n,pz=z+(tz-z)*i/n,h=height(px,pz);if(!free(px,pz,.39)||Math.abs(h-last)>d/n*1.5+.1)return false;last=h;}return true;
 }
 private int nearestCell(double x,double z){
  int cx=(int)Math.round((x+limit)/NAV),cz=(int)Math.round((z+limit)/NAV),best=-1;double d=Double.POSITIVE_INFINITY;
  for(int j=Math.max(0,cz-3);j<=Math.min(navSide-1,cz+3);j++)for(int i=Math.max(0,cx-3);i<=Math.min(navSide-1,cx+3);i++){
   int k=j*navSide+i;double q=Math.hypot(nx(k)-x,nz(k)-z);if(navFree[k]&&q<d){best=k;d=q;}
  }return best;
 }
 private record Node(int i,double f){}
 private static final class Search{
  final double[] cost;final int[] parent;final boolean[] closed;final PriorityQueue<Node> queue=new PriorityQueue<>(Comparator.comparingDouble(Node::f));
  Search(int n){cost=new double[n];parent=new int[n];closed=new boolean[n];}
  void reset(){Arrays.fill(cost,Double.POSITIVE_INFINITY);Arrays.fill(parent,-1);Arrays.fill(closed,false);queue.clear();}
 }
 @Override public double[] waypoint(double x,double z,double tx,double tz){
  int start=nearestCell(x,z),goal=nearestCell(tx,tz);if(start<0||goal<0||start==goal)return new double[]{tx,tz};
  Search s=search.get();s.reset();s.cost[start]=0;s.queue.add(new Node(start,0));int best=start,expanded=0;double bestH=Double.POSITIVE_INFINITY;
  while(!s.queue.isEmpty()&&expanded<1000){
   int i=s.queue.poll().i();if(s.closed[i])continue;s.closed[i]=true;expanded++;
   double h=Math.hypot(nx(i)-nx(goal),nz(i)-nz(goal));if(h<bestH){best=i;bestH=h;}if(i==goal){best=i;break;}
   for(int d=0;d<8;d++)if((navEdges[i]&(1<<d))!=0){
    int j=i+DZ[d]*navSide+DX[d];if(s.closed[j])continue;double cost=s.cost[i]+(d<4?NAV:NAV*Math.sqrt(2));
    if(cost<s.cost[j]){s.cost[j]=cost;s.parent[j]=i;s.queue.add(new Node(j,cost+Math.hypot(nx(j)-nx(goal),nz(j)-nz(goal))));}
   }
  }
  if(best==start)return new double[]{tx,tz};
  int next=best,after=best;while(s.parent[next]>=0&&s.parent[next]!=start){after=next;next=s.parent[next];}
  if(after!=next&&walkSegment(x,z,nx(after),nz(after)))next=after;
  return new double[]{nx(next),nz(next)};
 }
 private static final class Shape{
  final double x0,x1,z0,z1,x,z,r,bottom,top;
  final double[] poly;final Shape[] slices;
  Shape(DataInputStream in,int depth)throws IOException{
   if(depth>2)throw new IOException("Nested collider slices");
   x0=in.readDouble();x1=in.readDouble();z0=in.readDouble();z1=in.readDouble();x=in.readDouble();z=in.readDouble();r=in.readDouble();bottom=in.readDouble();top=in.readDouble();
   int n=in.readInt();if(n<0||n>10000)throw new IOException("Invalid polygon");poly=new double[n*2];for(int i=0;i<poly.length;i++)poly[i]=in.readDouble();
   n=in.readInt();if(n<0||n>1000)throw new IOException("Invalid ray slices");slices=new Shape[n];for(int i=0;i<n;i++)slices[i]=new Shape(in,depth+1);
  }
  boolean hit(double px,double pz,double radius){
   if(r>=0){double a=px-x,b=pz-z,rr=r+radius;return a*a+b*b<rr*rr;}
   if(px+radius<x0||px-radius>x1||pz+radius<z0||pz-radius>z1)return false;
   if(poly.length<6)return true;boolean inside=true;
   for(int i=0;i<poly.length;i+=2){int j=(i+2)%poly.length;double ax=poly[i],az=poly[i+1],dx=poly[j]-ax,dz=poly[j+1]-az,u=px-ax,v=pz-az;
    if(dx*v-dz*u<0)inside=false;double t=Math.max(0,Math.min(1,(u*dx+v*dz)/Math.max(1e-12,dx*dx+dz*dz)));u-=dx*t;v-=dz*t;if(u*u+v*v<=radius*radius)return true;
   }return inside;
  }
  boolean rayHit(double px,double py,double pz,double ground){
   if(slices.length>0){for(Shape s:slices)if(py>=s.bottom&&py<=s.top&&s.hit(px,pz,.035))return true;return false;}
   double t=Double.isFinite(top)?top:ground+(poly.length>0?3.3:r>=0?1.3:x1-x0>15&&z1-z0>10?48:2.8);
   return py>=ground-.1&&py<=t&&hit(px,pz,.035);
  }
 }
}
