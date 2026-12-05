const chords=[['E♭m9',['Eb3','Gb3','Bb3','Db4','F4']],['G♭/A♭',['Ab2','Gb3','Bb3','Db4']],['A♭/B♭',['Bb2','Ab3','C4','Eb4']],['B♭',['Bb2','F3','Bb3','D4']],['B/D♭',['Db3','B3','Eb4','Gb4']],['A♭',['Ab2','Eb3','Ab3','C4']],['G♭',['Gb2','Db3','Gb3','Bb3']]];
const $=id=>document.getElementById(id),pad=$('pad');let synth,filter,gain,guitarGate,pickNoise,ready=false,pointer=null,current=-1;
chords.forEach(([name])=>{const el=document.createElement('div');el.className='chord';el.textContent=name;$('columns').append(el)});
$('start').onclick=async()=>{try{if(!window.Tone)throw Error('音频库加载失败，请检查网络后刷新。');await Tone.start();if(!synth){const limiter=new Tone.Limiter(-3).toDestination();gain=new Tone.Volume(+$('volume').value).connect(limiter);filter=new Tone.Filter({frequency:900,type:'lowpass',Q:4,rolloff:-24}).connect(gain);guitarGate=new Tone.Gain(1).connect(filter);const body=new Tone.Filter({frequency:180,type:'highpass'}).connect(guitarGate);synth=new Tone.PolySynth(Tone.Synth,{oscillator:{type:'sawtooth'},envelope:{attack:.035,decay:.2,sustain:.65,release:.15},volume:0}).connect(guitarGate);const pickFilter=new Tone.Filter(2400,'highpass').connect(guitarGate);pickNoise=new Tone.NoiseSynth({noise:{type:'white'},envelope:{attack:.001,decay:.018,sustain:0,release:.012},volume:-30}).connect(pickFilter);}ready=true;$('start').textContent='声音已开启';$('status').textContent='按住演奏 · 松手停止 · 向上增加哇音';}catch(e){$('status').textContent=e.message;}};
function move(e){const r=pad.getBoundingClientRect(),x=Math.max(0,Math.min(r.width,e.clientX-r.left)),y=Math.max(0,Math.min(r.height,e.clientY-r.top)),i=Math.min(6,Math.floor(x/r.width*7)),w=screenWah(e.clientY);filter.frequency.rampTo(900*Math.pow(4,w),.04);filter.Q.rampTo(4,.04);if(i!==current){synth.releaseAll();if(current<0)strumChord(chords[i][1]);current=i;}[...$('columns').children].forEach((el,n)=>el.classList.toggle('active',n===i));$('name').textContent=chords[i][0];$('wah').textContent=`WAH ${w>0?'+':''}${Math.round(w*100)}%`;$('dot').style.cssText=`display:block;left:${x}px;top:${y}px`;}
pad.onpointerdown=e=>{if(!ready){$('status').textContent='请先点击「开启声音」。';return}if(pointer!==null)return;pointer=e.pointerId;pad.setPointerCapture(pointer);move(e)};pad.onpointermove=e=>{if(e.pointerId===pointer)move(e)};
function stop(){guitarGate?.gain.rampTo(0,.015);synth?.releaseAll();pointer=null;current=-1;$('dot').style.display='none';[...$('columns').children].forEach(el=>el.classList.remove('active'));}pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=stop;window.onblur=stop;document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});$('volume').oninput=e=>gain?.volume.rampTo(+e.target.value,.05);
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else $('status').textContent='iPhone：在 Safari 分享菜单中选择「添加到主屏幕」，再从主屏幕打开。';}catch{$('status').textContent='请使用 Safari 分享菜单「添加到主屏幕」后打开，或横屏演奏。'}};

