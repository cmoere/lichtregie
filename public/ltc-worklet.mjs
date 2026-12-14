import {createLtcDecoder} from "./timecode.mjs";

class LtcInput extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const {rate,channel}=options.processorOptions;
    this.channel=channel;
    this.decoder=createLtcDecoder(sampleRate,rate,frame=>this.port.postMessage(frame));
  }
  process(inputs) {
    const audio=inputs[0]?.[this.channel];
    if (audio) this.decoder.ingest(audio);
    return true;
  }
}
registerProcessor("pgb-ltc-input",LtcInput);
