package com.lastsummer.game;

import com.mf.sdk.*;
import java.util.Map;

/** One room, one authoritative Battle. Framework owns admission, publication and workers. */
abstract class RoomSession implements ConfiguredGameSession<RoomConfig> {
 final GameContext context;final RoomConfig config;final Battle battle;final boolean siege;
 private double publicationElapsed,finishedAt=-1;private boolean ended;private String publishedPhase="";
 RoomSession(GameContext context,SessionConfig session,RoomConfig config,MapStore maps,boolean siege){
  this.context=context;this.config=config;this.siege=siege;
  int cap=session.getMaxPlayers();
  if(cap<2||cap>8||config.botCount()>=cap)throw new IllegalArgumentException("Invalid room capacity/bot count");
  if(siege&&!config.mapId().equals("lastbus"))throw new IllegalArgumentException("Last Bus requires lastbus map");
  if(config.botCount()>0&&!context.botsEnabled())throw new IllegalArgumentException("Bots disabled");
  battle=new Battle(maps.get(config.mapId()),siege,cap,context.sessionId().hashCode(),(name,payload)->context.events().emit(name,payload));
 }
 @Override public void onStart(){
  context.setVisibility(SessionVisibility.PUBLIC);context.setJoinPolicy(JoinPolicy.OPEN);
  context.setState("room",Map.of("ownerId",context.ownerId(),"mapId",config.mapId(),"mode",siege?"siege":"elimination"));
  for(int i=0;i<config.botCount();i++){final int n=i+1;context.addBot(new GameBot(){@Override public String name(){return "Сталкер "+n;}});}
  publish();
 }
 @Override public void onJoin(Player player){battle.join(player.id(),player.username(),player.isBot());publish();}
 @Override public void onLeave(Player player,LeaveReason reason){battle.leave(player.id(),reason==LeaveReason.DISCONNECTED);if(battle.phase().equals("WAITING")&&context.ownerId().equals(player.id())&&reason!=LeaveReason.DISCONNECTED)battle.cancel();publish();}
 @Override public void onAction(Player player,GameAction action){
  if(action==null||action.type()==null||player.isBot())return;
  switch(action.type()){
   case "START_MATCH" -> {
    if(!context.ownerId().equals(player.id())){context.events().emitTo(player.id(),"REJECTED",Map.of("message","Только владелец может начать"));return;}
    if(battle.start()){context.setJoinPolicy(JoinPolicy.CLOSED);context.setVisibility(SessionVisibility.UNLISTED);publish();}
    else context.events().emitTo(player.id(),"REJECTED",Map.of("message","Недостаточно участников"));
   }
   case "INPUT" -> battle.input(player.id(),action.payloadAs(Battle.Input.class));
   case "SMOKE" -> battle.smoke(player.id());
   case "INTERACT" -> battle.interact(player.id());
   default -> {}
  }
 }
 @Override public void tick(Tick tick){
  battle.tick(tick.deltaSeconds());
  double now=tick.nowEpochMs()/1000.0;
  if(!publishedPhase.equals(battle.phase())){publicationElapsed=0;publish();}
  else if(battle.phase().equals("RUNNING")){publicationElapsed+=tick.deltaSeconds();if(publicationElapsed>=.05-1e-8){publicationElapsed=Math.max(0,publicationElapsed-.05);publish();}}
  if(battle.phase().equals("FINISHED")){if(finishedAt<0)finishedAt=now;if(now-finishedAt>=12)ended=true;}
 }
 private void publish(){publishedPhase=battle.phase();context.setState("world",battle.wireSnapshot());}
 @Override public GameStatus status(){return ended?GameStatus.FINISHED:battle.phase().equals("WAITING")?GameStatus.WAITING:GameStatus.RUNNING;}
}
