package com.lastsummer.game;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class BattleTest {
 static final Arena OPEN=new Arena(){
  public double limit(){return 108;}public double spawnX(){return 0;}public double spawnZ(){return -19;}
  public double height(double x,double z){return 0;}public boolean free(double x,double z,double r){return Math.abs(x)<107&&Math.abs(z)<107;}
  public double ray(double x,double y,double z,double dx,double dy,double dz,double max,double step){return max;}
 };
 @Test void waitingAndAuthoritativeInput(){
  Battle b=new Battle(OPEN,false,8,42,(n,p)->{});
  b.join("p","p",false);assertFalse(b.start());b.join("q","q",false);assertTrue(b.start());
  Battle.View before=b.snapshot().actors().get(0);
  b.input("p",new Battle.Input(1,1000,0,0,1,0,0,false,true,false,false,0));
  b.tick(.02);assertEquals(before.x(),b.snapshot().actors().get(0).x());
  b.input("p",new Battle.Input(2,4.7,0,0,1,10,0,false,true,false,false,0));
  for(int i=0;i<10;i++)b.tick(.02);
  assertTrue(Math.abs(b.snapshot().actors().get(0).x()-before.x())<1.0);
  assertEquals(2,b.snapshot().actors().get(0).ack());
  b.leave("q",false);b.tick(.02);assertEquals("FINISHED",b.phase());assertEquals("p",b.snapshot().winner());
 }
 @Test void siegeCapsAndFiniteState(){
  Battle b=new Battle(OPEN,true,8,42,(n,p)->{});b.join("p","p",false);
  for(int i=0;i<7;i++)b.join("bot"+i,"bot"+i,true);
  assertTrue(b.start());
  for(int i=0;i<22_000;i++){b.tick(.02);if(i%5==0)assertTrue(b.snapshot().actors().stream().filter(a->a.kind().equals("monster")&&a.alive()).count()<=18);}
  for(var a:b.snapshot().actors())assertTrue(Double.isFinite(a.x())&&Double.isFinite(a.z())&&a.hp()>=0);
 }
}
