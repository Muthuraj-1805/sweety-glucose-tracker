import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CanvasTexture, PMREMGenerator, Shape, Vector2 } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { StaticMeter } from './HealthcareVisual.jsx';

function roundedShape(width, height, radius) {
  const x = -width / 2, y = -height / 2, s = new Shape();
  s.moveTo(x + radius, y); s.lineTo(x + width - radius, y); s.quadraticCurveTo(x + width, y, x + width, y + radius);
  s.lineTo(x + width, y + height - radius); s.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  s.lineTo(x + radius, y + height); s.quadraticCurveTo(x, y + height, x, y + height - radius); s.lineTo(x, y + radius); s.quadraticCurveTo(x, y, x + radius, y); return s;
}
function GoldStudio() {
  const { gl, scene, camera, invalidate } = useThree();
  useEffect(() => {
    // Procedural studio lights provide real environment reflections without an HDR download.
    const room = new RoomEnvironment();
    const generator = new PMREMGenerator(gl);
    const target = generator.fromScene(room, .025);
    const previous = scene.environment;
    scene.environment = target.texture;
    room.dispose(); generator.dispose(); invalidate();
    // Demand rendering needs a fresh frame after reflective shaders finish compiling,
    // especially when reduced motion leaves no continuous animation to request it.
    let mounted = true;
    const refresh = () => { if (mounted) invalidate(); };
    gl.compileAsync(scene, camera).then(refresh, refresh);
    return () => { mounted = false; scene.environment = previous; target.dispose(); };
  }, [gl, scene, camera, invalidate]);
  return null;
}
function GoldMaterial() {
  return <meshPhysicalMaterial color="#FFD700" metalness={1} roughness={.17} clearcoat={.8} clearcoatRoughness={.12}/>;
}
function Meter({ animate }) {
  const group = useRef(null);
  const { invalidate } = useThree();
  const body = useMemo(() => roundedShape(1.62, 2.4, .36), []);
  const face = useMemo(() => roundedShape(1.48, 2.25, .30), []);
  const bezel = useMemo(() => roundedShape(1.34, .98, .16), []);
  const screen = useMemo(() => roundedShape(1.25, .88, .13), []);
  const drop = useMemo(() => [new Vector2(0, -.32), new Vector2(.2, -.25), new Vector2(.28, -.05), new Vector2(.22, .16), new Vector2(.1, .36), new Vector2(0, .57)], []);
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 340;
    const c = canvas.getContext('2d'); c.fillStyle = '#173e42'; c.fillRect(0, 0, 512, 340);
    c.fillStyle = '#FFF8B0'; c.textAlign = 'center'; c.font = '30px sans-serif'; c.fillText('S W E E T Y', 256, 76);
    c.strokeStyle = '#FFD700'; c.lineWidth = 10; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(85, 200); c.lineTo(165, 200); c.lineTo(204, 140); c.lineTo(256, 250); c.lineTo(299, 180); c.lineTo(425, 180); c.stroke();
    return new CanvasTexture(canvas);
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(() => { invalidate(); if (!animate) return; const timer = setInterval(invalidate, 1000 / 30); return () => clearInterval(timer); }, [animate, invalidate]);
  useFrame(state => {
    const t = state.clock.elapsedTime;
    group.current.position.y = animate ? Math.sin(t * .8) * .10 : 0;
    group.current.rotation.y = -.23 + (animate ? Math.sin(t * .5) * .1 + state.pointer.x * .12 : 0);
  });
  return <group ref={group} rotation={[.08, -.23, -.14]}>
    <mesh position={[0, 0, -.13]}><extrudeGeometry args={[body, { depth: .28, bevelEnabled: true, bevelSegments: 5, steps: 1, bevelSize: .09, bevelThickness: .09, curveSegments: 18 }]}/><GoldMaterial/></mesh>
    <mesh position={[0, 0, .246]}><shapeGeometry args={[face]}/><meshPhysicalMaterial color="#f3f7f6" roughness={.25} clearcoat={.8}/></mesh>
    <mesh position={[0, .37, .268]}><shapeGeometry args={[bezel]}/><GoldMaterial/></mesh>
    <mesh position={[0, .37, .278]}><shapeGeometry args={[screen]}/><meshStandardMaterial color="#173e42" roughness={.4}/></mesh>
    <mesh position={[0, .37, .282]}><planeGeometry args={[1.13, .75]}/><meshBasicMaterial map={texture}/></mesh>
    <mesh position={[0, -.64, .28]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[.20, .20, .08, 48]}/><GoldMaterial/></mesh>
    <mesh position={[0, -.64, .33]}><boxGeometry args={[.16, .025, .012]}/><meshStandardMaterial color="#14212b"/></mesh>
    <mesh position={[0, -.64, .33]}><boxGeometry args={[.025, .16, .012]}/><meshStandardMaterial color="#14212b"/></mesh>
    <mesh position={[0, -1.38, -.02]}><boxGeometry args={[.25, .58, .07]}/><meshStandardMaterial color="#f5faf7"/></mesh>
    <mesh position={[1.12, -.05, .3]} rotation={[0, 0, -.22]}><latheGeometry args={[drop, 48]}/><meshPhysicalMaterial color="#d36373" metalness={.08} roughness={.16} clearcoat={1}/></mesh>
    <mesh position={[0, -1.15, -.02]}><boxGeometry args={[.34, .12, .11]}/><GoldMaterial/></mesh>
    <mesh position={[-1.13, .8, -.1]}><icosahedronGeometry args={[.16, 0]}/><GoldMaterial/></mesh>
  </group>;
}
export default function MeterScene({ animate }) {
  // Retain the last frame for demand rendering, including reduced motion and theme repaints.
  return <Canvas data-testid="meter-canvas" frameloop="demand" dpr={[1, 1.5]} camera={{ position: [0, 0, 5.6], fov: 38 }} gl={{ antialias: true, powerPreference: 'low-power', alpha: true, preserveDrawingBuffer: true }} fallback={<StaticMeter/>}>
    <GoldStudio/><ambientLight intensity={.9}/><directionalLight position={[3, 5, 6]} intensity={2.5}/><directionalLight position={[-4, 1, 3]} intensity={.8} color="#FFF8B0"/><Meter animate={animate}/>
  </Canvas>;
}
