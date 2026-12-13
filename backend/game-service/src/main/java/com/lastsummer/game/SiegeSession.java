package com.lastsummer.game;
import com.mf.sdk.*;
import com.mf.sdk.annotation.MultiplayerMode;
@MultiplayerMode(type="siege",title="Последний рейс")
public final class SiegeSession extends RoomSession implements ConfiguredGameSession<RoomConfig>{
 public SiegeSession(GameContext context,SessionConfig session,RoomConfig config,MapStore maps){super(context,session,config,maps,true);}
}
