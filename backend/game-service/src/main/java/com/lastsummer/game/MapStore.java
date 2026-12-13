package com.lastsummer.game;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import java.nio.file.*;
import java.io.IOException;
import java.util.*;
@Component
public final class MapStore {
 public static final Set<String> IDS=Set.of("lastbus","sunset","mist","twilight","courtyard","mindbreak","yard","outskirts","swamp","demo");
 private final Map<String,Arena> maps;
 public MapStore(@Value("${tls.maps:dist/physics}") String directory)throws IOException{
  Map<String,Arena> loaded=new HashMap<>();
  for(String id:IDS){Path path=Path.of(directory,id+".bin");if(!Files.isRegularFile(path))throw new IOException("Missing map "+path+"; run npm run export:maps");loaded.put(id,ArenaFile.load(path,id));}
  maps=Map.copyOf(loaded);
 }
 public Arena get(String id){Arena a=maps.get(id);if(a==null)throw new IllegalArgumentException("Unknown map "+id);return a;}
}
