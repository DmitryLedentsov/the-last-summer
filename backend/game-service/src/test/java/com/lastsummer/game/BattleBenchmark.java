package com.lastsummer.game;
import java.util.*;
/** Standalone JVM CPU microbenchmark, not a transport or GPU benchmark. */
public class BattleBenchmark {
 public static void main(String[] args)throws Exception{
  Arena map=new Arena(){public double limit(){return 108;}public double spawnX(){return 0;}public double spawnZ(){return -19;}public double height(double x,double z){return 0;}public boolean free(double x,double z,double r){return Math.abs(x)<107&&Math.abs(z)<107;}public double ray(double x,double y,double z,double dx,double dy,double dz,double max,double step){return max;}};
  if(args.length>0)map=ArenaFile.load(java.nio.file.Path.of(args[0]),"lastbus");
  long[] samples=new long[4000];long actors=0;int idx=0,maxActors=0;
  for(int round=0;round<16;round++){
   Battle b=new Battle(map,true,8,round,(n,p)->{});b.join("human","human",false);for(int i=0;i<7;i++)b.join("bot"+i,"bot"+i,true);b.start();
   for(int i=0;i<21000&&b.phase().equals("RUNNING");i++){
    long t=System.nanoTime();b.tick(.02);if(i%3==0){var state=b.wireSnapshot();actors+=state.actors().size();maxActors=Math.max(maxActors,state.actors().size());}
    long delta=System.nanoTime()-t;if(i>2800&&i%80==0&&idx<samples.length)samples[idx++]=delta;
   }
  }
  if(idx==0)throw new AssertionError("No samples");Arrays.sort(samples,0,idx);
  System.out.printf(Locale.ROOT,"samples=%d p50=%.3fms p95=%.3fms max=%.3fms snapshotActorSum=%d maxActors=%d%n",idx,samples[idx/2]/1e6,samples[(int)(idx*.95)]/1e6,samples[idx-1]/1e6,actors,maxActors);
 }
}