// Four-corner funk sequencer, gated by the existing touch gesture.
const motionBar=document.createElement('div');motionBar.style.cssText='display:flex;gap:10px;align-items:center;flex-wrap:wrap';motionBar.innerHTML='<button id="motion">开启倾斜鼓机</button><button id="calibrate">校准中心</button><span id="groove" role="status">114 BPM · 8拍 · 16分 · 按住并倾斜</span>';pad.before(motionBar);
const patterns=[{name:'左上 · Pocket',k:[0,6,10],s:[4,12],h:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]},{name:'右上 · Syncopated',k:[0,3,7,10,14],s:[4,12],h:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]},{name:'左下 · Ghost Funk',k:[0,6,8,11],s:[4,12],ghost:[3,7,10,15],h:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]},{name:'右下 · Broken Funk',k:[0,5,8,14],s:[4,11,12],h:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]}];
// Two bars of 4/4: 32 sixteenth-note steps, with all nine kit voices.
patterns.forEach((p,i)=>{
 p.name=['左上 · Main','右上 · Open','左下 · Light','右下 · Fill'][i];
 p.k=[0,4,8,12,16,20,24,28];
 p.s=[4,12,20,28];p.ghost=i===2?[11,27]:[];
 p.open=i===1?[6,14,22,30]:[14,30];
 p.h=Array.from({length:32},(_,n)=>n).filter(n=>!p.open.includes(n));
 p.crash=i===3?[0]:[];p.ride=[];
 p.high=i===3?[27]:[];p.mid=i===3?[29]:[];p.low=i===3?[30,31]:[];
});

