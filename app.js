// MAQUIPRO · STARTER PARA EL ESTUDIANTE
// Conserva el diseño HTML/CSS. Completa las secciones marcadas como TODO.
// Todas las acciones son simuladas: nunca controles maquinaria real.
const $ = id => document.getElementById(id);
let tasks=[];
const state={door:"cerrada",operation:"detenida",pending:null};
const feedback={
 "Abrir puerta":"Acceso de carga: apertura registrada.", "Cerrar puerta":"Acceso de carga: cierre registrado.",
 "Iniciar carga":"Operación de carga iniciada.", "Pausar operación":"Operación pausada.",
 "Detener equipos":"Orden de parada registrada.", "Confirmar tarea":"Tarea confirmada."
};
function notify(message){
 const toast=$("toast");toast.textContent=message;toast.classList.add("show");
 setTimeout(()=>toast.classList.remove("show"),2400);
}
function renderTasks(){
 $("taskCount").textContent=`${tasks.length} tareas`;
 const list=$("taskList");list.innerHTML="";
 if(!tasks.length){list.innerHTML='<p class="hint">Todavía no hay tareas registradas.</p>';return}
 tasks.forEach(t=>{const row=document.createElement("div");row.className="taskrow";row.textContent=t;list.appendChild(row)});
}
function executeAction(action,source="Interfaz"){
 const allowed=["Abrir puerta","Cerrar puerta","Iniciar carga","Pausar operación","Detener equipos","Confirmar tarea","Cancelar acción"];
 if(!allowed.includes(action)){notify("Acción no válida");return}
 if(action==="Abrir puerta")state.door="abierta";
 if(action==="Cerrar puerta")state.door="cerrada";
 if(action==="Iniciar carga")state.operation="en carga";
 if(action==="Pausar operación")state.operation="pausada";
 if(action==="Detener equipos")state.operation="detenida";
 const message=action==="Confirmar tarea"&&!state.pending?"No hay tarea pendiente; orden registrada.":feedback[action];
 state.pending=["Confirmar tarea","Cancelar acción"].includes(action)?null:action;
 tasks.push(`${action} · ${source} · ${new Date().toLocaleTimeString("es-ES")}`);
 renderTasks();notify(message||`Acción registrada: ${action}`);
}
document.querySelectorAll("[data-action]").forEach(b=>b.addEventListener("click",()=>executeAction(b.dataset.action,"Botón")));
document.querySelectorAll(".tab").forEach(tab=>tab.addEventListener("click",()=>{
 document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t===tab));
 document.querySelectorAll(".modepanel").forEach(p=>p.classList.remove("active"));
 $(tab.dataset.tab==="voice"?"voicePanel":"handsPanel").classList.add("active");
}));

// A · CONTROL POR VOZ
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
const recognition = Speech ? new Speech() : null;
let listening = false;
const commands = {
 "abrir puerta":"Abrir puerta", "cerrar puerta":"Cerrar puerta", "iniciar carga":"Iniciar carga",
 "pausar":"Pausar operación", "pausar operacion":"Pausar operación", "detener maquina":"Detener equipos",
 "detener equipos":"Detener equipos", "confirmar tarea":"Confirmar tarea"
};
function voiceState(message, active=false){
 $("voiceStatus").textContent=message;
 $("stateVoice").textContent="Voz: "+message;
 $("micBtn").classList.toggle("listening",active);
 $("micBtn").setAttribute("aria-pressed",String(active));
}
function stopVoice(){
 if(listening){listening=false;recognition.abort();voiceState("Reconocimiento detenido");}
}
if(recognition){
 recognition.lang="es-ES"; recognition.continuous=true; recognition.interimResults=false;
 recognition.onstart=()=>{if(listening)voiceState("Escuchando…",true);else recognition.abort();};
 recognition.onresult=e=>{
  if(!listening)return;
  for(let i=e.resultIndex;i<e.results.length;i++){
   if(!e.results[i].isFinal)continue;
   const text=e.results[i][0].transcript;
   $("voiceTranscript").textContent=text;
   const command=text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[.,!?¿¡;:]/g," ").trim().replace(/\s+/g," ");
   if(Object.hasOwn(commands,command)){executeAction(commands[command],"Voz");voiceState("Escuchando…",true);}
   else voiceState("Comando no reconocido",true);
  }
 };
 recognition.onerror=e=>{listening=false;voiceState(e.error==="not-allowed"?"Permiso de micrófono denegado":"Error de voz: "+e.error);};
 recognition.onend=()=>{if(listening)voiceState("Reconocimiento detenido");listening=false;};
 $("micBtn").onclick=()=>{
  if(listening)return stopVoice();
  stopCamera();
  try{listening=true;recognition.start();voiceState("Solicitando micrófono…");}
  catch(e){listening=false;voiceState("No se pudo iniciar el micrófono");}
 };
}else{voiceState("Navegador no compatible. Usa los botones.");$("micBtn").disabled=true;}

