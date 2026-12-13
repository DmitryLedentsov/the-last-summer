package com.lastsummer.game;
import jakarta.validation.constraints.*;
public record RoomConfig(@NotBlank String mapId,@Min(0) @Max(7) int botCount) {}
