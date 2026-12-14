import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {musicAudio,requestMusicCapture} from "../public/music-audio.mjs";

const {systemAudioMode}=createRequire(import.meta.url)("../lib/system-audio.cjs");

class Track extends EventTarget {
  readyState="live";
  enabled=true;
  muted=false;
  stop() {this.readyState="ended";}
  end() {this.stop();this.dispatchEvent(new Event("ended"));}
}

class AudioStream {
  constructor(tracks,video=[]) {this.tracks=tracks;this.video=video;}
  getAudioTracks() {return this.tracks;}
  getVideoTracks() {return this.video;}
  getTracks() {return [...this.tracks,...this.video];}
}

class AudioGraph {
  destination={};
  state="running";
  sampleRate=48000;
  async resume() {}
  createAnalyser() {return {frequencyBinCount:1024};}
  createMediaStreamSource(stream) {
    AudioGraph.audioTracks=stream.getTracks();
    return {connect:node=>{AudioGraph.output=node;},disconnect(){}};
  }
}

test("Systemton ist für Windows und CoreAudio Tap ab macOS 14.2 verfügbar",()=>{
  assert.equal(systemAudioMode("win32","10.0.26100"),"windows");
  assert.equal(systemAudioMode("darwin","14.1.3"),null);
  assert.equal(systemAudioMode("darwin","14.2.0"),"macos");
  assert.equal(systemAudioMode("darwin","26.2.0"),"macos");
  assert.equal(systemAudioMode("darwin","unbekannt"),null);
  assert.equal(systemAudioMode("linux","6.8"),null);
});

test("System- und Tab-Freigaben verlangen Ton ohne Stummschalten des Players",async()=>{
  const requests=[];
  const media={
    getDisplayMedia:async options=>{requests.push(["display",options]);},
    getUserMedia:async options=>{requests.push(["input",options]);}
  };
  await requestMusicCapture("system",null,media);
  await requestMusicCapture("tab",null,media);
  await requestMusicCapture("input","virtual",media);
  assert.equal(requests[0][1].systemAudio,"include");
  assert.equal(requests[0][1].audio.suppressLocalAudioPlayback,false);
  assert.equal(requests[1][1].systemAudio,"exclude");
  assert.equal(requests[1][1].selfBrowserSurface,"exclude");
  assert.deepEqual(requests[2][1],{
    video:false,audio:{deviceId:{exact:"virtual"},autoGainControl:false,noiseSuppression:false,echoCancellation:false}
  });
});

test("nur der Audiotrack gelangt in den Analyser, das Ende der Freigabe räumt auch Video auf",async()=>{
  const audio=new Track(),video=new Track();
  let ended=0;
  const controller=musicAudio({},{
    mediaDevices:{getDisplayMedia:async()=>new AudioStream([audio],[video])},
    AudioContextClass:AudioGraph,MediaStreamClass:AudioStream,onEnded:()=>ended++
  });
  assert.equal(await controller.listen("system"),true);
  assert.deepEqual(AudioGraph.audioTracks,[audio]);
  assert.equal(AudioGraph.output.frequencyBinCount,1024);
  assert.equal(video.enabled,false);
  assert.equal(video.readyState,"live");
  audio.end();
  assert.equal(video.readyState,"ended");
  assert.equal(ended,1);
});

test("ein bereits beendeter macOS-Track ist keine erfolgreiche Audioverbindung",async()=>{
  const audio=new Track(),video=new Track();
  audio.stop();
  const controller=musicAudio({},{
    mediaDevices:{getDisplayMedia:async()=>new AudioStream([audio],[video])},
    AudioContextClass:AudioGraph,MediaStreamClass:AudioStream
  });
  await assert.rejects(controller.listen("system"),/keine aktive Audiospur/);
  assert.equal(video.readyState,"ended");
});

test("eine verspätete Freigabe wird nach Abbruch beendet",async()=>{
  let accept;
  const audio=new Track(),video=new Track();
  const permission=new Promise(resolve=>{accept=resolve;});
  const controller=musicAudio({},{
    mediaDevices:{getDisplayMedia:()=>permission},
    AudioContextClass:AudioGraph,MediaStreamClass:AudioStream
  });
  const result=controller.listen("system");
  await Promise.resolve();
  controller.stop();
  accept(new AudioStream([audio],[video]));
  assert.equal(await result,false);
  assert.equal(audio.readyState,"ended");
  assert.equal(video.readyState,"ended");
});
