package com.lastsummer.game;
import com.mf.sdk.*;
import com.mf.sdk.annotation.MultiplayerMode;
@MultiplayerMode(type="elimination",title="Elimination")
public final class EliminationSession extends RoomSession implements ConfiguredGameSession<RoomConfig>{
 public EliminationSession(GameContext context,SessionConfig session,RoomConfig config,MapStore maps){super(context,session,config,maps,false);}
}
