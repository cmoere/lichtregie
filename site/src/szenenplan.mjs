/* Online scene plan on https://cmoere.github.io/lichtregie/szenenplan/ – same Firebase accounts
   as the PGB Light sync centre. Plan: pgbLightV7/{org}/scenePlan/current (gzip + base64). */
import {auth, startAccount} from "./account.mjs";
import {readScenePlan, saveScenePlan} from "./plan-store.mjs";
import {showPlanHistory} from "./plan-history.mjs";
import {openScenePlan} from "./scene-plan-page.mjs";
import {localize} from "../../public/i18n.mjs";

const main = document.querySelector("#plan"), message = document.querySelector("#message");
let opened = null;
startAccount({host: main, page: "szenenplan", say: text => { message.textContent = localize(text); },
  close() { opened?.destroy(); opened = null; showPlanHistory(null); },
  async open({organization, editable, email, signOut}) {
    const read = () => readScenePlan(organization);
    const start = await read();
    message.textContent = "";
    showPlanHistory(organization);
    opened = openScenePlan(main, message, {...start, read, editable, signOut, label: `${organization} · ${email}`,
      save: async (plan, revision) => ({revision: await saveScenePlan(organization, plan, revision, auth.currentUser.uid)})});
  }});