let enabled=false,baseline=null,lastOrientation=null,corner=-1,smoothX=0,smoothY=0,drumBus,kick,snare,hat,openHat,crash,ride,toms,step=0,loop;
function selectCorner(x,y,previous){const threshold=previous<0?6:3;if(Math.abs(x)<threshold||Math.abs(y)<threshold)return -1;return (y>0?2:0)+(x>0?1:0)}
function initDrums(){if(drumBus)return;drumBus=new Tone.Gain(0).connect(gain);kick=new Tone.MembraneSynth({pitchDecay:.025,octaves:5,envelope:{attack:.001,decay:.14,sustain:0,release:.08},volume:-5}).connect(drumBus);const sf=new Tone.Filter(1200,'highpass').connect(drumBus);snare=new Tone.NoiseSynth({noise:{type:'white'},envelope:{attack:.001,decay:.1,sustain:0},volume:-12}).connect(sf);const hf=new Tone.Filter(7000,'highpass').connect(drumBus);hat=new Tone.NoiseSynth({noise:{type:'white'},envelope:{attack:.001,decay:.025,sustain:0},volume:-19}).connect(hf);openHat=new Tone.NoiseSynth({noise:{type:'white'},envelope:{attack:.001,decay:.24,sustain:0},volume:-21}).connect(hf);
crash=new Tone.MetalSynth({frequency:180,envelope:{attack:.001,decay:1.1,release:.1},harmonicity:5.1,modulationIndex:32,resonance:3500,octaves:1.5,volume:-24}).connect(drumBus);
ride=new Tone.MetalSynth({frequency:320,envelope:{attack:.001,decay:.25,release:.05},harmonicity:3.1,modulationIndex:16,resonance:5000,octaves:1,volume:-26}).connect(drumBus);
toms=['G3','D3','A2'].map(()=>new Tone.MembraneSynth({pitchDecay:.02,octaves:2,envelope:{attack:.001,decay:.18,sustain:0,release:.1},volume:-12}).connect(drumBus));
Tone.Transport.bpm.value=114;loop=new Tone.Loop(time=>{const p=patterns[corner];if(enabled&&pointer!==null&&p){if(p.k.includes(step))kick.triggerAttackRelease('C1','32n',time,.9);if(p.s.includes(step))snare.triggerAttackRelease('32n',time,.8);else if(p.ghost?.includes(step))snare.triggerAttackRelease('32n',time,.22);if(p.h.includes(step)){openHat.triggerRelease(time);hat.triggerAttackRelease('64n',time,step%2?.45:.7);}
if(p.open.includes(step))openHat.triggerAttackRelease('16n',time,.7);
if(p.crash.includes(step))crash.triggerAttackRelease('C4','16n',time,.65);
if(p.ride.includes(step))ride.triggerAttackRelease('E4','32n',time,.5);
['high','mid','low'].forEach((key,i)=>{if(p[key].includes(step))toms[i].triggerAttackRelease(['G3','D3','A2'][i],'16n',time,.7)});}step=(step+1)%32;},'16n').start(0);Tone.Transport.start();}
function gateDrums(){renderTilt();drumBus?.gain.rampTo(enabled&&pointer!==null&&corner>=0?1:0,.015);$('groove').textContent=corner<0?'114 BPM · 8拍 · 16分 · 中心静音':`114 BPM · 8拍 · 16分 · ${patterns[corner].name}${pointer===null?' · 按住播放':''}`;}
function orient(e){if(!enabled||e.beta===null||e.gamma===null)return;lastOrientation={beta:e.beta,gamma:e.gamma};if(!baseline){if(pointer===null){renderTilt();return;}baseline={...lastOrientation};}const a=(screen.orientation?.angle??window.orientation??0)*Math.PI/180,dx=e.gamma-baseline.gamma,dy=((e.beta-baseline.beta+540)%360)-180;smoothX=.5*smoothX+.5*(dx*Math.cos(a)+dy*Math.sin(a));smoothY=.5*smoothY+.5*(dy*Math.cos(a)-dx*Math.sin(a));corner=selectCorner(smoothX,smoothY,corner);gateDrums();}
window.addEventListener('deviceorientation',orient);
$('motion').onclick=async()=>{if(enabled){enabled=false;corner=-1;gateDrums();$('motion').textContent='开启倾斜鼓机';return}if(!ready){$('status').textContent='先开启声音，再开启倾斜鼓机。';return}try{if(!window.isSecureContext)throw Error('倾斜控制需要 HTTPS，请打开 GitHub Pages 链接。');if(!window.DeviceOrientationEvent)throw Error('此设备不支持方向传感器。');if(typeof DeviceOrientationEvent.requestPermission==='function'&&await DeviceOrientationEvent.requestPermission()!=='granted')throw Error('未获运动权限；请在 Safari 中允许访问。');initDrums();enabled=true;baseline=null;lastOrientation=null;smoothX=smoothY=0;$('motion').textContent='关闭倾斜鼓机';$('status').textContent='每次按下自动设为中心，按住后向四个角轻倾，X/Y 各约 6° 即触发。';setTimeout(()=>{if(enabled&&!lastOrientation)$('status').textContent='尚未收到传感器数据，请检查 Safari 运动权限。'},3000);}catch(e){$('status').textContent=e.message}};
$('calibrate').onclick=()=>{if(lastOrientation){baseline={...lastOrientation};smoothX=smoothY=0;corner=-1;gateDrums();}else $('status').textContent='请先开启倾斜鼓机并允许运动权限。'};
window.addEventListener('orientationchange',()=>{baseline=null;corner=-1;smoothX=smoothY=0;gateDrums()});
pad.addEventListener('pointerdown',()=>{if(pointer===null||!enabled)return;baseline=lastOrientation?{...lastOrientation}:null;smoothX=smoothY=0;corner=-1;gateDrums();});for(const event of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(event,gateDrums);window.addEventListener('blur',gateDrums);document.addEventListener('visibilitychange',gateDrums);

// Visual orientation monitor; sensor values are relative to the current touch baseline.
const tilt=document.createElement('div');tilt.id='tilt';tilt.style.cssText='position:absolute;right:10px;top:10px;width:126px;height:126px;pointer-events:none;background:#ffffffc9;border:2px solid #191919;border-radius:50%;overflow:hidden';
tilt.innerHTML='<svg viewBox="0 0 120 120" width="100%" height="100%" aria-label="实时倾斜仪"><path d="M60 0V120M0 60H120" stroke="#888"/><circle cx="60" cy="60" r="18" fill="none" stroke="#777" stroke-dasharray="3 3"/><g font-family="Arial" font-size="10" text-anchor="middle"><text x="30" y="30">Main</text><text x="90" y="30">Open</text><text x="30" y="97">Light</text><text x="90" y="97">Fill</text></g><circle cx="60" cy="60" r="3" fill="#191919"/><circle id="tilt-ball" cx="60" cy="60" r="7" fill="#259fe9" stroke="#191919" stroke-width="2"/></svg>';
pad.append(tilt);const tiltText=document.createElement('span');tiltText.id='tilt-text';tiltText.style.cssText='font-size:14px';motionBar.append(tiltText);
function renderTilt(){if(!$('tilt-ball'))return;const x=enabled?smoothX:0,y=enabled?smoothY:0,scale=48/Math.max(18,Math.hypot(x,y));$('tilt-ball').setAttribute('cx',60+x*scale);$('tilt-ball').setAttribute('cy',60+y*scale);$('tilt-ball').setAttribute('fill',enabled&&pointer!==null&&corner>=0?'#ff7851':'#259fe9');$('tilt-text').textContent=!enabled?'倾斜仪未开启':!baseline?'按下设定中心':`X ${Math.round(x)}° / Y ${Math.round(y)}°`;}
renderTilt();

motionBar.style.display='none';
pad.append($('status'));
$('status').textContent='轻触开始 · 允许运动访问后即可倾斜演奏';
const launch=document.createElement('button');
launch.textContent='轻触开始';launch.id='launch';pad.append(launch);
launch.onclick=async()=>{
 launch.disabled=true;
 try{
 const permission=typeof window.DeviceOrientationEvent?.requestPermission==='function'
 ? DeviceOrientationEvent.requestPermission().catch(()=> 'denied')
 : Promise.resolve(window.DeviceOrientationEvent?'granted':'unavailable');
 const audioStart=$('start').onclick();
 if(document.documentElement.requestFullscreen&&!document.fullscreenElement)document.documentElement.requestFullscreen().catch(()=>{});
 await audioStart;
 if(!ready)throw Error($('status').textContent);
 const result=await permission;
 if(result==='granted'){initDrums();enabled=true;baseline=null;lastOrientation=null;smoothX=smoothY=0;}
 $('status').textContent=result==='granted'?'114 BPM · 8拍 · 按下校准，倾斜切换鼓点':'114 BPM · 8拍 · 运动权限不可用，仍可触控和弦';
 launch.remove();
 }catch(e){$('status').textContent=e.message;launch.disabled=false;launch.textContent='轻触重试';}
};

$('name').textContent=chords[0][0];

function strumChord(notes,when,up=false){
 const t=when??(Tone.now()+.008);
 guitarGate.gain.cancelScheduledValues(Tone.now());
 guitarGate.gain.setValueAtTime(1,t);
 let voiced=notes.map(n=>{let midi=Tone.Frequency(n).toMidi();while(midi<55)midi+=12;return midi;}).sort((a,b)=>a-b);
 if(up)voiced.reverse();
 voiced.forEach((midi,i)=>synth.triggerAttackRelease(Tone.Frequency(midi,'midi').toNote(),.045,t,.65-i*.045));
 
}

// One-bar sixteenth-note guitar pattern: pitched chops and dead-string strokes.
// The reference's tied accent is shortened slightly to retain the requested dry feel.
const guitarPattern=['chord',null,'chord',null,'mute','chord','mute','mute','chord',null,null,null,null,'mute','mute',null];
let guitarLoop=null,guitarStep=0;
function startGuitarRhythm(){
 if(!guitarLoop){
  guitarLoop=new Tone.Loop(time=>{
   if(pointer===null||current<0)return;
   const hit=guitarPattern[guitarStep];
   if(hit==='chord')strumChord(chords[current][1],time,guitarStep%2===1);
   if(hit==='mute'){
    guitarGate.gain.setValueAtTime(1,time);
    synth.triggerAttackRelease(Tone.Frequency(chords[current][1][0]).transpose(12).toNote(),.018,time,.16);
   }
   guitarStep=(guitarStep+1)%16;
  },'16n');
 }
 Tone.Transport.bpm.value=114;
 if(Tone.Transport.state!=='started')Tone.Transport.start();
 guitarStep=1;
 guitarLoop.stop();
 guitarLoop.start(Tone.Transport.seconds+Tone.Time('16n').toSeconds());
}
function stopGuitarRhythm(){guitarLoop?.stop();guitarStep=0;guitarGate?.gain.rampTo(0,.008);}
pad.addEventListener('pointerdown',e=>{if(ready&&pointer===e.pointerId)startGuitarRhythm()});
for(const event of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(event,stopGuitarRhythm);
window.addEventListener('blur',stopGuitarRhythm);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopGuitarRhythm()});

function screenWah(clientY){
 const viewport=window.visualViewport;
 const top=viewport?.offsetTop??0;
 const height=viewport?.height??window.innerHeight;
 return Math.max(-1,Math.min(1,1-2*(clientY-top)/height));
}
$('wah').textContent='WAH 0%';
const centerLine=document.createElement('div');
centerLine.style.cssText='position:absolute;left:0;right:0;border-top:1px dashed #19191955;pointer-events:none';
pad.append(centerLine);
function placeWahCenter(){
 const viewport=window.visualViewport;
 const center=(viewport?.offsetTop??0)+(viewport?.height??window.innerHeight)/2;
 centerLine.style.top=(center-pad.getBoundingClientRect().top)+'px';
}
placeWahCenter();
window.addEventListener('resize',placeWahCenter);
window.visualViewport?.addEventListener('resize',placeWahCenter);
window.visualViewport?.addEventListener('scroll',placeWahCenter);

document.querySelector('main').addEventListener('contextmenu',event=>event.preventDefault());
document.querySelector('main').addEventListener('selectstart',event=>event.preventDefault());
document.querySelector('main').addEventListener('dragstart',event=>event.preventDefault());
