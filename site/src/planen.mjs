/* https://cmoere.github.io/lichtregie/planen/ – the plan travels encrypted through the relay. */
import {openText, sealText} from "../../public/photo-envelope.mjs";
import {openRelay} from "./relay-send.mjs";
import {startPlanPage} from "./plan-page.mjs";

let relay;
void startPlanPage({
  async load() {
    relay = await openRelay();
    return {id: relay.id, plan: await openText(relay.token, relay.open.plan)};
  },
  send: async (plan, options) => relay.send(await sealText(relay.token, plan), options)
});
