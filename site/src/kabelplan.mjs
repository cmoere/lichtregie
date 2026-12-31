/* Stage and cable plan of an organisation on https://cmoere.github.io/lichtregie/kabelplan/. PGB Light
   uploads it; changes made here wait in the same document until PGB Light fetches them. */
import {localize} from "../../public/i18n.mjs";
import {readPlan, rebasePlan} from "../../public/plan-edit.mjs";
import {startAccount} from "./account.mjs";
import {editPlanPage} from "./plan-page.mjs";
import {readScenePlan, saveScenePlan} from "./plan-store.mjs";
import {showPlanHistory} from "./plan-history.mjs";
import {button, el} from "./plan-tools.mjs";

const host = document.getElementById("account"), status = document.getElementById("status");
const say = text => { status.textContent = localize(text); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const stand = time => time ? new Date(time).toLocaleString(document.documentElement.lang === "en" ? "en-GB" : "de-DE", {dateStyle: "short", timeStyle: "short"}) : "–";
let editor = null;

startAccount({host, page: "kabelplan", say,
  close() { editor?.destroy(); editor = null; showPlanHistory(null); },
  async open({organization, editable, email, uid, signOut, current = () => true}) {
    const info = el("span");
    info.dataset.localized = "";
    const leaving = run => () => { if (!editor?.changes() || confirm(localize("Ungespeicherte Änderungen verwerfen?"))) void run(); };
    async function load() {
      const latest = await readScenePlan(organization);
      if (!current()) return;
      editor?.destroy();
      editor = null;
      info.textContent = `${latest.plan.stage?.name || localize("Kein Plan")} · ${localize("Stand")} ${stand(latest.updatedAt)} · ${organization} · ${email}`;
      if (!latest.plan.stage) return say("Hier liegt noch kein Bühnenplan. Öffne in PGB Light „Bühne und Kabel“, dann „Online-Plan …“ und „Plan hochladen“.");
      // Plain data, as it comes back from the store: comparing works on the same form.
      const plain = plan => JSON.parse(JSON.stringify(readPlan(plan)));
      editor = editPlanPage({id: `${organization}-${uid}-${latest.revision}`, sent: plain(latest.plan.stage), online: true, readonly: !editable,
        async handOver(base, mine) {
          for (let attempt = 0; attempt < 3; attempt++) {
            const now = await readScenePlan(organization);
            if (!current()) throw Error("Die Anmeldung wurde gewechselt. Lade den Plan neu.");
            if (!now.plan.stage) throw Error("Der Plan wurde inzwischen gelöscht.");
            const theirs = plain(now.plan.stage), merged = !same(theirs, base);
            const {plan, skipped} = merged ? rebasePlan(theirs, base, mine) : {plan: mine, skipped: []};
            try {
              await saveScenePlan(organization, {...now.plan, stage: plan, stageSent: now.plan.stageSent ?? now.plan.stage}, now.revision, uid);
              return {plan: plain(plan), merged, skipped};
            } catch (error) { if (!error.conflict || attempt === 2) throw error; }
          }
        }});
    }
    const bar = el("div", "", "account-bar");
    bar.append(info, button("Zum Online-Szenenplan", leaving(()=>{location.href="../szenenplan/";})), button("Neu laden", leaving(() => load().catch(error => say(error.message)))), button("Abmelden", leaving(signOut)));
    host.replaceChildren(bar);
    showPlanHistory(organization);
    await load();
  }});
