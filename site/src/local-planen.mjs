import {openLocal, sendLocal} from "./local-transport.mjs";
import {startPlanPage} from "./plan-page.mjs";

void startPlanPage({load: openLocal, send: plan => sendLocal(plan, "text/plain")});
