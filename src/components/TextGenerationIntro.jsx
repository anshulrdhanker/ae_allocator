'use client';
import {useMemo,useRef,useLayoutEffect,useState} from 'react';
import {narrationTokens,tokenPhase,NARRATION_EXIT} from './intro.mjs';
import {ease,progress,smoothProgress,PHONE_RISE_MS} from './narrative.mjs';


export default function TextGenerationIntro({line,reservedLines=null,previousLine,opening=false,leavingOpening=false,dockElapsed=0,dock=0,closing=false,time,reduced,showThinking=true}){
 const root=useRef(null),active=useRef(null),[position,setPosition]=useState({left:0,top:0,width:184,compact:false});
 const tokens=useMemo(()=>narrationTokens(line.text,line.at,line.rate,line.focal,line.steady),[line.text,line.at,line.rate,line.steady,String(line.focal)]);
 const closingLines=useMemo(()=>{
  if(!closing||!line.text.includes('an improvement of'))return null;
  const second=tokens.findIndex((t,i)=>t.text.trim()==='the'&&tokens[i+1]?.text.trim()==='optimized');
  const third=tokens.findIndex(t=>t.text.trim()==='expected');
  return second>0&&third>second?[tokens.slice(0,second),tokens.slice(second,third),tokens.slice(third)]:null;
 },[closing,line.text,tokens]);
 const reserve=useMemo(()=>reservedLines&&<div className="narration-reserve" aria-hidden="true">{reservedLines.map(text=><p key={text}>{text.split(' ').map((word,i)=><span key={i}><span className="narrator-word">{word}</span>{' '}</span>)}</p>)}</div>,[reservedLines]);
 const current=reduced||!showThinking?null:tokens.find(t=>t.candidates.length&&time>=t.start&&time<t.end);
 const wordPhase=token=>tokenPhase(token,time,reduced,showThinking);
 const exitDuration=leavingOpening?550:NARRATION_EXIT;
 const exiting=!reduced&&previousLine&&time<exitDuration;
 const exitProgress=ease(progress(time,0,exitDuration));
 const mobileOpening=opening&&!!reservedLines;
 const rise=mobileOpening?smoothProgress(progress(dockElapsed,0,PHONE_RISE_MS)):dock;
 const introOffset=mobileOpening?`calc(var(--opening-offset) * ${1-rise})`:`calc(.5lh * ${rise})`;
 const streamingCopy=useRef(null);
 const [wraps,setWraps]=useState([]);
 useLayoutEffect(()=>{
  const copy=streamingCopy.current;
  if(!copy||reduced){setWraps([]);return;}
  const measure=()=>{
   const breaks=[];
   let previousTop;
   copy.querySelectorAll('.narrator-word').forEach((word,index)=>{
    const top=word.offsetTop;
    if(previousTop!==undefined&&top>previousTop){
     breaks.push({at:tokens[index].start,distance:top-previousTop});
    }
    previousTop=top;
   });
   setWraps(breaks);
  };
  measure();
  const observer=new ResizeObserver(measure);
  observer.observe(copy);
  document.fonts.addEventListener('loadingdone',measure);
  return ()=>{observer.disconnect();document.fonts.removeEventListener('loadingdone',measure);};
 },[tokens,closing,opening,reduced]);
 const firstWrap=wraps[0];
 const thirdLine=line.liftThirdLine&&wraps[1];
 const thirdLineLift=thirdLine?0.4*thirdLine.distance*ease(progress(time,thirdLine.at,340)):0;
 const wrapOffset=firstWrap&&!reduced?(firstWrap.distance/2)*ease(progress(time,firstWrap.at,340))+thirdLineLift:0;
 const outgoingOffset=previousLine?.liftThirdLine
  ? 'max(0.1lh, 1.3lh - 40%, 2lh - 100%)'
  : 'max(0.5lh, 2lh - 100%)';
 const renderWords=(items,clock,live=false)=>items.map((token,i)=><span className="narrator-token" key={i}><span ref={live&&token===current?active:null} className="narrator-word" data-state={live?wordPhase(token):tokenPhase(token,clock,reduced,showThinking)}>{token.text.trimEnd()}</span>{/\s$/.test(token.text)?' ':''}</span>);
 useLayoutEffect(()=>{
  if(!current)return;
  const measure=()=>{
   if(!root.current||!active.current)return;
   const r=root.current.getBoundingClientRect(),a=active.current.getBoundingClientRect();
   const scale=r.width/root.current.offsetWidth,top=(a.bottom-r.top)/scale;
   const compact=top+108>r.height/scale,width=compact?Math.min(384,r.width/scale-16):184;
   setPosition({left:Math.max(0,Math.min((a.left-r.left)/scale,r.width/scale-width-8)),top:top+(compact?4:8),width,compact});
  };
  measure();const observer=new ResizeObserver(measure);observer.observe(root.current);
  return()=>observer.disconnect();
 },[current,introOffset,wrapOffset]);
 const words=closingLines?closingLines.map((lineWords,i)=><span className="closing-line" key={i}>{renderWords(lineWords,time,true)}</span>):renderWords(tokens,time,true);
 const workspaceNarration=!closing&&!opening;
 const streamingWords=workspaceNarration?<span ref={streamingCopy} style={{display:'block',position:'relative',transform:`translateY(${reduced?"0px":`calc(1lh - ${wrapOffset}px)`})`}}>{words}</span>:words;
 return <section className="narrator" data-phone-opening={mobileOpening||undefined} data-plain-narration={!showThinking || undefined} aria-label="Narrator" ref={root} data-narration-state={exiting?'clearing':!reduced&&time<line.at?'blank':!reduced&&time<line.at+line.duration?'streaming':'complete'}>
  {reserve}
  <div className="narrator-copy" aria-hidden="true">
   <p data-intro-paragraph={opening?'first':undefined} style={opening?{transform:`translateY(${introOffset})`}:undefined}>{streamingWords}</p>
   {previousLine&&<p className="narrator-previous" style={{visibility:exiting?'visible':'hidden',opacity:1-exitProgress,transform:`translateY(calc(${leavingOpening?(reservedLines?'0px':'.5lh'):outgoingOffset} - ${5*exitProgress}px))`}}>{previousLine.text}</p>}
  </div>
  <p className="sr-only">{line.text}</p>
  {current&&<div className={'intro-selection '+(time>=current.accept?'is-accepted ':'')+(position.compact?'is-compact':'')} style={{left:position.left,top:position.top,width:position.width}} aria-hidden="true">
   <span className="intro-phase">{time>=current.accept?'assign':'thinking'}</span>
   <div className="intro-candidates">{current.candidates.map(([word,probability],i)=><div className="intro-candidate" key={word+':'+i} style={{visibility:time<current.accept?'visible':'hidden'}}><span>{word}</span><span>{probability.toFixed(2)}</span></div>)}</div>
  </div>}
 </section>;
}
