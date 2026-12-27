'use client';
import { useEffect, useRef, useState } from 'react';

interface SpeechSession {
  lang:string; interimResults:boolean; continuous:boolean;
  onresult:((event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;
  onerror:(()=>void)|null; onend:(()=>void)|null;
  start:()=>void; stop:()=>void; abort:()=>void;
}
type SpeechConstructor = new()=>SpeechSession;
export default function VoiceInput({onText}: {onText:(text:string)=>void}) {
  const recognition=useRef<SpeechSession|null>(null);
  const [listening,setListening]=useState(false),[note,setNote]=useState('');
  useEffect(()=>()=>recognition.current?.abort(),[]);
  function toggle() {
    if(listening) {recognition.current?.stop();return;}
    const browser=window as unknown as {SpeechRecognition?:SpeechConstructor;webkitSpeechRecognition?:SpeechConstructor};
    const Speech=browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if(!Speech) {setNote('Voice input is unavailable in this browser. You can type your request.');return;}
    const session=new Speech();
    session.lang='en-IN';session.interimResults=false;session.continuous=false;
    session.onresult=e=>{onText(e.results[0][0].transcript);setNote('Review your transcript before sending.');};
    session.onerror=()=>{setNote('Voice input could not start. Check browser microphone access.');setListening(false);};
    session.onend=()=>setListening(false);
    recognition.current=session;
    try {session.start();setListening(true);setNote('Listening…');}
    catch {setNote('Voice input could not start.');setListening(false);}
  }
  return <><button type="button" className="outline" onClick={toggle} aria-pressed={listening}>{listening?'Stop':'Voice'}</button>{note && <small role="status" className="voice-note">{note}</small>}</>;
}
