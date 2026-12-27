/* The shared online plan of an organisation: scenes, stage and cables in one document. */
import {doc, getDoc, serverTimestamp, setDoc} from "firebase/firestore/lite";
import {cleanPlanHistory, extendPlanHistory} from "../../public/change-log.mjs";
import {auth} from "./account.mjs";
import {db, gunzipBase64, gzipBase64} from "./firebase-web.mjs";

const reference = organization => doc(db, "pgbLightV7", organization, "scenePlan", "current");

export async function readScenePlan(organization) {
  const value = (await getDoc(reference(organization))).data();
  if (!value) return {revision: 0, plan: {fixtures: [], scenes: []}, updatedAt: null};
  const parsed = JSON.parse(await gunzipBase64(value.payload));
  return {revision: value.revision, plan: {...parsed, fixtures: parsed.fixtures ?? [], scenes: parsed.scenes ?? []}, updatedAt: value.updatedAt?.toMillis?.() ?? null};
}

/** Who changed what in the last 180 days; it is stored together with the plan. */
export const planHistory = plan => cleanPlanHistory(plan?.history);

/** Stores the next revision and returns its number; error.conflict: somebody else was faster. */
export async function saveScenePlan(organization, next, revision, uid) {
  const current = async () => (await getDoc(reference(organization))).data()?.revision ?? 0;
  const conflict = () => Object.assign(Error("Der Plan wurde inzwischen geändert."), {conflict: true});
  const before = await readScenePlan(organization);
  if (before.revision !== revision) throw conflict();
  const {history: _old, ...plain} = next, history = extendPlanHistory(before.plan, next, {who: auth.currentUser?.email ?? auth.currentUser?.displayName ?? "", source: "web"}), plan = {...plain, ...(history.length ? {history} : {})};
  const payload = await gzipBase64(JSON.stringify(plan));
  if (payload.length > 921600) throw Error("Der Plan ist zu groß.");
  try {
    await setDoc(reference(organization), {revision: revision + 1, payload, encoding: "gzip-base64", updatedBy: uid, updatedAt: serverTimestamp()});
  } catch (error) {
    // Someone else saved in the same moment: the rules only accept the next revision.
    if (await current().catch(() => revision) !== revision) throw conflict();
    throw Error("Speichern nicht möglich. Prüfe die Internetverbindung und deine Berechtigung.", {cause: error});
  }
  return revision + 1;
}
