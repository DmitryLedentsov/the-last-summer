package com.lastsummer.game;
/** Immutable physical map, shared across all session workers. Units are metres. */
public interface Arena {
 double limit();
 double spawnX();
 double spawnZ();
 double height(double x,double z);
 boolean free(double x,double z,double radius);
 /** Returns first obstruction along a normalized ray, or max. */
 double ray(double x,double y,double z,double dx,double dy,double dz,double max,double step);
 default double[] waypoint(double x,double z,double tx,double tz){return new double[]{tx,tz};}
}
