import React, { useEffect, useState } from "react";
export default function Listen({text}) {
  const [speaking,setSpeaking]=useState(false);
  const speech=window.speechSynthesis;
  useEffect(()=>()=>speech?.cancel(),[speech]);
  if(!speech || !window.SpeechSynthesisUtterance)return null;
  function toggle(){
    speech.cancel();
    if(speaking){setSpeaking(false);return;}
    const utterance=new SpeechSynthesisUtterance(text.replace(/\[\d+\]/g,""));
    utterance.lang=/[\u0900-\u097F]/.test(text)?"hi-IN":"en-IN";
    utterance.onend=utterance.onerror=()=>setSpeaking(false);
    setSpeaking(true);speech.speak(utterance);
  }
  return <button type="button" className="btn btn-ghost py-1" onClick={toggle}>{speaking?"Stop reading":"Listen"}</button>;
}
