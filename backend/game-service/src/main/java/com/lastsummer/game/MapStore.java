package com.lastsummer.game;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import java.nio.file.*;
import java.io.IOException;
import java.util.*;

@Component
public final class MapStore {
 public static final Set<String> IDS=Set.of("lastbus","sunset","mist","twilight","courtyard","mindbreak","yard","outskirts","swamp","demo");
 private final Map<String,Arena> maps;
 public MapStore(ObjectMapper json,@Value("\${tls.maps:dist/physics}") String directory) throws IOException {
  Map<String,Arena> loaded=new HashMap<>();
  for(String id:IDS){
   Path path=Path.of(directory,id+".json");
   if(!Files.isRegularFile(path))throw new IOException("Missing exported physical map: "+path+"; run npm run export:maps");
   JsonNode n=json.readTree(path.toFile());
   if(n.path("schema").asInt()!=2||!id.equals(n.path("id").asText()))throw new IOException("Invalid physical map "+path);
   loaded.put(id,new PhysicalMap(n));
  }
  maps=Map.copyOf(loaded);
 }
 public Arena get(String id){Arena a=maps.get(id);if(a==null)throw new IllegalArgumentException("Unknown map "+id);return a;}

 static final class PhysicalMap implements Arena {
  private final double limit,half,step,spawnX,spawnZ;
  private final int side,gridSide;
  private final float[] heights;
  private final byte[] access;
  private final Shape[][] buckets;
  private static final double CELL=4;
  PhysicalMap(JsonNode n){
   limit=n.path("limit").asDouble();half=n.path("half").asDouble();step=n.path("step").asDouble();side=n.path("side").asInt();
   spawnX=n.path("spawn").get(0).asDouble();spawnZ=n.path("spawn").get(1).asDouble();
   if(!(limit>0&&half>=limit&&step>0&&side>1&&side<3000)||n.path("heights").size()!=side*side||n.path("access").size()!=side*side)throw new IllegalArgumentException("Invalid map grid");
   heights=new float[side*side];access=new byte[side*side];
   for(int i=0;i<heights.length;i++){heights[i]=(float)n.path("heights").get(i).asDouble();access[i]=(byte)n.path("access").get(i).asInt();if(!Float.isFinite(heights[i]))throw new IllegalArgumentException("Invalid height");}
   gridSide=(int)Math.ceil(2*half/CELL)+1;
   @SuppressWarnings("unchecked") ArrayList<Shape>[] build=new ArrayList[gridSide*gridSide];
   for(JsonNode c:n.path("colliders")){
    Shape shape=new Shape(c);
    JsonNode b=c.path("rayBounds");
    double x0=b.path("x0").asDouble(shape.x0),x1=b.path("x1").asDouble(shape.x1),z0=b.path("z0").asDouble(shape.z0),z1=b.path("z1").asDouble(shape.z1);
    for(int z=cell(z0-1);z<=cell(z1+1);z++)for(int x=cell(x0-1);x<=cell(x1+1);x++){
     int i=z*gridSide+x;if(build[i]==null)build[i]=new ArrayList<>();build[i].add(shape);
    }
   }
   buckets=new Shape[build.length][];Shape[] empty=new Shape[0];
   for(int i=0;i<build.length;i++)buckets[i]=build[i]==null?empty:build[i].toArray(Shape[]::new);
  }
  public double limit(){return limit;} public double spawnX(){return spawnX;} public double spawnZ(){return spawnZ;}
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
   int i=(int)Math.round(grid(x)),j=(int)Math.round(grid(z));
   if(access[j*side+i]==0)return false;
   for(Shape c:at(x,z))if(c.hit(x,z,r))return false;return true;
  }
  public double ray(double x,double y,double z,double dx,double dy,double dz,double max,double step){
   if(max<=0)return 0;
   int n=Math.max(1,(int)Math.ceil(max/step));
   for(int i=1;i<=n;i++){
    double t=Math.min(max,i*step),px=x+dx*t,py=y+dy*t,pz=z+dz*t,h=height(px,pz);
    if(Math.abs(px)>half||Math.abs(pz)>half||py<h+.035)return t;
    for(Shape c:at(px,pz))if(c.rayHit(px,py,pz,h))return t;
   }return max;
  }
 }
 static final class Shape {
  final double x0,x1,z0,z1,x,z,r,bottom,top;
  final double[] poly;
  final Shape[] slices;
  Shape(JsonNode n){
   x=n.path("x").asDouble();z=n.path("z").asDouble();r=n.has("r")?n.path("r").asDouble():-1;
   x0=n.path("x0").asDouble(x-r);x1=n.path("x1").asDouble(x+r);z0=n.path("z0").asDouble(z-r);z1=n.path("z1").asDouble(z+r);
   bottom=n.path("bottom").asDouble(Double.NaN);top=n.path("top").asDouble(Double.NaN);
   JsonNode p=n.path("poly");poly=new double[p.size()*2];for(int i=0;i<p.size();i++){poly[i*2]=p.get(i).get(0).asDouble();poly[i*2+1]=p.get(i).get(1).asDouble();}
   JsonNode s=n.path("raySlices");slices=new Shape[s.size()];for(int i=0;i<s.size();i++)slices[i]=new Shape(s.get(i));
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
