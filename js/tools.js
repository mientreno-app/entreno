import {videos} from './videos.js'

let audio
export function enableSound(){
  try{
    if(navigator.audioSession) navigator.audioSession.type='ambient'
  }catch{}
  try{
    audio??=new AudioContext()
    if(audio.state!=='running') audio.resume().catch(()=>{})
  }catch{}
}
export function beep(double=false,onlyIfRunning=false){
  if(!audio||audio.state==='closed'||onlyIfRunning&&audio.state!=='running') return
  for(const offset of double?[0,0.18]:[0]){
    const tone=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime+offset
    tone.frequency.value=offset?880:660
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(0.055,t+0.015)
    gain.gain.linearRampToValueAtTime(0,t+0.13)
    tone.connect(gain).connect(audio.destination)
    tone.start(t)
    tone.stop(t+0.14)
  }
}

export function exerciseTools($,isPast){
  const screen=$('workout')
  const needsWake=()=>!document.hidden&&(!$('warmup-screen').hidden||!screen.hidden&&!isPast())
  let lock,pending=false
  async function wake(){
    if(!needsWake()){
      lock?.release().catch(()=>{})
      lock=null
    }else if(!pending&&!lock&&navigator.wakeLock){
      pending=true
      try{
        const token=await navigator.wakeLock.request('screen')
        if(!needsWake()) await token.release()
        else{
          lock=token
          token.onrelease=()=>{if(lock===token) lock=null}
        }
      }catch{}finally{pending=false}
    }
  }
  document.addEventListener('visibilitychange',wake)
  $('beep-test').onclick=()=>{enableSound();beep(true)}
  function dialog(kind,button,cleanup){
    const panel=$(kind+'-screen'),back=$(button)
    function close(){
      cleanup()
      panel.hidden=true
      screen.inert=false
      $(kind+'-btn').focus()
    }
    back.onclick=close
    panel.onkeydown=e=>{if(e.key==='Escape') close()}
    screen.inert=true
    panel.hidden=false
    back.focus()
    return close
  }
  function setup(id,name,goal,saveSeconds){
    wake()
    $('record-banner').hidden=true
    const code=videos[id]
    $('video-btn').hidden=!code
    $('video-btn').onclick=()=>{
      const frame=$('video-frame')
      $('video-title').textContent=name
      $('video-link').href='https://www.youtube.com/watch?v='+code
      frame.hidden=navigator.onLine===false
      if(!frame.hidden){
        const player=document.createElement('iframe')
        player.title=name
        player.allow='encrypted-media; picture-in-picture; fullscreen'
        player.allowFullscreen=true
        player.referrerPolicy='strict-origin-when-cross-origin'
        player.src='https://www.youtube-nocookie.com/embed/'+code+'?rel=0&playsinline=1'
        frame.replaceChildren(player)
      }
      dialog('video','video-close',()=>frame.replaceChildren())
    }
    $('watch-btn').hidden=!saveSeconds
    $('watch-btn').onclick=()=>{
      enableSound()
      $('watch-title').textContent=name
      $('watch-goal').textContent='Objetivo: '+goal+' s'
      $('watch-label').textContent='Prepárate'
      const start=Date.now()+3000
      const elapsed=()=>Math.floor((Date.now()-start)/1000)
      let previous,notified=false
      function tick(){
        const seconds=elapsed()
        if(previous===seconds) return
        previous=seconds
        $('watch-time').textContent=Math.abs(seconds)
        if(seconds<=0&&!document.hidden) beep()
        if(seconds>=0) $('watch-label').textContent='Segundos'
        if(seconds>=goal&&!notified){
          notified=true
          if(!document.hidden) beep(true,true)
        }
      }
      tick()
      const timer=setInterval(tick,50)
      const close=dialog('watch','watch-cancel',()=>clearInterval(timer))
      $('watch-stop').onclick=()=>{
        const seconds=elapsed()
        close()
        if(seconds>=0) saveSeconds(seconds)
      }
    }
  }
  return {wake,setup}
}