// B · MEDIAPIPE Y RECONOCIMIENTO DE GESTOS
const video=$("cameraVideo"), canvas=$("handCanvas"), ctx=canvas.getContext("2d");
let detector, loading, stream, frame, session=0, lastVideo=-1, lastFrame=0;
let history=[], candidate=null, since=0, lastAction=-Infinity, previous=null;
const base="https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
async function loadHands(){
 const {FilesetResolver,HandLandmarker}=await import(base+"/vision_bundle.mjs");
 const vision=await FilesetResolver.forVisionTasks(base+"/wasm");
 return HandLandmarker.createFromOptions(vision,{
  baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"},
  runningMode:"VIDEO",numHands:2
 });
}
// Distancia entre puntos de la mano, corregida por el tamaño del vídeo.
const dist=(a,b)=>Math.hypot((a.x-b.x)*(video.videoWidth/video.videoHeight||1),a.y-b.y);
function gesture(hands,time){
 if(!hands.length){history=[];return null;}
 const h=hands[0], size=dist(h[0],h[9]);
 if(hands.length===2){
  history=[];
  // Palmas próximas en el centro: distancia inferior al 75 % de la suma de sus tamaños.
  const a=h[9],b=hands[1][9],center=(a.x+b.x)/2;
  return center>0.3 && center<0.7 && dist(a,b)<(size+dist(hands[1][0],b))*0.75?"Detener equipos":null;
 }
 // La cámara está reflejada: 1-x representa la posición visible.
 history.push({x:1-h[0].x,y:h[0].y,time});
 history=history.filter(p=>time-p.time<=600);
 const first=history[0],dx=1-h[0].x-first.x;
 if(Math.abs(dx)>0.20 && Math.abs(h[0].y-first.y)<0.12){history=[];return dx<0?"Abrir puerta":"Cerrar puerta";}
 if(Math.abs(dx)>0.07 || size<0.025)return null;
 // Un dedo está extendido si su punta se aleja más de la muñeca que su articulación.
 const fingers=[8,12,16,20].filter(i=>dist(h[i],h[0])>dist(h[i-2],h[0])*1.15).length;
 if(fingers===4)return "Iniciar carga";
 if(fingers===0 && h[4].y<h[5].y-size*0.12 && h[4].y<h[3].y-size*0.22 && Math.abs(h[4].x-h[2].x)<(h[2].y-h[4].y)*1.3)return "Confirmar tarea";
 if(fingers===0 && [8,12,16,20].every(i=>dist(h[i],h[9])<size))return "Pausar operación";
 return null;
}
function processHands(hands,time){
 const action=gesture(hands,time);
 if(action!==candidate){candidate=action;since=time;}
 if(!action){if(time-since>200)previous=null;$("handStatus").textContent=hands.length?"Manos detectadas":"Cámara activa. Muestra una mano.";return;}
 const swipe=action==="Abrir puerta" || action==="Cerrar puerta";
 if(previous!==action || swipe){
  if((swipe || time-since>=850) && time-lastAction>=1500){
   executeAction(action,"Gesto");lastAction=time;previous=action;
  }
 }
 $("handStatus").textContent=previous===action?"Gesto reconocido: "+action:"Mantén el gesto: "+action;
}
function drawHands(hands){
 if(canvas.width!==video.clientWidth)canvas.width=video.clientWidth;
 if(canvas.height!==video.clientHeight)canvas.height=video.clientHeight;
 ctx.clearRect(0,0,canvas.width,canvas.height);
 const scale=Math.max(canvas.width/video.videoWidth,canvas.height/video.videoHeight);
 const w=video.videoWidth*scale,h=video.videoHeight*scale;
 ctx.fillStyle="#ffd04a";
 for(const hand of hands)for(const p of hand){
  ctx.beginPath();ctx.arc(p.x*w+(canvas.width-w)/2,p.y*h+(canvas.height-h)/2,4,0,Math.PI*2);ctx.fill();
 }
}

