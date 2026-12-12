// Explicit mappings based on the source FBX material connections, rather than
// author-machine absolute paths or guessed filenames.
export function busTextureRole(meshName,materialName){
 const mesh=String(meshName||'').toLowerCase(),mat=String(materialName||'').toLowerCase();
 if(mat==='nambus_wheel_basecolor'||mesh.includes('wheel'))return 'wheel';
 if(mat==='nambus_basecolor'||mesh==='bus')return 'body';
 return null;
}
export const VAEL_TEXTURES=Object.freeze({vael:'eye texture 3.png',vaelkor:'eye texture ground.png'});
export function applyDiffuseTexture(material,map){
 if(!material||!map)return false;
 material.map=map;material.color?.set(0xffffff);
 material.transparent=false;material.opacity=1;material.alphaTest=0;material.alphaMap=null;
 material.needsUpdate=true;
 return true;
}
