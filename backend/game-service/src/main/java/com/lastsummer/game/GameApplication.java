package com.lastsummer.game;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import com.mf.sdk.annotation.MultiplayerGame;
@SpringBootApplication
@MultiplayerGame(type="last-summer",title="The Last Summer",version="0.1.0")
public class GameApplication {
 public static void main(String[] args){SpringApplication.run(GameApplication.class,args);}
}