// C · CÁMARA Y PRIVACIDAD
function showCamera(active){
 video.hidden=canvas.hidden=!active;$("cameraPlaceholder").hidden=active;
 video.style.display=canvas.style.display=active?"block":"none";
 $("startCamera").disabled=active;$("stopCamera").disabled=!active;
 $("stateCamera").textContent="Cámara: "+(active?"activa":"apagada");
}
function stopCamera(message="Cámara apagada."){
 session++;cancelAnimationFrame(frame);
 if(stream)stream.getTracks().forEach(t=>t.stop());
 stream=null;video.pause();video.srcObject=null;showCamera(false);
 ctx.clearRect(0,0,canvas.width,canvas.height);
 history=[];candidate=previous=null;lastAction=-Infinity;lastVideo=-1;lastFrame=0;
 $("handStatus").textContent=message;
}
function analyze(time){
 if(!stream)return;
 try{
  if(video.readyState>=2 && video.currentTime!==lastVideo && time-lastFrame>=65){
   lastVideo=video.currentTime;lastFrame=time;
   const hands=detector.detectForVideo(video,time).landmarks;
   drawHands(hands);processHands(hands,time);
  }
  frame=requestAnimationFrame(analyze);
 }catch(e){stopCamera("Error al detectar manos. Usa los botones.");}
}
async function startCamera(){
 stopVoice();const current=++session;
 $("startCamera").disabled=true;$("stopCamera").disabled=false;
 $("handStatus").textContent="Solicitando permiso de cámara…";
 try{
  const camera=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480}}});
  if(current!==session){camera.getTracks().forEach(t=>t.stop());return;}
  stream=camera;video.srcObject=stream;showCamera(true);
  stream.getVideoTracks().forEach(t=>t.onended=()=>{if(current===session)stopCamera("Cámara desconectada");});
  $("handStatus").textContent="Cargando MediaPipe…";
  await video.play();
  if(!detector)detector=await (loading ||= loadHands().catch(e=>{loading=null;throw e;}));
  if(current===session)frame=requestAnimationFrame(analyze);
 }catch(e){if(current===session)stopCamera(e.name==="NotAllowedError"?"Permiso de cámara denegado":"Error de cámara o MediaPipe. Usa localhost y comprueba Internet.");}
}
showCamera(false);
$("startCamera").onclick=startCamera;$("stopCamera").onclick=()=>stopCamera();
document.querySelectorAll(".tab").forEach(t=>t.addEventListener("click",()=>t.dataset.tab==="voice"?stopCamera():stopVoice()));
window.addEventListener("pagehide",()=>{stopVoice();stopCamera();});

// D · VISOR 3D CON THREE.JS
async function init3D(){
 const view=$("threeCanvas"), controls=["rotate3d","zoomIn3d","zoomOut3d","reset3d"].map($);
 controls.forEach(b=>b.disabled=true);
 try{
  const T=await import("https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js");
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(42,1,0.1,100);
  const renderer=new T.WebGLRenderer({canvas:view,antialias:true,alpha:true});
  scene.add(new T.HemisphereLight(0xffffff,0x596573,2));
  const light=new T.DirectionalLight(0xffffff,2.5);light.position.set(4,8,5);scene.add(light);
  const machine=new T.Group();scene.add(machine);
  const yellow=0xe9aa16,dark=0x222b31,steel=0x67737c,glass=0x426b86;
  function box(w,h,d,x,y,z,color,rotation=0){
   const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color}));
   mesh.position.set(x,y,z);mesh.rotation.z=rotation;machine.add(mesh);
  }
  // Orugas, ruedas, carrocería, cabina, brazo y cucharón.
  for(const z of [-0.86,0.86]){
   box(2.85,0.5,0.6,0,0.35,z,dark);
   for(let i=0;i<8;i++)box(0.27,0.07,0.65,-1.15+i*0.33,0.63,z,steel);
   for(let i=0;i<6;i++){
    const wheel=new T.Mesh(new T.CylinderGeometry(0.24,0.24,0.62,16),new T.MeshStandardMaterial({color:steel}));
    wheel.rotation.x=Math.PI/2;wheel.position.set(-1.12+i*0.45,0.35,z);machine.add(wheel);
   }
  }
  box(2.45,0.23,1.45,0,0.78,0,steel);
  box(2.15,0.75,1.58,-0.22,1.3,0,yellow);
  box(0.93,1.17,0.73,0.38,2.02,0.44,dark);
  box(0.96,0.72,0.025,0.38,2.15,0.82,glass);
  box(0.025,0.72,0.67,0.85,2.15,0.44,glass);
  box(1.02,0.13,0.83,0.38,2.66,0.44,yellow);
  box(0.30,1.89,0.34,1.175,2.29,-0.30,yellow,-0.65);
  box(0.24,2.18,0.30,2.20,2.045,-0.30,yellow,0.42);
  box(0.75,0.13,0.66,2.8,0.45,-0.30,steel);
  box(0.13,0.55,0.66,2.5,0.66,-0.30,steel);
  for(const z of [-0.62,0.02])box(0.69,0.46,0.09,2.8,0.66,z,steel);
  machine.position.x=-0.65;scene.add(new T.GridHelper(12,24));
  let angle=0.78,zoom=8.5;
  function render(){
   const w=view.clientWidth,h=view.clientHeight;if(!w||!h)return;
   renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
   camera.position.set(Math.sin(angle)*zoom,zoom*0.48,Math.cos(angle)*zoom);camera.lookAt(0,1.35,0);
   renderer.render(scene,camera);
  }
  controls[0].onclick=()=>{angle+=Math.PI/6;render();};
  controls[1].onclick=()=>{zoom=Math.max(4.5,zoom-0.8);render();};
  controls[2].onclick=()=>{zoom=Math.min(14,zoom+0.8);render();};
  controls[3].onclick=()=>{angle=0.78;zoom=8.5;render();};
  window.addEventListener("resize",render);render();controls.forEach(b=>b.disabled=false);
  view.parentElement.querySelector(".hint").textContent+=" Ficha: excavadora sobre orugas, con brazo y cucharón para excavación y movimiento de tierras.";
 }catch(e){view.parentElement.querySelector(".hint").textContent="No se pudo cargar el visor 3D. Comprueba Internet y WebGL.";}
}
init3D();
renderTasks();
